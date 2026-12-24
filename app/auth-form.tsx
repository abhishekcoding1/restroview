"use client";
import { useState } from "react";
import { Eye, EyeOff, Grid2X2 } from "lucide-react";
import { LogoPicker, ThemePicker } from "./brand-inputs";
import { DEFAULT_ACCENT } from "./model";

type Mode = "login" | "signup";
const empty = { name: "", email: "", phone: "", password: "", restaurant: "", address: "", logo: "", accent: DEFAULT_ACCENT as string };
type Form = typeof empty;

export default function AuthForm({ mode }: { mode: Mode }) {
  const [form, setForm] = useState<Form>(empty);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const signup = mode === "signup";
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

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
    <form onSubmit={submit} className="auth-form" noValidate={false}>
      {signup && (
        <div className="formrow">
          <label className="field"><span>Your full name</span><input required maxLength={100} autoComplete="name" value={form.name} onChange={set("name")} /></label>
          <label className="field"><span>Mobile number</span><input required type="tel" inputMode="tel" maxLength={20} autoComplete="tel" placeholder="98765 43210" value={form.phone} onChange={set("phone")} /></label>
        </div>
      )}
      <label className="field"><span>Email address</span><input required type="email" maxLength={254} autoComplete="email" value={form.email} onChange={set("email")} /></label>
      <label className="field">
        <span>Password</span>
        <div className="password-input">
          <input required type={show ? "text" : "password"} minLength={signup ? 8 : undefined} maxLength={128} autoComplete={signup ? "new-password" : "current-password"} value={form.password} onChange={set("password")} />
          <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</button>
        </div>
        {signup && <small>At least 8 characters.</small>}
      </label>
      {signup && (
        <>
          <div className="auth-divider">Restaurant details</div>
          <label className="field"><span>Restaurant name</span><input required maxLength={100} placeholder="e.g. The Urban Café" value={form.restaurant} onChange={set("restaurant")} /></label>
          <label className="field"><span>Restaurant address</span><input required maxLength={200} placeholder="Street, city" value={form.address} onChange={set("address")} /></label>

          <div className="auth-divider">Brand <em>optional</em></div>
          <div className="field">
            <span>Logo</span>
            <LogoPicker value={form.logo} name={form.restaurant} accent={form.accent} onChange={(logo) => setForm({ ...form, logo })} onError={setError} />
          </div>
          <div className="field">
            <span>Theme</span>
            <ThemePicker value={form.accent} onChange={(accent) => setForm({ ...form, accent })} />
          </div>
          <div className="signup-preview" style={{ background: form.accent }} aria-label="Preview of your guest menu header">
            <div className="signup-preview-logo">{form.logo ? <img src={form.logo} alt="" /> : (form.restaurant || "Your restaurant").slice(0, 1).toUpperCase()}</div>
            <div><b>{form.restaurant || "Your restaurant"}</b><small>{form.address || "Guest menu preview"}</small></div>
            <span><Grid2X2 size={13} /> Table 01</span>
          </div>
          <small className="auth-hint">You can change the logo and theme anytime from your dashboard settings.</small>
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="landing-primary account-continue" disabled={busy}>
        {busy ? "Please wait…" : signup ? "Create account & open dashboard" : "Log in"}
      </button>
    </form>
  );
}
