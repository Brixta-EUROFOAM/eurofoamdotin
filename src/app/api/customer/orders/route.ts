import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { CUSTOMER_COOKIE, customerFromSession } from "@/lib/customerAuth";
import { ordersForCustomer } from "@/lib/orders";
import { shipmentsForOrders } from "@/lib/order-delivery";
import { CANCELLED, getOps } from "@/lib/ops";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* The signed-in customer's own orders (no other customer's data, ever). */
export async function GET() {
  const jar = await cookies();
  const customer = await customerFromSession(jar.get(CUSTOMER_COOKIE)?.value);
  if (!customer) return NextResponse.json({ orders: [] }, { status: 401 });
  const { stages } = await getOps();
  const label = (s: string) => (s === CANCELLED ? "Cancelled" : stages.find((x) => x.id === s)?.customerLabel || s);
  const customerOrders = await ordersForCustomer(customer.id);
  const shipments = await shipmentsForOrders(customerOrders.map(order => order.id));
  const orders = customerOrders.map((o) => ({
    id: o.id,
    createdAt: o.createdAt,
    status: o.status,
    statusLabel: label(o.status),
    shipment: o.status === CANCELLED ? null : shipments.get(o.id),
    total: o.total,
    payment: o.payment,
    lines: o.lines.map((l) => ({ slug: l.slug, name: l.name, size: l.size, height: l.height,
      variant: l.variant, quantity: l.quantity, unitPrice: l.unitPrice })),
  }));
  return NextResponse.json({ orders });
}
