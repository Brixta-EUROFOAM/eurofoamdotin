import Link from "next/link";
import { adminOrders, orderOverview, requireAdmin } from "@/lib/admin-overview";
import { activityCounts } from "@/lib/telemetry";
import { getOps } from "@/lib/ops";
import { paymentLabel } from "@/lib/orders";
import { money } from "@/lib/catalog";
import ActivityBars from "@/components/admin/ActivityBars";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  await requireAdmin();
  const [metrics, recent, activity, ops] = await Promise.all([orderOverview(), adminOrders({}), activityCounts(7), getOps()]);
  const cards = [
    ["Orders placed", metrics.count.toLocaleString("en-IN")],
    ["Open orders", metrics.open.toLocaleString("en-IN")],
    ["Paid online · order value", money(metrics.paid)],
  ];
  return <main className="staff-main">
    <header className="staff-heading"><div><h1>Store overview</h1><p>Orders from the last 30 days and shopping activity from the last 7 days.</p></div>
      <Link className="btn btn-primary" href="/admin/orders">Manage orders</Link></header>
    <div className="row g-3 mb-4">
      {cards.map(([label, value]) => <div className="col-12 col-sm-4" key={label}><section className="card card-body">
        <div className="text-secondary">{label}</div><div className="staff-metric">{value}</div>
      </section></div>)}
    </div>
    <div className="row g-3">
      <div className="col-12 col-xl-7"><section className="card">
        <header className="card-header"><h2 className="card-title">Recent orders</h2></header>
        {recent.orders.length ? <div className="table-responsive"><table className="table table-vcenter">
          <thead><tr><th>Order</th><th>Stage</th><th>Payment</th><th className="text-end">Total</th></tr></thead>
          <tbody>{recent.orders.slice(0, 8).map(order => <tr key={order.id}>
            <td><Link href={`/admin/orders?q=${encodeURIComponent(order.id)}`}>{order.id}</Link></td>
            <td>{ops.stages.find(stage => stage.id === order.status)?.label || order.status}</td>
            <td>{paymentLabel(order)}</td><td className="text-end">{money(order.total)}</td>
          </tr>)}</tbody>
        </table></div> : <p className="card-body mb-0">New orders will appear here.</p>}
      </section></div>
      <div className="col-12 col-xl-5"><section className="card">
        <header className="card-header"><h2 className="card-title">Sessions by action</h2>
          <Link className="ms-auto" href="/admin/analytics">Activity details</Link></header>
        <div className="card-body"><ActivityBars counts={activity} /></div>
      </section></div>
    </div>
  </main>;
}
