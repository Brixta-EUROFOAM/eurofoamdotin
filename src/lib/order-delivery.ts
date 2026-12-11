import { createHash } from "node:crypto";
import { db, hasDb } from "@/lib/db";
import { siteUrl } from "@/lib/public-url";
import { resendConfig, sendResendMail, validEmail } from "@/lib/resend-mail";
import type { Order } from "@/lib/orders";

export type Shipment = {
  provider?: "shiprocket";
  carrierStatus?: string;
  carrierLocation?: string;
  carrier: string;
  awb: string;
  trackingUrl: string;
  expectedOn: string;
  updatedAt: string;
};

type ShipmentInput = Omit<Shipment, "updatedAt" | "carrierStatus" | "carrierLocation">;
type ShipmentRow = { order_id: string; data: ShipmentInput; updated_at: Date;
  carrier_status: string | null; carrier_location: string | null; carrier_eta: string | null };
const shipmentFields = "order_id, data, updated_at, carrier_status, carrier_location, carrier_eta";

function fromRow(row: ShipmentRow): Shipment {
  return { ...row.data, updatedAt: new Date(row.updated_at).toISOString(),
    ...(row.carrier_status ? { carrierStatus: row.carrier_status } : {}),
    ...(row.carrier_location ? { carrierLocation: row.carrier_location } : {}),
    expectedOn: row.carrier_status === "Delivered" ? "" : row.carrier_eta || row.data.expectedOn };
}

export async function shipmentsForOrders(ids: string[]) {
  const shipments = new Map<string, Shipment>();
  if (!ids.length || !hasDb()) return shipments;
  const { rows } = await (await db()).query<ShipmentRow>(
    `select ${shipmentFields} from gadda.shipments where order_id=any($1::text[])`, [ids]);
  for (const row of rows) shipments.set(row.order_id, fromRow(row));
  return shipments;
}

export async function notifyOrderEmail(order: Order, status: string, revision: string, shipment?: Shipment | null) {
  const to = order.customer.email || "";
  if (!validEmail(to) || !resendConfig()) return;
  const key = `order-mail:${createHash("sha256").update(`${order.id}:${revision}`).digest("hex")}`;
  try {
    const pool = hasDb() ? await db() : null;
    if (pool) {
      const claim = await pool.query("insert into gadda.meta (key,value) values ($1,$2) on conflict do nothing",
        [key, JSON.stringify({ state: "sending", order: order.id })]);
      if (!claim.rowCount) return;
    }
    const date = shipment?.expectedOn ? new Date(shipment.expectedOn + "T00:00:00Z").toLocaleDateString("en-IN", {
      timeZone: "UTC", day: "numeric", month: "long", year: "numeric",
    }) : "";
    const text = [
      `Order ${order.id} · ${status}`,
      shipment?.carrier && `Courier: ${shipment.carrier}`,
      shipment?.awb && `Tracking number: ${shipment.awb}`,
      date && `Estimated delivery: ${date}`,
      shipment?.trackingUrl,
      `Track your order: ${siteUrl(`/track-order?id=${encodeURIComponent(order.id)}`)}`,
    ].filter(Boolean).join("\n");
    const result = await sendResendMail({ to, subject: `GADDA order ${order.id} · ${status}`, text, key, application: "Orders" });
    await pool?.query("update gadda.meta set value=$2, at=now() where key=$1",
      [key, JSON.stringify({ state: result.state, order: order.id, detail: result.detail })]);
  } catch (error) {
    console.error("[gadda order email] Could not record delivery status", (error as Error).name);
  }
}
