import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { appendTelemetry } from "@/lib/telemetry";
import { CUSTOMER_COOKIE, customerFromSession } from "@/lib/customerAuth";
import { CONSENT_COOKIE, parseConsent } from "@/lib/consent";
import { clientIp, rateLimit, readJson, sameOrigin } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const allowed = new Set([
  "page_view",
  "product_view",
  "scroll_depth",
  "page_engagement",
  "add_to_cart",
  "remove_from_cart",
  "cart_quantity",
  "cart_open",
  "checkout_start",
  "checkout_step",
  "order_created",
  "pincode_check",
  "quiz_start",
  "quiz_step",
  "quiz_result_view",
  "quiz_checkout_click",
  "quiz_complete",
  "search",
  "wishlist_add",
  "callback_submit",
  "shipment_lookup",
  "campaign_click",
]);

/* Always answer 204 so the endpoint can't be used to probe anything. */
const done = () => new NextResponse(null, { status: 204 });

export async function POST(request: Request) {
  if (!sameOrigin(request)) return done();
  if (request.headers.get("sec-gpc") === "1" || request.headers.get("dnt") === "1") return done();
  if (!rateLimit(`tel:${clientIp(request)}`, 120, 60_000)) return done();

  const jar = await cookies();
  // Server-side check too: no recorded analytics consent → drop it.
  const consent = parseConsent(jar.get(CONSENT_COOKIE)?.value);
  if (!consent?.analytics) return done();

  const body = await readJson<Record<string, unknown>>(request, 4096);
  if (!body || !allowed.has(String(body.type || ""))) return done();

  try {
    const customer = await customerFromSession(jar.get(CUSTOMER_COOKIE)?.value);
    const token = (value: unknown) => typeof value === "string" && /^[\w .-]{1,120}$/.test(value) && !/\d{10,}/.test(value) ? value : undefined;
    const identifier = (value: unknown, prefix: string) => typeof value === "string" && value.startsWith(prefix) && /^[a-z0-9-]{12,95}$/i.test(value) ? value : "";
    const path = typeof body.path === "string" && /^\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]*\/?$/i.test(body.path) && !/\d{10,}/.test(body.path) ? body.path : "/";
    if (/^\/(?:admin|ops|newsletter|api)(?:\/|$)/.test(path)) return done();
    const label = body.type === "search" ? undefined : token(body.label || body.zone || body.step || body.result);
    await appendTelemetry({
      type: body.type, path, customerId: customer?.id,
      visitorId: identifier(body.visitorId, "visitor-"), sessionId: identifier(body.sessionId, "session-"),
      productSlug: token(body.productSlug), referrer: token(body.referrer), device: token(body.device),
      utmSource: consent.marketing ? token(body.utmSource) : undefined,
      utmMedium: consent.marketing ? token(body.utmMedium) : undefined,
      utmCampaign: consent.marketing ? token(body.utmCampaign) : undefined,
      viewportWidth: body.viewportWidth, depth: body.depth, durationSeconds: body.durationSeconds,
      value: body.value, quantity: body.quantity, itemCount: body.itemCount, label,
    });
  } catch {}
  return done();
}
