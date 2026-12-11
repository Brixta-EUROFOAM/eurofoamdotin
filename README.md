# GADDA Mattresses — D2C storefront (v6)

Next.js 16 storefront for GADDA (UMADUTT INDUSTRIES).
Patterns borrowed from the best Indian mattress D2C sites — announcement
ticker, PIN-code delivery dates, slide-out cart, sticky mobile dock, mega
menu, comparison table, quiz, trust strip, FAQ with rich results — rebuilt in
GADDA's own honest, no-jargon voice. No fake MRPs, countdowns or reviews.

## Run

From the workspace containing both repositories, install PostgreSQL server tools and start the dedicated local database:

```bash
brew install postgresql@18
npm --prefix staff-eurofoam run db:local
```

In separate terminals from the workspace root:

```bash
npm --prefix staff-eurofoam run dev
npm --prefix eurofoamdotin run dev
```

Staff runs at `http://localhost:3001/admin`, and the storefront runs at `http://localhost:3000`. On the first staff visit, create an owner using the setup token from `staff-eurofoam/.env.development.local`. The database script creates private development profiles with a loopback PostgreSQL connection and separate local secrets. The local profiles leave online payments and outgoing emails off. They use the production `.env.local` files only as a lower-priority environment source.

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
2. Staff sign in on the staff hostname with their existing administrator account. Existing browser sessions are specific to their original host. On a fresh database, set a random `ADMIN_SETUP_TOKEN` of at least 24 characters before creating the first admin.
3. Verify the sender domain in Resend. Set `RESEND_API_KEY`, `RESEND_FROM_EMAIL` and `GADDA_ALERT_TO`. Use **Notifications → Send test email**, then confirm delivery in the inbox. Resend sends order updates, email codes, newsletter confirmation and admin alerts. Historical email records are preserved. Confirmed newsletter membership begins with new opt-ins. Import previous members only from a verified consent export.
4. Under **Orders & delivery**, enter the courier, AWB, tracking link and estimated delivery date.
5. **Storefront & banners** includes announcement, hero and offer placements. **Shopping activity** counts distinct opted-in sessions at each step, including banner clicks and callbacks. Payment and order totals come from the order database.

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
- **Checkout** — guest checkout, PIN autofill, explicit Terms acceptance,
  optional account creation by email code and an idempotency key for retries.
  Pay on delivery or online through Razorpay Standard Checkout.
- **Online payment** — the server creates the Razorpay order from the
  saved cart total, verifies the returned signature and confirms the captured
  payment with Razorpay before marking the order paid. Legacy payment links
  remain supported.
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
