"use client";

import { useEffect, useState } from "react";

const api = "/api/admin/notifications/push";
type Config = { database: boolean; publicKey: string | null };
type Action = "enable" | "disable" | "test";

function supported() {
  return window.isSecureContext && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

async function subscription() {
  const registration = await navigator.serviceWorker.getRegistration("/admin/crm");
  return registration?.pushManager.getSubscription() ?? null;
}

async function request(body: object) {
  const response = await fetch(api, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "The push request failed.");
  return result;
}

function applicationKey(key: string) {
  const base64 = key.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(base64), char => char.charCodeAt(0));
}

export default function AdminPushControls() {
  const [config, setConfig] = useState<Config | null>(null);
  const [available, setAvailable] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    async function load() {
      const response = await fetch(api, { cache: "no-store" });
      if (!response.ok) throw new Error("Couldn’t load push status.");
      setConfig(await response.json());
      const canPush = supported();
      setAvailable(canPush);
      if (!canPush) return;
      const current = await subscription();
      if (current) setEnabled(Boolean((await request({ action: "status", endpoint: current.endpoint })).enabled));
    }
    void load().catch(() => setMessage("Couldn’t load push status. Refresh the page to try again."));
  }, []);

  async function change(action: Action) {
    setBusy(true);
    setMessage("");
    try {
      if (action === "enable" && config?.publicKey) {
        if (await Notification.requestPermission() !== "granted") throw new Error("Allow GADDA notifications in your browser settings to receive push alerts.");
        await navigator.serviceWorker.register("/admin/gadda-push-sw.js", { scope: "/admin/" });
        const registration = await navigator.serviceWorker.ready;
        const key = applicationKey(config.publicKey);
        let current = await registration.pushManager.getSubscription();
        if (current) {
          const oldKey = current.options.applicationServerKey;
          if (!oldKey || new Uint8Array(oldKey).join() !== key.join()) {
            await request({ action: "disable", endpoint: current.endpoint });
            await current.unsubscribe();
            current = null;
          }
        }
        current ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key.buffer });
        await request({ action, subscription: current.toJSON() });
        setEnabled(true);
        setMessage("Push alerts enabled on this device.");
        return;
      }
      const current = await subscription();
      if (!current) {
        setEnabled(false);
        throw new Error("Enable push on this device first.");
      }
      await request({ action, endpoint: current.endpoint });
      if (action === "disable") {
        setEnabled(false);
        await current.unsubscribe();
        setMessage("Push alerts disabled on this device.");
      } else {
        setMessage("Test accepted by the push service. Check your device notifications.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The push request failed.");
    } finally {
      setBusy(false);
    }
  }

  return <div>
    <h3>Browser push</h3>
    <p>Get an alert on this device for new orders, payments and callback requests.</p>
    {config && (!config.database ? <p>Connect GADDA’s Postgres database to save devices.</p>
      : !config.publicKey ? <p>Add the Web Push keys to the server environment.</p>
      : !available ? <p>Open the admin inbox in a browser with Web Push. On iPhone or iPad, add GADDA to the Home Screen and open it from there.</p>
      : <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <button type="button" className="btn btn-outline-primary" disabled={busy} onClick={() => void change(enabled ? "disable" : "enable")}>
          {enabled ? "Disable push on this device" : "Enable push on this device"}
        </button>
        {enabled && <button type="button" className="btn btn-outline-primary" disabled={busy} onClick={() => void change("test")}>Send a test notification</button>}
      </div>)}
    {message && <p role="status">{message}</p>}
  </div>;
}
