import Link from "next/link";
import AdminDashboard from "@/components/admin/AdminDashboard";
import ActivityBars from "@/components/admin/ActivityBars";
import { requireAdmin } from "@/lib/admin-overview";
import { activityCounts } from "@/lib/telemetry";
export const dynamic = "force-dynamic";

export default async function AdminAnalyticsPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  await requireAdmin();
  const requestDays = Number((await searchParams).days);
  const days = [7, 30, 90].includes(requestDays) ? requestDays : 30;
  return <main className="staff-main">
    <header className="staff-heading"><div><h1>Shopping activity</h1><p>Distinct sessions by action among shoppers who allowed analytics.</p></div>
      <nav className="staff-actions" aria-label="Activity period">{[7, 30, 90].map(period => <Link key={period}
        className={`btn ${period === days ? "btn-primary" : "btn-outline-primary"}`} aria-current={period === days ? "page" : undefined}
        href={`/admin/analytics?days=${period}`}>{period} days</Link>)}</nav></header>
    <section className="card mb-4">
      <div className="card-body"><ActivityBars counts={await activityCounts(days)} /></div>
    </section>
    <AdminDashboard />
  </main>;
}
