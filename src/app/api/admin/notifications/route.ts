import { NextResponse } from "next/server";
import { currentAdminUsername, isAdminAuthenticated } from "@/lib/admin-auth";
import { adminNotificationStatus, retryFailedAdminNotifications, testAdminEmail } from "@/lib/admin-notify";
import { sameOrigin, forbidden, rateLimit, tooMany } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAdminAuthenticated())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await adminNotificationStatus(), { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return forbidden();
  const admin = await currentAdminUsername();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (new URL(req.url).searchParams.get("action") === "test") {
    if (!rateLimit(`test-admin-mail:${admin}`, 4, 60_000)) return tooMany();
    return NextResponse.json(await testAdminEmail(), { headers: { "Cache-Control": "no-store" } });
  }
  const outcome = await retryFailedAdminNotifications(10);
  return NextResponse.json(outcome, { headers: { "Cache-Control": "no-store" } });
}
