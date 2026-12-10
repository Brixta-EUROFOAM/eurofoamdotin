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

export function shipmentInput(input: Record<string, unknown>) {
  const field = (name: string) => typeof input[name] === "string" ? input[name].trim() : "";
  const carrier = field("carrier");
  const awb = field("awb");
  const expectedOn = field("expectedOn");
  const rawUrl = field("trackingUrl");
  if (carrier.length > 80 || awb.length > 64 || rawUrl.length > 500) return null;
  let trackingUrl = "";
  if (rawUrl) {
    try {
      const url = new URL(rawUrl);
      if (url.protocol !== "https:" || url.username || url.password) return null;
      trackingUrl = url.href;
    } catch { return null; }
  }
  if (expectedOn) {
    const date = new Date(expectedOn);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expectedOn) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== expectedOn) return null;
  }
  const provider = field("provider") === "shiprocket" ? "shiprocket" as const : undefined;
  if (provider && !/^[a-zA-Z0-9-]{4,64}$/.test(awb)) return null;
  if (provider && !trackingUrl) trackingUrl = `https://app.shiprocket.in/tracking/awb/${encodeURIComponent(awb)}`;
  return { carrier, awb, trackingUrl, expectedOn, provider };
}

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

export async function saveShipment(orderId: string, input: ShipmentInput) {
  const { rows } = await (await db()).query<ShipmentRow>(`
    insert into gadda.shipments (order_id, data, updated_at) values ($1,$2,now())
    on conflict (order_id) do update set data=excluded.data, updated_at=now(),
      carrier_status=case when (gadda.shipments.data->>'awb', gadda.shipments.data->>'provider') = (excluded.data->>'awb', excluded.data->>'provider') then gadda.shipments.carrier_status end,
      carrier_location=case when (gadda.shipments.data->>'awb', gadda.shipments.data->>'provider') = (excluded.data->>'awb', excluded.data->>'provider') then gadda.shipments.carrier_location end,
      carrier_event_at=case when (gadda.shipments.data->>'awb', gadda.shipments.data->>'provider') = (excluded.data->>'awb', excluded.data->>'provider') then gadda.shipments.carrier_event_at end,
      carrier_eta=case when (gadda.shipments.data->>'awb', gadda.shipments.data->>'provider') = (excluded.data->>'awb', excluded.data->>'provider') then gadda.shipments.carrier_eta end
    where gadda.shipments.data is distinct from excluded.data
    returning ${shipmentFields}
  `, [orderId, JSON.stringify(input)]);
  return rows[0] ? fromRow(rows[0]) : null;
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

const carrierStates: Record<string, string> = {
  "PICKED UP": "Picked up", SHIPPED: "Shipped", "IN TRANSIT": "In transit", "OUT FOR DELIVERY": "Out for delivery",
  DELIVERED: "Delivered", UNDELIVERED: "Delivery attempt unsuccessful", "RTO INITIATED": "Returning to sender",
  "RTO DELIVERED": "Returned to sender",
};

export async function recordShiprocketUpdate(body: Record<string, unknown>) {
  const clip = (value: unknown) => typeof value === "string" ? value.trim() : "";
  const awb = clip(body.awb);
  const status = carrierStates[clip(body.current_status || body.shipment_status).toUpperCase()];
  const stamp = /^(\d{2}) (\d{2}) (\d{4}) (\d{2}:\d{2}:\d{2})$/.exec(clip(body.current_timestamp));
  if (!status || !/^[a-zA-Z0-9-]{4,64}$/.test(awb) || !stamp) return null;
  const at = new Date(`${stamp[3]}-${stamp[2]}-${stamp[1]}T${stamp[4]}+05:30`);
  if (!Number.isFinite(at.getTime())) return null;
  const scans = Array.isArray(body.scans) ? body.scans : [];
  const location = clip(scans.at(-1)?.location).slice(0, 100);
  const safeLocation = /^[\p{L}\p{N}_,(). -]{1,100}$/u.test(location) ? location.replace(/_/g, " ") : "";
  const expectedOn = shipmentInput({ expectedOn: clip(body.etd).slice(0, 10) })?.expectedOn || "";
  const { rows } = await (await db()).query<ShipmentRow & { changed: boolean }>(`
    with matched as (
      select s.order_id, s.carrier_status, s.carrier_eta
      from gadda.shipments s join gadda.orders o on o.id=s.order_id
      where s.data->>'awb'=$1 and s.data->>'provider'='shiprocket' and o.status<>'cancelled'
        and (s.carrier_event_at is null or s.carrier_event_at < $2)
      for update of s
    )
    update gadda.shipments s set carrier_status=$3, carrier_event_at=$2,
      carrier_location=coalesce(nullif($4,''),s.carrier_location),
      carrier_eta=coalesce(nullif($5,''),s.carrier_eta), updated_at=now()
    from matched where s.order_id=matched.order_id
    returning s.order_id, s.data, s.updated_at, s.carrier_status, s.carrier_location, s.carrier_eta,
      (matched.carrier_status is distinct from s.carrier_status or matched.carrier_eta is distinct from s.carrier_eta) as changed
  `, [awb, at.toISOString(), status, safeLocation, expectedOn]);
  const result = rows[0];
  return result ? { orderId: result.order_id, shipment: fromRow(result), changed: result.changed, at: at.toISOString() } : null;
}
