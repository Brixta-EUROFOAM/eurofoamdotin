import { NextResponse } from "next/server";
import { currentAdminUsername } from "@/lib/admin-auth";
import { hasDb } from "@/lib/db";
import { notifyOrderEmail, saveShipment, shipmentInput, shipmentsForOrders } from "@/lib/order-delivery";
import { getOrder } from "@/lib/orders";
import { CANCELLED } from "@/lib/ops";
import { forbidden, rateLimit, readJson, sameOrigin, tooMany } from "@/lib/security";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return forbidden();
  const admin = await currentAdminUsername();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!rateLimit(`shipment:${admin}`, 40, 60_000)) return tooMany();
  if (!hasDb()) return NextResponse.json({ error: "Connect PostgreSQL to edit shipments." }, { status: 503 });
  const body = await readJson(request, 4096);
  const input = body && shipmentInput(body);
  if (!input || typeof body?.id !== "string") return NextResponse.json({ error: "Check the tracking number, HTTPS link and delivery date." }, { status: 422 });
  const order = await getOrder(body.id.slice(0, 32));
  if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  if (order.status === CANCELLED) return NextResponse.json({ error: "This order is cancelled." }, { status: 409 });
  let shipment;
  try { shipment = await saveShipment(order.id, input); }
  catch (error) {
    if ((error as { code?: string }).code === "23505") {
      return NextResponse.json({ error: "That Shiprocket tracking number belongs to another order." }, { status: 409 });
    }
    throw error;
  }
  if (shipment) await notifyOrderEmail(order, "Delivery details updated", `shipment:${shipment.updatedAt}`, shipment);
  return NextResponse.json({ shipment: shipment || (await shipmentsForOrders([order.id])).get(order.id) });
}
