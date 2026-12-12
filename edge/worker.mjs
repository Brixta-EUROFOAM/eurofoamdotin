// Asset-first routing: only unmatched requests invoke this script.
// These are public static URL prefixes, never application APIs.
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.hostname !== 'gadda.store') {
      return new Response('Not found', { status: 404 });
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method not allowed', { status: 405,
        headers: { Allow: 'GET, HEAD', 'Cache-Control': 'no-store' } });
    }
    if (url.pathname.startsWith('/products/_optimized/') ||
        url.pathname.startsWith('/_next/static/')) {
      ctx.passThroughOnException();
      // On a Workers Route, fetch(request) forwards to the existing origin.
      // No alternate origin hostname, DNS change, or response caching here.
      return fetch(request);
    }
    return new Response('Not found', { status: 404,
      headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
  }
};
