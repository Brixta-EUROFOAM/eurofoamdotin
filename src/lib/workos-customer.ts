import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { db, hasDb } from "@/lib/db";
import { publicOrigin } from "@/lib/public-url";
import { validEmail } from "@/lib/resend-mail";
import type { Customer } from "@/lib/customerAuth";

export const GOOGLE_FLOW = "gd_google_sign_in";
const callback = "/api/customer/google/callback";

function config() {
  const key = process.env.WORKOS_API_KEY?.trim();
  const clientId = process.env.WORKOS_CLIENT_ID?.trim();
  const origin = publicOrigin();
  return key && clientId && origin && hasDb() ? { key, clientId, redirectUri: new URL(callback, origin).href } : null;
}

export const googleSignInAvailable = () => Boolean(config());

const targets = new Map([["account", "/account"], ["checker", "/mattress-check#send-link"], ["contact", "/contact"]]);
export function googleDestination(target?: string) {
  return targets.get(target || "") || "/account";
}

export function googleStart(target: string) {
  const credentials = config();
  if (!credentials) return null;
  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const url = new URL("https://api.workos.com/user_management/authorize");
  url.search = new URLSearchParams({
    provider: "GoogleOAuth", response_type: "code", client_id: credentials.clientId,
    redirect_uri: credentials.redirectUri, state, code_challenge: challenge, code_challenge_method: "S256",
  }).toString();
  return { url, flow: `${state}.${verifier}.${targets.has(target) ? target : "account"}` };
}

export async function finishGoogleSignIn(flow: string, state: string, code: string): Promise<Customer | null> {
  const credentials = config();
  const [expected, verifier] = flow.split(".");
  if (!credentials || !code || code.length > 1024 || !/^[\w-]{43}$/.test(state)
    || !/^[\w-]{43}$/.test(expected || "") || !/^[\w-]{43}$/.test(verifier || "")
    || !timingSafeEqual(Buffer.from(expected), Buffer.from(state))) return null;
  const response = await fetch("https://api.workos.com/user_management/authenticate", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: credentials.clientId, client_secret: credentials.key, code,
      code_verifier: verifier, grant_type: "authorization_code",
    }),
    signal: AbortSignal.timeout(6000), cache: "no-store",
  });
  if (!response.ok) return null;
  const result = await response.json() as {
    user?: { id?: string; email?: string; email_verified?: boolean; first_name?: string; last_name?: string };
    authentication_method?: string; impersonator?: unknown;
  };
  const profile = result.user;
  const email = profile?.email?.trim().toLowerCase() || "";
  const userId = profile?.id || "";
  if (!profile?.email_verified || !validEmail(email) || !/^user_[a-zA-Z0-9]+$/.test(userId)
    || result.impersonator || (result.authentication_method && result.authentication_method !== "GoogleOAuth")) return null;
  const pool = await db();
  const fields = "id,name,email,mobile,created_at,email_verified_at,phone_verified_at";
  const linked = await pool.query(`select ${fields} from gadda.customers where workos_user_id=$1`, [userId]);
  let row = linked.rows[0];
  if (!row) {
    const salt = randomBytes(16).toString("hex");
    const password = `${salt}:${scryptSync(randomBytes(32), salt, 64).toString("hex")}`;
    const name = [profile.first_name, profile.last_name].filter(Boolean).join(" ").trim().slice(0, 80) || "GADDA customer";
    const saved = await pool.query(`
      insert into gadda.customers (id,name,email,mobile,password_hash,email_verified_at,workos_user_id)
      values ($1,$2,$3,'',$4,now(),$5)
      on conflict (email) do update set workos_user_id=excluded.workos_user_id
      where gadda.customers.email_verified_at is not null
        and (gadda.customers.workos_user_id is null or gadda.customers.workos_user_id=excluded.workos_user_id)
      returning ${fields}
    `, [`customer-${randomBytes(16).toString("hex")}`, name, email, password, userId]);
    row = saved.rows[0];
  }
  if (!row) return null;
  return { id: row.id, name: row.name, email: row.email, mobile: row.mobile, createdAt: new Date(row.created_at).toISOString(),
    emailVerifiedAt: new Date(row.email_verified_at).toISOString(),
    ...(row.phone_verified_at ? { phoneVerifiedAt: new Date(row.phone_verified_at).toISOString() } : {}) };
}

export async function deleteWorkosCustomer(customerId: string) {
  if (!hasDb()) return true;
  const { rows } = await (await db()).query<{ workos_user_id: string | null }>(
    "select workos_user_id from gadda.customers where id=$1", [customerId]);
  const userId = rows[0]?.workos_user_id;
  if (!userId) return true;
  const credentials = config();
  if (!credentials) return false;
  const result = await fetch(`https://api.workos.com/user_management/users/${encodeURIComponent(userId)}`, {
    method: "DELETE", headers: { Authorization: `Bearer ${credentials.key}` },
    cache: "no-store", signal: AbortSignal.timeout(4500),
  }).catch(() => null);
  return Boolean(result?.ok || result?.status === 404);
}
