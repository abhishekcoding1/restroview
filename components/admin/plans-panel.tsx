"use client";
import { useState } from "react";
import { ArrowDown, ArrowUp, Check, CheckCircle2, Clock3, Crown, ExternalLink, Eye, EyeOff, Gift, Globe, Plus, Puzzle, Star, Trash2, Wallet, X } from "lucide-react";
import type { BusinessSummary } from "@/lib/account/business-access";
import { ADDON_ONLY, FEATURE_INFO, FEATURE_KEYS, PLAN_FEATURE_KEYS, isOneTime, type FeatureKey } from "@/lib/core/model";
import { inr, trialLabel, yearlySaving, type Plan, type PlanRequest, type Pricing, type Service, type Trial } from "@/lib/billing/pricing";
import { ScannerPicker } from "@/components/payments/scanner";

export type Gateway = { ready: boolean; webhook: boolean };

const date = (v: number) => (v ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(v) : "—");
const blankService = (): Service => ({ id: "", name: "New service", tagline: "", price: 0, includes: [], active: true });
const KIND_LABEL = { plan: "Plan", addon: "Add-on", service: "Service" } as const;
const blankPlan = (n: number): Plan => ({ id: "", name: `Plan ${n}`, tagline: "", monthly: 0, yearly: 0, features: ["ordering"], maxTables: 0, extras: [], popular: false, active: true });

/** Super Admin editor for plans, prices, add-ons and where owners pay. */
export function PricingEditor({ pricing, paymentQr, gateway, onSave, onSaveQr }: {
  pricing: Pricing; paymentQr: string; gateway: Gateway;
  onSave: (p: Pricing) => Promise<boolean>;
  /** Saves RestroView's UPI scanner straight away ("" removes it). */
  onSaveQr: (qr: string) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState<Pricing>(pricing);
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(pricing);
  const setPlan = (i: number, patch: Partial<Plan>) => setDraft((d) => ({ ...d, plans: d.plans.map((p, j) => (j === i ? { ...p, ...patch } : patch.popular ? { ...p, popular: false } : p)) }));
  const move = (i: number, by: number) => setDraft((d) => { const plans = [...d.plans]; const [p] = plans.splice(i, 1); plans.splice(i + by, 0, p); return { ...d, plans }; });
  const toggleFeature = (i: number, k: FeatureKey) => {
    const p = draft.plans[i];
    setPlan(i, { features: p.features.includes(k) ? p.features.filter((x) => x !== k) : FEATURE_KEYS.filter((x) => x === k || p.features.includes(x)) });
  };
  const setService = (i: number, patch: Partial<Service>) => setDraft((d) => ({ ...d, services: d.services.map((s, j) => (j === i ? { ...s, ...patch } : s)) }));
  const save = async (next = draft) => { setBusy(true); if (await onSave(next)) setDraft(next); setBusy(false); };
  const setTrial = (patch: Partial<Trial>) => setDraft((d) => ({ ...d, trial: { ...d.trial, ...patch } }));
  const trial = draft.trial;

  return (
    <div className="pricing-admin">
      <section className={"platform-card pricing-publish" + (draft.published ? " live" : "")}>
        <div className="pricing-publish-icon">{draft.published ? <Eye size={22} /> : <EyeOff size={22} />}</div>
        <div>
          <h2>{draft.published ? "Pricing page is live" : "Pricing page is hidden"}</h2>
          <p>{draft.published ? "Owners can see your plans and request one at /pricing." : "Set your plans and prices, then publish. Until then /pricing shows “coming soon”."}</p>
        </div>
        <a className="ghost smallbtn" href="/pricing" target="_blank" rel="noreferrer"><ExternalLink size={15} /> Preview</a>
        <button className={"switch"} role="switch" aria-checked={draft.published} data-on={draft.published} aria-label="Publish pricing page" onClick={() => setDraft({ ...draft, published: !draft.published })} />
      </section>

      <section className={"platform-card trial-editor" + (trial.enabled ? " on" : "")}>
        <div className="trial-editor-head">
          <span className="trial-editor-icon"><Gift size={22} /></span>
          <div>
            <h2>Free trial for new restaurants {trial.enabled && <em>{trialLabel(trial.days)} free</em>}</h2>
            <p>{trial.enabled
              ? `Every new sign-up can use RestroView free for ${trial.days} days with the modules below, straight away, no approval needed. When it ends they choose a plan to continue.`
              : "Off. New sign-ups wait for your approval and start on the starting plan. Restaurants already on a trial keep it until it ends."}</p>
          </div>
          <button className="switch" role="switch" aria-checked={trial.enabled} data-on={trial.enabled} aria-label="Offer a free trial" onClick={() => setTrial({ enabled: !trial.enabled })} />
        </div>
        {trial.enabled && (
          <>
            <div className="trial-editor-length">
              <label className="field"><span>Trial length (days)</span><input type="number" min={1} max={90} value={trial.days} onChange={(e) => setTrial({ days: Math.max(1, Math.min(90, Number(e.target.value) || 1)) })} /></label>
              <div className="trial-editor-quick" role="group" aria-label="Quick lengths">
                {[7, 14, 30].map((d) => <button key={d} type="button" className={trial.days === d ? "on" : ""} onClick={() => setTrial({ days: d })}>{trialLabel(d)}</button>)}
              </div>
            </div>
            <div className="plan-editor-label">Modules in the free trial <small>Tick what new restaurants get to try, add-ons included.</small></div>
            <div className="plan-editor-features">
              {FEATURE_KEYS.map((k) => {
                const on = trial.features.includes(k);
                return (
                  <button key={k} type="button" className={"plan-feature" + (on ? " on" : "")} aria-pressed={on}
                    onClick={() => setTrial({ features: on ? trial.features.filter((x) => x !== k) : FEATURE_KEYS.filter((x) => x === k || trial.features.includes(x)) })}>
                    <i>{on && <Check size={13} strokeWidth={3} />}</i>{FEATURE_INFO[k].name}{ADDON_ONLY.includes(k) && <em className="addon-only">add-on</em>}
                  </button>
                );
              })}
            </div>
            <div className="trial-editor-foot">
              <button type="button" className="ghost smallbtn" onClick={() => setTrial({ features: [...FEATURE_KEYS] })}>Select every module</button>
              <small className="plan-editor-hint">Saving also updates restaurants that are on the trial now.</small>
            </div>
          </>
        )}
      </section>

      <div className="pricing-plans">
        {draft.plans.map((p, i) => (
          <article key={i} className={"platform-card plan-editor" + (p.popular ? " popular" : "") + (p.active ? "" : " inactive")}>
            <header>
              <span className="plan-editor-rank">{i + 1}</span>
              <input className="plan-editor-name" value={p.name} maxLength={30} aria-label="Plan name" onChange={(e) => setPlan(i, { name: e.target.value })} />
              <div className="plan-editor-tools">
                <button className="iconbutton" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move earlier"><ArrowUp size={15} /></button>
                <button className="iconbutton" disabled={i === draft.plans.length - 1} onClick={() => move(i, 1)} aria-label="Move later"><ArrowDown size={15} /></button>
                <button className="iconbutton danger-text" onClick={() => setDraft({ ...draft, plans: draft.plans.filter((_, j) => j !== i) })} aria-label={"Delete " + p.name}><Trash2 size={15} /></button>
              </div>
            </header>
            <label className="field"><span>Short description</span><input value={p.tagline} maxLength={120} placeholder="Who is this plan for?" onChange={(e) => setPlan(i, { tagline: e.target.value })} /></label>
            <div className="formrow">
              <label className="field"><span>Monthly price (₹)</span><input type="number" min={0} value={p.monthly} onChange={(e) => setPlan(i, { monthly: Number(e.target.value) })} /></label>
              <label className="field"><span>Yearly price (₹)</span><input type="number" min={0} value={p.yearly} placeholder="0 = not offered" onChange={(e) => setPlan(i, { yearly: Number(e.target.value) })} /></label>
            </div>
            <label className="field"><span>Tables allowed</span><input type="number" min={0} max={500} value={p.maxTables} placeholder="0 = no limit" onChange={(e) => setPlan(i, { maxTables: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} /></label>
            <small className="plan-editor-hint">{p.maxTables ? `Restaurants on ${p.name || "this plan"} can use ${p.maxTables} table${p.maxTables === 1 ? "" : "s"}. Extra tables stay but take no orders.` : "0 = no limit on tables."}{!p.monthly && !p.yearly ? " Free plan: owners switch to it themselves, no payment or approval." : ""}</small>
            <small className="plan-editor-hint">{p.yearly ? (yearlySaving(p) ? `Yearly saves ${yearlySaving(p)}% vs monthly.` : "Yearly price is not lower than 12 × monthly.") : "Set a yearly price to offer annual billing."}</small>
            <div className="plan-editor-label">Modules in this plan</div>
            <div className="plan-editor-features">
              {PLAN_FEATURE_KEYS.map((k) => {
                const on = p.features.includes(k);
                const req = FEATURE_INFO[k].requires;
                const missing = on && req && !p.features.includes(req);
                return (
                  <button key={k} type="button" className={"plan-feature" + (on ? " on" : "")} aria-pressed={on} onClick={() => toggleFeature(i, k)}>
                    <i>{on && <Check size={13} strokeWidth={3} />}</i>{FEATURE_INFO[k].name}{missing && <em>needs {FEATURE_INFO[req].name}</em>}
                  </button>
                );
              })}
            </div>
            <label className="field"><span>Extra highlights <small>(one per line)</small></span>
              <textarea rows={3} value={p.extras.join("\n")} placeholder={"Priority support\nFree onboarding"} onChange={(e) => setPlan(i, { extras: e.target.value.split("\n").slice(0, 8) })} />
            </label>
            <div className="plan-editor-flags">
              <label><input type="checkbox" checked={p.popular} onChange={(e) => setPlan(i, { popular: e.target.checked })} /> <Star size={14} /> Most popular</label>
              <label><input type="checkbox" checked={p.active} onChange={(e) => setPlan(i, { active: e.target.checked })} /> Show on pricing page</label>
              <label><input type="radio" name="default-plan" checked={draft.defaultPlan !== "" && draft.defaultPlan === p.id && !!p.id} disabled={!p.id} onChange={() => setDraft({ ...draft, defaultPlan: p.id })} /> {trial.enabled ? "Starting plan if the trial is off" : "Starting plan for new sign-ups"}{!p.id && " (save first)"}</label>
            </div>
          </article>
        ))}
        {draft.plans.length < 6 && (
          <button className="plan-add" onClick={() => setDraft({ ...draft, plans: [...draft.plans, blankPlan(draft.plans.length + 1)] })}>
            <Plus size={22} /><b>Add a plan</b><small>Up to 6 plans</small>
          </button>
        )}
      </div>

      <div className="pricing-extra">
        <section className="platform-card">
          <h2>Single-module add-ons</h2>
          <p className="muted">Shown on the pricing page; owners buy them on top of their plan. Leave 0 to hide. UPI &amp; QR payments and QR card designs are in no plan: they are sold only as add-ons.</p>
          <div className="addon-grid">
            {FEATURE_KEYS.map((k) => (
              <label key={k} className="field"><span>{FEATURE_INFO[k].name}{ADDON_ONLY.includes(k) && <em className="addon-only">add-on only</em>} {isOneTime(k) ? "(₹ one-time)" : "(₹/month)"}</span>
                <input type="number" min={0} value={draft.addons[k] ?? 0} onChange={(e) => setDraft({ ...draft, addons: { ...draft.addons, [k]: Number(e.target.value) } })} />
              </label>
            ))}
          </div>
        </section>
        <section className="platform-card services-editor">
          <h2>Extra services</h2>
          <p className="muted">Work your team does outside the software, such as website development. Not part of any plan; owners request it on the pricing page and you confirm the price.</p>
          {draft.services.map((s, i) => (
            <div key={i} className="service-editor">
              <div className="service-editor-head">
                <span className="paymethod-icon"><Globe size={17} /></span>
                <input className="plan-editor-name" value={s.name} maxLength={40} aria-label="Service name" onChange={(e) => setService(i, { name: e.target.value })} />
                <button className="iconbutton danger-text" onClick={() => setDraft({ ...draft, services: draft.services.filter((_, j) => j !== i) })} aria-label={"Delete " + s.name}><Trash2 size={15} /></button>
              </div>
              <label className="field"><span>Short description</span><input value={s.tagline} maxLength={140} onChange={(e) => setService(i, { tagline: e.target.value })} /></label>
              <label className="field"><span>Starting price (₹, one-time) <small>0 = price on request</small></span><input type="number" min={0} value={s.price} onChange={(e) => setService(i, { price: Number(e.target.value) })} /></label>
              <label className="field"><span>What&apos;s included <small>(one per line)</small></span><textarea rows={4} value={s.includes.join("\n")} onChange={(e) => setService(i, { includes: e.target.value.split("\n").slice(0, 8) })} /></label>
              <label className="service-editor-flag"><input type="checkbox" checked={s.active} onChange={(e) => setService(i, { active: e.target.checked })} /> Show on pricing page</label>
            </div>
          ))}
          {draft.services.length < 6 && <button className="secondary smallbtn" onClick={() => setDraft({ ...draft, services: [...draft.services, blankService()] })}><Plus size={15} /> Add a service</button>}
        </section>
        <section className="platform-card">
          <h2>How owners pay you</h2>
          <p className="muted">Owners pay you for their plan. Guests at a restaurant always pay that restaurant directly, never through RestroView.</p>
          <div className={"paymethod" + (draft.payment.online ? " on" : "")}>
            <div className="paymethod-head">
              <span className="paymethod-icon"><Wallet size={18} /></span>
              <div>
                <b>Online checkout · Razorpay</b>
                <small>{gateway.ready ? "Connected. Owners pay by card, UPI or netbanking and their plan activates automatically." : "Not connected yet. Owners pay you manually by UPI until you add your Razorpay keys."}</small>
              </div>
              <button className="switch" role="switch" aria-checked={draft.payment.online} data-on={draft.payment.online} disabled={!gateway.ready && !draft.payment.online}
                aria-label="Accept online payments with Razorpay" onClick={() => setDraft({ ...draft, payment: { ...draft.payment, online: !draft.payment.online } })} />
            </div>
            {!gateway.ready && <p className="paymethod-help">To connect, add your keys from Razorpay Dashboard → Account & Settings → API keys as Worker secrets: <code>npx wrangler secret put RAZORPAY_KEY_ID</code> and <code>npx wrangler secret put RAZORPAY_KEY_SECRET</code>.</p>}
            {gateway.ready && !gateway.webhook && <p className="paymethod-help">Recommended: add a Razorpay webhook to <code>/api/razorpay/webhook</code> (events payment.captured, order.paid) and save its secret as <code>RAZORPAY_WEBHOOK_SECRET</code>, so plans activate even if an owner closes the page early.</p>}
          </div>
          <h3 className="paymethod-title">Manual UPI <small>{draft.payment.online ? "shown as another way to pay" : "you verify, then activate"}</small></h3>
          <div className="settingblock"><span>Your UPI scanner</span><ScannerPicker value={paymentQr} onSave={onSaveQr} hint="Upload the QR code of your UPI or bank account. Owners scan it to pay for their plan." /></div>
          <label className="field"><span>Your UPI ID</span><input value={draft.payment.upi} placeholder="restroview@okaxis" onChange={(e) => setDraft({ ...draft, payment: { ...draft.payment, upi: e.target.value.trim() } })} /></label>
          <label className="field"><span>Payee name</span><input value={draft.payment.name} maxLength={40} onChange={(e) => setDraft({ ...draft, payment: { ...draft.payment, name: e.target.value } })} /></label>
          <label className="field"><span>Note for owners (optional)</span><textarea rows={2} maxLength={200} value={draft.payment.note} placeholder="e.g. Plans are activated within one working day." onChange={(e) => setDraft({ ...draft, payment: { ...draft.payment, note: e.target.value } })} /></label>
        </section>
        <section className="platform-card">
          <h2>WhatsApp button on the website</h2>
          <p className="muted">Visitors of the public website (home, pricing, services) see a WhatsApp button at the bottom that opens a chat with this number. It never shows in restaurant dashboards. Leave empty to hide it.</p>
          <label className="field"><span>WhatsApp number</span><input inputMode="tel" value={draft.whatsapp} placeholder="98765 43210" maxLength={20} onChange={(e) => setDraft({ ...draft, whatsapp: e.target.value.replace(/\D/g, "") })} /></label>
        </section>
      </div>

      <div className={"pricing-savebar" + (dirty ? " dirty" : "")}>
        <span>{dirty ? "You have unsaved changes. Restaurants on an edited plan update when you save." : "All changes saved."}</span>
        <button className="secondary" disabled={!dirty || busy} onClick={() => setDraft(pricing)}>Discard</button>
        <button className="primary" disabled={!dirty || busy} onClick={() => save()}>{busy ? "Saving…" : "Save plans & pricing"}</button>
      </div>
    </div>
  );
}

type Activation = { request?: PlanRequest; shop: string; plan: string; cycle: "monthly" | "yearly"; paidAmount: string; reference: string; note: string };

/** Owners' plan requests: verify the payment, then activate (features follow the plan). */
export function PlanRequests({ requests, businesses, pricing, onAct }: {
  requests: PlanRequest[]; businesses: BusinessSummary[]; pricing: Pricing;
  onAct: (body: Record<string, unknown>, message: string) => Promise<boolean>;
}) {
  const [form, setForm] = useState<Activation | null>(null);
  const [busy, setBusy] = useState(false);
  const byId = (id: string) => businesses.find((b) => b.id === id);
  const pending = requests.filter((r) => r.status === "pending"), history = requests.filter((r) => r.status !== "pending");
  const kind = form?.request?.kind ?? "plan";
  const plan = pricing.plans.find((p) => p.id === form?.plan);
  const amount = form?.request ? form.request.amount / 100 : plan ? (form?.cycle === "yearly" ? plan.yearly : plan.monthly) : 0;

  const open = (r?: PlanRequest) => setForm(r
    ? { request: r, shop: r.shop, plan: r.plan_id, cycle: r.cycle, paidAmount: String(r.amount / 100), reference: r.reference, note: "" }
    : { shop: businesses.find((b) => b.status !== "Removed")?.id ?? "", plan: pricing.plans[0]?.id ?? "", cycle: "monthly", paidAmount: String(pricing.plans[0]?.monthly ?? 0), reference: "", note: "" });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setBusy(true);
    const ok = await onAct(form.request
      ? { action: "activatePlan", request: form.request.id, paidAmount: form.paidAmount, reference: form.reference, note: form.note }
      : { action: "activatePlan", id: form.shop, plan: form.plan, cycle: form.cycle, paidAmount: form.paidAmount, reference: form.reference, note: form.note },
    `${form.request?.plan_name ?? plan?.name ?? "Plan"} ${kind === "service" ? "confirmed" : "activated"} for ${byId(form.shop)?.name ?? "the restaurant"}.`);
    setBusy(false);
    if (ok) setForm(null);
  };

  return (
    <>
      <section className="platform-card admin-table-card">
        <div className="plat-section-head">
          <div><h2>Waiting for activation</h2><p>Plans, add-ons and services owners asked for. Check the payment in your UPI app, then activate: modules switch on automatically. For a service, call the owner first. Services paid online appear under Recent requests as paid.</p></div>
          <button className="primary smallbtn" onClick={() => open()} disabled={!pricing.plans.length || !businesses.length}><Crown size={15} /> Activate a plan</button>
        </div>
        {pending.length ? (
          <div className="request-list">
            {pending.map((r) => {
              const b = byId(r.shop);
              return (
                <article key={r.id} className="request-card">
                  <span className="feature-avatar" style={{ background: b?.logo ? "#fff" : b?.accent }}>{b?.logo ? <img src={b.logo} alt="" /> : (b?.name ?? "?").slice(0, 2).toUpperCase()}</span>
                  <div className="request-main"><b>{b?.name ?? "Restaurant"}</b><small>{b?.ownerName} · {b?.phone || b?.email}</small></div>
                  <div className="request-plan"><span className={"plan-chip " + (r.kind ?? "plan")}>{r.kind === "service" ? <Globe size={13} /> : r.kind === "addon" ? <Puzzle size={13} /> : <Crown size={13} />} {r.plan_name}</span><small>{KIND_LABEL[r.kind ?? "plan"]} · {r.kind === "service" || (r.kind === "addon" && isOneTime(r.plan_id)) ? "One-time" : r.cycle === "yearly" ? "Yearly" : "Monthly"}</small></div>
                  <div className="request-amount"><b>{inr(r.amount / 100)}</b><small className={r.reference?.startsWith("Paid") ? "request-paid" : ""}>{r.reference || "No payment reference"}</small></div>
                  <small className="request-time"><Clock3 size={13} /> {date(r.created_at)}</small>
                  <div className="request-actions">
                    <button className="primary smallbtn" onClick={() => open(r)}><CheckCircle2 size={15} /> {r.kind === "service" ? "Confirm" : "Activate"}</button>
                    <button className="secondary smallbtn" onClick={() => onAct({ action: "declinePlan", request: r.id }, "Request declined.")}><X size={15} /> Decline</button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : <div className="platform-empty"><Wallet size={32} /><h3>No pending requests</h3><p>When an owner chooses a plan, an add-on or a service on the pricing page, it appears here.</p></div>}
      </section>

      {history.length > 0 && (
        <section className="platform-card admin-table-card">
          <div className="plat-section-head"><div><h2>Recent requests</h2><p>Activated, declined and cancelled.</p></div></div>
          <div className="tablewrap"><table><thead><tr><th>Restaurant</th><th>Plan</th><th>Amount</th><th>Requested</th><th>Status</th></tr></thead>
            <tbody>{history.slice(0, 50).map((r) => <tr key={r.id}><td><b>{byId(r.shop)?.name ?? "Restaurant"}</b></td><td>{r.plan_name}<small>{KIND_LABEL[r.kind ?? "plan"]} · {r.kind === "service" ? "one-time" : r.cycle}{r.method === "razorpay" ? " · Razorpay" : ""}</small></td><td>{inr(r.amount / 100)}{r.gateway_payment ? <small>{r.gateway_payment}</small> : null}</td><td>{date(r.created_at)}</td><td><span className={"access-badge " + (r.status === "activated" ? "active" : r.status === "declined" ? "rejected" : "removed")}>{r.status === "activated" && r.kind === "service" ? (r.method === "razorpay" ? "paid" : "confirmed") : r.status}</span></td></tr>)}</tbody>
          </table></div>
        </section>
      )}

      {form && (
        <div className="modalback" onClick={() => !busy && setForm(null)}>
          <section className="modal admin-modal" role="dialog" aria-modal="true" aria-label="Activate" onClick={(e) => e.stopPropagation()}>
            <div className="modalhead"><h2>{kind === "service" ? "Confirm service order" : kind === "addon" ? "Activate add-on" : "Activate plan"}</h2><button className="iconbutton" onClick={() => setForm(null)} aria-label="Close"><X /></button></div>
            <form onSubmit={submit}>
              {form.request ? (
                <p><b>{byId(form.shop)?.name}</b> · {form.request.plan_name} · {kind === "plan" ? form.request.cycle : KIND_LABEL[kind]}</p>
              ) : (
                <>
                  <label className="field"><span>Restaurant</span>
                    <select value={form.shop} onChange={(e) => setForm({ ...form, shop: e.target.value })}>{businesses.filter((b) => b.status !== "Removed").map((b) => <option key={b.id} value={b.id}>{b.name} — {b.ownerName}</option>)}</select>
                  </label>
                  <div className="formrow">
                    <label className="field"><span>Plan</span>
                      <select value={form.plan} onChange={(e) => { const p = pricing.plans.find((x) => x.id === e.target.value); setForm({ ...form, plan: e.target.value, cycle: "monthly", paidAmount: String(p?.monthly ?? 0) }); }}>{pricing.plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
                    </label>
                    <label className="field"><span>Billing</span>
                      <select value={form.cycle} onChange={(e) => { const cycle = e.target.value as "monthly" | "yearly"; setForm({ ...form, cycle, paidAmount: String(cycle === "yearly" ? plan?.yearly ?? 0 : plan?.monthly ?? 0) }); }}>
                        <option value="monthly">Monthly</option>{plan?.yearly ? <option value="yearly">Yearly</option> : null}
                      </select>
                    </label>
                  </div>
                </>
              )}
              <div className="activation-summary">
                <div><small>{kind === "service" ? "Starting price" : kind === "addon" ? "Add-on price" : "Plan price"}</small><b>{amount ? inr(amount) : "On request"}</b></div>
                {kind === "plan" ? <div><small>Access extends by</small><b>{form.cycle === "yearly" ? "365 days" : "30 days"}</b></div>
                  : <div><small>{kind === "addon" ? "Switches on" : "Delivered by"}</small><b>{kind === "addon" ? "Right away" : "Your team"}</b></div>}
              </div>
              <div className="formrow">
                <label className="field"><span>Amount received (₹)</span><input type="number" min={0} step=".01" value={form.paidAmount} onChange={(e) => setForm({ ...form, paidAmount: e.target.value })} /></label>
                <label className="field"><span>Payment reference</span><input value={form.reference} maxLength={150} placeholder="UPI transaction ID" onChange={(e) => setForm({ ...form, reference: e.target.value })} /></label>
              </div>
              <label className="field"><span>Message to owner (optional)</span><textarea value={form.note} maxLength={300} onChange={(e) => setForm({ ...form, note: e.target.value })} /></label>
              <p className="muted">{kind === "addon" ? "The module switches on for this restaurant on top of its plan, and the payment is recorded. You can remove it later in Feature access."
                : kind === "service" ? "Marks the order confirmed and records what you received. Enter the final price you agreed with the owner."
                  : "The restaurant is approved, its modules switch to exactly what this plan includes, and the payment is recorded."}</p>
              <button className="primary wide" disabled={busy || !form.shop || (!form.request && !plan)}>{busy ? "Saving…" : kind === "service" ? "Confirm order" : "Confirm payment & activate"}</button>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
