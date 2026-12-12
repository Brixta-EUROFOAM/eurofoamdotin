import nextWorker from "./.open-next/worker.js";

export * from "./.open-next/worker.js";

const browsingPages = new Set([
  "/",
  "/mattresses",
  "/sleep-quiz",
  "/compare",
  "/size-guide",
  "/cart"
]);

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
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
      (safe && (browse || path === "/_next/image")) || quote
    ) {
      const testEnv = {
        ...env,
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
