"use client";
import { useEffect, useState } from "react";
import AdminPushControls from "@/components/admin/AdminPushControls";

type Info = { configured: boolean; provider: string | null; counts: Record<string, number>; recent: { subject: string; status: string; at: string; detail?: string }[] };
export default function NotificationStatusPanel() {
  const [info,setInfo]=useState<Info|null>(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  async function load() {
    const response = await fetch("/api/admin/notifications", { cache: "no-store" });
    if (response.ok) setInfo(await response.json());
  }
  useEffect(() => { void load().catch(() => setMessage("Couldn’t load email alert status.")); }, []);
  async function retry() {
    setBusy(true);
    try {
      const response=await fetch("/api/admin/notifications", { method: "POST" });
      if(!response.ok) throw new Error("Retry request failed");
      const outcome=await response.json();
      setMessage(`Retried ${outcome.attempted} rejected alerts. ${outcome.accepted} accepted by ${info?.provider ?? "the mail provider"}.`);
      await load();
    } catch { setMessage("Retry failed. Check server logs."); }
    finally { setBusy(false); }
  }
  return <section style={{margin:"28px 0",padding:20,border:"1px solid #ddd",borderRadius:10}}>
    <h2>Admin notifications</h2>
    <h3>Email alerts</h3>
    {!info ? <p>Loading alert status…</p> : <>
      <p>{info.configured ? `${info.provider} is configured for admin email` : "Add the Resend API key and a verified sender to the server environment."}</p>
      <p>Accepted {info.counts.accepted||0} · Rejected {info.counts.failed||0} · Uncertain {info.counts.uncertain||0} · Pending {info.counts.pending||0}</p>
      <button type="button" onClick={retry} disabled={busy||!info.configured||!info.counts.failed} style={{padding:"9px 15px",cursor:"pointer"}}>{busy ? "Retrying…" : "Retry rejected alerts"}</button>
      {info.counts.uncertain>0 && <p role="alert">Check the recorded provider’s activity log before resending an uncertain alert.</p>}
      <ul>{info.recent.map((e,i)=><li key={i}>{e.status.toUpperCase()}: {e.subject}{e.detail ? ` — ${e.detail}` : ""}</li>)}</ul>
      <small>Check the provider’s activity log for inbox delivery.</small>
    </>}
    {message && <p role="status">{message}</p>}
    <AdminPushControls />
  </section>;
}
