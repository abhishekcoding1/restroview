"use client";
import { useState } from "react";
import { KeyRound } from "lucide-react";

export default function PasswordCard() {
  const [form, setForm] = useState({ current: "", next: "", confirm: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (form.next !== form.confirm) return setMsg({ ok: false, text: "New passwords do not match." });
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch("/api/auth/password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      const d = (await r.json()) as { error?: string };
      if (!r.ok) throw new Error(d.error);
      setForm({ current: "", next: "", confirm: "" });
      setMsg({ ok: true, text: "Password updated. Other devices have been signed out." });
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message || "Could not update password." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="platform-card password-card">
      <div className="plat-icon"><KeyRound size={22} /></div>
      <h2>Change password</h2>
      <p>Use at least 8 characters. Changing it signs you out on other devices.</p>
      <form onSubmit={submit}>
        <label className="field"><span>Current password</span><input type="password" required autoComplete="current-password" value={form.current} onChange={(e) => setForm({ ...form, current: e.target.value })} /></label>
        <div className="formrow">
          <label className="field"><span>New password</span><input type="password" required minLength={8} autoComplete="new-password" value={form.next} onChange={(e) => setForm({ ...form, next: e.target.value })} /></label>
          <label className="field"><span>Confirm new password</span><input type="password" required minLength={8} autoComplete="new-password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} /></label>
        </div>
        {msg && <p className={msg.ok ? "plat-success" : "error"} role="status">{msg.text}</p>}
        <button className="secondary" disabled={busy}>{busy ? "Saving…" : "Update password"}</button>
      </form>
    </section>
  );
}
