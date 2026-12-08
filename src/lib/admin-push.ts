import { createHash } from "node:crypto";
import webPush from "web-push";
import { db, hasDb } from "@/lib/db";

const alerts = {
  callback: { title: "New GADDA enquiry", path: "/admin/crm" },
  order: { title: "New GADDA order", path: "/admin/orders" },
  payment: { title: "GADDA payment received", path: "/admin/orders" },
  test: { title: "GADDA test notification", path: "/admin/crm" },
} as const;

export type AdminPushEvent = Exclude<keyof typeof alerts, "test">;
type Subscription = { endpoint: string; keys: { p256dh: string; auth: string } };
type Device = { endpoint: string; p256dh: string; auth: string };

function keyOfSize(value: unknown, bytes: number): value is string {
  return typeof value === "string" && /^[\w-]+$/.test(value) && Buffer.from(value, "base64url").length === bytes;
}

function vapid() {
  const publicKey = process.env.WEB_PUSH_PUBLIC_KEY?.trim();
  const privateKey = process.env.WEB_PUSH_PRIVATE_KEY?.trim();
  const subject = process.env.WEB_PUSH_SUBJECT?.trim();
  if (!keyOfSize(publicKey, 65) || !keyOfSize(privateKey, 32) || !subject || !/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/.test(subject)) return null;
  return { publicKey, privateKey, subject };
}

export function adminPushStatus() {
  const database = hasDb();
  return { database, publicKey: database ? vapid()?.publicKey ?? null : null };
}

export function pushEndpoint(value: unknown) {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value);
    // Only browser push services may receive requests from the server.
    const host = url.hostname;
    const supported = host === "fcm.googleapis.com" || host === "updates.push.services.mozilla.com"
      || host.endsWith(".push.apple.com") || host.endsWith(".notify.windows.com");
    if (supported && url.protocol === "https:" && !url.username && !url.password && !url.port && !url.hash) return url.href;
  } catch { /* Invalid URL. */ }
  return null;
}

export function readPushSubscription(value: unknown): Subscription | null {
  if (!value || typeof value !== "object") return null;
  const { endpoint, keys } = value as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  const safeEndpoint = pushEndpoint(endpoint);
  if (!safeEndpoint || !keyOfSize(keys?.p256dh, 65) || !keyOfSize(keys?.auth, 16)) return null;
  return { endpoint: safeEndpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } };
}

export async function savePushDevice(username: string, { endpoint, keys }: Subscription) {
  const result = await (await db()).query(`
    insert into gadda.admin_push_devices (endpoint, admin_id, p256dh, auth)
    select $1, id, $3, $4 from gadda.admins where username = $2
    on conflict (endpoint) do update set admin_id = excluded.admin_id, p256dh = excluded.p256dh, auth = excluded.auth
  `, [endpoint, username, keys.p256dh, keys.auth]);
  return Boolean(result.rowCount);
}

export async function removePushDevice(username: string, endpoint: string) {
  await (await db()).query(`
    delete from gadda.admin_push_devices where endpoint = $1
    and admin_id = (select id from gadda.admins where username = $2)
  `, [endpoint, username]);
}

async function getPushDevice(username: string, endpoint: string): Promise<Device | undefined> {
  const { rows } = await (await db()).query<Device>(`
    select endpoint, p256dh, auth from gadda.admin_push_devices where endpoint = $1
    and admin_id = (select id from gadda.admins where username = $2)
  `, [endpoint, username]);
  return rows[0];
}

export async function pushDeviceIsEnabled(username: string, endpoint: string) {
  return Boolean(await getPushDevice(username, endpoint));
}

async function sendPush(device: Device, event: keyof typeof alerts, credentials: NonNullable<ReturnType<typeof vapid>>) {
  const { endpoint, p256dh, auth } = device;
  if (!pushEndpoint(endpoint)) return false;
  try {
    await webPush.sendNotification({ endpoint, keys: { p256dh, auth } }, JSON.stringify(alerts[event]), {
      vapidDetails: credentials, TTL: 3600, timeout: 4000,
    });
    return true;
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) {
      await (await db()).query("delete from gadda.admin_push_devices where endpoint=$1 and p256dh=$2 and auth=$3", [endpoint, p256dh, auth]);
    } else {
      console.warn("[gadda admin push] Send failed", status ?? "network or configuration error");
    }
    return false;
  }
}

export async function sendTestPush(username: string, endpoint: string) {
  const credentials = vapid();
  if (!credentials) return false;
  const device = await getPushDevice(username, endpoint);
  return device ? sendPush(device, "test", credentials) : false;
}

export async function notifyAdminDevices(key: string, event: AdminPushEvent) {
  const credentials = vapid();
  if (!hasDb() || !credentials) return;
  const pool = await db();
  const { rows } = await pool.query<Device>("select endpoint, p256dh, auth from gadda.admin_push_devices");
  if (!rows.length) return;
  const digest = createHash("sha256").update(key).digest("hex");
  const claimed = await pool.query("insert into gadda.meta (key, value) values ($1, '') on conflict do nothing", [`admin-push:${digest}`]);
  if (claimed.rowCount) await Promise.all(rows.map(device => sendPush(device, event, credentials)));
}
