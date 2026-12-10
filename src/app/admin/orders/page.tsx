import Link from "next/link";
import { adminOrders, requireAdmin } from "@/lib/admin-overview";
import { shipmentsForOrders } from "@/lib/order-delivery";
import { hasDb } from "@/lib/db";
import { paymentLabel } from "@/lib/orders";
import { getOps, CANCELLED } from "@/lib/ops";
import { missingBusinessFields } from "@/lib/business";
import { money } from "@/lib/catalog";
import ShipmentForm from "@/components/admin/ShipmentForm";

export const dynamic = "force-dynamic";

export default async function AdminOrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const query = await searchParams;
  const single = (name: string) => typeof query[name] === "string" ? query[name].trim() : "";
  const q = single("q").slice(0, 100);
  const status = single("status").slice(0, 50);
  const proposed = Number(single("page") || 1);
  const page = Number.isSafeInteger(proposed) ? Math.min(9999, Math.max(1, proposed)) : 1;
  const [{ stages }, { orders, hasMore }] = await Promise.all([getOps(), adminOrders({ q, status, page })]);
  const missing = missingBusinessFields();
  const shipments = await shipmentsForOrders(orders.map(order => order.id));
  const pageUrl = (target: number) => `/admin/orders?${new URLSearchParams({ q, status, page: String(target) })}`;
  return <main className="staff-main">
    <header className="staff-heading">
      <div><h1>Orders &amp; delivery</h1><p>Find an order, check its payment, and share delivery details.</p></div>
      <div className="staff-actions"><Link href="/ops" className="btn btn-primary">Fulfilment board</Link>
        <a href="/api/admin/orders" download className="btn btn-outline-primary">Export orders</a></div>
    </header>
    {missing.length > 0 && <p className="alert alert-warning">Storefront business details pending · {missing.join(", ")}</p>}
    <section className="card">
      <form className="card-body staff-actions" method="get" action="/admin/orders">
        <label className="d-flex align-items-center gap-2">Search
          <input type="search" className="form-control" name="q" defaultValue={q} maxLength={100} placeholder="Order, name or phone" /></label>
        <label className="d-flex align-items-center gap-2">Stage
          <select className="form-select" name="status" defaultValue={status}><option value="">All stages</option>
            {stages.map(stage => <option value={stage.id} key={stage.id}>{stage.label}</option>)}
            <option value={CANCELLED}>Cancelled</option>
          </select></label>
        <button className="btn btn-outline-primary" type="submit">Apply</button>
      </form>
      {orders.length ? <div className="table-responsive"><table className="table table-vcenter">
        <thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Stage</th><th>Payment</th><th className="text-end">Total</th><th>Shipment</th></tr></thead>
        <tbody>{orders.map(order => <tr key={order.id}>
          <td><strong>{order.id}</strong><br /><small>{new Date(order.createdAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</small></td>
          <td><strong>{order.customer.name}</strong><br /><a href={`tel:${order.customer.phone}`}>{order.customer.phone}</a><br />
            {order.customer.email && <><a href={`mailto:${order.customer.email}`}>{order.customer.email}</a><br /></>}
            <small>{order.customer.address}, {order.customer.city} {order.customer.pincode}</small></td>
          <td>{order.lines.map((line, index) => <div key={index}>{line.name} <small>{line.size} · {line.height} · Qty {line.quantity}</small></div>)}</td>
          <td><span className="badge text-bg-light">{stages.find(stage => stage.id === order.status)?.label || (order.status === CANCELLED ? "Cancelled" : order.status)}</span></td>
          <td>{paymentLabel(order)}</td><td className="text-end">{money(order.total)}</td>
          <td>{order.status !== CANCELLED && hasDb() && <ShipmentForm id={order.id} shipment={shipments.get(order.id)} />}</td>
        </tr>)}</tbody>
      </table></div> : <p className="card-body mb-0">No matching orders.</p>}
      {(page > 1 || hasMore) && <nav className="card-footer staff-actions" aria-label="Order pages">
        {page > 1 && <Link className="btn btn-sm" href={pageUrl(page - 1)}>Previous</Link>}
        <span>Page {page}</span>{hasMore && <Link className="btn btn-sm" href={pageUrl(page + 1)}>Next</Link>}
      </nav>}
    </section>
  </main>;
}
