import { Client as HealthPgClient } from "pg";
import { refreshHealth, statusResponse } from "./edge-continuity-health.mjs";
import { securityCheck } from "./edge-security-check.mjs";
import nextWorker from "./.open-next/worker.js";
import { intake } from "./edge-order-intake.mjs";
import { realIntake } from "./edge-real-intake.mjs";

export * from "./.open-next/worker.js";

const browsingPages = new Set([
  "/",
  "/mattresses",
  "/sleep-quiz",
  "/compare",
  "/size-guide",
  "/cart",
  "/checkout"
]);

export default {
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(refreshHealth(env, connectionString => new HealthPgClient({connectionString, connectionTimeoutMillis:3000, query_timeout:3000})).catch(() => console.warn("[GADDA] Health snapshot unavailable")));
  },
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path === "/__edge-payment-health" && request.method === "GET" && url.hostname === "gadda-main-storefront.zahr-abas166.workers.dev") return statusResponse(env);
    if (path === "/__edge-security-check") return securityCheck(request, env);
    const liveHost = ["gadda.store", "www.gadda.store"].includes(url.hostname);
    if (path === "/api/orders" || path === "/api/turnstile/config") return (liveHost || env.GADDA_PREVIEW_REAL_SECURITY === "true") ? realIntake(request, env) : intake(request, env);
    const safe = ["GET", "HEAD"].includes(request.method);

    const browse =
      browsingPages.has(path.replace(/\/$/, "") || "/") ||
      /^\/mattresses\/[a-z0-9-]+\/?$/.test(path);

    const asset =
      /^\/(?:_next\/static|products|fonts|layers|home|3d|icons)\//.test(path) ||
      /^\/(?:favicon\.ico|euro2\.png|eurofoam-logo(?:-v2)?\.png)$/.test(path);

    // Preview only: do not expose authentication or write operations
    // until database grants and production secrets are verified.
    const quote =
      request.method === "POST" && path === "/api/quote";

    let response;

    if (safe && asset) {
      response = await env.ASSETS.fetch(request);
    } else if (
      (safe && (browse || path === "/_next/image" || path === "/api/pincode" || /^\/policies\/[a-z-]+\/?$/.test(path))) || quote
    ) {
      const testEnv = {
        ...env,
        GADDA_EDGE_LIVE_HOST: liveHost && env.GADDA_LIVE_INTAKE === "enabled" ? "true" : "false",
        GADDA_EDGE_FORCE_OFFLINE:
          safe && url.searchParams.get("__edge_offline") === "1"
            ? "true" : "false",
        GADDA_EDGE_SKIP_PRIMARY:
          safe && url.searchParams.get("__edge_skip_primary") === "1"
            ? "true" : "false"
      };

      response = await nextWorker.fetch(request, testEnv, ctx);

    } else {
      return new Response(
        "This operation is not enabled in the Edge preview.",
        {
          status: 503,
          headers: {
            "Cache-Control": "no-store",
            "X-Robots-Tag": "noindex, nofollow"
          }
        }
      );
    }

    const headers = new Headers(response.headers);
    headers.set("X-Gadda-Runtime", "cloudflare-edge");
    headers.set("X-Robots-Tag", "noindex, nofollow");

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers
    });
  }
};
