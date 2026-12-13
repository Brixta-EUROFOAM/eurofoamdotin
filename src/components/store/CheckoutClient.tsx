"use client";

import Link from "next/link";
import Script from "next/script";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useCart } from "@/components/CartProvider";
import { useLocation } from "@/components/store/LocationProvider";
import { useLiveQuote } from "@/components/store/useLiveQuote";
import { money } from "@/lib/catalog";
import SewnLabel from "@/components/store/SewnLabel";
import { trackEvent } from "@/lib/telemetry-client";
import { useConsent } from "@/components/store/ConsentProvider";
import { getAcquisition } from "@/lib/acquisition-client";
import { recordVerifiedPurchase } from "@/lib/paid-conversions-client";
import { trackVerifiedGa4Purchase } from "@/lib/ga4-client";
import TurnstileWidget from "@/components/store/TurnstileWidget";
import EmailCodeAccess from "@/components/store/EmailCodeAccess";

type Done = { id: string; total: number; whatsapp: string | null; payError?: string; pending?: boolean };
type Pay = "online" | "pay_on_delivery";
type Step = "contact" | "address" | "payment";

const STEPS: { id: Step; label: string }[] = [
  { id: "contact", label: "Contact" },
  { id: "address", label: "Delivery" },
  { id: "payment", label: "Payment" },
];

function newKey() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

const RETRY_KEY = "gd-checkout-retry-v1";
async function recoverSubmissionKey(details: string) {
  try {
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(details));
    const digest = Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
    const prior = JSON.parse(sessionStorage.getItem(RETRY_KEY) || "null");
    if (prior?.digest === digest && typeof prior.key === "string" && Date.now() - prior.at < 24 * 60 * 60 * 1000) return prior.key as string;
    const key = newKey();
    sessionStorage.setItem(RETRY_KEY, JSON.stringify({ digest, key, at: Date.now() }));
    return key;
  } catch { return newKey(); }
}
function clearSubmissionKey() { try { sessionStorage.removeItem(RETRY_KEY); } catch {} }

export default function CheckoutClient({
  trialNights,
  onlinePay = false,
  testMode = false,
  emailOtpAvailable,
  continuityPreview = false,
  continuityLive = false,
}: {
  trialNights: number;
  /* Razorpay keys are set (src/lib/razorpay.ts) */
  onlinePay?: boolean;
  testMode?: boolean;
  emailOtpAvailable: boolean;
  continuityPreview?: boolean;
  continuityLive?: boolean;
}) {
  const { marketing, analytics } = useConsent();
  const { items, subtotal, clearCart, hydrated } = useCart();
  const { total, stale, dropped } = useLiveQuote(true);
  const { pin, info, check } = useLocation();
  const [step, setStep] = useState<Step>("contact");
  const [form, setForm] = useState({
    name: "",
    phone: "",
    email: "",
    pincode: pin,
    address: "",
    landmark: "",
    city: "",
    state: "",
    notes: "",
    website: "",
  });
  const [payment, setPayment] = useState<Pay>("pay_on_delivery");
  const [leaving, setLeaving] = useState(false);
  const [accept, setAccept] = useState(false);
  const [newsletterOptIn, setNewsletterOptIn] = useState(false);
  const [createAccount, setCreateAccount] = useState(false);
  const [verifiedEmail, setVerifiedEmail] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [checkoutReady, setCheckoutReady] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileRun, setTurnstileRun] = useState(0);
  const [done, setDone] = useState<Done | null>(null);
  const submission = useRef<{ details: string; key: string } | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (hydrated && items.length && !started.current) {
      started.current = true;
      trackEvent("checkout_start", { itemCount: items.length, value: subtotal });
    }
  }, [hydrated, items.length, subtotal]);

  // Prefill from the signed-in account.
  useEffect(() => {
    fetch("/api/customer/me")
      .then((r) => r.json())
      .then((d) => {
        if (d?.customer) {
          setForm((f) => ({
            ...f,
            name: f.name || d.customer.name || "",
            email: f.email || d.customer.email || "",
            phone: f.phone || (d.customer.mobile || "").replace(/^\+?91(?=\d{10}$)/, ""),
          }));
        }
      })
      .catch(() => {});
  }, []);

  // PIN → city/state autofill.
  useEffect(() => {
    if (info?.ok && info.pin === form.pincode && info.place) {
      setForm((f) => ({ ...f, city: f.city || info.place!.city, state: f.state || info.place!.state }));
    }
  }, [info, form.pincode]);

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const shown = total ?? subtotal;
  const phoneDigits = form.phone.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");

  const stepValid = useMemo(
    () => ({
      contact: form.name.trim().length >= 2 && /^[6-9]\d{9}$/.test(phoneDigits) && (!form.email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email))
          && (!createAccount || (Boolean(form.email) && verifiedEmail === form.email.trim().toLowerCase()))
          && (!newsletterOptIn || Boolean(form.email)),
      address: /^[1-9]\d{5}$/.test(form.pincode) && form.address.trim().length >= 8 && form.city.trim().length >= 2 && info?.ok === true && info.pin === form.pincode,
      payment: accept,
    }),
    [form, phoneDigits, accept, info, createAccount, verifiedEmail, newsletterOptIn]
  );

  function go(next: Step) {
    setError("");
    setStep(next);
    trackEvent("checkout_step", { step: next });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function nextFrom(current: Step) {
    if (!stepValid[current]) {
      setError(
        current === "contact"
          ? newsletterOptIn && !form.email
              ? "Enter your email to receive the newsletter confirmation, or untick the newsletter option."
              : createAccount && verifiedEmail !== form.email.trim().toLowerCase()
              ? "Verify your email code or untick account creation to continue as a guest."
              : "Enter your name and a 10-digit mobile number."
          : "Enter a full address and a verified delivery PIN in Assam or Meghalaya."
      );
      return;
    }
    go(current === "contact" ? "address" : "payment");
  }

  async function placeOrder(e: FormEvent) {
    e.preventDefault();
    if (sending || leaving) return;
    if (!stepValid.contact) return go("contact");
    if (!stepValid.address) return go("address");
    if (!accept) {
      setError("Tick the box to accept the Terms of Sale.");
      return;
    }
    setSending(true);
    setError("");
    try {
      const order = {
        name: form.name,
        phone: phoneDigits,
        email: form.email,
        address: [form.address, form.landmark && `Landmark: ${form.landmark}`].filter(Boolean).join(", "),
        city: continuityPreview && !continuityLive ? form.city : [form.city, form.state].filter(Boolean).join(", "),
        pincode: form.pincode,
        notes: form.notes,
        website: form.website,
        payment,
        acceptTerms: true,
        newsletterOptIn,
        items: items.map((i) => ({ slug: i.slug, size: i.size, height: i.height, variant: i.variant, quantity: i.quantity })),
      };
      const details = JSON.stringify(order);
      if (submission.current?.details !== details) submission.current = { details, key: await recoverSubmissionKey(details) };
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...order,
          turnstileToken,
          idempotencyKey: submission.current.key,
          acquisition: getAcquisition(marketing),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || "We couldn't place the order. Please try again or call us.");
      if (data.pending === true && continuityPreview) {
        if (typeof data.id !== "string" || data.test !== !continuityLive) throw new Error("Unable to verify the saved request. Please retry.");
        clearSubmissionKey(); clearCart();
        setDone({ id: data.id, total: 0, whatsapp: null, pending: true });
        window.scrollTo({ top: 0 }); return;
      }
      trackEvent("order_created", { value: data.total, itemCount: items.length, label: payment });
      setTurnstileToken(""); setTurnstileRun(x => x + 1); // Tokens are single-use.
      if (payment === "online") {
        const res2 = await fetch("/api/create-order", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: data.id, phone: phoneDigits }),
        });
        const rz = await res2.json().catch(() => ({}));
        if (!res2.ok) throw new Error(rz.error || "Unable to open Razorpay.");
        if (!window.Razorpay) throw new Error("Razorpay hasn't loaded yet. Try again.");
        setLeaving(true);
        const checkout = new window.Razorpay({
          key: rz.key_id,
          amount: rz.amount,
          currency: rz.currency,
          name: "GADDA Mattresses",
          description: `Order ${data.id}`,
          order_id: rz.order_id,
          prefill: { name: form.name, email: form.email, contact: phoneDigits },
          theme: { color: "#e66a27" },
          handler: async (result: { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }) => {
            try {
              const verifyRes = await fetch("/api/verify-payment", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify(result),
              });
              const verified = await verifyRes.json().catch(() => ({}));
              if (!verifyRes.ok || !verified.success) throw new Error(verified.error || "Payment could not be verified.");
              // Paid conversion: never fire for order creation, failed payments, or COD.
              if (!testMode) {
                recordVerifiedPurchase(data.id, Number(data.total), marketing);
                trackVerifiedGa4Purchase(data.id, Number(data.total), analytics);
              }
              clearSubmissionKey();
              clearCart();
              setDone({ id: data.id, total: data.total, whatsapp: data.whatsapp || null });
              window.scrollTo({ top: 0 });
            } catch (err) {
              setError((err as Error).message + ` Your order number is ${data.id}.`);
            } finally { setLeaving(false); }
          },
          modal: { ondismiss: () => { setLeaving(false); setError(`Payment cancelled. Your order ${data.id} is saved; you can retry.`); } },
        });
        checkout.on("payment.failed", (response: { error?: { description?: string } }) => {
          setLeaving(false);
          setError(response.error?.description || "Payment failed. Please try again.");
        });
        checkout.open();
        return;
      }
      clearSubmissionKey();
      clearCart();
      setDone({ id: data.id, total: data.total, whatsapp: data.whatsapp || null });
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError((err as Error).message);
      setTurnstileToken("");
      setTurnstileRun(x => x + 1);
    } finally {
      setSending(false);
    }
  }

  if (done?.pending) {
    return <div className="g-receipt" role="status"><h1>{continuityLive ? "Order request received" : "Test request saved"}</h1><p>Reference: <b>{done.id}</b></p><p>{continuityLive ? "We will contact you to confirm the final price, availability and delivery. No payment has been taken." : "Saved in Cloudflare. This is not an order confirmation. No payment was taken."}</p><Link href="/mattresses">Continue browsing</Link></div>;
  }

  if (done) {
    return (
      <div className="g-receipt" role="status">
        <SewnLabel
          tone="white"
          title={
            <>
              Order placed
              <small>Keep this label — it&apos;s your receipt</small>
            </>
          }
          rows={[
            ["Order number", <b key="id">{done.id}</b>],
            ["Placed on", new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })],
            ["For", form.name],
            ["Deliver to", `${form.city}${form.state ? `, ${form.state}` : ""} ${form.pincode}`],
            ["Total", `${money(done.total)} incl. GST and delivery`],
            [
              "Payment",
              payment === "online" ? "Online, not paid yet" : "Pay on delivery",
            ],
            ["Trial", `${trialNights} nights from delivery`],
          ]}
        />
        {done.payError ? (
          <p className="g-error" role="alert" style={{ margin: 0 }}>
            {done.payError}
          </p>
        ) : null}
        <p style={{ margin: 0, color: "var(--g-ink-2)" }}>
          We&apos;ll call you on {phoneDigits} to confirm your delivery date before anything is dispatched. Nothing is
          charged until then.
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          {done.whatsapp ? (
            <a href={done.whatsapp} target="_blank" rel="noopener noreferrer" className="g-btn">
              Send the order to us on WhatsApp
            </a>
          ) : null}
          <Link href="/track-order" className="g-btn g-btn--ghost">
            Track this order
          </Link>
        </div>
      </div>
    );
  }

  if (hydrated && !items.length) {
    return (
      <div className="g-empty" style={{ marginBlock: 40 }}>
        <h1 className="g-h3">Your cart is empty</h1>
        <p>Add a mattress first, then come back here to check out.</p>
        <Link href="/mattresses" className="g-btn">
          Shop mattresses
        </Link>
      </div>
    );
  }

  const idx = STEPS.findIndex((s) => s.id === step);

  return (
    <form className="g-checkout" onSubmit={placeOrder} noValidate>
      <div>
        {onlinePay && <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="afterInteractive" onReady={() => setCheckoutReady(true)} onError={() => setError("Could not load secure payment checkout. Refresh the page.")} />}
        <h1 className="g-h2" style={{ marginBottom: 18 }}>
          Checkout
        </h1>
        {continuityLive && <p role="status" className="g-note">Pay on delivery request. Prices and delivery dates are estimates until our team confirms them. No payment is taken now.</p>}
        {continuityPreview && !continuityLive && <p role="status" className="g-note">TEST ONLY. Use name GADDA HA TEST, phone 9999999999, address TEST ADDRESS ONLY, city Guwahati, PIN 781001. Leave email, state, landmark, notes and newsletter blank. No real order or payment. Prices are estimates.</p>}
        <ol className="g-checkout-steps">
          {STEPS.map((s, i) => (
            <li key={s.id} aria-current={s.id === step ? "step" : undefined} data-done={i < idx}>
              {i < idx ? (
                <button type="button" className="g-link" style={{ color: "inherit" }} onClick={() => go(s.id)}>
                  {s.label}
                </button>
              ) : (
                s.label
              )}
            </li>
          ))}
        </ol>

        {step === "contact" ? (
          <fieldset className="g-fieldset">
            <legend>Who&apos;s it for?</legend>
            <label className="g-field">
              <span>Full name</span>
              <input value={form.name} onChange={set("name")} required maxLength={80} autoComplete="name" />
            </label>
            <div className="g-row-2">
              <label className="g-field">
                <span>Mobile number</span>
                <input
                  value={form.phone}
                  onChange={set("phone")}
                  required
                  type="tel"
                  inputMode="tel"
                  maxLength={14}
                  autoComplete="tel-national"
                  placeholder="10 digits"
                />
                <small>We call this number to confirm delivery.</small>
              </label>
              <label className="g-field">
                <span>Email (optional)</span>
                <input value={form.email} onChange={set("email")} type="email" maxLength={120} autoComplete="email" />
                <small>For the order receipt.</small>
              </label>
            </div>
            {emailOtpAvailable && <label className="g-check">
              <input type="checkbox" checked={createAccount} onChange={(e) => setCreateAccount(e.target.checked)} />
              <span>Save my details with a GADDA account (verify by email, no password). Optional; guest checkout is available.</span>
            </label>}
            {emailOtpAvailable && createAccount ? <EmailCodeAccess email={form.email} name={form.name} onVerified={(customer) => {
              setVerifiedEmail(customer.email);
              setForm((f) => ({ ...f, email: customer.email, name: f.name || customer.name }));
            }} /> : null}
            {!continuityPreview && <label className="g-check">
              <input type="checkbox" checked={newsletterOptIn} onChange={(e) => setNewsletterOptIn(e.target.checked)} />
              <span>Email me GADDA buying tips, launches and offers. I'll confirm my subscription by email, and can unsubscribe anytime. Not required for checkout.</span>
            </label>}
            {newsletterOptIn && !form.email ? <small>Please enter an email to receive the newsletter confirmation.</small> : null}
            <div className="g-hp" aria-hidden="true">
              <input tabIndex={-1} autoComplete="off" value={form.website} onChange={set("website")} />
            </div>
            <button type="button" className="g-btn g-btn--block" onClick={() => nextFrom("contact")}>
              Continue to delivery
            </button>
          </fieldset>
        ) : null}

        {step === "address" ? (
          <fieldset className="g-fieldset">
            <legend>Where should it go?</legend>
            <div className="g-row-2">
              <label className="g-field">
                <span>PIN code</span>
                <input
                  value={form.pincode}
                  onChange={(e) => {
                    const v = e.target.value.replace(/\D/g, "").slice(0, 6);
                    setForm((f) => ({ ...f, pincode: v, ...(v.length === 6 && v !== f.pincode ? { city: "", state: "" } : {}) }));
                    if (v.length === 6) void check(v);
                  }}
                  required
                  inputMode="numeric"
                  maxLength={6}
                  autoComplete="postal-code"
                />
                {info && info.pin === form.pincode ? (
                  info.ok ? (
                    <small style={{ color: "var(--g-ok)", fontWeight: 600 }}>
                      We deliver here{info.minDays != null ? ` in about ${info.minDays}–${info.maxDays} days` : ""}.
                    </small>
                  ) : (
                    <small style={{ color: "var(--g-err)", fontWeight: 600 }}>
                      {info.reason === "invalid" ? "Check the PIN code." : "Delivery is available only to eligible PIN codes in Assam and Meghalaya. If your address is in either state, contact us for a manual check."}
                    </small>
                  )
                ) : null}
              </label>
              <label className="g-field">
                <span>City / town</span>
                <input value={form.city} onChange={set("city")} required maxLength={60} autoComplete="address-level2" />
              </label>
            </div>
            <label className="g-field">
              <span>House, street, area</span>
              <textarea value={form.address} onChange={set("address")} required maxLength={240} autoComplete="street-address" />
            </label>
            <div className="g-row-2">
              <label className="g-field">
                <span>Landmark (optional)</span>
                <input value={form.landmark} onChange={set("landmark")} maxLength={80} />
              </label>
              <label className="g-field">
                <span>State</span>
                <input value={form.state} onChange={set("state")} maxLength={40} autoComplete="address-level1" />
              </label>
            </div>
            <label className="g-field">
              <span>Anything the delivery team should know? (optional)</span>
              <input value={form.notes} onChange={set("notes")} maxLength={300} placeholder="Floor, lift, narrow stairs, best time to call" />
            </label>
            <button type="button" className="g-btn g-btn--block" onClick={() => nextFrom("address")}>
              Continue to payment
            </button>
          </fieldset>
        ) : null}

        {step === "payment" ? (
          <fieldset className="g-fieldset">
            <legend>How would you like to pay?</legend>
            <div className="g-choices" role="radiogroup" aria-label="Payment method" style={{ gridTemplateColumns: "1fr 1fr" }}>
              <button
                type="button"
                role="radio"
                aria-checked={payment === "pay_on_delivery"}
                className="g-choice"
                onClick={() => setPayment("pay_on_delivery")}
              >
                <b>Pay on delivery</b>
                <small>Cash or UPI when the mattress arrives</small>
              </button>
              {onlinePay ? (
                <button
                  type="button"
                  role="radio"
                  aria-checked={payment === "online"}
                  className="g-choice"
                  onClick={() => setPayment("online")}
                >
                  <b>Pay online now</b>
                  <small>UPI, card or net banking in Razorpay&apos;s secure popup</small>
                </button>
              ) : null}
            </div>
            <p className="g-note" style={{ textAlign: "left", margin: 0 }}>
              {payment === "online"
                ? "A secure Razorpay payment window opens here. We never see your card number or UPI PIN."
                : "No payment is taken on this page. We'll never ask for your card number, OTP or UPI PIN on a call."}
            </p>
            {testMode && payment === "online" ? (
              <p className="g-note" style={{ textAlign: "left", margin: 0, color: "var(--g-err)" }}>
                Test mode: Razorpay test keys are set, so no real money moves.
              </p>
            ) : null}

            <label className="g-check">
              <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} required />
              <span>
                I agree to the{" "}
                <Link href="/policies/terms" className="g-link" target="_blank">
                  Terms of Sale
                </Link>{" "}
                and have read the{" "}
                <Link href="/policies/privacy" className="g-link" target="_blank">
                  Privacy Notice
                </Link>
                . My details are used only to deliver this order.
              </span>
            </label>

            <TurnstileWidget key={turnstileRun} action="order" onToken={setTurnstileToken} />
            <button type="submit" className="g-btn g-btn--orange g-btn--block" disabled={sending || leaving || (payment === "online" && !checkoutReady)} data-busy={sending || leaving || undefined}>
              {leaving
                ? "Opening Razorpay…"
                : sending
                  ? (continuityPreview ? "Submitting…" : "Placing your order…")
                  : continuityPreview
                    ? (continuityLive ? "Submit order request" : "Save test order request")
                  : payment === "online"
                    ? `Place order and pay ${money(shown)}`
                    : `Place order, ${money(shown)}`}
            </button>
          </fieldset>
        ) : null}

        {error ? (
          <p className="g-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>

      <aside className="g-summary" aria-labelledby="summary-title">
        <h2 id="summary-title">Order summary</h2>
        {items.map((i) => (
          <div key={i.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "8px 0", borderBottom: "1px solid var(--g-line)" }}>
            <div>
              <b>
                {i.name} × {i.quantity}
              </b>
              <div style={{ fontSize: ".86rem", color: "var(--g-ink-2)" }}>
                {i.size}, {i.height}
                {i.variant ? `, ${i.variant}` : ""}
              </div>
            </div>
            <span>{money(i.price * i.quantity)}</span>
          </div>
        ))}
        <div className="g-totals" style={{ marginTop: 14 }}>
          <div>
            <span>Delivery</span>
            <span className="g-ok">Included</span>
          </div>
          <div className="g-totals-grand">
            <span>
              {continuityPreview ? "Estimated total" : "Total"} <small>(incl. GST)</small>
            </span>
            <span>{money(shown)}</span>
          </div>
        </div>
        {stale ? (
          <p className="g-note" style={{ textAlign: "left" }}>
            {dropped ? "An item in your cart is no longer available and was left out. " : ""}The total shows today&apos;s price.
          </p>
        ) : null}
        <p className="g-note" style={{ textAlign: "left" }}>
          {trialNights} nights to decide, from the day it&apos;s delivered.{" "}
          <Link href="/policies/trial" className="g-link">
            Trial terms
          </Link>
        </p>
      </aside>
    </form>
  );
}
