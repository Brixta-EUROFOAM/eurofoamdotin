import AdminEditor from "@/components/AdminEditor";
import { requireAdmin } from "@/lib/admin-overview";
import { getStoreData } from "@/lib/store";
export const dynamic = "force-dynamic";

export default async function StorefrontSettings() {
  const username = await requireAdmin();
  return <main className="staff-main">
    <header className="staff-heading"><div><h1>Storefront &amp; banners</h1>
      <p>Manage campaign placements, announcement copy, product details and reviews.</p></div></header>
    <AdminEditor initial={await getStoreData()} username={username} initialTab="homepage" />
  </main>;
}
