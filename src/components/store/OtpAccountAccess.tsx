"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import EmailCodeAccess from "@/components/store/EmailCodeAccess";

type Customer = { id: string; name: string; email: string; mobile: string };

export default function OtpAccountAccess({ onSuccess, emailOtpAvailable }: {
  onSuccess: (customer: Customer) => void;
  emailOtpAvailable: boolean;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [legacy, setLegacy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const useCode = emailOtpAvailable && !legacy;

  async function passwordSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/customer/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not sign in.");
      onSuccess(data.customer);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const emailField = (
    <label className="g-field">
      <span>Email address</span>
      <input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" maxLength={120} placeholder="you@example.com" />
    </label>
  );

  return (
    <section className="g-narrow" style={{ marginInline: "auto", paddingBlock: 48 }}>
      <h1 className="g-h2">Your GADDA account</h1>
      <p className="g-lede">{emailOtpAvailable
        ? "Sign in or create an account with a one-time email code."
        : "Sign in with your existing password. You can also check out as a guest."}</p>
      <div className="g-card-flat" style={{ padding: 24, display: "grid", gap: 16 }}>
        {useCode ? (
          <>
            <label className="g-field">
              <span>Full name (first-time customers)</span>
              <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" maxLength={80} placeholder="Your name" />
            </label>
            {emailField}
            <EmailCodeAccess email={email} name={name} onVerified={onSuccess} />
          </>
        ) : (
          <form onSubmit={passwordSignIn} style={{ display: "grid", gap: 12 }}>
            {emailField}
            <label className="g-field">
              <span>Existing account password</span>
              <input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={8} />
            </label>
            <button className="g-btn g-btn--orange" disabled={busy} type="submit">{busy ? "Signing in…" : "Sign in with password"}</button>
            {error && <small role="alert" className="g-error">{error}</small>}
          </form>
        )}
        {emailOtpAvailable && <button type="button" className="g-link" onClick={() => setLegacy(!legacy)}>
          {legacy ? "Use a one-time email code" : "Sign in with an existing password"}
        </button>}
        <p className="g-note">Newsletters are optional. <Link href="/policies/privacy">Privacy policy</Link>.</p>
      </div>
    </section>
  );
}
