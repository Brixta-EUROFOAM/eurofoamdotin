# GADDA hybrid delivery (phase 1)

This directory belongs to the same storefront repository. The existing Docker
build and Cloudflare Tunnel remain unchanged. No separate domain or repository.

- `npm run edge:prepare` assembles tracked content-hashed public product assets.
- `npm run edge:deploy` prepares and deploys those assets on narrow Workers Routes.
- `/edge-preview/gadda-pro/` is the single-request benchmark on the real domain;
  it is deliberately noindex and links to the unchanged production product page.
- Optional Next static assets: extract `.next/static` from the exact deployed
  storefront image, then run `python3 edge/prepare.py --next-static /path/to/static`
  followed by `npx --yes wrangler deploy --config edge/wrangler.generated.json`.
  Do not supply a different local build; retain old assets at origin for rollout.
  Repeat the same preparation option for subsequent deployments to retain that route.

Missing assets fall through to the existing origin. Set the asset routes to
fail open in Cloudflare where available. Static asset hits are free; missing-asset
Worker calls consume the free invocation quota. Stay on Workers Free.

Verify response header `X-Gadda-Delivery: edge-static` on a known image and the
preview. Verify product page, checkout and account remain origin-served, private,
and unchanged. Do not direct ads to the preview; it has no checkout or tracking.
Existing app HTML and RSC payloads are NOT copied: they depend on per-request CSP
nonces, cookies and live catalogue state. Full public HTML migration requires
refactoring these into a public shell and live same-origin APIs.

Rollback: remove only this Worker's routes in the Cloudflare dashboard (or delete
this Worker). Do not delete the existing DNS record or Cloudflare Tunnel.

## Athlete recovery ad landing

`/edge-preview/gadda-pro/` now contains the campaign landing, with a direct buy path and optional callback form. The hero is embedded in HTML; three campaign posters are lazy-loaded. The form posts to the existing `/api/callback` and uses `/api/turnstile/config` on intent, not page load. Contact details are never embedded in assets or URLs. Optional first-party analytics and campaign attribution respect the existing consent cookie and GPC/DNT. No Meta Pixel is loaded directly here. Keep the landing noindex; the product page is canonical. Test the actual CRM callback, Turnstile and attribution before directing ads here. Use only the existing narrow Workers routes.

## Purchase-first campaign
Run `python3 edge/refresh-prices.py` before publishing catalogue price changes, then `npm run edge:deploy`. The snapshot contains only public prices. Standard configurations are displayed locally, and `/api/quote` is checked on purchase. Changed prices require another confirmation. Existing cart lines are preserved. Custom sizing uses the full shop. No payment or lead is created by the snapshot job.
