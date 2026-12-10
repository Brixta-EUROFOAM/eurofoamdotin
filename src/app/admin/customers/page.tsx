import { requireAdmin } from "@/lib/admin-overview";
import { db, hasDb } from "@/lib/db";

export const dynamic = "force-dynamic";

type CustomerRow = { id: string; name: string; email: string; mobile: string; email_verified_at: Date | null;
  phone_verified_at: Date | null; created_at: Date; placed: number };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireAdmin();
  const raw = (await searchParams).q;
  const q = typeof raw === "string" ? raw.trim().slice(0, 100) : "";
  const connected = hasDb();
  const rows = connected ? (await (await db()).query<CustomerRow>(`
    select c.id,c.name,c.email,c.mobile,c.email_verified_at,c.phone_verified_at,c.created_at,
      (select count(*)::int from gadda.orders o where o.customer_id=c.id) as placed
    from gadda.customers c
    where $1='' or strpos(lower(c.email),$1)>0 or strpos(lower(c.name),$1)>0 or strpos(c.mobile,$1)>0
    order by c.created_at desc,c.id desc limit 100
  `, [q.toLowerCase()])).rows : [];
  return <main className="staff-main">
    <header className="staff-heading"><div><h1>Customers</h1><p>Registered accounts, verified contact details and orders.</p></div></header>
    <section className="card">
      <form className="card-body staff-actions" method="get" action="/admin/customers">
        <label className="d-flex align-items-center gap-2">Search
          <input type="search" className="form-control" name="q" defaultValue={q} maxLength={100} placeholder="Name, phone or email" /></label>
        <button type="submit" className="btn btn-outline-primary">Find</button>
      </form>
      {rows.length ? <div className="table-responsive"><table className="table table-vcenter">
        <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Joined</th><th>Orders</th></tr></thead>
        <tbody>{rows.map(customer => <tr key={customer.id}>
          <td>{customer.name}</td><td>{customer.email} {customer.email_verified_at && <small className="text-success">Verified</small>}</td>
          <td>{customer.mobile || "—"} {customer.phone_verified_at && <small className="text-success">Verified</small>}</td>
          <td>{new Date(customer.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</td>
          <td>{customer.placed}</td>
        </tr>)}</tbody>
      </table></div> : <p className="card-body mb-0">{connected ? "No matching accounts." : "Connect PostgreSQL to see customer accounts."}</p>}
      {rows.length === 100 && <p className="card-footer mb-0">Showing the latest 100 matches. Search to narrow the list.</p>}
    </section>
  </main>;
}
