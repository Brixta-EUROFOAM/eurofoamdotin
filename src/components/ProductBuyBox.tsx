"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useCart } from "@/components/CartProvider";
import { useLocation, PinMessage } from "@/components/store/LocationProvider";
import WishlistButton from "@/components/WishlistButton";
import { IconMoon, IconRupee, IconShield, IconTruck } from "@/components/store/Icons";
import { money, type Mattress } from "@/lib/catalog";
import { groupsOf, parseCustom, type SizeRow, type Sizing } from "@/lib/sizes";
import SizePicker from "@/components/store/SizePicker";
import { OPTIONS_EVENT, type OptionsDetail } from "@/lib/option-photos";
import { configuredMattressPrice, mattressPrice } from "@/lib/mattress-pricing";
import ProPurchaseAssist, { proWhatsApp } from "@/components/store/ProPurchaseAssist";
import "@/app/gadda-conversion.css";

type Props = {
  mattress: Mattress;
  trialNights: number;
  warranty: string;
  sizing: Sizing;
  initialSize: string;
  initialHeight: string;
  initialConfirmed: boolean;
  initiallyOpenPicker: boolean;
  /* Razorpay keys are set: checkout offers "Pay online" too */
  onlinePay?: boolean;
};

export default function ProductBuyBox({
  mattress, trialNights, warranty, sizing, initialSize, initialHeight, initialConfirmed, initiallyOpenPicker, onlinePay = false,
}: Props) {
  const router = useRouter();
  const { addItem, hydrated } = useCart();
  // GADDA_CONVERSION_V1: the existing ad URL is the purchase-first flow.
  const campaign = mattress.slug === "gadda-pro" && initiallyOpenPicker;
  const navigating = useRef(false);
  const [going, setGoing] = useState(false);
  const { info, eta, pin, check, loading, askOnce } = useLocation();
  const [size, setSize] = useState(initialSize);
  const [customAdd, setCustomAdd] = useState(0);
  const [confirmed, setConfirmed] = useState(initialConfirmed);
  const [picker, setPicker] = useState<{ open: boolean; group?: string; then?: "add" | "buy" }>({ open: initiallyOpenPicker });
  const groups = useMemo(() => groupsOf(mattress.sizes as SizeRow[]), [mattress.sizes]);
  const [height, setHeight] = useState(initialHeight);
  const [picked, setPicked] = useState<Record<string, string>>(() =>
    Object.fromEntries((mattress.options || []).map((o) => [o.id, o.choices[0]?.label]))
  );
  const [qty, setQty] = useState(1);
  const [pinInput, setPinInput] = useState(pin);
  const [showSticky, setShowSticky] = useState(false);
  const ctaRef = useRef<HTMLDivElement>(null);

  useEffect(() => setPinInput(pin), [pin]);
  useEffect(() => { if (!campaign) askOnce(); }, [askOnce, campaign]);
  useEffect(() => {
    if (!campaign) return;
    const timer = window.setTimeout(() => router.prefetch("/checkout"), 1500);
    return () => window.clearTimeout(timer);
  }, [campaign, router]);
  useEffect(() => {
    const restore = () => { navigating.current = false; setGoing(false); };
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);
  // let the gallery show the photo of the picked upgrade (e.g. the latex layers)
  useEffect(() => {
    const detail: OptionsDetail = { slug: mattress.slug, picked };
    window.dispatchEvent(new CustomEvent(OPTIONS_EVENT, { detail }));
  }, [mattress.slug, picked]);
  // Sticky buy bar once the main button scrolls away.
  useEffect(() => {
    const el = ctaRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => setShowSticky(!entry.isIntersecting && entry.boundingClientRect.top < 0));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const sizeGroup = (mattress.sizes as SizeRow[]).find((s) => s.label === size)?.group || (parseCustom(size || "") ? "Custom" : "");
  const optionRows = (mattress.options || []).map((o) => o.choices.find((c) => c.label === picked[o.id]) || o.choices[0]);
  const variant = optionRows.map((c) => c?.label).filter(Boolean).join(" · ");
  const unit = configuredMattressPrice(mattress, size, height, optionRows, sizing.customFee, customAdd);

  const item = useMemo(
    () => ({
      id: `${mattress.slug}-${size}-${height}${variant ? `-${variant}` : ""}`,
      slug: mattress.slug,
      name: mattress.name,
      image: mattress.image,
      size: size || "",
      height: height || "",
      variant: variant || undefined,
      price: unit,
      quantity: qty,
    }),
    [mattress, size, height, variant, unit, qty]
  );

  function add() {
    if (!hydrated || navigating.current) return;
    if (!confirmed) return setPicker({ open: true, then: "add" });
    addItem(item);
  }

  function goCheckout(next: typeof item) {
    if (!hydrated || navigating.current) return;
    navigating.current = true;
    setGoing(true);
    addItem(next, { open: false });
    router.push("/checkout");
  }

  function buyNow() {
    if (!hydrated || navigating.current) return;
    if (!confirmed) return setPicker({ open: true, then: "buy" });
    goCheckout(item);
  }

  async function submitPin(e: FormEvent) {
    e.preventDefault();
    await check(pinInput);
  }

  return (
    <div className={campaign ? "g-buy gd-pro-campaign" : "g-buy"}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start", gap: 12 }}>
        <div>
          <span className="g-chip g-chip--orange">{mattress.kicker}</span>
          <h1>{mattress.name}</h1>
        </div>
        <WishlistButton
          mattress={{ slug: mattress.slug, name: mattress.name, image: mattress.image, kicker: mattress.kicker, basePrice: mattress.basePrice }}
        />
      </div>
      {campaign && <p className="gd-pro-hook">You put in the work. Give rest its due.</p>}
      <p className="g-buy-sub">{mattress.shortDescription}</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        <span className="g-chip">{mattress.firmness} feel</span>
        <span className="g-chip">{mattress.layers.length} layers</span>
        {mattress.reviews > 0 && mattress.rating > 0 ? (
          <a href="#reviews" className="g-chip" style={{ textDecoration: "none" }}>
            ★ {mattress.rating.toFixed(1)} from {mattress.reviews} reviews
          </a>
        ) : null}
      </div>

      <div className="g-buy-price" aria-live="polite">
        <b>{money(unit)}</b>
        {mattress.compareAt > mattress.basePrice ? <s style={{ color: "var(--g-ink-3)" }}>{money(mattress.compareAt + (unit - mattress.basePrice))}</s> : null}
        <small>Inclusive of all taxes. Delivery included.</small>
      </div>

      <section className="g-buy-block" aria-labelledby="size-h">
        <div>
          <h2 id="size-h">Choose size</h2>
          <Link href="/size-guide" className="g-link" style={{ fontSize: ".88rem" }} target="_blank">
            Size guide
          </Link>
        </div>
        <button type="button" className="g-size-current" onClick={() => setPicker({ open: true })} aria-haspopup="dialog">
          <span>
            <small>{confirmed ? "Your size" : "Selected"}</small>
            <b>{(size || "").replace(/ in$/, '"')}</b>
            <span>
              {height} thick{confirmed ? " · confirmed ✓" : ""}
            </span>
          </span>
          <span className="g-size-change">Change ›</span>
        </button>
        <div className="g-size-groups" aria-label="Size groups">
          {groups.map((g) => (
            <button
              key={g.id}
              type="button"
              aria-pressed={sizeGroup === g.id}
              onClick={() => setPicker({ open: true, group: g.id })}
            >
              {g.id}
            </button>
          ))}
          {sizing.customEnabled ? (
            <button type="button" aria-pressed={sizeGroup === "Custom"} onClick={() => setPicker({ open: true, group: "Custom" })}>
              Custom
            </button>
          ) : null}
        </div>
        <p className="g-size-tip">
          📏 Measure the <b>inside of your bed frame</b>, not your old mattress.{" "}
          <button type="button" className="g-link" onClick={() => setPicker({ open: true })}>
            How to measure
          </button>
        </p>
      </section>

      {(mattress.options || []).map((option) => (
        <section className="g-buy-block" key={option.id} aria-labelledby={`opt-${option.id}`}>
          <div>
            <h2 id={`opt-${option.id}`}>
              {option.label} <span>{picked[option.id]}</span>
            </h2>
          </div>
          <div className="g-choices" role="radiogroup" aria-labelledby={`opt-${option.id}`} style={{ gridTemplateColumns: "1fr 1fr" }}>
            {option.choices.map((c) => (
              <button
                key={c.label}
                type="button"
                role="radio"
                aria-checked={picked[option.id] === c.label}
                className="g-choice"
                onClick={() => setPicked((p) => ({ ...p, [option.id]: c.label }))}
              >
                <b>{c.label}</b>
                <small>{(() => {
                  const chosenPrice = mattressPrice(mattress, size || "", height || "", c.label, sizing.customFee);
                  const standardPrice = mattressPrice(mattress, size || "", height || "", "", sizing.customFee);
                  const upcharge = chosenPrice != null && standardPrice != null ? chosenPrice - standardPrice : c.priceAdd;
                  return upcharge > 0 ? `+ ${money(upcharge)}` : "Included";
                })()}</small>
                {c.note ? <small>{c.note}</small> : null}
              </button>
            ))}
          </div>
        </section>
      ))}

      <div className="g-eta">
        <div className="g-eta-row">
          <span>
            <IconTruck width={18} height={18} style={{ display: "inline", verticalAlign: "-3px", marginRight: 6, color: "var(--g-indigo)" }} />
            {info?.ok && eta ? (
              <>
                Arrives <strong>{eta}</strong> to {info.place?.city || info.pin}
              </>
            ) : (
              <>Check your delivery date</>
            )}
          </span>
        </div>
        <form onSubmit={submitPin}>
          <label htmlFor="pdp-pin" className="g-sr">
            PIN code
          </label>
          <input
            id="pdp-pin"
            className="g-input"
            inputMode="numeric"
            autoComplete="postal-code"
            placeholder="Enter PIN code"
            maxLength={6}
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value.replace(/\D/g, "").slice(0, 6))}
          />
          <button type="submit" className="g-btn g-btn--sm" style={{ minHeight: 42 }} disabled={loading || pinInput.length !== 6} data-busy={loading || undefined}>
            {loading ? "Checking…" : info?.ok && pinInput === info.pin ? "Checked" : "Check"}
          </button>
        </form>
        {info && !info.ok ? <PinMessage info={info} eta={eta} /> : null}
      </div>

      <div className="g-buy-cta" ref={ctaRef}>
        <div className="g-qty" role="group" aria-label="Quantity" style={{ height: 52 }}>
          <button type="button" aria-label="One less" onClick={() => setQty((q) => Math.max(1, q - 1))} style={{ width: 44, height: 48 }}>
            −
          </button>
          <output aria-live="polite">{qty}</output>
          <button type="button" aria-label="One more" onClick={() => setQty((q) => Math.min(10, q + 1))} style={{ width: 44, height: 48 }}>
            +
          </button>
        </div>
        <button type="button" className="g-btn g-btn--block" disabled={!hydrated || going} onClick={add}>
          Add to cart, {money(unit * qty)}
        </button>
        <button type="button" className="g-btn g-btn--orange g-btn--block gd-pro-buy-now" style={{ gridColumn: "1 / -1" }} disabled={!hydrated || going} onClick={buyNow}>
          {going ? "Opening checkout…" : "Buy now"}
        </button>
      </div>

      {going && <Link href="/checkout" className="g-link" style={{ display: "block", marginTop: 10 }}>Checkout taking a moment? Open it again →</Link>}
      {campaign && <ProPurchaseAssist active={!picker.open && !going} message={proWhatsApp({ size, height, variant, pin: info?.ok ? pin : "", total: money(unit * qty) })} />}
      <div className="g-buy-perks">
        <div>
          <IconMoon />
          <div>
            <b>{trialNights} nights to decide</b>
            <span>
              Not right? We collect it and refund you. <Link href="/policies/trial" className="g-link">Trial terms</Link>
            </span>
          </div>
        </div>
        <div>
          <IconTruck />
          <div>
            <b>Delivery included</b>
            <span>Comes flat, not rolled. We call before dispatch.</span>
          </div>
        </div>
        <div>
          <IconRupee />
          <div>
            <b>{onlinePay ? "Pay online or on delivery" : "Pay on delivery"}</b>
            <span>{onlinePay ? "UPI, card or net banking at checkout, or cash or UPI at your door." : "Cash or UPI at your door."}</span>
          </div>
        </div>
        <div>
          <IconShield />
          <div>
            <b>{warranty}</b>
            <span>
              Covers sagging and manufacturing defects. <Link href="/policies/warranty" className="g-link">Details</Link>
            </span>
          </div>
        </div>
      </div>

      <SizePicker
        mattress={mattress}
        sizing={sizing}
        open={picker.open}
        quickBuy={campaign && picker.then !== "add"}
        busy={!hydrated || going}
        assistancePin={info?.ok ? pin : ""}
        quantity={qty}
        startGroup={picker.group}
        initial={{ size: size || "", height: height || "" }}
        optionsAdd={optionRows.reduce((sum, c) => sum + (c?.priceAdd || 0), 0)}
        variant={variant}
        onClose={() => setPicker({ open: false })}
        onConfirm={(c, action) => {
          setSize(c.size);
          setHeight(c.height);
          setCustomAdd(parseCustom(c.size) ? c.sizeAdd : 0);
          setConfirmed(true);
          const then = action === "buy" ? "buy" : picker.then;
          setPicker({ open: false });
          const next = { ...item, id: `${mattress.slug}-${c.size}-${c.height}${variant ? `-${variant}` : ""}`, size: c.size, height: c.height,
            price: mattressPrice(mattress, c.size, c.height, variant, sizing.customFee) ??
              (mattress.basePrice + c.sizeAdd + (mattress.heights.find((h) => h.label === c.height)?.priceAdd || 0) + optionRows.reduce((sum, o) => sum + (o?.priceAdd || 0), 0)) };
          if (then === "add") addItem(next);
          if (then === "buy") goCheckout(next);
        }}
      />

      <div className="g-sticky-buy" data-show={showSticky} aria-hidden={!showSticky}>
        <div className="g-wrap">
          <div className="g-sticky-buy-info">
            <b>{money(unit * qty)}</b>
            <span>
              {mattress.name}, {size}, {height}
            </span>
          </div>
          <button type="button" className="g-btn g-btn--orange" onClick={campaign ? buyNow : add} disabled={!hydrated || going} tabIndex={showSticky ? 0 : -1}>
            {going ? "Opening…" : campaign ? "Buy now" : "Add to cart"}
          </button>
        </div>
      </div>
    </div>
  );
}
