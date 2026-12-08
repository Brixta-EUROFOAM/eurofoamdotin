import { redirect } from "next/navigation";
import { currentAdminUsername, hasAdminAccount } from "@/lib/admin-auth";
import { db, hasDb } from "@/lib/db";
import { listOrders, type Order } from "@/lib/orders";

export async function requireAdmin() {
  const username = await currentAdminUsername();
  if (!username) redirect(await hasAdminAccount() ? "/admin/login" : "/admin/setup");
  return username;
}

const paidLive = (order: Order) => order.checkout?.status === "paid" && order.checkout.test === false
  || order.pay?.status === "paid" && order.pay.test === false;

export async function orderOverview() {
  if (!hasDb()) {
    const orders = (await listOrders()).filter(o => Date.parse(o.createdAt) >= Date.now() - 30 * 86_400_000);
    return { count: orders.length, paid: orders.filter(paidLive).reduce((sum, order) => sum + order.total, 0),
      open: orders.filter(order => !["delivered", "cancelled"].includes(order.status)).length };
  }
  const { rows } = await (await db()).query<{count: number; open: number; paid: string}>(`
    select count(*)::int as count,
      count(*) filter (where status not in ('delivered','cancelled'))::int as open,
      coalesce(sum(total) filter (where
        (data->'checkout'->>'status'='paid' and data->'checkout'->>'test'='false') or
        (data->'pay'->>'status'='paid' and data->'pay'->>'test'='false')
      ),0)::text as paid
    from gadda.orders where created_at >= now() - interval '30 days'
  `);
  return { count: rows[0].count, open: rows[0].open, paid: Number(rows[0].paid) };
}

export async function adminOrders({ q = "", status = "", page = 1 }: { q?: string; status?: string; page?: number }) {
  const size = 30;
  const offset = (page - 1) * size;
  const search = q.toLowerCase();
  if (!hasDb()) {
    const orders = (await listOrders()).filter(order =>
      (!status || order.status === status) && (!search || [order.id, order.customer.name, order.customer.phone]
        .some(value => value.toLowerCase().includes(search))));
    return { orders: orders.slice(offset, offset + size), hasMore: orders.length > offset + size };
  }
  const { rows } = await (await db()).query<{ data: Order; status: string }>(`
    select data,status from gadda.orders
    where ($1='' or status=$1)
      and ($2='' or strpos(lower(id),$2)>0 or strpos(lower(data->'customer'->>'name'),$2)>0 or strpos(phone,$2)>0)
    order by created_at desc,id desc limit $3 offset $4
  `, [status, search, size + 1, offset]);
  return { orders: rows.slice(0, size).map(row => ({ ...row.data, status: row.status })), hasMore: rows.length > size };
}
