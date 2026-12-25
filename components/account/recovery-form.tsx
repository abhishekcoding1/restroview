"use client";
import { useState } from "react";
import { ArrowRight, Eye, EyeOff, Lock, Mail, MailCheck, Store, UsersRound } from "lucide-react";

/** The email form ("forgot") or the new-password form ("reset") of password recovery. */
export default function RecoveryForm({ mode, token }: { mode: "forgot" | "reset"; token: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (mode === "reset" && password !== confirm) return setError("The two passwords do not match.");
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mode === "forgot" ? { email } : { token, password }),
      });
      const data = (await res.json()) as { error?: string; redirect?: string };
      if (!res.ok) throw new Error(data.error || "Something went wrong.");
      if (mode === "reset") return window.location.assign(data.redirect || "/dashboard");
      setSent(true);
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  }

  if (sent) {
    return (
      <div className="recovery-sent" role="status">
        <p className="recovery-sent-head"><MailCheck size={20} /> Request sent for <b>{email}</b></p>
        <ul>
          <li><UsersRound size={18} /><div><b>Staff member?</b><span>Your restaurant owner sees your request on their Staff page and gives you a new password.</span></div></li>
          <li><Store size={18} /><div><b>Restaurant owner?</b><span>RestroView support sends a one-time reset link to the mobile number on your account.</span></div></li>
        </ul>
        <small>If no account uses this email, nothing is sent.</small>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="auth-form">
      {mode === "forgot" ? (
        <label className="field"><span>Email address</span>
          <div className="auth-input"><Mail size={18} /><input required autoFocus type="email" maxLength={254} autoComplete="email" placeholder="you@restaurant.com" value={email} onChange={(e) => { setEmail(e.target.value); setError(""); }} /></div>
        </label>
      ) : (
        <>
          <label className="field"><span>New password</span>
            <div className="auth-input">
              <Lock size={18} />
              <input required autoFocus type={show ? "text" : "password"} minLength={8} maxLength={128} autoComplete="new-password" placeholder="At least 8 characters" value={password} onChange={(e) => { setPassword(e.target.value); setError(""); }} />
              <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</button>
            </div>
          </label>
          <label className="field"><span>Confirm new password</span>
            <div className="auth-input"><Lock size={18} /><input required type={show ? "text" : "password"} minLength={8} maxLength={128} autoComplete="new-password" placeholder="Type it again" value={confirm} onChange={(e) => { setConfirm(e.target.value); setError(""); }} /></div>
          </label>
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="account-continue" disabled={busy}>
        {busy ? "Please wait…" : mode === "forgot" ? <>Send reset request <ArrowRight size={18} /></> : <>Save & log in <ArrowRight size={18} /></>}
      </button>
    </form>
  );
}
