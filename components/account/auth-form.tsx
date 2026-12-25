"use client";
import { useState } from "react";
import { ArrowRight, Eye, EyeOff, Lock, Mail, Phone, User } from "lucide-react";

type Mode = "login" | "signup";
const empty = { name: "", email: "", phone: "", password: "" };
type Form = typeof empty;

/** 0–3: length, mixed letters and digits, and a symbol or 12+ characters. */
function strength(p: string) {
  if (p.length < 8) return 0;
  let s = 1;
  if (/[a-z]/i.test(p) && /\d/.test(p)) s++;
  if (/[^a-z0-9]/i.test(p) || p.length >= 12) s++;
  return s;
}
const STRENGTH = ["Too short", "Okay", "Good", "Strong"];

export default function AuthForm({ mode }: { mode: Mode }) {
  const [form, setForm] = useState<Form>(empty);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const signup = mode === "signup";
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) => { setForm({ ...form, [k]: e.target.value }); setError(""); };
  const score = strength(form.password);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const body = signup ? form : { email: form.email, password: form.password };
      const res = await fetch(`/api/auth/${mode}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = (await res.json()) as { error?: string; redirect?: string };
      if (!res.ok) throw new Error(data.error || "Something went wrong.");
      window.location.assign(data.redirect || "/dashboard");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="auth-form">
      {signup && (
        <label className="field"><span>Full name</span>
          <div className="auth-input"><User size={18} /><input required maxLength={100} autoComplete="name" placeholder="e.g. Rahul Sharma" value={form.name} onChange={set("name")} /></div>
        </label>
      )}
      <label className="field"><span>Email address</span>
        <div className="auth-input"><Mail size={18} /><input required type="email" maxLength={254} autoComplete="email" placeholder="you@restaurant.com" value={form.email} onChange={set("email")} /></div>
      </label>
      {signup && (
        <label className="field"><span>Mobile number</span>
          <div className="auth-input"><Phone size={18} /><input required type="tel" inputMode="tel" maxLength={20} autoComplete="tel" placeholder="98765 43210" value={form.phone} onChange={set("phone")} /></div>
        </label>
      )}
      <label className="field">
        {signup ? <span>Password</span> : <span className="auth-label-row">Password <a href="/forgot" className="auth-forgot">Forgot password?</a></span>}
        <div className="auth-input">
          <Lock size={18} />
          <input required type={show ? "text" : "password"} minLength={signup ? 8 : undefined} maxLength={128} autoComplete={signup ? "new-password" : "current-password"} placeholder={signup ? "At least 8 characters" : "Your password"} value={form.password} onChange={set("password")} />
          <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</button>
        </div>
        {signup && form.password && (
          <div className={"auth-strength s" + score} aria-live="polite"><i /><i /><i /><span>{STRENGTH[score]}</span></div>
        )}
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="account-continue" disabled={busy}>
        {busy ? "Please wait…" : signup ? <>Create account & continue <ArrowRight size={18} /></> : <>Log in <ArrowRight size={18} /></>}
      </button>
    </form>
  );
}
