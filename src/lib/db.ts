import { Pool, type PoolClient } from "pg";
import { getCloudflareContext } from "@opennextjs/cloudflare";

type EdgeDatabaseEnv = {
  GADDA_EDGE_RUNTIME?: string;
  GADDA_EDGE_FORCE_OFFLINE?: string;
  GADDA_EDGE_SKIP_PRIMARY?: string;
  HYPERDRIVE?: { connectionString: string };
  HYPERDRIVE_BACKUP?: { connectionString: string };
};

export function edgeDatabaseEnv(): EdgeDatabaseEnv | undefined {
  try {
    return getCloudflareContext().env as unknown as EdgeDatabaseEnv;
  } catch {
    return undefined;
  }
}

export function isEdgeRuntime(): boolean {
  return (
    edgeDatabaseEnv()?.GADDA_EDGE_RUNTIME === "true" ||
    process.env.GADDA_EDGE_RUNTIME === "true"
  );
}

export function edgePool(
  target: "HYPERDRIVE" | "HYPERDRIVE_BACKUP" = "HYPERDRIVE"
): Pool {
  const binding = edgeDatabaseEnv()?.[target];

  if (!binding?.connectionString) {
    throw new Error("Required Hyperdrive binding unavailable");
  }

  // Never reuse a global PostgreSQL socket across Worker requests.
  // Hyperdrive manages the underlying connection pool.
  const p = new Pool({
    connectionString: binding.connectionString,
    max: 2,
    connectionTimeoutMillis: 3000,
    idleTimeoutMillis: 1000,
    query_timeout: 5000
  });

  p.on("error", () => {
    console.warn("[EDGE DB] Idle connection error");
  });

  return p;
}


/*
  Direct connection to your self-hosted Supabase Postgres — the same setup
  as NAMS Venture. Everything lives in its own schema, "gadda", which
  Supabase's public REST/GraphQL API does NOT expose: only this server
  can read or write it (row-level security is on with no policies).

  The schema and every table are created automatically when the server
  starts (src/instrumentation.ts), and existing data/ files from the old
  file-based storage are imported once on that first start.

  Env:
    DATABASE_URL  postgresql://USER:PASSWORD@HOST:5432/postgres
    DATABASE_SSL  "true" if your Postgres requires SSL (self-host usually doesn't)

  Without DATABASE_URL the site falls back to files in data/ (handy for
  local development).
*/

export const SCHEMA = "gadda";

export const SCHEMA_SQL = `
create schema if not exists gadda;

-- One row: site settings, products, reviews (edited in /admin)
create table if not exists gadda.store (
  id          int primary key default 1 check (id = 1),
  data        jsonb not null,
  updated_at  timestamptz not null default now()
);

create table if not exists gadda.admins (
  id             text primary key,
  username       text not null unique,
  salt           text not null,
  password_hash  text not null,
  role           text not null default 'admin' check (role in ('owner', 'admin')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table if not exists gadda.customers (
  id             text primary key,
  name           text not null,
  email          text not null unique,
  mobile         text not null default '',
  password_hash  text not null,
  created_at     timestamptz not null default now()
);

-- Verification timestamps are distinct from merely supplied contact values.
alter table gadda.customers add column if not exists email_verified_at timestamptz;
alter table gadda.customers add column if not exists phone_verified_at timestamptz;

create table if not exists gadda.orders (
  id               text primary key,
  created_at       timestamptz not null default now(),
  status           text not null default 'new',
  customer_id      text,
  phone            text not null,
  pincode          text not null,
  total            integer not null,
  idempotency_key  text unique,
  data             jsonb not null
);
create index if not exists orders_created_idx  on gadda.orders (created_at desc);
create index if not exists orders_customer_idx on gadda.orders (customer_id);
create index if not exists orders_phone_idx    on gadda.orders (phone);

create table if not exists gadda.shipments (
  order_id text primary key references gadda.orders(id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table gadda.shipments add column if not exists carrier_status text;
alter table gadda.shipments add column if not exists carrier_event_at timestamptz;
alter table gadda.shipments add column if not exists carrier_location text;
alter table gadda.shipments add column if not exists carrier_eta text;
create unique index if not exists shipments_shiprocket_awb_idx on gadda.shipments ((data->>'awb'))
  where data->>'provider'='shiprocket';

create table if not exists gadda.events (
  id            bigserial primary key,
  ts            timestamptz not null default now(),
  type          text not null,
  visitor_id    text,
  session_id    text,
  customer_id   text,
  path          text,
  product_slug  text,
  data          jsonb not null
);
create index if not exists events_ts_idx      on gadda.events (ts);
create index if not exists events_type_ts_idx on gadda.events (type, ts);

create table if not exists gadda.consent_receipts (
  id          bigserial primary key,
  at          timestamptz not null default now(),
  receipt_id  text not null,
  version     int not null,
  analytics   boolean not null,
  marketing   boolean not null,
  source      text not null
);
create index if not exists consent_at_idx on gadda.consent_receipts (at);

create table if not exists gadda.subscribers (
  id       bigserial primary key,
  at       timestamptz not null default now(),
  email    text not null,
  consent  text not null
);
alter table gadda.subscribers add column if not exists source text;
create index if not exists subscribers_email_idx on gadda.subscribers (email);

create table if not exists gadda.callbacks (
  id       bigserial primary key,
  at       timestamptz not null default now(),
  name     text not null,
  phone    text not null,
  "when"   text,
  message  text,
  status   text not null default 'new'
);
alter table gadda.callbacks add column if not exists acquisition jsonb;
create index if not exists callbacks_at_idx on gadda.callbacks (at);

create table if not exists gadda.media (
  filename    text primary key,
  mime        text not null,
  bytes       bytea not null,
  created_at  timestamptz not null default now()
);

create table if not exists gadda.meta (
  key    text primary key,
  value  text not null,
  at     timestamptz not null default now()
);

create table if not exists gadda.newsletter_members (
  email text primary key,
  token_hash text not null unique,
  source text not null,
  requested_at timestamptz not null,
  confirmed_at timestamptz,
  unsubscribed_at timestamptz
);

alter table gadda.store            enable row level security;
alter table gadda.admins           enable row level security;
alter table gadda.customers        enable row level security;
alter table gadda.orders           enable row level security;
alter table gadda.shipments        enable row level security;
alter table gadda.events           enable row level security;
alter table gadda.consent_receipts enable row level security;
alter table gadda.subscribers      enable row level security;
alter table gadda.callbacks        enable row level security;
alter table gadda.media            enable row level security;
alter table gadda.meta             enable row level security;
alter table gadda.newsletter_members enable row level security;
`;

type G = { _gaddaPool?: Pool; _gaddaReady?: Promise<void> };
const g = globalThis as unknown as G;

function databaseUrl() {
  if (
    process.env.NODE_ENV === "development" &&
    process.env.GADDA_REMOTE_DEV === "true"
  ) {
    const remote = process.env.GADDA_LOCAL_DATABASE_URL || "";
    const target = new URL(remote);

    if (
      target.protocol !== "postgresql:" ||
      target.hostname !== "100.106.235.121" ||
      target.port !== "55432" ||
      target.pathname !== "/gadda" ||
      target.search || target.hash
    ) {
      throw new Error("Invalid remote development database");
    }

    return remote;
  }

  if (process.env.NODE_ENV !== "development") return process.env.DATABASE_URL;
  const local = process.env.GADDA_LOCAL_DATABASE_URL;
  if (!local) return undefined;
  const url = new URL(local);
  if (url.protocol !== "postgresql:" || url.hostname !== "127.0.0.1" ||
      url.port !== "55432" || url.pathname !== "/gadda_dev" || url.search || url.hash) {
    throw new Error("Development requires the isolated GADDA database on 127.0.0.1:55432.");
  }
  return local;
}

export function hasDb() {
  if (isEdgeRuntime()) return true;
  return Boolean(databaseUrl());
}

function pool(): Pool {
  const connectionString = databaseUrl();
  if (!connectionString) throw new Error("DATABASE_URL is not set");
  if (!g._gaddaPool) {
    g._gaddaPool = new Pool({
      connectionString,
      max: 8,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 8_000,
      ssl: process.env.NODE_ENV !== "development" && process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined,
    });
    g._gaddaPool.on("error", (e) => console.error("[db] idle client error", e.message));
  }
  return g._gaddaPool;
}

/* Ready-to-use pool; creates the schema + tables the first time. */
export async function db(): Promise<Pool> {
  if (isEdgeRuntime()) {
    // Edge uses the existing database without running migrations.
    return edgePool();
  }

  const p = pool();
  if (
    process.env.NODE_ENV === "development" &&
    process.env.GADDA_REMOTE_DEV === "true"
  ) {
    return p;
  }

  if (!g._gaddaReady) {
    g._gaddaReady = (async () => {
      const client = await p.connect();
      try {
        await client.query("begin");
        await client.query("select pg_advisory_xact_lock(1420202601)");
        await client.query(SCHEMA_SQL);
        await client.query("commit");
      } catch (error) {
        await client.query("rollback").catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    })().catch(error => {
      g._gaddaReady = undefined;
      throw error;
    });
  }
  await g._gaddaReady;
  return p;
}

/* Run several statements atomically. */
export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const client = await (await db()).connect();
  try {
    await client.query("begin");
    const out = await fn(client);
    await client.query("commit");
    return out;
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}
