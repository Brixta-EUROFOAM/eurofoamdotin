"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import TurnstileWidget from "@/components/store/TurnstileWidget";

const API = "/edge-preview/gadda-pro/__conversion";
const DONE = "gaddaNewsletterDoneV1";
const EVENT = "gadda:newsletter-saved";

export default function NewsletterForm() {
  const [state, setState] = useState<
    "idle" | "checking" | "sending" | "done" | "error"
  >("idle");

  const [ready, setReady] = useState(false);
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [run, setRun] = useState(0);
  const [error, setError] = useState("");

  const token = useRef("");
  const pending = useRef("");
  const sending = useRef(false);
  const timer = useRef<number | null>(null);

  function clearWait() {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
  }

  useEffect(() => {
    function sync() {
      try {
        if (localStorage.getItem(DONE)) {
          pending.current = "";
          clearWait();
          setState("done");
        }
      } catch {}
    }

    function saved() {
      pending.current = "";
      clearWait();
      setState("done");
    }

    sync();
    setReady(true);

    window.addEventListener("storage", sync);
    window.addEventListener(EVENT, saved);

    return () => {
      clearWait();
      window.removeEventListener("storage", sync);
      window.removeEventListener(EVENT, saved);
    };
  }, []);

  function fail(message: string) {
    clearWait();
    pending.current = "";
    token.current = "";
    sending.current = false;
    setError(message);
    setRun(n => n + 1);
    setState("error");
  }

  async function send(email: string, challenge: string) {
    if (sending.current) return;

    sending.current = true;
    pending.current = "";
    token.current = "";
    clearWait();

    setState("sending");
    setError("");

    try {
      const res = await fetch(API + "/signup", {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({
          email,
          consent: true,
          token: challenge,
          source: "footer"
        }),
        signal: AbortSignal.timeout(30000)
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok || data.ok !== true) {
        throw new Error(data.error || "Please try again.");
      }

      try {
        localStorage.setItem(DONE, "1");
      } catch {}

      setState("done");
      window.dispatchEvent(new Event(EVENT));

    } catch (e) {
      fail(e instanceof Error ? e.message : "Please try again.");
    } finally {
      sending.current = false;
    }
  }

  function onToken(value: string) {
    token.current = value;

    if (value && pending.current && !sending.current) {
      void send(pending.current, value);
    }
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!ready || sending.current ||
        pending.current || state === "done") return;

    const data = new FormData(e.currentTarget);
    const email = String(data.get("email") || "").trim();

    if (!email) return;

    setError("");

    if (token.current) {
      void send(email, token.current);
      return;
    }

    pending.current = email;
    setVerifyOpen(true);
    setState("checking");

    clearWait();

    timer.current = window.setTimeout(() => {
      fail("Security check timed out. Please try again.");
    }, 45000);
  }

  if (state === "done") {
    return (
      <div role="status" style={{
        marginTop: 22,
        color: "#fff"
      }}>
        <strong>Thanks for signing up!</strong>
        <p>Your newsletter request has been saved.</p>
      </div>
    );
  }

  const busy = state === "checking" || state === "sending";

  return (
    <form
      method="POST"
      action={API + "/signup"}
      onSubmit={submit}
      style={{marginTop: 22}}
    >
      <label htmlFor="news-email" style={{
        color: "#fff",
        fontWeight: 600
      }}>
        Mattress tips, new launches and exclusive offers.
      </label>

      <div className="g-footer-news">
        <input
          id="news-email"
          name="email"
          type="email"
          required
          maxLength={254}
          placeholder="Enter your email"
          autoComplete="email"
          readOnly={busy}
          onFocus={() => setVerifyOpen(true)}
        />

        <button
          type="submit"
          className="g-btn g-btn--orange g-btn--sm"
          style={{minHeight: 46}}
          disabled={!ready || busy}
        >
          {busy ? "Subscribing..." : "Subscribe"}
        </button>
      </div>

      {verifyOpen && (
        <TurnstileWidget
          key={run}
          action="newsletter"
          configUrl={API + "/config"}
          interactionOnly
          onToken={onToken}
        />
      )}

      <small style={{
        display: "block",
        marginTop: 8,
        color: "rgba(255,255,255,.6)"
      }}>
        By subscribing, you agree to receive GADDA emails.
        Unsubscribe anytime.{" "}
        <a href="/policies/privacy">Privacy notice</a>.
      </small>

      {error && (
        <p role="alert" style={{
          color: "#ffb4a3",
          marginTop: 8
        }}>
          {error}
        </p>
      )}
    </form>
  );
}
