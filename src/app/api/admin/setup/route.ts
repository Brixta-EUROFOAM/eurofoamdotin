import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { clientIp, forbidden, rateLimit, sameOrigin, tooMany } from "@/lib/security";
import { publicUrl, staffOrigin } from "@/lib/public-url";
import {
  adminCookie,
  createFirstAdmin,
  createSessionToken,
  hasAdminAccount
} from "@/lib/admin-auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return forbidden();
  if (!rateLimit(`staff-setup:${clientIp(request)}`, 5, 600_000)) return tooMany();
  if (await hasAdminAccount()) {
    return NextResponse.redirect(publicUrl(request, "/admin/login"), 303);
  }

  const form = await request.formData();
  if (staffOrigin()) {
    const setupToken = Buffer.from(process.env.ADMIN_SETUP_TOKEN || "");
    const submitted = Buffer.from(String(form.get("setupToken") || ""));
    if (setupToken.length < 24 || submitted.length !== setupToken.length || !timingSafeEqual(submitted, setupToken)) {
      return NextResponse.redirect(publicUrl(request, "/admin/setup?error=token"), 303);
    }
  }
  const username = String(form.get("username") || "").trim();
  const password = String(form.get("password") || "");
  const confirm = String(form.get("confirm") || "");

  if (username.length < 3 || password.length < 10 || password !== confirm) {
    return NextResponse.redirect(publicUrl(request, "/admin/setup?error=1"), 303);
  }

  await createFirstAdmin(username, password);

  const response = NextResponse.redirect(publicUrl(request, "/admin"), 303);
  response.cookies.set(adminCookie.name, createSessionToken(username), {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: adminCookie.maxAge
  });

  return response;
}
