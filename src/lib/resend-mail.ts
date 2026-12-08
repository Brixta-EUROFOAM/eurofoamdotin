import { createHash } from "node:crypto";

type Mail = { to: string; subject: string; text: string; key: string; application?: string };
export type MailResult = { state: "accepted" | "rejected" | "uncertain"; detail: string; status?: number };

export function validEmail(value: string) {
  return value.length <= 254 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value);
}

export function resendConfig() {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = (process.env.RESEND_FROM_EMAIL || process.env.GADDA_EMAIL_FROM || process.env.GADDA_ALERT_FROM || "").trim();
  return apiKey && validEmail(from) ? { apiKey, from } : null;
}

export async function sendResendMail(mail: Mail): Promise<MailResult> {
  const config = resendConfig();
  if (!config || !validEmail(mail.to)) {
    return { state: "rejected", detail: "Set a Resend API key, a verified sender and a valid recipient." };
  }
  try {
    const result = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `gadda/${createHash("sha256").update(mail.key).digest("hex")}`,
      },
      body: JSON.stringify({ from: `GADDA${mail.application ? " " + mail.application : ""} <${config.from}>`,
        to: [mail.to], subject: mail.subject, text: mail.text }),
      signal: AbortSignal.timeout(4500),
      cache: "no-store",
    });
    if (result.ok) {
      const accepted = await result.json().catch(() => null) as { id?: string } | null;
      if (accepted?.id) return { state: "accepted", detail: "Accepted by Resend. Check its email log for delivery.", status: result.status };
    }
    const status = result.status;
    if (status === 401 || status === 403) return { state: "rejected", status, detail: "Resend rejected the key or sending domain. Verify both in Resend." };
    if (status === 429) return { state: "rejected", status, detail: "Resend rate or sending limit reached." };
    if (status >= 400 && status < 500 && status !== 408 && status !== 409) {
      return { state: "rejected", status, detail: `Resend rejected the message (HTTP ${status}).` };
    }
    return { state: "uncertain", status, detail: "Check the Resend email log for this send before retrying." };
  } catch {
    return { state: "uncertain", detail: "Resend could not be reached. Check its email log before retrying." };
  }
}
