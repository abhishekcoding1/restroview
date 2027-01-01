"use client";
import { useState } from "react";
import { UserRound } from "lucide-react";

/** Name and login email. The current password confirms it is really you. */
export default function ProfileCard({ name, email }: { name: string; email: string }) {
  const [form, setForm] = useState({ name, email, current: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const changed = form.name.trim() !== name || form.email.trim().toLowerCase() !== email;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch("/api/auth/profile", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      const d = (await r.json()) as { error?: string; email?: string };
      if (!r.ok) throw new Error(d.error);
      setMsg({ ok: true, text: d.email !== email ? "Saved. Use your new email to log in from now on. Other devices have been signed out." : "Saved." });
      setTimeout(() => window.location.reload(), 1400);
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message || "Could not save your details." });
      setBusy(false);
    }
  }

  return (
    <section className="platform-card password-card">
      <div className="plat-icon"><UserRound size={22} /></div>
      <h2>Your details</h2>
      <p>The name and email you log in with. Enter your current password to save a change.</p>
      <form onSubmit={submit}>
        <div className="formrow">
          <label className="field"><span>Name</span><input required maxLength={100} autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <label className="field"><span>Login email</span><input required type="email" maxLength={254} autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
        </div>
        <label className="field"><span>Current password</span><input type="password" required autoComplete="current-password" value={form.current} onChange={(e) => setForm({ ...form, current: e.target.value })} /></label>
        {msg && <p className={msg.ok ? "plat-success" : "error"} role="status">{msg.text}</p>}
        <button className="secondary" disabled={busy || !changed}>{busy ? "Saving…" : "Save details"}</button>
      </form>
    </section>
  );
}
