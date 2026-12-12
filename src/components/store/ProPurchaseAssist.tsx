"use client";

import { useEffect, useState } from "react";
import { trackEvent } from "@/lib/telemetry-client";

export function proWhatsApp(selection: { size?: string; height?: string; variant?: string; pin?: string; total?: string }) {
  const lines = ["Hi GADDA! I would like help choosing GADDA Pro.",
    selection.size && `Size: ${selection.size}`,
    selection.height && `Thickness: ${selection.height}`,
    selection.variant && `Construction: ${selection.variant}`,
    selection.total && `Displayed price: ${selection.total}`,
    selection.pin && `Delivery PIN: ${selection.pin}`,
    "Please help me confirm the right option and delivery."];
  return `https://wa.me/919957486346?text=${encodeURIComponent(lines.filter(Boolean).join("\n"))}`;
}

export function trackProWhatsApp() { trackEvent("campaign_click", { label: "whatsapp_assist", productSlug: "gadda-pro" }); }

export default function ProPurchaseAssist({ active, message }: { active: boolean; message: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!active) { setShow(false); return; }
    try { if (sessionStorage.getItem("gd-pro-assist-v1")) return; } catch { return; }
    const timer = window.setTimeout(() => {
      try { sessionStorage.setItem("gd-pro-assist-v1", "1"); } catch { return; }
      setShow(true);
    }, 18000);
    return () => window.clearTimeout(timer);
  }, [active]);
  const clicked = () => { setShow(false); trackProWhatsApp(); };
  return <>
    <a className="gd-pro-help-link" href={message} target="_blank" rel="noopener noreferrer" onClick={clicked}>Need help? Chat with GADDA on WhatsApp ↗</a>
    {active && show && <aside className="gd-pro-assist" aria-label="Optional mattress assistance">
      <button type="button" className="gd-pro-assist-close" aria-label="Dismiss help" onClick={() => setShow(false)}>×</button>
      <small>GADDA ASSIST</small>
      <strong>Not sure which size to choose?</strong>
      <p>Ask us about comfort, sizing, final price or delivery.</p>
      <a href={message} target="_blank" rel="noopener noreferrer" onClick={clicked}>Chat on WhatsApp ↗</a>
    </aside>}
  </>;
}
