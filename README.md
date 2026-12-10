# GADDA Mattresses — D2C storefront (v6)

Next.js 16 storefront + built-in admin for GADDA (UMADUTT INDUSTRIES).
Patterns borrowed from the best Indian mattress D2C sites — announcement
ticker, PIN-code delivery dates, slide-out cart, sticky mobile dock, mega
menu, comparison table, quiz, trust strip, FAQ with rich results — rebuilt in
GADDA's own honest, no-jargon voice. No fake MRPs, countdowns or reviews.

## Run

```bash
npm install
cp .env.example .env.local   # fill in the secrets
npm run dev
```

Deploy as before: `docker compose build && docker compose up -d`.

## Before going live — fill these in

`src/lib/business.ts` — legal details the law requires on the site
(registered address, manufacturer address, GSTIN, Grievance Officer name +
email, warranty years per product, size dimensions). Missing ones are hidden
on the site and listed on **/admin/orders**.

Admin → phone and email: the WhatsApp button, call links and contact page
only appear once a real number/email is set.

`src/lib/delivery.ts` — delivery-time zones by PIN prefix. Keep them honest.

`src/lib/policies.tsx` — Terms, Privacy, Cookies, Delivery, Trial, Refunds,
Warranty, Grievance. Drafted against the Consumer Protection (E-Commerce)
Rules 2020, CCPA Dark Patterns Guidelines 2023 and the DPDP Act 2023 /
Rules 2025. **Have a lawyer read them once.**

## Environment

| Variable | Needed | What for |
|---|---|---|
| `ADMIN_SESSION_SECRET` | yes | Signs admin sessions (32+ random chars) |
| `CUSTOMER_SESSION_SECRET` | yes | Signs customer sessions — **login fails without it** |
| `PUBLIC_SITE_URL` | yes | e.g. `https://gadda.store` — canonical URLs, sitemap, CSRF |
| `NEXT_PUBLIC_GTM_ID` | no | Google Tag Manager, loads only after "Ads and offers" consent (build-time) |
| `NEXT_PUBLIC_META_PIXEL_ID` | no | Meta Pixel, same rule (build-time) |
| `RAZORPAY_KEY_ID` | no | Turns on "Pay online now" and staff payment links. `rzp_test_…` for testing |
| `RAZORPAY_KEY_SECRET` | with the key id | Razorpay API secret; also checks the return-from-payment signature |
| `RAZORPAY_WEBHOOK_SECRET` | with the key id | Checks webhooks at `/api/payments/razorpay` |

## Staff site and integrations

The storefront and staff service share the existing PostgreSQL database. The app creates and extends schema `gadda` at boot. The storefront performs legacy file imports. Staff pages and APIs require the staff hostname once `ADMIN_SITE_URL` is set.

1. Set `PUBLIC_SITE_URL=https://gadda.store`, `ADMIN_SITE_URL` to your staff HTTPS origin (for example `https://staff.eurofoam.in`), and the existing `DATABASE_URL` in the server’s `.env`. Point the staff hostname to port 3701 via the reverse proxy. Preserve the original Host header. Port 3700 serves the storefront.
2. Run `docker compose --profile staff up -d --build` during the approved cutover. Staff sign in on the staff hostname with their existing administrator account. Existing browser sessions are specific to their original host. On a fresh database, set a random `ADMIN_SETUP_TOKEN` of at least 24 characters before creating the first admin. For local development with both surfaces on one hostname, leave `ADMIN_SITE_URL` unset.
3. Verify the sender domain in Resend. Set `RESEND_API_KEY`, `RESEND_FROM_EMAIL` and `GADDA_ALERT_TO`. Use **Notifications → Send test email**, then confirm delivery in the inbox. Resend sends order updates, email codes, newsletter confirmation and admin alerts. Historical email records are preserved. Confirmed newsletter membership begins with new opt-ins. Import previous members only from a verified consent export.
4. Keep the existing Web Push keys on the staff service or generate one stable VAPID key pair with `npx web-push generate-vapid-keys`. Set `WEB_PUSH_PUBLIC_KEY`, `WEB_PUSH_PRIVATE_KEY` and `WEB_PUSH_SUBJECT` (a `mailto:` address). In **Notifications**, enable push and send a test on each staff device. On iPhone or iPad, use the staff site's Home Screen app. Staff must enrol on the new hostname.
5. Enable Google OAuth in WorkOS AuthKit, register `https://gadda.store/api/customer/google/callback`, and set `WORKOS_CLIENT_ID` and `WORKOS_API_KEY`. Use a WorkOS project dedicated to GADDA customer accounts. Google sign-in returns verified email and a profile name. Customers can save their mobile by verifying it separately. Checkout continues to use the existing optional Fast2SMS or WhatsApp verification settings. Phone messages use provider credit.
6. Under **Orders & delivery**, enter the courier, AWB and estimated delivery date. For Shiprocket, select it as the tracking source and set a shared `SHIPROCKET_WEBHOOK_TOKEN` of at least 24 characters. Register `https://gadda.store/api/webhooks/delivery` and that security token in Shiprocket. New courier scans update tracking for the matching AWB. Shipping bookings and charges stay in Shiprocket.
7. **Storefront & banners** includes announcement, hero and offer placements. **Shopping activity** counts distinct opted-in sessions at each step, including banner clicks and callbacks. Payment and order totals come from the order database.

## How the important bits work

- **Consent** (`src/components/store/ConsentProvider.tsx`) — opt-in banner,
  equal-weight Accept/Reject, per-purpose toggles, honours Global Privacy
  Control / DNT, re-askable from the footer, consent receipts logged to
  `data/consent.jsonl`. Analytics and ad tags don't run until allowed.
- **Telemetry** — first-party only (`/api/telemetry` → `data/telemetry.jsonl`),
  consent-gated on client *and* server, auto-pruned after 13 months.
- **Location** — the visitor types a PIN code (never GPS). `/api/pincode`
  returns serviceability + delivery window from our zone table and the
  city/state from India Post. Stored in the `gd_pin` cookie.
- **Cart** — localStorage cart, slide-out drawer, live re-pricing from the
  server (`/api/quote`); orders are always re-priced server-side.
- **Checkout** — 3 steps, PIN autofill, explicit Terms checkbox (not
  pre-ticked), optional WhatsApp-updates opt-in, idempotency key against
  double orders. Pay on delivery or UPI link.
- **Online payment** (`src/lib/razorpay.ts`) — Razorpay Payment Links: the
  customer pays on Razorpay's page (no payment script on our site), comes
  back to `/payment/return`, and a signed webhook confirms it. Both are
  checked, then the link is re-fetched from Razorpay before an order is
  marked paid. Staff can send a link by SMS from the /ops board.
- **Customer rights** — account page: order history, download my data,
  delete my account.
- **Security** — per-request CSP nonce + CSRF wall (`src/proxy.ts`), HSTS,
  frame/sniff/referrer/permissions headers (`next.config.ts`), rate limits
  and body-size caps on every API, constant-time login, strict admin cookies,
  magic-byte image upload checks, CSV-injection-safe exports, hardened
  container (`docker-compose.yml`).
- **SEO** — Organization, WebSite, Product, FAQ, Breadcrumb JSON-LD;
  `sitemap.xml`, `robots.txt`, per-page metadata.

## Admin exports

On **/admin/orders**: orders, call-back requests, newsletter sign-ups and
consent receipts as CSV.
