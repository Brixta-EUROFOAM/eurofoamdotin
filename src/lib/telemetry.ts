import { promises as fs } from "fs";
import path from "path";
import { randomBytes } from "crypto";
import { dataDir } from "@/lib/store";
import { pruneIfDue } from "@/lib/retention";
import { db, hasDb } from "@/lib/db";

export type TelemetryEvent = {
  id: string;
  timestamp: string;
  type: string;
  visitorId: string;
  sessionId: string;
  customerId?: string;
  path: string;
  title?: string;
  productSlug?: string;
  referrer?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  device?: string;
  viewportWidth?: number;
  language?: string;
  depth?: number;
  durationSeconds?: number;
  value?: number;
  quantity?: number;
  itemCount?: number;
  /* short free-form detail: quiz result, checkout step, PIN zone… */
  label?: string;
};

function filePath() {
  return path.join(dataDir(), "telemetry.jsonl");
}

function text(value: unknown, max = 300) {
  return String(value || "")
    .slice(0, max)
    .replace(/[\r\n]/g, " ");
}

function number(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export async function appendTelemetry(input: any) {
  void pruneIfDue("telemetry.jsonl");

  const event: TelemetryEvent = {
    id: `event-${Date.now()}-${randomBytes(4).toString("hex")}`,
    timestamp: new Date().toISOString(),

    type: text(input.type, 60),
    visitorId: text(input.visitorId, 140),
    sessionId: text(input.sessionId, 140),

    customerId: input.customerId
      ? text(input.customerId, 140)
      : undefined,

    path: text(input.path || "/", 500),
    title: input.title ? text(input.title) : undefined,

    productSlug: input.productSlug
      ? text(input.productSlug, 160)
      : undefined,

    referrer: input.referrer
      ? text(input.referrer)
      : undefined,

    utmSource: input.utmSource
      ? text(input.utmSource, 120)
      : undefined,

    utmMedium: input.utmMedium
      ? text(input.utmMedium, 120)
      : undefined,

    utmCampaign: input.utmCampaign
      ? text(input.utmCampaign, 160)
      : undefined,

    device: input.device
      ? text(input.device, 30)
      : undefined,

    language: input.language
      ? text(input.language, 40)
      : undefined,

    viewportWidth: number(input.viewportWidth),
    depth: number(input.depth),
    durationSeconds: number(input.durationSeconds),
    value: number(input.value),
    quantity: number(input.quantity),
    itemCount: number(input.itemCount),
    label: input.label || input.zone || input.step || input.result
      ? text(input.label || input.zone || input.step || input.result, 80)
      : undefined
  };

  if (hasDb()) {
    await insertEvent(event);
    return event;
  }
  await fs.mkdir(dataDir(), { recursive: true });
  await fs.appendFile(
    filePath(),
    JSON.stringify(event) + "\n",
    "utf-8"
  );

  return event;
}

export async function insertEvent(event: TelemetryEvent) {
  await (await db()).query(
    `insert into gadda.events (ts, type, visitor_id, session_id, customer_id, path, product_slug, data)
     values ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [event.timestamp, event.type, event.visitorId, event.sessionId, event.customerId ?? null,
     event.path, event.productSlug ?? null, JSON.stringify(event)]
  );
}

export async function readTelemetry(days = 30): Promise<TelemetryEvent[]> {
  if (hasDb()) {
    try {
      const { rows } = await (await db()).query(
        `select data from gadda.events where ts >= now() - make_interval(days => $1)
         order by ts desc limit 100000`,
        [Math.max(1, Math.min(400, Math.floor(days)))]
      );
      return rows.map((r) => r.data as TelemetryEvent).reverse();
    } catch (e) {
      console.error("[telemetry]", (e as Error).message);
      return [];
    }
  }
  return readTelemetryFile(days);
}

export async function readTelemetryFile(days = 30) {
  try {
    const raw = await fs.readFile(filePath(), "utf-8");

    const cutoff =
      Date.now() - days * 24 * 60 * 60 * 1000;

    return raw
      .trim()
      .split("\n")
      .slice(-100000)
      .map((line) => {
        try {
          return JSON.parse(line) as TelemetryEvent;
        } catch {
          return null;
        }
      })
      .filter(
        (event): event is TelemetryEvent =>
          Boolean(
            event &&
            new Date(event.timestamp).getTime() >= cutoff
          )
      );
  } catch {
    return [];
  }
}

function ranking(values: string[]) {
  const map = new Map<string, number>();

  for (const value of values) {
    if (!value) continue;
    map.set(value, (map.get(value) || 0) + 1);
  }

  return Array.from(map.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);
}

const buyerActivity = ["page_view", "product_view", "add_to_cart", "checkout_start", "order_created", "callback_submit", "shipment_lookup", "campaign_click"] as const;

export async function activityCounts(days: number) {
  const windowDays = Number.isFinite(days) ? Math.min(365, Math.max(1, Math.floor(days))) : 30;
  if (hasDb()) {
    const { rows } = await (await db()).query<{ type: string; count: number }>(`
      select type, count(distinct nullif(session_id,''))::int as count
      from gadda.events where ts >= now() - make_interval(days => $1) and type=any($2::text[])
      group by type
    `, [windowDays, buyerActivity]);
    return Object.fromEntries(buyerActivity.map(type => [type, rows.find(row => row.type === type)?.count ?? 0]));
  }
  const events = await readTelemetryFile(windowDays);
  return Object.fromEntries(buyerActivity.map(type => [type,
    new Set(events.filter(event => event.type === type).map(event => event.sessionId).filter(Boolean)).size]));
}

export async function analyticsSummary(days = 30) {
  const events = await readTelemetry(days);

  const pageViews = events.filter(
    (event) => event.type === "page_view"
  );

  const productViews = events.filter(
    (event) => event.type === "product_view"
  );

  const addToCart = events.filter(
    (event) => event.type === "add_to_cart"
  );

  const checkoutStarts = events.filter(
    (event) => event.type === "checkout_start"
  );

  const visitors = new Set(
    pageViews.map((event) => event.visitorId).filter(Boolean)
  );

  const sessions = new Set(
    pageViews.map((event) => event.sessionId).filter(Boolean)
  );

  const signedIn = new Set(
    pageViews
      .filter((event) => Boolean(event.customerId))
      .map((event) => event.visitorId)
  );

  const engagement = events.filter(
    (event) => event.type === "page_engagement"
  );

  const engagementSeconds = engagement.reduce(
    (sum, event) => sum + (event.durationSeconds || 0),
    0
  );

  const daily = new Map<
    string,
    {
      date: string;
      pageViews: number;
      visitors: Set<string>;
    }
  >();

  for (const event of pageViews) {
    const date = event.timestamp.slice(0, 10);

    if (!daily.has(date)) {
      daily.set(date, {
        date,
        pageViews: 0,
        visitors: new Set()
      });
    }

    const row = daily.get(date)!;

    row.pageViews += 1;
    row.visitors.add(event.visitorId);
  }

  return {
    totalPageViews: pageViews.length,
    uniqueVisitors: visitors.size,
    sessions: sessions.size,

    accountVisitors: signedIn.size,
    guestVisitors: Math.max(
      visitors.size - signedIn.size,
      0
    ),

    productViews: productViews.length,
    addToCart: addToCart.length,
    checkoutStarts: checkoutStarts.length,

    averageEngagementSeconds: engagement.length
      ? Math.round(engagementSeconds / engagement.length)
      : 0,

    topPages: ranking(
      pageViews.map((event) => event.path)
    ).slice(0, 12),

    topProducts: ranking(
      productViews.map((event) => event.productSlug || "")
    ).slice(0, 12),

    referrers: ranking(
      pageViews.map(
        (event) => event.referrer || "Direct / none"
      )
    ).slice(0, 10),

    devices: ranking(
      pageViews.map(
        (event) => event.device || "unknown"
      )
    ),

    campaigns: ranking(
      pageViews.map(
        (event) => event.utmCampaign || ""
      )
    ).slice(0, 10),

    daily: Array.from(daily.values())
      .map((row) => ({
        date: row.date,
        pageViews: row.pageViews,
        visitors: row.visitors.size
      }))
      .sort((a, b) => a.date.localeCompare(b.date))
  };
}
