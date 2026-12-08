"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { useConsent } from "@/components/store/ConsentProvider";
import TurnstileWidget from "@/components/store/TurnstileWidget";
import { getAcquisition } from "@/lib/acquisition-client";
import { trackEvent } from "@/lib/telemetry-client";
import { trackGa4Interaction } from "@/lib/ga4-client";

const subscribeToHydration = () => () => {};

export default function CallbackForm({ mattressCheck = false, googleEnabled = false }: { mattressCheck?: boolean; googleEnabled?: boolean }) {
  const { analytics, marketing } = useConsent();
  const ready = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileRun, setTurnstileRun] = useState(0);
  const [signedIn, setSignedIn] = useState(false);
  const name = useRef<HTMLInputElement>(null);
  const phone = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/customer/me", { cache: "no-store", signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        const customer = data?.customer;
        if (!customer || controller.signal.aborted) return;
        setSignedIn(true);
        if (name.current && !name.current.value) name.current.value = customer.name || "";
        if (phone.current && !phone.current.value) phone.current.value = customer.mobile || "";
      }).catch(() => {});
    return () => controller.abort();
  }, []);


  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setState("busy");
    setError("");
    try {
      const res = await fetch("/api/callback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...Object.fromEntries(f.entries()), turnstileToken, acquisition: getAcquisition(marketing) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok !== true) throw new Error(data.error || "Couldn't send that. Try again.");
      setState("done");
    } catch (err) {
      setError((err as Error).message);
      setTurnstileToken("");
      setTurnstileRun(x => x + 1);
      setState("idle");
      return;
    }
    trackEvent("callback_submit", { label: mattressCheck ? "listing-check" : "contact" });
    if (analytics && mattressCheck) {
      try { trackGa4Interaction("mattress_check_submit", {}); } catch { /* Analytics must not affect the request. */ }
    }
  }

  if (state === "done") {
    return (
      <div className="g-done" role="status">
        <strong style={{ fontSize: "1.6rem" }}>We&apos;ll call you</strong>
        <p style={{ margin: 0 }}>Expect a call from us during working hours. It&apos;ll be a person, not a robot.</p>
      </div>
    );
  }

  return (
    <form method="post" className="g-card-flat" style={{ display: "grid", gap: 14 }} onSubmit={submit}>
      <h2 className="g-h3">{mattressCheck ? "Send a link and request a call" : "Request a call back"}</h2>
      {googleEnabled && !signedIn && <p><a className="g-link" href={`/api/customer/google?from=${mattressCheck ? "checker" : "contact"}`}>Continue with Google</a> to reuse your account details.</p>}
      <div className="g-row-2">
        <label className="g-field">
          <span>Name</span>
          <input ref={name} name="name" required minLength={2} maxLength={80} autoComplete="name" />
        </label>
        <label className="g-field">
          <span>Mobile number</span>
          <input ref={phone} name="phone" type="tel" inputMode="tel" required maxLength={14} autoComplete="tel-national" />
        </label>
      </div>
      <label className="g-field">
        <span>Best time to call</span>
        <select name="when" defaultValue="Any time">
          <option>Any time</option>
          <option>Morning (10–1)</option>
          <option>Afternoon (1–4)</option>
          <option>Evening (4–7)</option>
        </select>
      </label>
      <label className="g-field">
        <span>{mattressCheck ? "Mattress listing, size and delivery PIN code" : "What would you like to talk about? (optional)"}</span>
        <textarea
          name="message"
          maxLength={600}
          required={mattressCheck}
          placeholder={mattressCheck ? "Paste the link or tell us you have a screenshot." : undefined}
        />
      </label>
      <input name="website" className="g-hp" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      <small style={{ color: "var(--g-ink-3)" }}>We use your number only to call you back about this request.</small>
      {error ? (
        <p className="g-error" role="alert">
          {error}
        </p>
      ) : null}
      <TurnstileWidget key={turnstileRun} action="lead" onToken={setTurnstileToken} />
      <noscript>Enable JavaScript to request a callback.</noscript>
      <button type="submit" className="g-btn" disabled={!ready || state === "busy"}>
        {state === "busy" ? "Sending…" : "Call me back"}
      </button>
    </form>
  );
}
