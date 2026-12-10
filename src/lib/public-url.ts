export function publicUrl(
  request: Request,
  pathname: string
) {
  const staff = staffOrigin();
  if (staff && isStaffPath(pathname.split("?")[0])) return new URL(pathname, staff);
  /*
   * Only force the configured public domain
   * when actually running in production.
   *
   * This prevents localhost development from
   * suddenly redirecting to eurofoam.in.
   */
  if (process.env.NODE_ENV === "production") {
    const configured =
      process.env.PUBLIC_SITE_URL
        ?.trim()
        .replace(/\/+$/, "");

    if (configured) {
      return new URL(
        pathname,
        `${configured}/`
      );
    }
  }

  /*
   * Respect reverse-proxy headers where present.
   */
  const forwardedHost =
    request.headers
      .get("x-forwarded-host")
      ?.split(",")[0]
      ?.trim();

  const forwardedProto =
    request.headers
      .get("x-forwarded-proto")
      ?.split(",")[0]
      ?.trim();

  const host =
    forwardedHost ||
    request.headers.get("host");

  if (host) {
    const proto =
      forwardedProto ||
      (
        process.env.NODE_ENV === "production"
          ? "https"
          : "http"
      );

    return new URL(
      pathname,
      `${proto}://${host}`
    );
  }

  /*
   * Final fallback.
   */
  return new URL(
    pathname,
    request.url
  );
}

/* Canonical site origin (e.g. https://eurofoam.in) for SEO + CSRF checks. */
export function publicOrigin() {
  return (process.env.PUBLIC_SITE_URL || "").trim().replace(/\/+$/, "");
}

export function siteUrl(pathname = "/") {
  const origin = publicOrigin() || "https://gadda.store";
  return new URL(pathname, `${origin}/`).toString();
}

export function isStaffPath(pathname: string) {
  return /^\/(?:admin|ops|api\/admin|api\/ops)(?:\/|$)/.test(pathname);
}

export function staffOrigin() {
  const value = process.env.ADMIN_SITE_URL?.trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    if ((url.protocol === "https:" || (url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname)))
      && !url.username && !url.password && url.pathname === "/" && !url.search && !url.hash
      && (!publicOrigin() || url.origin !== new URL(publicOrigin()).origin)) return url.origin;
  } catch { /* Treat invalid configured origins as unavailable. */ }
  return null;
}

export function staffUrl(pathname = "/admin") {
  return new URL(pathname, staffOrigin() || siteUrl()).toString();
}
