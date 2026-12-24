"use client";
import { useState } from "react";
import {
  ArrowLeft, ArrowRight, Check, CheckCircle2, Grid2X2, MapPin, Minus, Palette, Phone, Plus, QrCode, Rocket, ShieldCheck, Store, Utensils,
} from "lucide-react";
import { BrandIcon, BrandLoader, Wordmark } from "@/components/brand/brand-mark";
import { LogoPicker, ThemePicker } from "@/components/brand/brand-inputs";
import SignOutButton from "@/components/layout/sign-out";
import { DEFAULT_ACCENT, themeName } from "@/lib/model";

const STEPS = [
  { title: "Restaurant", hint: "Name, address & contact", icon: Store },
  { title: "Brand", hint: "Logo & theme colour", icon: Palette },
  { title: "Tables", hint: "QR codes for your tables", icon: QrCode },
  { title: "Launch", hint: "Review & open dashboard", icon: Rocket },
] as const;

const TABLE_PRESETS = [4, 8, 12, 20];
const SEAT_PRESETS = [2, 4, 6];
const MAX_TABLES = 50;
const SAMPLE_MENU = [["🍕", "Margherita pizza", "₹249"], ["🍔", "Classic burger", "₹149"], ["☕", "Cold coffee", "₹119"]] as const;

const initials = (name: string) => name.split(" ").filter(Boolean).map((s) => s[0]).slice(0, 2).join("").toUpperCase() || "R";
const validPhone = (v: string) => /^[0-9+\-\s]{10,20}$/.test(v.trim());

export default function SetupWizard({ name, email, phone }: { name: string; email: string; phone: string }) {
  const [step, setStep] = useState(0);
  const [form, setForm] = useState({ restaurant: "", address: "", phone, logo: "", accent: DEFAULT_ACCENT as string, tables: 8, seats: 4 });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const first = name.split(" ")[0] || "there";
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => { setForm((f) => ({ ...f, [k]: v })); setError(""); };
  const tableCount = (n: number) => set("tables", Math.max(0, Math.min(MAX_TABLES, n)));

  function check(s: number) {
    if (s === 0) {
      if (!form.restaurant.trim()) return "Please enter your restaurant's name.";
      if (!form.address.trim()) return "Please enter your restaurant's address.";
      if (!validPhone(form.phone)) return "Please enter a valid contact number.";
    }
    return "";
  }
  function go(to: number) {
    for (let s = step; s < to; s++) {
      const problem = check(s);
      if (problem) { setStep(s); setError(problem); return; }
    }
    setError("");
    setStep(to);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  async function launch() {
    const problem = check(0);
    if (problem) { setStep(0); setError(problem); return; }
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/setup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      const data = (await res.json()) as { error?: string; redirect?: string };
      if (!res.ok) throw new Error(data.error || "Something went wrong.");
      window.location.assign(data.redirect || "/dashboard");
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  const pct = Math.round(((step + 1) / STEPS.length) * 100);
  const shownName = form.restaurant.trim() || "Your restaurant";

  return (
    <div className="setup">
      <header className="setup-top">
        <a href="/" className="landing-brand setup-brand" aria-label="RestroView home"><BrandIcon size={40} className="landing-logo" /><b><Wordmark /></b></a>
        <div className="setup-user"><span>Signed in as <b>{email}</b></span><SignOutButton className="ghost smallbtn" withIcon /></div>
      </header>

      <main className="setup-wrap">
        <aside className="setup-rail">
          <p className="setup-kicker">ACCOUNT CREATED <CheckCircle2 size={15} /></p>
          <h2>Hi {first}, let&apos;s get your restaurant live.</h2>
          <p className="setup-rail-sub">Four quick steps — about two minutes. You can change everything later from Settings.</p>
          <ol className="setup-steps">
            {STEPS.map((s, i) => {
              const Icon = s.icon;
              const state = i < step ? "done" : i === step ? "current" : "todo";
              return (
                <li key={s.title} className={state}>
                  <button type="button" onClick={() => (i < step ? go(i) : i > step ? go(i) : undefined)} aria-current={i === step ? "step" : undefined}>
                    <span className="setup-step-dot">{state === "done" ? <Check size={17} strokeWidth={3} /> : <Icon size={17} />}</span>
                    <span><b>{s.title}</b><small>{s.hint}</small></span>
                  </button>
                </li>
              );
            })}
          </ol>
          <div className="setup-progress" aria-label={`Setup ${pct}% complete`}>
            <div><span>Step {step + 1} of {STEPS.length}</span><b>{pct}%</b></div>
            <i><em style={{ width: `${Math.max(pct, 6)}%` }} /></i>
          </div>
        </aside>

        <section className="setup-card" aria-live="polite">
          <p className="setup-eyebrow">STEP {step + 1} OF {STEPS.length} · {STEPS[step].title.toUpperCase()}</p>

          {step === 0 && (
            <div className="setup-pane" key="s0">
              <h1>Tell us about your restaurant</h1>
              <p className="setup-sub">This is how guests will see you when they scan the table QR.</p>
              <label className="field setup-field">
                <span>Restaurant name</span>
                <div className="setup-input"><Store size={18} /><input autoFocus maxLength={100} placeholder="e.g. The Urban Café" value={form.restaurant} onChange={(e) => set("restaurant", e.target.value)} /></div>
              </label>
              <label className="field setup-field">
                <span>Address</span>
                <div className="setup-input"><MapPin size={18} /><input maxLength={200} placeholder="Street, area, city" value={form.address} onChange={(e) => set("address", e.target.value)} /></div>
              </label>
              <label className="field setup-field">
                <span>Contact number</span>
                <div className="setup-input"><Phone size={18} /><input type="tel" inputMode="tel" maxLength={20} placeholder="98765 43210" value={form.phone} onChange={(e) => set("phone", e.target.value)} /></div>
                <small>Shown on bills. We&apos;ve filled in your mobile number — change it if the restaurant has its own.</small>
              </label>
            </div>
          )}

          {step === 1 && (
            <div className="setup-pane" key="s1">
              <h1>Make it look like yours</h1>
              <p className="setup-sub">Your logo and colour appear on the guest menu, bills and QR cards. Both are optional.</p>
              <div className="field setup-field">
                <span>Logo</span>
                <LogoPicker value={form.logo} name={shownName} accent={form.accent} onChange={(logo) => set("logo", logo)} onError={setError} />
              </div>
              <div className="field setup-field">
                <span>Theme colour</span>
                <ThemePicker value={form.accent} onChange={(accent) => set("accent", accent)} />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="setup-pane" key="s2">
              <h1>How many tables do you have?</h1>
              <p className="setup-sub">We&apos;ll create a unique QR code for each table. You can add, rename or remove tables anytime.</p>
              <div className="setup-counter">
                <button type="button" onClick={() => tableCount(form.tables - 1)} aria-label="Fewer tables" disabled={form.tables <= 0}><Minus size={22} /></button>
                <div><b>{form.tables}</b><span>{form.tables === 1 ? "table" : "tables"}</span></div>
                <button type="button" onClick={() => tableCount(form.tables + 1)} aria-label="More tables" disabled={form.tables >= MAX_TABLES}><Plus size={22} /></button>
              </div>
              <div className="setup-chips" role="group" aria-label="Quick pick">
                {TABLE_PRESETS.map((n) => <button type="button" key={n} className={form.tables === n ? "on" : ""} onClick={() => tableCount(n)}>{n} tables</button>)}
                <button type="button" className={form.tables === 0 ? "on" : ""} onClick={() => tableCount(0)}>I&apos;ll add later</button>
              </div>
              {form.tables > 0 && (
                <>
                  <div className="field setup-field"><span>Seats per table</span></div>
                  <div className="setup-chips" role="group" aria-label="Seats per table">
                    {SEAT_PRESETS.map((n) => <button type="button" key={n} className={form.seats === n ? "on" : ""} onClick={() => set("seats", n)}>{n} seats</button>)}
                  </div>
                  <div className="setup-tables" aria-hidden="true">
                    {Array.from({ length: form.tables }, (_, i) => (
                      <span key={i} style={{ animationDelay: `${Math.min(i, 24) * 18}ms` }}><QrCode size={15} />T{String(i + 1).padStart(2, "0")}</span>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="setup-pane" key="s3">
              <h1>You&apos;re all set to launch</h1>
              <p className="setup-sub">Check the details below, then open your dashboard.</p>
              <div className="setup-review">
                <div><span className="setup-review-icon"><Store size={18} /></span><div><small>Restaurant</small><b>{shownName}</b><p>{form.address} · {form.phone}</p></div><button type="button" onClick={() => go(0)}>Edit</button></div>
                <div><span className="setup-review-icon" style={{ background: form.accent }}>{form.logo ? <img src={form.logo} alt="" /> : <Palette size={18} />}</span><div><small>Brand</small><b>{themeName(form.accent)} theme</b><p>{form.logo ? "Logo uploaded" : "No logo yet — initials will be used"}</p></div><button type="button" onClick={() => go(1)}>Edit</button></div>
                <div><span className="setup-review-icon"><Grid2X2 size={18} /></span><div><small>Tables</small><b>{form.tables ? `${form.tables} tables · ${form.seats} seats each` : "No tables yet"}</b><p>{form.tables ? "A QR code will be ready for each one" : "Add tables anytime from your dashboard"}</p></div><button type="button" onClick={() => go(2)}>Edit</button></div>
              </div>
              <div className="setup-next">
                <h3>What happens next</h3>
                <ol>
                  <li><b>Your dashboard opens right away</b><span>Add your menu, staff and UPI details.</span></li>
                  <li><b>Print your table QR codes</b><span>Download them from Tables &amp; QR codes.</span></li>
                  <li><b>RestroView approves your restaurant</b><span>Then guests can scan and order. <ShieldCheck size={13} /></span></li>
                </ol>
              </div>
            </div>
          )}

          {error && <p className="error setup-error" role="alert">{error}</p>}

          <div className="setup-actions">
            {step > 0 ? <button type="button" className="secondary setup-back" onClick={() => go(step - 1)} disabled={busy}><ArrowLeft size={17} /> Back</button> : <span />}
            {step < STEPS.length - 1
              ? <button type="button" className="setup-continue" onClick={() => go(step + 1)}>{step === 1 && !form.logo ? "Skip logo & continue" : "Continue"} <ArrowRight size={17} /></button>
              : <button type="button" className="setup-continue launch" onClick={launch} disabled={busy}><Rocket size={17} /> {busy ? "Setting up…" : "Open my dashboard"}</button>}
          </div>
        </section>

        <aside className="setup-preview" aria-label="Live preview of your guest menu">
          <p className="setup-preview-label"><span /> LIVE PREVIEW</p>
          <div className="setup-phone">
            <div className="setup-phone-notch" />
            <div className="setup-phone-head" style={{ background: form.accent }}>
              <div className="setup-phone-logo">{form.logo ? <img src={form.logo} alt="" /> : initials(shownName)}</div>
              <div><b>{shownName}</b><small>{form.address.trim() || "Your address"}</small></div>
              <em><Grid2X2 size={11} /> Table 01</em>
            </div>
            <div className="setup-phone-body">
              <b className="setup-phone-title">What are you craving?</b>
              <div className="setup-phone-tabs"><span style={{ background: form.accent }}>All</span><span>Mains</span><span>Drinks</span></div>
              {SAMPLE_MENU.map(([emoji, item, price]) => (
                <div className="setup-phone-item" key={item}><span>{emoji}</span><div><b>{item}</b><small>{price}</small></div><i style={{ color: form.accent, borderColor: form.accent }}><Plus size={12} /></i></div>
              ))}
              <div className="setup-phone-cta" style={{ background: form.accent }}><Utensils size={13} /> Place order</div>
            </div>
          </div>
          <p className="setup-preview-note">This is what guests see when they scan a table QR.</p>
        </aside>
      </main>

      {busy && (
        <div className="setup-overlay" role="status">
          <BrandLoader size={92} label="Setting up your restaurant" />
          <h2>Setting up {shownName}…</h2>
          <p>Creating your workspace{form.tables ? ` and ${form.tables} table QR codes` : ""}.</p>
        </div>
      )}
    </div>
  );
}
