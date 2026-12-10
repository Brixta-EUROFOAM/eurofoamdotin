import type { Shipment } from "@/lib/order-delivery";

export default function ShipmentDetails({ shipment }: { shipment?: Shipment | null }) {
  if (!shipment || ![shipment.carrier, shipment.awb, shipment.trackingUrl, shipment.expectedOn].some(Boolean)) return null;
  return <div style={{ marginBlock: 12 }}>
    {shipment.carrierStatus && <div>Courier status <strong>{shipment.carrierStatus}</strong></div>}
    {shipment.carrierLocation && <div>Last scan <strong>{shipment.carrierLocation}</strong></div>}
    {shipment.carrier && <div>Courier <strong>{shipment.carrier}</strong></div>}
    {shipment.awb && <div>Tracking number <strong>{shipment.awb}</strong></div>}
    {shipment.expectedOn && <div>Estimated delivery <strong>{new Date(shipment.expectedOn + "T00:00:00Z")
      .toLocaleDateString("en-IN", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" })}</strong></div>}
    {shipment.trackingUrl && <a className="g-link" href={shipment.trackingUrl} target="_blank" rel="noopener noreferrer">Track with the courier</a>}
  </div>;
}
