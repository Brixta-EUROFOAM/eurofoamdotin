import Link from "next/link";

export const metadata = { title: "GADDA newsletter", robots: { index: false, follow: false } };

export default async function NewsletterPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { token, action, status } = await searchParams;
  const unsubscribe = action === "unsubscribe";
  const valid = typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token);
  return <main id="main" className="g-wrap g-narrow g-section">
    <h1 className="g-h2">GADDA newsletter</h1>
    {valid ? <form method="post" action="/api/newsletter">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="action" value={unsubscribe ? "unsubscribe" : "confirm"} />
      <button className="g-btn" type="submit">{unsubscribe ? "Unsubscribe" : "Confirm subscription"}</button>
    </form> : <p>{status === "confirmed" ? "Your subscription is confirmed." : status === "unsubscribed" ? "You’ve unsubscribed." : "This link has expired or already been used."}</p>}
    <p><Link href="/">Back to GADDA</Link></p>
  </main>;
}
