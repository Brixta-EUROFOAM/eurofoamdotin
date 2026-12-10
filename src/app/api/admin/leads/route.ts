import { db, hasDb } from "@/lib/db";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { LEAD_FILES, readLeads, type LeadType } from "@/lib/leads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* Admin-only CSV export of call-back requests, newsletter sign-ups and consent receipts. */
export async function GET(request: Request) {
  if (!(await isAdminAuthenticated())) return new Response("Unauthorized", { status: 401 });
  const type = new URL(request.url).searchParams.get("type") || "";
  if (type !== "confirmed-newsletter" && !Object.hasOwn(LEAD_FILES, type)) return new Response("Unknown type", { status: 400 });

  let rows: Record<string, unknown>[] = [];
  try {
    if (type === "confirmed-newsletter") {
      rows = hasDb() ? (await (await db()).query(
        "select email, source, confirmed_at::text from gadda.newsletter_members where confirmed_at is not null order by confirmed_at desc"
      )).rows : [];
    } else {
      rows = await readLeads(type as LeadType);
    }
  } catch (e) {
    console.error("[leads]", (e as Error).message);
    return new Response("Database unavailable", { status: 503 });
  }

  const head = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
  const esc = (v: unknown) => {
    let s = v == null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [head.join(","), ...rows.map((r) => head.map((h) => esc(r[h])).join(","))].join("\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="gadda-${type}-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
