import { NextResponse } from "next/server";
import { currentAdminUsername } from "@/lib/admin-auth";
import { adminPushStatus, pushDeviceIsEnabled, pushEndpoint, readPushSubscription, removePushDevice, savePushDevice, sendTestPush } from "@/lib/admin-push";
import { forbidden, rateLimit, readJson, sameOrigin, tooMany } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function json(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET() {
  if (!(await currentAdminUsername())) return json({ error: "Unauthorized" }, 401);
  return json(adminPushStatus());
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return forbidden();
  const username = await currentAdminUsername();
  if (!username) return json({ error: "Unauthorized" }, 401);
  if (!rateLimit(`admin-push:${username}`, 30, 60_000)) return tooMany();
  const config = adminPushStatus();
  if (!config.database) return json({ error: "Push alerts require GADDA’s Postgres database." }, 503);
  const body = await readJson<{ action?: unknown; subscription?: unknown; endpoint?: unknown }>(request, 4096);
  if (body?.action === "enable") {
    if (!config.publicKey) return json({ error: "Configure the server’s Web Push keys first." }, 503);
    const subscription = readPushSubscription(body.subscription);
    if (!subscription) return json({ error: "This browser’s push subscription could not be verified." }, 400);
    if (!(await savePushDevice(username, subscription))) return json({ error: "Sign in again to enable push." }, 401);
    return json({ ok: true });
  }
  const endpoint = pushEndpoint(body?.endpoint);
  if (!endpoint) return json({ error: "A browser push subscription is required." }, 400);
  switch (body?.action) {
    case "status": return json({ enabled: await pushDeviceIsEnabled(username, endpoint) });
    case "disable":
      await removePushDevice(username, endpoint);
      return json({ ok: true });
    case "test":
      return await sendTestPush(username, endpoint)
        ? json({ ok: true })
        : json({ error: "The browser push service could not accept the test. Enable push again or check the server logs." }, 502);
    default: return json({ error: "Unknown notification action." }, 400);
  }
}
