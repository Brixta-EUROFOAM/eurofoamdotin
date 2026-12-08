import { type NextRequest, NextResponse } from "next/server";
import { CUSTOMER_COOKIE, createCustomerSession } from "@/lib/customerAuth";
import { publicUrl } from "@/lib/public-url";
import { finishGoogleSignIn, GOOGLE_FLOW, googleDestination } from "@/lib/workos-customer";
import { clientIp, rateLimit, tooMany } from "@/lib/security";

export async function GET(request: NextRequest) {
  if (!rateLimit(`google-finish:${clientIp(request)}`, 20, 60_000)) return tooMany();
  const flow = request.cookies.get(GOOGLE_FLOW)?.value || "";
  const code = request.nextUrl.searchParams.get("code") || "";
  const state = request.nextUrl.searchParams.get("state") || "";
  const customer = await finishGoogleSignIn(flow, state, code).catch(() => null);
  const destination = customer ? googleDestination(flow.split(".")[2]) : "/account?google=failed";
  const response = NextResponse.redirect(publicUrl(request, destination), 303);
  response.cookies.set(GOOGLE_FLOW, "", { path: "/api/customer/google/callback", maxAge: 0 });
  if (customer) {
    response.cookies.set(CUSTOMER_COOKIE, createCustomerSession(customer), {
      httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30,
    });
  }
  return response;
}
