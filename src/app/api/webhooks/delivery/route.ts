import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { hasDb } from "@/lib/db";
import { notifyOrderEmail, recordShiprocketUpdate } from "@/lib/order-delivery";
import { getOrder } from "@/lib/orders";
import { readJson } from "@/lib/security";

export async function POST(request: Request) {
  const token = process.env.SHIPROCKET_WEBHOOK_TOKEN?.trim() || "";
  const supplied = request.headers.get("x-api-key") || "";
  if (token.length < 24 || !hasDb()) return new NextResponse(null, { status: 404 });
  const secret = Buffer.from(token);
  const incoming = Buffer.from(supplied);
  if (secret.length !== incoming.length || !timingSafeEqual(secret, incoming)) {
    return new NextResponse(null, { status: 401 });
  }
  const body = await readJson(request, 65_536);
  if (!body) return new NextResponse(null, { status: 400 });
  const update = await recordShiprocketUpdate(body);
  if (update?.changed && update.shipment.carrierStatus) {
    const order = await getOrder(update.orderId);
    if (order && order.status !== "cancelled") {
      await notifyOrderEmail(order, update.shipment.carrierStatus, `carrier:${update.at}`, update.shipment);
    }
  }
  return NextResponse.json({ ok: true });
}
