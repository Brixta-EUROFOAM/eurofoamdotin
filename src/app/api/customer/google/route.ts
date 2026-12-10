import { type NextRequest, NextResponse } from "next/server";
import { publicUrl } from "@/lib/public-url";
import { GOOGLE_FLOW, googleStart } from "@/lib/workos-customer";
import { clientIp, rateLimit, tooMany } from "@/lib/security";

export function GET(request: NextRequest) {
  if (!rateLimit(`google-start:${clientIp(request)}`, 20, 60_000)) return tooMany();
  const result = googleStart(request.nextUrl.searchParams.get("from") || "");
  if (!result) return NextResponse.redirect(publicUrl(request, "/account?google=unavailable"), 303);
  const response = NextResponse.redirect(result.url, 303);
  response.cookies.set(GOOGLE_FLOW, result.flow, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/api/customer/google/callback", maxAge: 600,
  });
  return response;
}
