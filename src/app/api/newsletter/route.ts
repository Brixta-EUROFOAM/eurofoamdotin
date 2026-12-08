import { NextResponse } from "next/server";
import { updateNewsletter } from "@/lib/gadda-newsletter-doi";
import { publicUrl } from "@/lib/public-url";
import { clientIp, forbidden, rateLimit, sameOrigin, tooMany } from "@/lib/security";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return forbidden();
  if (!rateLimit(`newsletter-confirm:${clientIp(request)}`, 20, 60_000)) return tooMany();
  if (Number(request.headers.get("content-length") || 0) > 2048) return new NextResponse(null, { status: 413 });
  const fields = new URLSearchParams((await request.text()).slice(0, 2048));
  const action = fields.get("action") || "";
  const ok = await updateNewsletter(fields.get("token") || "", action);
  const status = ok ? action === "unsubscribe" ? "unsubscribed" : "confirmed" : "expired";
  return NextResponse.redirect(publicUrl(request, `/newsletter?status=${status}`), 303);
}
