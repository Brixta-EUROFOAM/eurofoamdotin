"use client";

import { useState, type FormEvent } from "react";
import type { Shipment } from "@/lib/order-delivery";

export default function ShipmentForm({ id, shipment }: { id: string; shipment?: Shipment }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/orders/shipment", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...Object.fromEntries(new FormData(event.currentTarget)) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setMessage("Delivery details saved.");
    } catch (error) {
      setMessage(error instanceof Error && error.message ? error.message : "Couldn’t save delivery details.");
    } finally {
      setBusy(false);
    }
  }
  return <details className="staff-shipment">
    <summary className="btn btn-sm btn-outline-primary">{shipment?.awb ? "Edit shipment" : "Add shipment"}</summary>
    <form className="staff-shipment-form" onSubmit={save}>
      <label className="form-label">Tracking source<select className="form-select" name="provider" defaultValue={shipment?.provider || ""}>
        <option value="">Staff updates</option><option value="shiprocket">Shiprocket</option>
      </select></label>
      {shipment?.carrierStatus && <p className="mb-0">Courier status: {shipment.carrierStatus}</p>}
      <label className="form-label">Courier<input className="form-control" name="carrier" maxLength={80} defaultValue={shipment?.carrier} /></label>
      <label className="form-label">Tracking number (AWB)<input className="form-control" name="awb" maxLength={64} defaultValue={shipment?.awb} /></label>
      <label className="form-label">Courier tracking link<input className="form-control" name="trackingUrl" type="url" maxLength={500} defaultValue={shipment?.trackingUrl} placeholder="https://…" /></label>
      <label className="form-label">Estimated delivery date<input className="form-control" name="expectedOn" type="date" defaultValue={shipment?.expectedOn} /></label>
      <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save delivery details"}</button>
      {message && <p className="mt-2 mb-0" role="status">{message}</p>}
    </form>
  </details>;
}
