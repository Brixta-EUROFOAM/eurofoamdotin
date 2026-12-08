import { createHash, randomBytes } from "node:crypto";
import { db, hasDb, tx } from "@/lib/db";
import { OtpFailure } from "@/lib/gadda-otp";
import { siteUrl } from "@/lib/public-url";
import { resendConfig, sendResendMail, validEmail } from "@/lib/resend-mail";

const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

export async function initiateGaddaNewsletter(emailRaw: string, source: string) {
  const email = emailRaw.trim().toLowerCase();
  if (!validEmail(email) || email.length > 120) throw new OtpFailure("Enter a valid email address.", 422);
  if (!hasDb() || !resendConfig()) throw new OtpFailure("Newsletter confirmation is temporarily unavailable.", 503);
  const token = randomBytes(32).toString("base64url");
  const digest = tokenHash(token);
  const pool = await db();
  const saved = await pool.query(`
    insert into gadda.newsletter_members (email, token_hash, source, requested_at)
    values ($1, $2, $3, now())
    on conflict (email) do update set token_hash=excluded.token_hash, source=excluded.source, requested_at=now()
    where gadda.newsletter_members.confirmed_at is null
      and gadda.newsletter_members.requested_at < now() - interval '5 minutes'
    returning email
  `, [email, digest, source]);
  if (saved.rowCount) {
    const url = (action: string) => siteUrl(`/newsletter?token=${token}&action=${action}`);
    const result = await sendResendMail({ to: email, subject: "Confirm your GADDA newsletter subscription",
      key: `newsletter-${digest}`, text: `Confirm your request within 48 hours: ${url("confirm")}\n\nManage or cancel this request: ${url("unsubscribe")}` });
    if (result.state === "rejected") {
      await pool.query("delete from gadda.newsletter_members where email=$1 and token_hash=$2 and confirmed_at is null", [email, digest]);
      throw new OtpFailure("Newsletter confirmation is temporarily unavailable.", 503);
    }
  }
  return { ok: true as const, status: "confirmation_email_requested" as const };
}

export async function updateNewsletter(token: string, action: string) {
  if (!hasDb() || !/^[A-Za-z0-9_-]{43}$/.test(token)) return false;
  const digest = tokenHash(token);
  if (action === "unsubscribe") {
    const result = await (await db()).query(
      "update gadda.newsletter_members set confirmed_at=null, unsubscribed_at=now() where token_hash=$1", [digest]);
    return Boolean(result.rowCount);
  }
  if (action !== "confirm") return false;
  return tx(async client => {
    const { rows } = await client.query<{email: string; source: string}>(`
      update gadda.newsletter_members set confirmed_at=now()
      where token_hash=$1 and confirmed_at is null and requested_at > now() - interval '48 hours'
        and (unsubscribed_at is null or unsubscribed_at < requested_at)
      returning email, source
    `, [digest]);
    if (!rows[0]) return false;
    await client.query("insert into gadda.subscribers (email, consent, source) values ($1,'newsletter-confirmed',$2)", [rows[0].email, rows[0].source]);
    return true;
  });
}
