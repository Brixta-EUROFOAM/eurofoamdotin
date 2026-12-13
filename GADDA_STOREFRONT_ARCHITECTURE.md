# GADDA — system architecture, data-flow diagrams and operating contract

**Architecture baseline:** 13 December 2026, Asia/Kolkata (IST). **Classification:** internal engineering documentation; keep in a private repository. This document contains no secret values, customer records, or credentials. Do not publish internal hostnames, network identifiers, or operational details in a public repository without owner review.

**System owner:** GADDA / Eurofoam. **Companion repositories:** `Brixta-EUROFOAM/eurofoamdotin` (public commerce) and `Brixta-EUROFOAM/staff-eurofoam` (private operations). Both repositories must carry the same system-level contract. This is a dated record, not a substitute for inspecting the current checkout, runtime configuration, and Cloudflare dashboard before changing them.

## 0. Read this first — non-negotiable invariants

1. Customers must be able to access `https://gadda.store` without WARP. Staff use the existing private `https://staff.gadda.store/admin` with organization-enrolled Cloudflare One Client (WARP), followed by the existing GADDA application login. Do not expose the private app on the public domain. Do not add another staff portal, Basic Auth password, or cloud staff user store.
2. Normal purchases use the existing Razorpay Standard Checkout and existing pay-on-delivery flow. If both physical databases are unavailable, new orders may use only the approved-price cloud COD path. Never replace Razorpay with generic payment links, never collect payment twice, never silently convert an already-attempted online payment to COD. Razorpay-provider failure alone is a desired COD-only case, **not demonstrated by the deployed dual-database health monitor**.
3. PostgreSQL remains the operational system of record. Cloudflare D1 is a durable cloud intake/price/marketing journal, not a wholesale replacement database. Recover eligible COD orders into PostgreSQL; preserve their exact accepted prices, identities and history. Do not dispatch until existing operations checks permit it.
4. Keep both existing Debian servers, the existing two PostgreSQL instances, Spock replication, the existing WARP/Tunnel topology, the current payment integration and the original Meta ad destination. No Neon, no third-party replacement DB, no new payment page, no GHCR/Docker redeploy solely for cloud continuity unless the owner authorizes it.
5. All credentials stay in their relevant runtime or approved encrypted vault. Never commit `.env*` containing values, `.dev.vars`, tokens, database dumps, secret backups, payment payloads, customer details or private keys. Do not upload secret values into chat, public issues, logs, or static assets. `.env.example` may contain names only.
6. Never treat a successful deployment, a mocked test, HTTP 200, or a reachable database as proof of successful payment, accepted customer order, email delivery, replication consistency, or end-to-end failover. Label the evidence level explicitly.
7. The retired `/__gadda-cloud-staff*` route must return HTTP 410 with `X-Gadda-Retired-Route: 1` and no `WWW-Authenticate`; `CLOUD_STAFF_HASH` must be absent. Retain the narrow deny route to avoid origin fall-through. Never rerun an old installer that recreates it.
8. Change the least possible surface. Inspect both repositories and current deployed routes/configuration, take a secure rollback copy, run tests, get authorization for production mutations, and preserve order queues and private access through rollback. Do not assume the latest GitHub commit is the running container or Worker.

## 1. Evidence and current state

Status vocabulary: **V** = observed verification output; **I** = implementation/configuration present in reviewed installer or application source; **H** = historical observation, reconfirm now; **P** = pending proof; **D** = explicit design decision. A V on one part of a system does not prove related parts. Latest known normal-mode verifier output was from 13 Dec 2026, after staff retirement; this is not a live status check at time of future reading.

| Capability | Status | Evidence / limitation |
|---|---|---|
| Public `/`, `/mattresses`, `/mattresses/gadda-pro`, `/cart`, `/checkout` | V | HTTP 200 normal mode, no cloud fallback marker. Browser hydration not verified by this check. |
| `/edge-preview/gadda-pro/` | V | HTTP 200, `X-Gadda-Delivery: edge-static`; original ad destination restored, no Razorpay redirect. |
| Dual Hyperdrive | V | `fresh:true`, both reachable, checked 2026-12-13T05:53:01.745Z (11:23:01 IST). Read-only database checks. |
| Preview intake | V/H | One controlled synthetic request was previously persisted to preview D1 and recovered to preview PG inbox. Does not prove live order promotion. |
| Production cloud COD | I/P | Separate checkout in production Worker, requires fresh dual-down health and valid snapshot. No actual live order in queue at last check. |
| Public browse fallback | I/P | Service binding and allowlisted routes installed; end-to-end outage browser test pending. |
| Price snapshot | V | 240 configurations; captured epoch 1797138136, original expiry 1797224536 (14 Dec 2026 10:32:16 IST). Always query current expiry. |
| Renewal | I/P | Local config shows `15 * * * *`; expiry had not yet advanced. Remote trigger execution and renewed expiry need proof. |
| Recovery/promotion | I/P | Zabbas companion installed by consolidated installer as reported; end-to-end priced order promotion, duplicates, notifications and replica convergence pending. |
| Resend/Turnstile | V/P | Secret names present; real production email and live checkout challenge delivery not tested. |
| Private WARP route | H | Enrolled client previously received synthetic DNS and HTTPS 307 to `/admin`; dashboard policy scope and off-network denial need re-verification. |
| Retired public staff route | V | GET with/without slash, probe and POST returned 410. No separate cloud staff secret remains. |
| Staff availability while both servers off | D | Not required after scope correction. Staff portal remains origin-dependent/private; no cloud copy. |
| Physical outage/recovery | P | No proven full shutdown sequence or paid checkout transaction. |
| Docker env inventory | V | Four containers inspected; same names set, not proof equal values. Missing Resend/VAPID/Shiprocket/WhatsApp/Meta from runtime listing. |

**Latest architecture baseline is deliberately narrower than “fully independent application.”** Public shopping continuity is implemented for selected pages and COD, but accounts, historical orders, payments, staff operations, media and other endpoints may still depend on origin. Staff downtime in a dual outage is an accepted boundary. D1 cloud intake is not synchronized everywhere automatically.

## 2. Deployment topology and ownership

```mermaid
flowchart TB
  C[Public shopper] -->|HTTPS| E[Cloudflare DNS / edge]
  E --> W[gadda-store-edge]
  W -->|healthy path / origin fetch| T[Existing public origin / tunnel]
  W -->|allowlisted safe reads fallback| M[gadda-main-storefront]
  W -->|COD, signup, metrics| DL[(D1 live)]
  W -->|read health| DH[(D1 preview health)]
  M -->|every minute| HA[Hyperdrive primary]
  M -->|every minute| HB[Hyperdrive backup]
  M -->|health snapshot| DH
  W -->|mail API| R[Resend]
  W -->|challenge verification| TS[Turnstile]
  S[Authorized employee] --> Z[WARP / Zero Trust Gateway]
  Z -->|private hostname| PT[gadda-tunnel replicas]
  PT --> N1[Nginx on Zabbas]
  PT --> N2[Nginx on Debian]
  T --> A1[Origin storefront A]
  T --> A2[Origin storefront B]
  N1 --> B1[Private staff app A]
  N2 --> B2[Private staff app B]
  HA --> P1[(PostgreSQL on Zabbas)]
  HB --> P2[(PostgreSQL on Debian)]
  A1 --> P1
  A2 --> P2
  B1 --> P1
  B2 --> P2
  P1 <-->|Spock async| P2
  A1 <-->|normal checkout| RP[Razorpay]
  A2 <-->|normal checkout| RP
  DL -->|read token / sequence cursor| REC[Zabbas recovery and promotion]
  REC --> P1
  O[Owner admin Mac] -->|Tailscale SSH| N1
  O -->|Tailscale SSH| N2
```

The diagram shows intended logical connectivity. It does not assert that the public origin chooses a healthy replica on every request, or that Hyperdrive status proves a working web origin. Private staff routing and Hyperdrive connections are distinct traffic paths. Tailscale is owner/admin access; WARP is staff access, not interchangeable VPNs. A public shopper does not need either client.

### 2.1 Inventory

| Layer | Actual name / ownership | Responsibility |
|---|---|---|
| Public application repo | `eurofoamdotin` | Next.js storefront, checkout, customer APIs, pricing and Worker source |
| Private application repo | `staff-eurofoam` | Next.js staff/admin, orders, CRM, operations, analytics, CMS |
| Production Worker | `gadda-store-edge` | Original ad/assets, newsletter, D1 COD, health-based browse routing and renewal |
| Main Worker | `gadda-main-storefront` | OpenNext bundle, restricted public browsing/asset service, read-only Hyperdrive monitor; workers.dev preview address is also present |
| QA Worker | `gadda-cloud-operations-preview` | Historical payment/transaction experiments, isolated; not production payment fallback |
| D1 live | `gadda-order-inbox-live` | COD requests, approved prices, conversion newsletter, aggregate metrics |
| D1 preview | `gadda-order-inbox-preview` | Synthetic intake, `continuity_health` |
| Hyperdrive | `HYPERDRIVE`, `HYPERDRIVE_BACKUP` | Restricted PG catalogue role; primary/backup read connections, cache disabled as previously configured |
| PostgreSQL | `gadda-pg17` on each server | PG 17 (historical 17.12), database `gadda`, schema `gadda` |
| Spock | 5.0.15 historically | Bidirectional asynchronous logical replication, `gadda_business` set |
| Physical apps | `gadda-ha-store`, `gadda-ha-staff` | Docker Compose project `gadda-live`; local ports 55015 and 55014 respectively |
| Tunnel | `gadda-tunnel` | Two connector replicas historically; private hostname route / origin connectivity |
| Reverse proxy and DNS | Nginx, dnsmasq, `gadda-private-dns.service` | Existing private HTTPS and origin DNS; keep working firewall and TLS |
| Recovery | `gadda-edge-inbox-recovery.timer` + service, primary only | Periodic D1 pull and automatic priced COD promotion companion |
| External providers | Razorpay, Resend, Turnstile, Brevo, Fast2SMS | Existing provider integrations; additional carrier/push/Meta/WhatsApp configuration to audit |

Owner-only identifiers, exact host addresses, Compose paths and D1 IDs are in `GADDA_OWNER_INVENTORY.md` (provided separately). Keep that file private. Do not confuse the primary Hyperdrive label with Spock node naming: historically Zabbas is `gadda_b`, Debian is `gadda_a`.

## 3. DFD notation and decomposition map

DFD = data-flow diagram. Rectangles are external entities; rounded nodes are processes; cylinders are persistent data stores; arrows are named data flows (not merely network connectivity). GitHub renders the Mermaid diagrams below. Level 0 is system context; Level 1 is major process decomposition; Levels 2–5 progressively refine selected processes (checkout, access, marketing, persistence/recovery). IDs are stable for this document. Deeper diagrams refine only the named parent; unaffected flows remain in their parent diagram. DFDs are logical models of reviewed code/design, not proof of live behavior.

External entities: E1 shopper; E2 staff; E3 owner; E4 Razorpay; E5 Resend and other authorized notification providers; E6 Turnstile; E7 Cloudflare Zero Trust identity service; E8 acquisition channels; E9 carrier (integration not verified). Data stores: D1 browser cart/attempt state; D2 operational PG; D3 replicated PG; D4 live D1 intake/price/marketing; D5 preview D1 health; D6 credential stores (metadata/secret binding only).

### Level 0 — context diagram

```mermaid
flowchart LR
  E1[Customer] -->|catalogue request, cart, contact, consent, payment choice| P0([0 GADDA commerce and operations])
  P0 -->|products, quotes, receipts, tracking or availability status| E1
  E2[Staff] -->|authorized login, order and CMS actions| P0
  P0 -->|orders, customers, operations dashboard| E2
  E3[Owner] -->|policies, approvals, deployments, access grants| P0
  P0 -->|health, audit, reports| E3
  E4[Razorpay] <-->|payment order, callback, verified status| P0
  E5[Notification providers] <-->|authorized send, delivery response| P0
  E6[Turnstile] <-->|challenge token verification| P0
  E7[Zero Trust] <-->|enrollment, identity and policy decision| P0
  E8[Meta / acquisition] -->|visitor, campaign context| P0
  E9[Carrier] <-->|shipment and tracking data when configured| P0
```

### Level 1 — main system processes

```mermaid
flowchart TB
  C[E1 Customer] -->|browse and cart| P1([1.0 Storefront and pricing])
  A[E8 Acquisition] -->|landing visit| P1
  P1 <-->|cart configurations| D1[(D1 Browser)]
  P1 -->|quote, selected items| P2([2.0 Checkout and payment])
  C -->|identity, terms, payment choice| P2
  P2 -->|receipt / pending status| C
  P2 <-->|payment order and result| R[E4 Razorpay]
  P2 <-->|challenge check| T[E6 Turnstile]
  P2 -->|normal order| D2[(D2 PG operational)]
  P2 -->|offline request| D4[(D4 Cloud D1 live)]
  P1 <-->|catalogue and pricing| D2
  P1 <-->|approved quote| D4
  C -->|newsletter consent| P3([3.0 Marketing and notifications])
  P1 -->|consented or permitted aggregate events| P3
  P2 -->|acknowledgement request| P3
  P3 <-->|subscriber and metrics| D4
  P3 <-->|send / result| N[E5 Providers]
  S[E2 Staff] -->|identity and actions| P4([4.0 Private operations])
  P4 <-->|policy and enrollment| Z[E7 Zero Trust]
  P4 <-->|orders, CMS, user and fulfillment data| D2
  P4 <-->|shipment / status if configured| K[E9 Carrier]
  P4 -->|dashboard and status| S
  O[E3 Owner] -->|configuration and approvals| P5([5.0 Continuity and administration])
  P5 <-->|health snapshot| D5[(D5 Preview D1)]
  P5 <-->|probe, promotion and renewal| D2
  P5 <-->|probe and replication checks| D3[(D3 PG replica)]
  D2 <-->|async logical changes| D3
  P5 <-->|queue, approved prices| D4
  P5 <-->|authorized configuration metadata| D6[(D6 Secret stores)]
  P5 -->|routing signal| P1
  P5 -->|routing signal| P2
  P5 -->|audit report| O
```

### Level 2 — refine 1.0, 2.0, 3.0, 4.0 and 5.0

```mermaid
flowchart TB
  C[Shopper] -->|URL, cart, PIN| B1([1.1 Route and render])
  D5[(D5 Health)] -->|freshness / reachability| B1
  B1 <-->|safe catalogue or bundled display| B2([1.2 Catalogue service])
  B2 <-->|read catalogue| PG[(D2 PG)]
  B1 -->|cart / product display| C
  C -->|items| B3([1.3 Server quote])
  B3 <-->|approved standard price in outage| DL[(D4 D1 live)]
  B3 <-->|normal price calculation| PG
  B3 -->|total and exact lines| C
  C -->|checkout form| O1([2.1 Determine mode])
  D5 -->|health| O1
  O1 -->|normal| O2([2.2 Existing checkout and payment])
  O1 -->|fresh both down| O3([2.3 Cloud COD intake])
  O2 <-->|payment lifecycle| R[Razorpay]
  O2 -->|order| PG
  O3 <-->|verified challenge| T[Turnstile]
  O3 <-->|approved prices / durable request| DL
  O3 -->|receipt, no payment| C
  C -->|email opt in| N1([3.1 Newsletter double opt in])
  N1 <-->|pending / confirmed record| DL
  N1 <-->|confirmation link| N[Resend]
  B1 -->|aggregate visit| N2([3.2 Conversion metrics])
  O3 -->|saved request event| N2
  N2 -->|daily counters| DL
  S[Staff] -->|enroll, connect| S1([4.1 Private network auth])
  S1 <-->|identity decision| Z[Zero Trust]
  S1 -->|private HTTPS| S2([4.2 Application authorization])
  S2 <-->|role and session| PG
  S2 -->|authorized actions| S3([4.3 Admin and operations])
  S3 <-->|order / customer / CMS / fulfillment| PG
  S3 <-->|shipment if configured| K[Carrier]
  O[Owner] -->|approval / config| H([5.1 Health and price renewal])
  H <-->|read only probe| PG
  H <-->|read only probe| PB[(D3 PG replica)]
  H -->|health row| D5
  H <-->|price approval| DL
  DL -->|new sequence rows| J([5.2 Recovery import])
  J -->|inbox journal| PG
  PG -->|eligible inbox| P([5.3 Promotion and replication])
  DL -->|historical approved snapshot| P
  P -->|operational order / review| PG
  PG <-->|async Spock| PB
  O -->|authorized deployment and credential operations| G([5.4 Admin control])
  G <-->|names, scopes and secure references| V[(D6 Secret stores)]
  G -->|audit / checks| O
```

### Level 3 — refine the public routing, checkout, WARP and recovery boundaries

```mermaid
flowchart TB
  C[Shopper] -->|request| R1([1.1.1 Route allowlist and host check])
  R1 -->|ad or optimized assets| A([1.1.2 Existing static campaign])
  R1 -->|normal safe browse| O([1.1.3 Origin GET / HEAD])
  H[(D5 Health)] -->|fresh dual-down / other| R1
  R1 -->|fresh dual-down safe browse| E([1.1.4 Main Worker service binding])
  O -->|public read 5xx / selected static 404| E
  E -->|bundled catalogue, edge assets, no auth forwarding| C
  A -->|original ad| C
  O -->|origin content| C
  C -->|cart item identity| Q([1.3.1 Quote by mode])
  Q <-->|normal server repricing| PG[(D2 PG)]
  Q <-->|outage approved list| DL[(D4 D1 live)]
  Q -->|total and lines| C
  R1 -->|checkout| M([2.1.1 Health decision])
  H --> M
  M -->|not confirmed dual-down| NP([2.2.1 Normal origin checkout])
  NP <-->|create / verify / webhook| RP[Razorpay]
  NP <-->|persist order| PG
  M -->|confirmed dual-down| CP([2.3.1 Offline COD page])
  DL -->|valid price list| CP
  CP -->|only COD / review details| C
  C -->|explicit COD, consent, no prior payment, token| IN([2.3.2 Validated intake])
  IN <-->|challenge| TS[Turnstile]
  IN <-->|quote and idempotent save| DL
  IN -->|202 pending receipt| C
  IN -->|mail acknowledgement| RS[Resend]
  S[Employee] -->|approved email and enrolled client| WA([4.1.1 WARP enrollment and routing])
  WA <-->|policy| Z[Zero Trust]
  WA -->|private hostname HTTPS| ST([4.2.1 Existing staff login])
  ST <-->|account and role| PG
  ST -->|authorized session| S
  DL -->|sequence data| RR([5.2.1 Primary-only pull])
  RR -->|deduplicated journal| PG
  PG -->|unprocessed real rows| PP([5.3.1 Validate and promote])
  DL -->|snapshot by hash| PP
  PP -->|new order or review exception| PG
  PG <-->|replication| PB[(D3 PG replica)]
```

### Level 4 — refine the critical transactions and authorization

```mermaid
flowchart TB
  B[Browser] -->|items, details, agreed snapshot, total, request key, token| A([2.3.2.1 Same origin / JSON / size / rate checks])
  A -->|normalized delivery contact, explicit terms| V([2.3.2.2 Verify Turnstile])
  V <-->|siteverify, hostname and action| T[Turnstile]
  V -->|valid challenge| I([2.3.2.3 Check idempotency fingerprint])
  I <-->|lookup existing request| D[(D4 D1 live)]
  I -->|same payload already saved| R([2.3.2.6 Receipt])
  I -->|new key| H([2.3.2.4 Check fresh outage and exact quote])
  S[(D5 Health)] -->|fresh both down| H
  D -->|approved snapshot / expiry / lines| H
  H -->|validated customer and total| W([2.3.2.5 Durable insert and reread])
  W <-->|unique request key| D
  W -->|stored reference| R
  R -->|202 pending request; no payment| B
  W -->|first insert only| M([3.1.1 Acknowledge and aggregate])
  M -->|mail if supplied| E[Resend]
  M -->|metric| D
  O[Owner] -->|approved staff email| P([4.1.1.1 Device enrollment permission])
  P <-->|allow / OTP| Z[Zero Trust]
  U[Employee] -->|organization and OTP| P
  P -->|enrolled client| G([4.1.1.2 Private hostname / Gateway policy])
  G <-->|route decision| Z
  G -->|TLS to Nginx and private app| L([4.2.1.1 Existing app auth])
  L <-->|account role| PG[(D2 PG)]
  L -->|role-scoped session| U
  D -->|next sequence batch| C([5.2.1.1 Import to inbox])
  C -->|journal and cursor| PG
  PG -->|real eligible unprocessed rows| X([5.3.1.1 Validate archived price and identity])
  D -->|snapshot by hash| X
  X -->|valid candidate| Y([5.3.1.2 Atomic PG promotion])
  Y <-->|duplicate / payment conflict / insert| PG
  X -->|invalid candidate| J([5.3.1.3 Review record])
  Y -->|ambiguous match| J
  J -->|exception| PG
  PG -->|replicated operational order| P2[(D3 PG replica)]
```

Reject paths in the checkout refinement: malformed/cross-origin body, bad token, invalid PIN, out-of-range quantities, same key with different fingerprint, changed/expired prices, stale/healthy state or failed durable write return a non-success response; never acknowledge an unsaved order. Staff denied by WARP policy, Gateway or application auth receives no private data. Promotion errors leave the source journal intact for investigation.

### Level 5 — refine the atomic persistence, renewal, and health logic

```mermaid
flowchart TB
  H0([5.1.1 Scheduled health probe]) -->|parallel volatile SQL| A[(PG Zabbas)]
  H0 -->|parallel volatile SQL| B[(PG Debian)]
  A -->|success / catalogue count| H1([5.1.2 Timestamp and publish])
  B -->|success / catalogue count| H1
  H1 -->|checked_at, primary_ok, backup_ok| D5[(D5 Health row)]
  Q([5.1.3 Renewal cron]) -->|read fresh health| D5
  Q <-->|current approved snapshot| D4[(D4 Live D1)]
  Q <-->|catalogue key set and batched exact quotes| N[Normal production API]
  Q -->|only unchanged prices / conditional expiry update| D4
  D4 -->|sequence and payload| R1([5.2.1.1a Pull next batch])
  R1 -->|source + sequence unique import| J[(PG inbox)]
  J -->|eligible request| R2([5.3.1.1a Check identity, flags, snapshot hash, acceptance time])
  D4 -->|approved snapshot by hash| R2
  R2 -->|recompute quoted lines and total| R3([5.3.1.1b Exact price validation])
  R3 -->|valid candidate| R4([5.3.1.2a Begin PG transaction and lock key / phone])
  R4 <-->|existing key, deterministic ID, potential same-phone order| A
  R4 -->|no conflict| R5([5.3.1.2b Insert order ON CONFLICT DO NOTHING])
  R5 -->|commit once| A
  A -->|logical replication| B
  R2 -->|invalid| RV([5.3.1.3 Review])
  R3 -->|invalid total or lines| RV
  R4 -->|possible duplicate or payment| RV
  RV -->|review marker; preserve source| J
```

Atomic D1 intake (refinement of 2.3.2.5): `INSERT INTO order_requests ... ON CONFLICT(request_key) DO NOTHING`, then read back and compare `payload_hash`. Only the first new insert schedules mail and metrics. The retry fingerprint includes normalized contact/notes, canonical cart identities, snapshot hash and total; a newly generated challenge token is not part of the fingerprint. Preserve that contract. Atomic PG promotion is not a distributed transaction with both servers: the primary-only companion uses advisory locks and uniqueness on the local PostgreSQL instance, with asynchronous replication afterwards. Do not run a second uncontrolled promoter or assume global serializability.

## 4. Detailed runtime behaviour and routing

### 4.1 Normal mode

- `gadda-store-edge` handles the original ad and optimized assets. The public shopping path normally goes to the existing origin. `fetch(request)` in the Worker is intentional origin forwarding; do not blindly replace it with recursive self-fetch or a redirect to workers.dev.
- Existing Next.js `/checkout` renders payment availability from existing runtime configuration. Browser uses the `nova-cart` localStorage structure; `/api/quote` reprices on the server. Never rely on cart display prices to decide charges. Original checkout builds a persisted order before starting Razorpay; existing create/verify/webhook endpoints must be preserved.
- Public payment API routes are not rerouted into a synthetic preview intake. Normal origin authentication, callbacks, account, media and other non-allowlisted functions remain origin-owned. Check route matching, cookie scope and RSC/asset versions before any cutover.
- Normal storefront role may use `DATABASE_URL` against its local PG and staff role its local PG. Replication is not a connection pool failover policy. Read-only Hyperdrive catalogue access is not permission to insert live orders.

### 4.2 Production Worker route and entry-point contract

| Source / config | Role |
|---|---|
| `edge/wrangler.continuity-complete.json` | Current consolidated production config after retirement patch; verify exact remote version before deploying |
| `edge/worker-continuity-complete.mjs` | Public route orchestration, health check, service binding fallback, deny rule, scheduled renewal |
| `edge/worker-conversion-complete.mjs` | Original ad delivery, homepage popup, newsletter and aggregate metrics |
| `edge/worker-offline-cod-complete.mjs` | Real cloud COD UI, pricing, submit, persistence, acknowledgement |
| `edge/worker-renew-cod.mjs` | Revalidate catalogue and quote rows, extend unchanged snapshot |
| `edge/wrangler.cod-live.json` | Historical intermediate config; not normal deployment target |
| `edge/wrangler.generated.json`, `edge/worker.mjs` | Older narrow asset/campaign path; preserve as historical source, do not blindly redeploy over consolidated Worker |
| `wrangler.jsonc`, `edge-main-entry.mjs`, `.open-next/worker.js` | Main Worker preview / service binding entry |
| `edge-continuity-health.mjs` | Health helper and snapshot state |
| `build-edge.py`, `deploy-edge.py` | Main Worker build/deploy guards (preview only; no production routes) |

Production route families from the installer: exact `gadda.store/`; `/edge-preview/*`; `/products/_optimized/*`; `/checkout*`; `/mattresses*`, `/cart*`, `/compare*`, `/sleep-quiz*`, `/size-guide*`, `/policies/*`; `/api/pincode*`, `/api/quote*`; `/_next/static/*`, `/_next/image*`; `/products/*`, `/fonts/*`, `/layers/*`, `/home/*`, `/3d/*`, `/icons/*`; known favicon/logos; the retired staff prefix solely for 410. The route wildcards are broader than the handler's strict path/method allowlist. Do not infer that all routes, all subdomains or `www.gadda.store` are supported by this exact-host Worker. The actual dashboard route list must be checked before deployment.

On safe public GET/HEAD, fallback may occur when both DBs are freshly down, origin fetch throws, origin response is 5xx, or selected `/_next/static/` is 404. The Worker calls `MAIN_STOREFRONT` service binding with forced offline catalogue mode, removes cookies/authorization/Access assertion from forwarded request, removes `Set-Cookie` in response, uses private/no-store and `X-Gadda-Continuity: cloud-public`. Main preview wrapper adds `X-Gadda-Runtime: cloudflare-edge` and `X-Robots-Tag: noindex, nofollow`; inherited noindex on production fallback is a risk to review. Do not automatically retry unsafe requests. `/api/quote` is explicitly handled as a POST in a confirmed outage using approved D1 prices and rate/origin checks. Checkout path is handled separately.

### 4.3 Health state and failure matrix

`gadda-main-storefront` cron `* * * * *` (UTC; every minute). It probes both Hyperdrive bindings in parallel, using `SELECT clock_timestamp() AS checked_at, (SELECT count(*) FROM gadda.store WHERE id=1) AS catalogue_rows`. It stores `continuity_health` in preview D1, using millisecond `checked_at`, two reachability flags and catalogue counts. Freshness window is 150,000 ms (2.5 minutes). A successful query can have zero catalogue rows; it does not prove prices, writer role, availability of app origin or payment gateway. Connect/query timeouts are bounded. The public preview health endpoint `GET /__edge-payment-health` reports only status, no credentials. `previewOnly:true`, `liveOrdersEnabled:false` refer to the main preview intake, not the separate production COD implementation.

| Physical / observed state | Actual implemented routing / desired result | What can still fail |
|---|---|---|
| Both DBs reachable, origins healthy | Normal origin shopping, Razorpay and normal COD | Provider/payment failures, app bugs, replication conflicts |
| Primary reachable, backup down | Normal origin checkout; safe read fallback if origin read fails | Healthy DB alone does not guarantee origin points to it |
| Primary down, backup reachable | Normal origin checkout remains selected; backup origin is intended to serve | Tunnel routing and local app/write failover not proven; recovery promoter is primary-only |
| Both confirmed unreachable, valid prices | Safe public browse via Main Worker; COD-only page, D1 requests and optional Resend | Browser/asset compatibility, stale display catalogue, PIN/stock verification, provider/D1 availability |
| Both confirmed unreachable, expired/missing snapshot | Browse fallback; new cloud checkout returns 503, no guessed amount or payment | Sales paused until new approval or valid renewal |
| Missing/stale/future health or D1 health read fails | **Not** confirmed dual-down; cloud COD new submissions denied; existing checkout fetch may fail | Health status JSON may recommend `cod_only` even when stale; production requires fresh evidence |
| Web origin down but DB still up | Safe public GET fallback can occur; checkout may remain unavailable | Need separate origin/write readiness if improving; not automatic COD today |
| Razorpay unavailable but DB/origin up | Policy: do not offer new online payment; retain normal COD. Current wrapper does not probe Razorpay | Existing app behaviour / provider-outage switch not verified |
| Cloud D1 unavailable | No acknowledged offline order unless durable save/readback succeeds | Recovery paused, health may become unknown |
| Resend unavailable | Order remains stored; email may fail | No guaranteed retry or delivery; browser receipt is primary evidence |
| Either server restored | After next fresh healthy snapshot normal checkout selected | WARP/replication/app readiness and pending recovery separate |
| Both servers restored | Normal origin + Zabbas recovery, then Spock replication | Check queues, conflicts, replication lag, payment reconciliation |

Staff portal remains private and depends on live physical infrastructure. During both-off state staff cannot use that app. This is intentional after the owner rejected a separate cloud staff dashboard. Do not “fix” by publishing an alternate public admin endpoint. A future privately protected cloud staff redesign would require a separately approved project.

### 4.4 Live COD path

`/checkout` or `/checkout/` uses normal origin except for a fresh confirmed dual-down state. In that state, GET returns the standalone pay-on-delivery UI with `X-Gadda-Checkout: cod-continuity`; Next.js RSC navigation gets 503 and `reload-required` (full-page load required). Endpoints under `/checkout/__cod/`: `style.css`, `client.js`, `prices`, `submit`. Prices endpoint reads the latest approved list. No live outage override query parameter is permitted for new orders.

The browser reads supported items from `nova-cart`, allows selecting approved standard configurations, and uses `gd-cod-continuity-attempt` to retain a retry key. The implementation also checks unresolved ordinary checkout attempt state; inspect actual browser code before changing it. This is client-side mitigation, not complete payment reconciliation across devices. Require explicit confirmation that no prior online payment was attempted. Server checks same-origin JSON, body <= 32 KiB, rate limit, challenge success with hostname `gadda.store`, action `order`, valid contact and terms, delivery prefix `78`, `793`, or `794`, quantities 1–10 per item and at most 20 items. These prefixes are a serviceability screen, not a promise that every PIN is deliverable. Custom sizes excluded. Server compares snapshot and quoted total to the authoritative D1 price map. The price cap and integer arithmetic prevent invalid or overflow amounts. No payment is collected.

Receipt is HTTP 202 with a `GD-RQ-<uuid>` reference and pending flag. Persist `test:false`, `payment:pay_on_delivery`, `acceptTerms:true`, `continuity:cod`, `autoPromote:true`, `noPriorPayment:true`, `quotedTotal`, `quotedLines`, `priceSnapshot`, customer and items. `requiresReview:true` remains in payload; fulfillment is not automatic. Only after durable save/readback should the UI acknowledge and clear cart. A new request may trigger Resend acknowledgement and aggregate counter; provider delivery does not control persistence. Never promise final delivery or charge a customer based on an unacknowledged request.

### 4.5 Approved pricing and renewal

`gadda_cod_prices.py` captured the actual production `/api/storefront-catalog` and `/api/quote` standard configuration prices, 240 rows, then owner typed `APPROVE`. Snapshot SHA-256 from original verification: `b866b9273b9051e9099ad2e2fdf9cdde6bf3e51d5dc67637a1828197fcc29d89`. Snapshot stores canonical configuration key `(slug,size,height,variant)` and unit price in INR. Normal pricing code lives in `src/lib/mattress-pricing.ts`, `src/lib/orders.ts`, `src/lib/store.ts` and product/size definitions. Normal production calculation and cloud-approved table are related but distinct sources. No browser-supplied prices; no price invention based on defaults. Offline display may be bundled, so verify displayed amount versus authoritative quote.

Renewal cron `15 * * * *` UTC. If current valid health has at least one DB and expiry is within 18 hours, fetch live catalogue, enumerate exact standard keys, reprice batches of 20 via production quote API, compare each quantity/unit/line total and aggregate, verify catalogue/health again, then conditional `UPDATE` expiry to now + 86400 seconds. Changed keys, changed price or fetch failure defer renewal. Owner must approve a new snapshot for price changes. Existing expiry is updated in place; this is not a full append-only approval audit. Actual cron execution, Worker-to-origin fetch behaviour and renewed timestamp are still pending proof. Do not extend offline price validity indefinitely without source validation. Preserve previous snapshots needed for accepted order recovery.

### 4.6 Marketing and notifications

Keep original Meta ad destination `/edge-preview/gadda-pro/` and static content. No generic Razorpay redirect. Homepage Worker injects a dismissible newsletter UI on appropriate HTML; this can work with cloud-served homepage as well. Email signup uses Turnstile, same-origin and rate limits, hashed token pending record, Resend confirmation and explicit confirmation POST; confirmed consent is distinct from email entered. Daily aggregate conversion metrics respect the implemented DNT/GPC controls (not a proof of complete legal compliance). Do not use raw click IDs or contact information for analytics logs; preserve customer consent. Newsletter synchronization into the existing PG marketing tables, unsubscribe completeness and promotional campaigns are not proven; do not start campaigns until consent/unsubscribe/suppression are verified. Cloud COD acknowledgement uses Resend with a request-specific idempotency key; normal order notification providers remain separate.

## 5. Data stores, replication and recovery contract

### 5.1 Data dictionary

| Store | Object | Key / content | Ownership and caveat |
|---|---|---|---|
| Browser | `nova-cart` | item ID, product slug, size, height, variant, display price, quantity | Untrusted input. Never financial authority. |
| Browser | `gd-cod-continuity-attempt` | fingerprint, request key | Retry guard, not a global payment ledger. No customer secrets should be placed in URLs. |
| PG | `gadda.store` | singleton `id=1`, `data` JSONB, updated timestamp | CMS catalogue, may be empty; default display catalogue exists. |
| PG | `gadda.orders` | `id`, `created_at`, `status`, `customer_id`, `phone`, `pincode`, integer `total`, unique `idempotency_key`, `data` JSONB | Canonical operational order. Data contains customer, lines, status/history/payment. |
| PG | `gadda.customers` | ID, unique email, phone/mobile, password hash, verification timestamps | Account identity; offline guest order need not create a customer account. |
| PG | `gadda.admins` | ID, unique username, salt/hash, role `owner` or `admin` | Existing staff app authentication; never copy hashes to public D1. |
| PG | `gadda.shipments` | order_id, data, carrier status/events/ETA | Shiprocket schema support; carrier config and replication not confirmed. |
| PG | `gadda.meta` | key/value/at | Ops config (`ops`), other settings; inspect exact keys. |
| PG | `gadda.events` | event ID/time/type, visitor/session/customer identifiers, product/path/data | Normal analytics; privacy and retention required. |
| PG | `gadda.consent_receipts` | receipt/version, analytics/marketing, timestamp, source | Consent evidence. |
| PG | `gadda.subscribers`, `gadda.newsletter_members` | email, consent, opt-in/opt-out/token metadata | Existing PG marketing data; not the same table as cloud newsletter. |
| PG | `gadda.callbacks` | contact, requested time, message, acquisition, status | Normal callback lead workflow, origin-dependent. |
| PG | `gadda.media` | filename, MIME, bytes, timestamp | CMS uploaded media may not be present in bundled cloud assets. |
| PG staff | `gadda.admin_push_devices` | endpoint, admin ID, `p256dh`, `auth` | Existing subscriptions; private. VAPID pair needed to send; exact runtime names unverified. |
| PG primary | `gadda.edge_order_inbox_preview`, `gadda.edge_order_inbox_live` | source, seq, unique id, request_key, payload_hash, payload JSONB, created_at | Recovery journal; not itself operational orders. Keep preview/live isolated. |
| PG primary | `gadda.edge_cod_promotion_review` | ID, reason, timestamp | Exceptions, RLS enabled. Review flow/visibility must be verified in actual staff tooling. |
| D1 live / preview | `order_requests` | autoincrement `seq`, unique `id`, unique `request_key`, `payload_hash`, `payload`, `created_at` | Separate databases; live request is durable before acknowledgement. Never delete journal to “reset”. |
| D1 live | `cod_approved_price_snapshots` | SHA-256, captured/approved/expiry epoch seconds, payload JSON | Approved exact standard prices; retain old versions for recovery. |
| D1 live | `conversion_newsletter` | email, token_hash, requested/expiry/confirmed state metadata, source | Double opt-in pending vs confirmed. |
| D1 live | `conversion_metrics` | day, event, source, n | Aggregate counters; not raw customer event ledger. |
| D1 live | `conversion_mail_budget` | day, n | Newsletter send budget; inspect limit before changing. |
| D1 preview | `continuity_health` | id=1, checked_at (ms), primary_ok, backup_ok, catalogue row counts | Freshness decision, not payment/write readiness. |

RLS was enabled on core PG tables in the audited schema. Actual grants, role-specific policies, and FDW write access must be verified before use. Never disable RLS globally to make a staff or recovery query pass. Browser, cloud D1, PG A and PG B are distinct trust boundaries.

### 5.2 PostgreSQL replication

Historical replication set `gadda_business`: `store`, `orders`, `customers`, `events`, `callbacks`, `admins`, `consent_receipts`, `meta`, `media`, `subscribers`, `admin_push_devices`. The audit/history did not establish replication membership for `shipments`, `newsletter_members`, or the new inbox/promotion tables. Treat those as unconfirmed or primary-local until checked. Historical matching counts (one order, zero customers, 536 events, two callbacks, one admin, 57 consent receipts, zero store rows) were point-in-time observations, not a full reconciliation. Do not use equal counts as a proof of equal row contents. Asynchronous multi-writer Spock can lag, conflict or replay; unique IDs, sequences, conflict policy, restart convergence and schema parity need operational monitoring. Never rebuild or re-seed a node without an approved recovery procedure and backup.

### 5.3 Recovery and automatic promotion

- Existing root-managed recovery config: `/etc/gadda-edge-inbox-recovery.json` (private, mode 0600; never cat it into logs). It contains D1 read-only token, account and source IDs. `/usr/local/sbin/gadda-edge-inbox-recovery.py` polls remote D1 and imports sequence-ordered rows into the matching PG inbox on Zabbas. `gadda-edge-inbox-recovery.timer` runs approximately every 2 minutes. Historical synthetic import was successful.
- Consolidated installer adds `/usr/local/sbin/gadda-cod-promote.py` and `/etc/systemd/system/gadda-edge-inbox-recovery.service.d/90-cod-promotion.conf` with `ExecStartPost=/usr/bin/python3 /usr/local/sbin/gadda-cod-promote.py`, `TimeoutStartSec=300`. Same existing recovery token and service, no new Docker image. Verify file presence and timer on primary; do not install on backup unless a separately designed single-leader/fencing mechanism exists.
- Companion reads batches of up to ten unprocessed, auto-promote-authorized live inbox rows. It requires real `GD-RQ-...` identity, correct request-key format, `test:false`, pay-on-delivery, accepted terms, `autoPromote:true`, `noPriorPayment:true`, `continuity:cod`, supported contact and PIN. It loads snapshot by hash, verifies canonical SHA-256 and acceptance time against approved/expiry timestamps, recomputes every line and total, and rejects mismatches. It keeps the accepted price, not a later current quote.
- Promotion constructs a deterministic `GD-YYMMDD-<16 hex>` order ID from original request ID, records existing `request_key` as unique idempotency key, inserts guest order with current first Ops stage (fallback `new`), notes and history. Local PG transaction locks key and phone, checks existing order/possible same-phone order in last 24h or unresolved online payment, then uses `ON CONFLICT DO NOTHING`. Conflicts and invalid rows enter `gadda.edge_cod_promotion_review`; retain original request and investigate. No payment creation, no customer message sent by promoter, no automatic fulfillment. Existing application-side `createOrder` side effects (notifications, customer linkage etc.) are not automatically inherited by direct SQL. Existing staff review code must not independently create a second order for the same request. Re-check staff permission and UI before using manual reconciliation.
- Spock should carry `gadda.orders` changes to Debian; end-to-end proof pending. Recovery runs only on Zabbas, so Debian-only mode may preserve normal shopping but does not drain the cloud recovery queue until Zabbas returns. D1 queue count is not proof of backlog: it includes durable historical rows. Cross-check request keys against canonical orders/review records; do not delete D1 records after importing without an approved retention policy.

## 6. WARP / Zero Trust: architecture, rationale, onboarding and offboarding

### 6.1 Design rationale and route

WARP (Cloudflare One Client) gives authorized staff a private network path without opening a public admin endpoint or requiring employee SSH/Tailscale/database access. The established staff private hostname is `staff.gadda.store`, HTTPS port 443, app path `/admin`. The route is: enrolled client -> Cloudflare Gateway synthetic address -> private hostname route over `gadda-tunnel` -> private LAN HTTPS listener on a connector host -> Nginx -> staff container on `127.0.0.1:55014`. Local dnsmasq provides origin DNS. Firewall restricts the private listener; inspect current rules and source ranges instead of assuming a particular rule. Two connectors historically share the tunnel. Public `gadda.store` stays accessible without WARP. Tailscale is for owner administration/SSH; its routing can conflict with WARP on the Mac. Do not globally disable split-tunnel/security protections to make both VPNs work. Use separate profiles/sessions or a deliberately tested split-tunnel rule if needed.

**Two authorization layers:** Zero Trust device enrollment is permission to join the organization's network; it does not create a staff account or automatically confine all network traffic to GADDA. Application authorization/Gateway policies must enforce access to the staff resource only; existing application login and role checks still apply. WARP provides network reachability, not a bypass of normal staff login. The owner rejected ONLY a new, separate cloud staff Basic Auth system. Exact private Access policy enforcement is not independently verified, so verify existing policies before granting additional users. Do not invent a new public DNS record, public tunnel route, or wildcard Access Allow.

### 6.2 Administrator — add an employee

1. Open [Cloudflare Zero Trust](https://one.dash.cloudflare.com/) in the existing account. Confirm the existing organization/team from the owner inventory; do not rename it.
2. Go to **Team & Resources → Devices → Management → Device enrollment permissions → Manage** (dashboard wording may change). Inspect the current Allow policy; add the employee's exact email to its appropriate `Include: Emails` selector, retaining the existing authorized users. Never grant Everyone or all Gmail users. Confirm One-time PIN is an allowed login method if that is the existing setup.
3. Inspect the assigned device profile and split-tunnel configuration. Private hostname synthetic IP ranges must be routed through WARP as required by the current Cloudflare private-hostname configuration. Do not replace working profiles; confirm the employee gets the intended profile. The working historical DNS reply was in `172.64.128.0/20`, e.g. `172.64.131.92`; it is synthetic and may change. Do not pin a specific returned address or map it to loopback.
4. Inspect **Access controls → Applications** and Gateway policies. The desired authorization is a private self-hosted app for `staff.gadda.store:443`, approved individual emails, authentication through Cloudflare One Client when supported, and clientless access disabled where WARP is mandatory. Verify existing configuration rather than automatically create a duplicate app. If not configured, request owner-approved narrowly scoped change, review other private routes, test with least privilege. A user may enroll using a controlled personal or work email; they do not need a Cloudflare customer account.
5. Create an individual GADDA application account using supported existing `/admin` user management; audited paths include `/api/admin/users` and `gadda.admins`. Inspect role checks, password hashing and UI in current staff source. Supported schema historically has `owner` and `admin`; floor operations have separate name/PIN flow. Do not insert plaintext passwords, create guessed hashes, share an owner login, or grant database access to employees.
6. Have employee follow the client instructions below. Confirm their identity/device appears in Zero Trust after enrollment. Test intended business role, no access to other private resources, and no staff reachability with WARP disconnected. Public shopping must still work without WARP.

### 6.3 Employee instructions (share only this subsection and approved team name)

- Install the latest stable [Cloudflare One Client](https://developers.cloudflare.com/cloudflare-one/team-and-resources/devices/cloudflare-one-client/download/). Open account settings, select login/enroll in an organization, enter the exact team name provided by the owner, then the exact approved email. Retrieve the emailed one-time PIN privately and complete enrollment.
- Connect the organization-enrolled WARP client (consumer WARP alone is insufficient). Open `https://staff.gadda.store/admin`; use the employee's individually assigned existing GADDA credentials. Keep WARP connected while working. Do not share OTPs, credentials, devices, or request SSH, Tailscale or database access.
- If no OTP arrives, verify spelling, allowed identity method and spam folder. If portal opens but login fails, diagnose GADDA account separately. If both servers are off, staff may be unavailable; report to owner, do not use an alternative public admin URL.

### 6.4 Offboarding and troubleshooting

Remove approved email from enrollment and application policies (and any equivalent groups); revoke Zero Trust sessions and registered devices; disable existing GADDA account/invalidate sessions as supported; verify access denied; rotate only shared/disclosed credentials as necessary. Do not change organization name or bulk-remove all devices.

Owner or staff can run on macOS:

```bash
warp-cli status
dig @127.0.2.2 staff.gadda.store A +short
curl -I --connect-timeout 10 https://staff.gadda.store
```

Expected on a working enrolled client: synthetic DNS address, valid TLS, historically HTTP 307 to `/admin` or authenticated application response. A `127.0.0.1` DNS reply was wrong for this setup. On physical servers inspect `docker ps`, `docker logs --tail 100 gadda-tunnel`, `systemctl status gadda-private-dns.service`, Nginx/dnsmasq configs, listener binding, tunnel replica status and firewall. Historical QUIC IPv6 “network is unreachable” messages are diagnostic clues, not a reason to disable TLS verification or rewrite the tunnel. Keep clients updated; earlier dashboard showed a critical client update warning. Confirm current official docs if UI differs.

## 7. Environment variables and integration architecture

The four execution surfaces are local Mac development, Zabbas Docker runtime, Debian Docker runtime, and Cloudflare Workers (production and preview). Identical integration intent does **not** mean one credential is blindly copied to every surface. Keep same appropriate production session signing keys across replicas only when design requires interoperable sessions; verify compatibility and scope. Keep database connection strings/node addresses local, separate development/test payment keys from live, and keep privileged credentials out of the public Worker. Store a recoverable encrypted master copy of newly created keys in the owner's approved vault. Existing secrets uploaded to Cloudflare are write-only through normal management UI/CLI; cannot recover original plaintext from a secret name. Do not rotate active keys merely because local files are missing.

### 7.1 Actual Docker environment audit (all four containers)

Observed `SET` for these names on both storefront and staff containers, both servers:

```text
ADMIN_SESSION_SECRET
ADMIN_SITE_URL
BREVO_API_KEY
CMS_DATA_DIR
CUSTOMER_SESSION_SECRET
DATABASE_SSL
DATABASE_URL
FAST2SMS_API_KEY
GADDA_ALERT_FROM
GADDA_ALERT_TO
GADDA_APP_ROLE
GADDA_OTP_ENABLED
GADDA_OTP_SECRET
HOSTNAME
NODE_ENV
NODE_VERSION
PATH
PORT
PUBLIC_SITE_URL
RAZORPAY_KEY_ID
RAZORPAY_KEY_SECRET
RAZORPAY_WEBHOOK_SECRET
TURNSTILE_ENFORCE
TURNSTILE_SECRET_KEY
TURNSTILE_SITE_KEY
YARN_VERSION
```

This was a presence-only inspection of Docker `Config.Env`, not a test of secret validity or proof that values match. It did not inspect every filesystem secret or Compose `env_file`. Resend, Web Push/VAPID, Shiprocket, WhatsApp and Meta-specific keys were absent from this runtime listing. Some functionality may not require those providers on a given runtime; verify source and actual purpose before injecting anything. Brevo/Fast2SMS exist in normal origin configuration, do not remove them merely because cloud Resend was added. No environment synchronization has yet been performed.

### 7.2 Mac / Next.js env resolution

For `npm run dev`, Next.js resolves already-exported `process.env` first, then `.env.development.local`, `.env.local`, `.env.development`, `.env`; first defined value wins. Production uses the production equivalents. `NEXT_PUBLIC_*` values may be inlined at build time: keep secrets out of that prefix. Local `npm run dev` runs Next.js, not the production edge wrapper; newsletter injection and live COD Worker are not automatically executed. An old `.env.development.local` definition can override `.env.local`. Owner reported local files incomplete; exact values/duplicates not inspected in this handover. Do not start local development with unrestricted live production write credentials unless deliberately approved.

### 7.3 Integration mapping and audit status

| Integration | Next.js / physical origin | Production Worker | Required action / caveat |
|---|---|---|---|
| Resend | Candidate `RESEND_API_KEY`, `RESEND_FROM_EMAIL`; confirm exact consumers in each repo | secret `CONVERSION_RESEND_KEY`; var `CONVERSION_FROM=admin@eurofoam.in` | Prompt-entered key uploaded as secret; temporary file removed; not added to local env. Existing local key may differ. Verify sending domain, live delivery and scoped key. |
| Turnstile | `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `TURNSTILE_ENFORCE` observed; do not assume `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is the consumed name | `CONVERSION_SITE_KEY`, secret `CONVERSION_TURNSTILE_SECRET` | Main preview also used `GADDA_LIVE_TURNSTILE_SITE_KEY`, `GADDA_LIVE_TURNSTILE_SECRET`. Verify allowed hosts, action, real challenge. |
| Razorpay | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | No production cloud payment credentials required for COD-only fallback | Keep live origin Standard Checkout and signature verification. QA test keys are isolated. |
| PostgreSQL | `DATABASE_URL`, `DATABASE_SSL` | `HYPERDRIVE`, `HYPERDRIVE_BACKUP` resource bindings, not plaintext vars | Restricted `gadda_edge` read role, TLS; do not grant arbitrary writes. |
| Brevo / SMS | `BREVO_API_KEY`, `FAST2SMS_API_KEY`, `GADDA_ALERT_FROM`, `GADDA_ALERT_TO` | Not established in production edge | Existing provider config retained. |
| Admin/customer sessions | `ADMIN_SESSION_SECRET`, `CUSTOMER_SESSION_SECRET`, `GADDA_OTP_SECRET`, `GADDA_OTP_ENABLED` | Not for public fallback; no staff auth | Keep existing staff/user login policy; no public secret mirroring. |
| Web Push | VAPID public/private/subject names must be discovered in staff source; not in observed runtime | No new cloud staff push | Existing `admin_push_devices`; do not regenerate VAPID pair unnecessarily (invalidates subscriptions). |
| Shiprocket | Actual variable names must be found in staff shipment module; absent observed runtime | Not part of cloud COD | Existing shipment functionality may be inactive. Do not guess credentials or create shipments. |
| Meta / WhatsApp | Exact variables/credentials and integrations unverified; campaign acquisition is separate | Aggregate ad metrics, not proof Meta CAPI / WhatsApp API configured | Audit source first; no unsolicited outreach. |
| D1, service binding | Not `.env` variables | `CONVERSION_DB` live, `COD_HEALTH` preview, `MAIN_STOREFRONT`, `CONVERSION_ASSETS`, `CONVERSION_LIMIT` | Main Worker: `ORDER_INBOX`, `LIVE_ORDER_INBOX`, `ASSETS`, `INTAKE_LIMIT`. Resource bindings convey permission. |

Main Worker flags observed: `GADDA_EDGE_RUNTIME=true`, `GADDA_APP_ROLE=storefront`, `GADDA_INTAKE_MODE=preview`, `GADDA_LIVE_INTAKE=disabled`, `GADDA_PREVIEW_REAL_SECURITY=true`. Do not set preview live-intake enabled to “fix” separate production COD. Main wrapper permits preview reads and synthetic intake; write APIs remain guarded. Production Worker secret presence does not demonstrate sender authorization. No active master credential vault was established in the conversation; a vault is a recommended next step, not existing infrastructure.

### 7.4 Secure inventory procedures

Run on each server (after owner logs in via Tailscale SSH). Output names and state only:

```bash
sudo docker inspect gadda-ha-store gadda-ha-staff | python3 -c '
import json,sys
for c in json.load(sys.stdin):
 print(c["Name"])
 for x in sorted(c["Config"].get("Env",[])):
  k,_,v=x.partition("="); print(k,"SET" if v.strip() else "EMPTY")
'
```

On Mac, from each repo root, use `rg -o --no-filename 'process\.env\.[A-Z][A-Z_0-9]+' src | sort -u` plus review destructuring and dynamically accessed env names. List only `.env` variable names, not values. Check Compose config file labels, `env_file`, shell injection and source consumers; avoid printing `docker compose config` or whole `docker inspect` output (contains secret values). Wrangler `secret list` returns names, not values. To compare secret equality across runtimes, compute comparison locally in a trusted process and report only MATCH/DIFFERENT; do not publish hashes of low-entropy secrets. Transfer recovered keys securely into approved encrypted vault / local protected files; confirm permissions and `git check-ignore` before writing. Never use a CLI argument containing a secret. Make a rolling container recreation only if owner explicitly approves and after actual Compose env mapping is understood. Do not modify the working private staff infrastructure as collateral damage of public Worker configuration.

## 8. Architecture decision records (ADR)

| ID | Decision and rationale | Rejected / consequence |
|---|---|---|
| ADR-001 | Keep two repos with clear public-commerce vs private-operations boundaries. Share contract, not secrets. | One public staff app or mixed routing exposes private data. |
| ADR-002 | Preserve self-hosted two-node PostgreSQL and Spock. Existing data/operations remain authoritative. | Neon/new managed DB rejected; asynchronous replication not zero-RPO/strong consistency. |
| ADR-003 | Cloudflare public edge as selective continuity layer with D1 durable request storage. | Full blind domain cutover to preview wrapper breaks payment/account APIs. |
| ADR-004 | Separate restricted read-only Hyperdrive A/B. | Arbitrary financial writes from edge role prohibited; reachability not writer health. |
| ADR-005 | Keep existing Razorpay Standard Checkout when healthy; offline COD only. | Generic Razorpay.me, fixed payment pages, dynamic payment-link replacement rejected. Do not silently switch unresolved payments. |
| ADR-006 | Retain original Meta ad URL and content. | Sending ad click directly to generic payment page destroyed intended landing experience. |
| ADR-007 | Use real approved price snapshot, not bundled estimate or browser price. | 240 standard configs initially, 24-hour validity; custom configurations unsupported offline. |
| ADR-008 | Renew unchanged prices only after source comparisons. | No silent changed-price acceptance; long outage can stop new orders when prices expire. |
| ADR-009 | Durable D1 request first; independent mail second. | No order confirmation based on email success or ephemeral memory; retry by same idempotency key. |
| ADR-010 | Primary-only D1 recovery and deterministic PG promotion. | No second unmanaged promoter or automatic fulfillment; exceptions go to review. |
| ADR-011 | WARP private hostname for employee network access; existing app auth retained. | Public DNS/tunnel exposure and employee Tailscale/SSH/DB access rejected. Enrollment and app permissions separate. |
| ADR-012 | Retire public cloud staff inbox and remove credential. | Staff can be offline during full physical shutdown. Explicit 410 deny rule avoids fall-through; no independent password. |
| ADR-013 | Keep Tailscale owner-only management distinct from WARP employee access. | Do not solve VPN conflict by broad firewall bypass or exposing private services. |
| ADR-014 | Separate cloud/physical/local credential scopes; recoverable encrypted master inventory. | No plaintext keys in repo, chat or logs. Newly prompted Resend secret was not retained; recover/rotate deliberately. |
| ADR-015 | Preserve Resend for cloud confirmations; normal Brevo/Fast2SMS untouched. | Installing credential name is not actual email delivery proof; no automatic marketing campaign. |
| ADR-016 | Keep preview/QA isolated. | Main preview live intake disabled; old payment-link QA is not production fallback. |
| ADR-017 | Prove changes with actual staged acceptance tests and preserve rollback. | No deploy-only victory claims; no old installer that reopens retired staff route. |
| ADR-018 | No routine Docker/GHCR deploy for cloud fixes. | Owner decides actual app image rollout separately; avoid changing running staff role unnecessarily. |
| ADR-019 | Restrict outage routing to safe public reads plus purpose-built quote/COD endpoints. | No blind retry of payment POSTs, no authentication cookie forwarding into offline browsing. |
| ADR-020 | Staff/private and commerce/public requirements are distinct. | Do not expand scope to full independent staff parity without owner approval. |

## 9. Owner operating runbook

### 9.1 Preflight (read-only)

From `~/eurofoam.in/eurofoam/eurofoamdotin`, if the current verified script is still present:

```bash
python3 ~/Downloads/gadda_verify_continuity.py
```

Check HTTP 200 for `/`, ad, catalogue, product, cart, checkout; 410 retired staff URL; fresh health; secret name presence; approved price count and expiry; renewal evidence and D1 queue aggregate. That script never deploys, initiates payments or writes orders. A normal GET passing is not proof of browser navigation or actual payment. Inspect installed recovery timer and logs on Zabbas via owner SSH:

```bash
sudo systemctl is-active gadda-edge-inbox-recovery.timer
sudo systemctl list-timers gadda-edge-inbox-recovery.timer --all
sudo systemctl status gadda-edge-inbox-recovery.service --no-pager
sudo journalctl -u gadda-edge-inbox-recovery.service -n 30 --no-pager
sudo test -f /usr/local/sbin/gadda-cod-promote.py && echo promotion-script-present
sudo test -f /etc/systemd/system/gadda-edge-inbox-recovery.service.d/90-cod-promotion.conf && echo promotion-dropin-present
```

Review logs locally for customer data before sharing; only send aggregate counts and redacted errors. Owner read-only PG checks inside the authorized console:

```bash
sudo docker exec -it gadda-pg17 psql -U postgres -d gadda
```

```sql
SELECT count(*) FROM gadda.orders;
SELECT count(*) FROM gadda.edge_order_inbox_live;
SELECT count(*) FROM gadda.edge_cod_promotion_review;
SELECT count(*) FROM gadda.edge_order_inbox_live i
JOIN gadda.orders o ON o.idempotency_key=i.request_key;
SELECT extname,extversion FROM pg_extension WHERE extname='spock';
```

The inbox/review tables are primary-local and may not exist on backup. Read actual Spock subscription/replication membership using installed-version introspection, never guess a management function or execute destructive reinitialization. If replication lag/conflict is uncertain, stop writes before planned maintenance according to an approved procedure. Inspect both containers' actual image digests, Compose file and app response before declaring release parity.

### 9.2 Acceptance test matrix (not performed as of baseline)

No production payment or test COD submission should be made without owner-approved test identity, maintenance window, test record handling and rollback. Avoid interrupting active customer checkout; confirm physical access to both hosts and ability to restart them. Start with a single-host outage, not simultaneous power-off. Prefer graceful shutdown and database consistency checks over pulling power.

| Test | Procedure | Pass evidence |
|---|---|---|
| A normal | Both up; real browser homepage, ad, products, cart, checkout. Verify current prices and normal payment options. | Healthy snapshot, correct HTML/JS, no fallback marker, no unexpected redirect; separately approved payment sandbox test or live transaction policy. |
| B primary down | Gracefully stop Zabbas during approved maintenance, keep Debian. | Fresh primary=false backup=true; storefront AND normal checkout origin operational, staff WARP route if backup app healthy; no accidental COD fallback. |
| C restore primary | Restart Zabbas, wait for fresh health and PG replication catch-up. | Both reachable and origin/role checks; no divergence. |
| D backup down | Gracefully stop Debian; same checks against Zabbas. | Fresh primary=true backup=false, normal checkout still works. |
| E both down | Only after A–D, valid price snapshot and rollback ready, stop both servers. Keep Mac/network and Cloudflare accessible. | Fresh both=false; `cloud-public` on selected browse GETs and `cod-continuity` checkout, correct asset/UI/PIN/cart flow, no Razorpay for new COD, ad static; private staff expected unavailable. |
| F cloud submission | With explicit approval, submit one controlled real COD request; do not impersonate customer or initiate payment. Test retry under same key. | HTTP 202, one D1 row, exact total/hash and no charge, browser receipt, mail acknowledgement if supplied. Reject unsupported/mismatched quote and prior payment. |
| G restore Zabbas | Restore primary, verify recovery service drains request and promotes eligible order. | One matching PG order ID/idempotency key, exact accepted amount, no duplicate/charge, review exception where appropriate, normal checkout returns. |
| H restore Debian | Verify replica convergence and staff visibility through WARP. | Same operational order on both PGs, intact history, no new public staff auth, no duplicate after repeat recovery. |
| I provider failures | Controlled isolated tests for stale health, expired price, D1/Resend failure and Razorpay failure without disrupting real customers. | Safe rejection or durable request despite mail failure; no guessed price, double charge or leaked data. |
| J renewal | Observe scheduled remote cron and compare expiry after renewal threshold; test changed price in isolated env. | Unchanged approved rows get extended; changed rows defer to approval. |
| K access | Verify approved staff enrollment, app role and denied unapproved user / disconnected WARP. | Private access only, public shopping independent. |

For E, run `python3 ~/Downloads/gadda_verify_continuity.py outage` after health registers the outage. It checks read routing markers only, not live submission. Allow cron and network detection time; do not hard-code a promise of exactly two minutes. Browser must test full page navigation, RSC reload behaviour, mobile layout, JS/CSS/assets, product quote vs checkout, Turnstile and no prior online payment. Do not force live outage by query parameters. If critical pages fail, restart stopped machines, verify replication and health, preserve logs and queues, diagnose without opening staff. Avoid keeping both machines off beyond approved price expiry. Verify payment reconciliation for any customer who attempted payment before an outage; do not assume unpaid from local state alone.

### 9.3 Deployment, release and rollback

1. Inspect current Git status, deployed Worker versions/routes/bindings/secret names (no values), actual generated local files, Compose labels and image digests. Ensure correct account and repo. Save secure backup of current config and exact safe Worker source; never commit secret backups.
2. Review code diff; use narrow edits. Run syntax/type/unit tests and safe preview/isolated integration tests. Do not deploy from a historical config solely because it has a familiar name. Confirm current route deny rule and no cloud staff secret. Validate no unexpected route, account, secret or binding changes. Main Worker `deploy-edge.py` guards preview-only routes; don't bypass casually.
3. Only with approval, deploy exact reviewed source/config, preserve existing encrypted vars and D1 data. Record version ID, commit, timestamp, intended routes, tests, owner. Verify normal public and private paths and follow controlled outage sequence if relevant. No secrets in release log.
4. If needed, rollback public Worker to a known-good **post-staff-retirement** version/config, not the original consolidated installer or old config that reintroduces retired route / breaks COD. Verify 410 and no staff credential after rollback. Keep recovery service and D1 journal to drain accepted requests. Never roll back or delete data to hide a bug. Don't disable replication or change WARP as part of a public route rollback. A new rollback plan is required if no known safe version is available.

**Historical scripts (do not rerun by default):** `gadda_cod_continuity.py` deployed newsletter and preview health; `gadda_cod_prices.py` captured/approved prices; `gadda_cod_checkout_live.py` deployed cloud COD; `gadda_continuity_complete.py` added browse fallback/renewal/recovery **and unwanted public staff inbox**; `gadda_remove_cloud_staff.py` initially stopped at route verification; `gadda_retire_cloud_staff.py` retired route/credentials (verified); `gadda_verify_continuity.py` is the corrected read-only verifier. The original `gadda_continuity_complete.py verify` expects old 401 and fails after 410 retirement. Never run its deploy, rollback, verify or outage modes as the current canonical workflow. Older `gadda_payment_failover.py`, `gadda_live_conversion.py`, GHCR/staff deployment helpers and QA scripts are historical and can restore obsolete behaviour if reused. Preserve source history for audit; do not distribute unsafe installers as current commands.

## 10. Outstanding work / explicit risks

| Priority | Open item | Required proof / action |
|---|---|---|
| P0 | Actual physical failover, browser checkout and accepted order recovery | Execute approved A–H matrix. Do not declare full independence until verified. |
| P0 | Razorpay unavailable while servers healthy | Current monitor checks DB only; verify normal app readiness or implement provider-specific safe gating with owner approval. Preserve pending payments and webhooks. |
| P0 | Single-node origin and replication correctness | Test both directions, writer role, tunnel routing, sequence/unique ID conflict, replication set and contents. |
| P0 | Price expiry and renewal | Check remote cron execution and actual expiry; source revalidation while healthy. If outdated snapshot, fresh merchant-approved price capture. |
| P1 | Credential inventory/synchronization | Recover existing keys from authorized sources, validate exact consumers; Resend key prompted earlier not recoverable from Cloudflare. Audit VAPID/Shiprocket and separate test/live scopes. |
| P1 | End-to-end Resend / Turnstile | Test actual delivery, sender domain, challenge host/action, email receipt privacy. Secret names not enough. |
| P1 | Promotion exception handling | Check staff manual review UI, permission/grants, same request id dedupe, no conflicting payment; ensure recovery side effects expected. |
| P1 | Public fallback completeness | Validate asset paths, RSC, account/callback/track/media dependency, `www` if used, cache and noindex implications. No broad writes. |
| P1 | WARP security | Verify exact Access/Gateway policies, enrollment and negative tests, current devices and revocation. |
| P2 | Newsletter consent, unsubscribe and PG synchronization | Confirm explicit opt-in, legal consent/retention, suppression and sync before campaigns. |
| P2 | Monitoring / backup / DR | Test encrypted backups and restore, queue aging, D1/PG retention, alerts, replication convergence. No claimed RTO/RPO/SLA. |
| Deferred by owner | Independent cloud staff application | No public alternate staff login. Staff downtime during physical outage accepted. Future redesign only with separate approval and existing private access controls. |

## 11. Sources and evidence provenance

Primary project evidence used for this baseline:

- `GADDA_FINAL_AUDIT.txt` (historical local repo audit; staff route inventory and schema, public order/DB/checkout code, main Worker wrapper and config). Not a current git tree or runtime dump. Staff schema excerpt around lines 1011–1157; main wrapper around 5222–5307.
- Installer sources: `gadda_cod_continuity.py` (health and conversion), `gadda_cod_checkout_live.py` (COD module), `gadda_cod_prices.py` (approval), `gadda_continuity_complete.py` (routing, renewal and promotion), `gadda_retire_cloud_staff.py` (410 retirement), `gadda_verify_continuity.py` (read-only checks). These are actual supplied files; implementation intent is distinguished from live evidence. Keep reviewed clean source and artifacts under proper change control.
- `GADDA_Staff_Onboarding.txt` (original onboarding/owner access guide, Dec 2026). Historical working DNS/HTTPS, device enrollment workflow, node/port mapping, explicit caveat that private application policy enforcement was not verified.
- Owner terminal logs in conversation: Worker deploy versions `b78e1aea-660c-4691-8a8b-6c810cb735d0` (newsletter/ad historical), `c920b4b9-2062-412c-b3cb-b9488631f111` (health historical), price approval (240), public staff retirement 410, corrected normal verifier, four-container environment inventory. Final consolidated/retirement deployment version ID not present in latest output; retrieve from dashboard before using rollback.
- Repository source inspected in prior conversation: `src/lib/store.ts`, `src/lib/edge-catalog.ts`, `src/lib/mattress-pricing.ts`, `src/app/api/quote/route.ts`, `src/app/api/storefront-catalog/route.ts`, `src/app/checkout/page.tsx`, `src/components/store/useLiveQuote.ts`, `src/components/CartProvider.tsx`, `src/lib/ops.ts`, `src/lib/delivery.ts`. Exact current staff repository revision and local generated files not independently inspected at final handover; reconcile before edits.

Official documentation for mechanics and changing dashboard UI (not evidence of your configured policy):

- [Cloudflare device enrollment permissions](https://developers.cloudflare.com/cloudflare-one/team-and-resources/devices/cloudflare-one-client/deployment/device-enrollment/)
- [Private hostname route](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/private-net/cloudflared/connect-private-hostname/)
- [Secure a private IP or hostname](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/non-http/self-hosted-private-app/)
- [WARP routing and split tunnels](https://developers.cloudflare.com/cloudflare-one/team-and-resources/devices/cloudflare-one-client/configure/route-traffic/)
- [Workers secrets](https://developers.cloudflare.com/workers/configuration/secrets/), [bindings](https://developers.cloudflare.com/workers/runtime-apis/bindings/), [Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/)
- [Next.js environment variables and load order](https://nextjs.org/docs/pages/guides/environment-variables)

Update this baseline whenever the owner changes architecture or verifies an outstanding capability. Record observed results separately from design goals. Never replace the latest verified production configuration with old snippets from chat.

## 12. Repository-specific operating contract — eurofoamdotin

**This file belongs at the root of `Brixta-EUROFOAM/eurofoamdotin` as `GADDA_ARCHITECTURE.md`.** Companion staff repo uses the same system contract, with a different repository appendix. Do not copy the staff application into this public storefront.

### 12.1 Source map and debugging entry points

| Concern | Source / entry point |
|---|---|
| Public Next.js development | `package.json` (`npm run dev` starts Next on 127.0.0.1:3000 in the inspected revision); `.env.development.local`, `.env.local` |
| Catalogue | `src/lib/catalog.ts`, `src/lib/gadda-products.ts`, `src/lib/store.ts`, `src/lib/edge-catalog.ts`, `src/lib/sizes.ts`, `src/lib/mattress-pricing.ts` |
| Pricing and public quote | `src/lib/orders.ts` (`priceLines`), `src/app/api/quote/route.ts`, `src/app/api/storefront-catalog/route.ts` |
| Cart and checkout | `src/components/CartProvider.tsx`, `src/components/store/useLiveQuote.ts`, `src/app/checkout/page.tsx`, `src/components/store/CheckoutClient.tsx` |
| Normal order and payments | `src/app/api/orders/route.ts`, `src/lib/orders.ts`, `src/lib/razorpay.ts`, `/api/create-order`, `/api/verify-payment`, existing webhook route (locate in current tree) |
| DB/runtime role | `src/lib/db.ts`, `src/lib/store.ts`, `src/lib/edge-catalog.ts` |
| PIN eligibility | `src/lib/delivery.ts`, `/api/pincode` |
| Main Worker | `edge-main-entry.mjs`, `edge-continuity-health.mjs`, `edge-real-intake.mjs`, `edge-order-intake.mjs`, `wrangler.jsonc`, `.open-next/worker.js` |
| Main build and deploy | `build-edge.py`, `deploy-edge.py`, `npm run build:edge`; local generated bundle must match current source |
| Production Worker | `edge/wrangler.continuity-complete.json`, `edge/worker-continuity-complete.mjs`, `edge/worker-offline-cod-complete.mjs`, `edge/worker-conversion-complete.mjs`, `edge/worker-renew-cod.mjs` |
| Campaign | `edge/dist/edge-preview/gadda-pro/index.html` (generated asset); preserve original ad template/build inputs and destination `/edge-preview/gadda-pro/` |

Paths above are from source audit and installer code, not proof that generated files were committed. Check `git status --short`, `git ls-files`, actual local files and deployment versions. In particular, the latest Cloudflare patches may exist only in the Mac working tree. Commit reviewed source/config (without secrets, backups or build caches) deliberately; do not silently reconstruct from older snippets. Never `git add .` in a working tree that may contain local credentials or installer backups.

### 12.2 Storefront development rules

- Before touching checkout, trace normal cart → quote → persisted order → Razorpay creation → signature verification/webhook and compare with cloud COD → D1 → recovery. Do not route normal `/api/orders` into preview synthetic intake. Preserve same-origin, challenge, user consent, idempotency and exact price validation.
- `getStoreData` and `getAuthoritativeStoreData` have distinct trust semantics. The reviewed `readEdgeCatalogue(true)` required a real primary catalogue row; read-only display could use defaults. Empty singleton row and the shipped `defaultStoreData` do not authorize prices. Inspect actual source when fixing an outage quote.
- Standard product prices are computed in existing `mattress-pricing.ts` with configured sizes/heights/options, GST-inclusive factory costs and allowances. Do not fork arithmetic in a new checkout; cloud uses approved live quote rows. Custom dimensions need explicit quote/policy before enabling in cloud mode. Keep normal product offer, cart quote and checkout total consistent.
- Main Worker preview and production Worker are different deployments. `npm run edge:deploy` historically targeted the old generated asset config, not necessarily consolidated production. Avoid executing generic npm deploy scripts until you confirm their targets. `npm run deploy:edge` builds/deploys main preview only, subject to script guards.
- Preserve analytics/privacy: do not put customer address, email, phone or tokens in GET URLs, raw event logs or campaign IDs. Conversion metrics are aggregate; do not claim full Meta conversion integration without evidence. Verify consent and signup logic in a real browser.
- Do not modify `staff.gadda.store`, WARP policies, staff container or Spock for a storefront-only issue. Use the staff repo only for an explicitly authorized private application fix.

### 12.3 Local vs production env audit checkpoint

The Mac reportedly has incomplete `.env.local` / `.env.development.local` and an existing Resend key in development. Do not assume it equals the prompt-entered Cloudflare key. Inspect actual `process.env` consumers before standardizing naming. Do not overwrite healthy Razorpay, session or database credentials with an unverified local key. Shiprocket and VAPID normally belong to private staff/notification operations rather than a public fallback Worker. Use the owner-approved secure vault and runtime mapping, never commit key values.

### 12.4 Release checklist for this repo

- [ ] Current config `edge/wrangler.continuity-complete.json` and exact live version identified; retired prefix 410 preserved.
- [ ] Existing ad path and original landing design unchanged unless owner requested change.
- [ ] Normal checkout / payment signatures / callbacks intact; no unapproved payment API routing changes.
- [ ] Live D1 and preview D1 bindings not swapped; current approved prices valid.
- [ ] Build and safe unit/preview tests pass; no secrets included in bundles.
- [ ] Public route, checkout, asset/browser and health verification pass; record actual evidence level.
- [ ] No staff auth / WARP changes, no old installer redeployment, no blanket production cutover.
- [ ] Owner-authorized release and rollback version recorded; review actual queue and payment states.
