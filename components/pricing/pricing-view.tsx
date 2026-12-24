"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight, BadgeCheck, Check, CheckCircle2, ClipboardList, Clock3, Crown, Gift, Grid2X2, LayoutDashboard, Minus, Palette,
  Receipt, Smartphone, Sparkles, Users, Utensils, Wallet, X,
} from "lucide-react";
import { CORE_FEATURES, FEATURE_INFO, FEATURE_KEYS, type FeatureKey } from "@/lib/model";
import { inr, priceFor, yearlySaving, type Plan, type PlanRequest, type Pricing } from "@/lib/pricing";
import { upiLink } from "@/lib/billing";
import { qrMatrix } from "@/lib/qr";

type Cycle = "monthly" | "yearly";
type OwnerShop = { id: string; name: string; plan: string; status: string; expiryAt: number };
type OwnerState = { shops: OwnerShop[]; requests: PlanRequest[] };

const ICONS: Record<FeatureKey, typeof Gift> = { ordering: ClipboardList, billing: Receipt, loyalty: Gift, staff: Users, branding: Palette };
const CORE_ICONS = [Utensils, Grid2X2, LayoutDashboard];

function QrCode({ text, size = 168 }: { text: string; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    try {
      const m = qrMatrix(text), n = m.length + 8, s = Math.max(2, Math.floor(size / n));
      canvas.width = canvas.height = n * s;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, n * s, n * s);
      ctx.fillStyle = "#0b2a43";
      m.forEach((row, y) => row.forEach((on, x) => { if (on) ctx.fillRect((x + 4) * s, (y + 4) * s, s, s); }));
    } catch { canvas.width = canvas.height = 1; }
  }, [text, size]);
  return <canvas ref={ref} className="pricing-qr" aria-label="UPI payment QR code" />;
}

export default function PricingView({ published, plans, addons, viewer }: {
  published: boolean; plans: Plan[]; addons: Pricing["addons"]; viewer: "guest" | "owner" | "admin";
}) {
  const offersYearly = plans.some((p) => p.yearly > 0);
  const [cycle, setCycle] = useState<Cycle>("monthly");
  const [owner, setOwner] = useState<OwnerState | null>(null);
  const [payment, setPayment] = useState<Pricing["payment"] | null>(null);
  const [choice, setChoice] = useState<Plan | null>(null);
  const [shopId, setShopId] = useState("");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");
  const bestSaving = Math.max(0, ...plans.map(yearlySaving));

  useEffect(() => {
    if (viewer !== "owner") return;
    fetch("/api/plans", { cache: "no-store" }).then((r) => r.json() as Promise<{ owner: OwnerState | null; payment: Pricing["payment"] | null }>).then((d) => { setOwner(d.owner); setPayment(d.payment); setShopId(d.owner?.shops?.[0]?.id ?? ""); }).catch(() => {});
  }, [viewer]);

  const shop = owner?.shops.find((s) => s.id === shopId);
  const pendingFor = (id: string) => owner?.requests.find((r) => r.shop === id && r.status === "pending");
  const pending = shop ? pendingFor(shop.id) : undefined;
  const priceOf = (p: Plan) => (cycle === "yearly" && p.yearly ? p.yearly : p.monthly);
  const cycleOf = (p: Plan): Cycle => (cycle === "yearly" && p.yearly ? "yearly" : "monthly");

  async function send(action: "request" | "cancel", body: Record<string, unknown>) {
    setBusy(true); setError("");
    try {
      const r = await fetch("/api/plans", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, shop: shopId, ...body }) });
      const d = (await r.json()) as OwnerState & { error?: string };
      if (!r.ok) throw new Error(d.error || "Something went wrong.");
      setOwner({ shops: d.shops, requests: d.requests });
      return true;
    } catch (e) { setError((e as Error).message); return false; } finally { setBusy(false); }
  }

  const cta = (p: Plan) => {
    if (viewer === "guest") return <a className="plan-cta" href="/signup">Get started <ArrowRight size={16} /></a>;
    if (viewer === "admin") return <a className="plan-cta ghost" href="/admin">Manage plans</a>;
    if (owner && !owner.shops.length) return <a className="plan-cta" href="/setup">Finish restaurant setup</a>;
    if (shop?.plan === p.id && shop.status === "Active") return <span className="plan-cta current"><BadgeCheck size={16} /> Current plan</span>;
    if (pending?.plan_id === p.id) return <span className="plan-cta current"><Clock3 size={16} /> Awaiting activation</span>;
    return <button className="plan-cta" onClick={() => { setChoice(p); setReference(""); setError(""); setSent(""); }}>Choose {p.name} <ArrowRight size={16} /></button>;
  };

  if (!published) {
    return (
      <section className="pricing-hero pricing-soon">
        <div className="landing-wrap">
          <span className="pricing-kicker"><Sparkles size={15} /> PRICING</span>
          <h1>Plans are coming soon</h1>
          <p>We&apos;re finalising simple monthly plans for restaurants and cafés. You can create your account and set up your restaurant today.</p>
          {viewer === "guest" && <a className="landing-primary huge" href="/signup">Create your account</a>}
          {viewer === "admin" && <a className="landing-primary huge" href="/admin">Set up plans in Super Admin</a>}
        </div>
      </section>
    );
  }

  return (
    <>
      <section className="pricing-hero">
        <div className="landing-wrap">
          <span className="pricing-kicker"><Sparkles size={15} /> PRICING</span>
          <h1>Pick the plan that fits <span>your restaurant.</span></h1>
          <p>Every plan includes your digital menu, table QR codes and dashboard. Upgrade or change anytime — guests always pay you directly.</p>
          {offersYearly && (
            <div className="cycle-toggle" role="radiogroup" aria-label="Billing period">
              <button role="radio" aria-checked={cycle === "monthly"} className={cycle === "monthly" ? "on" : ""} onClick={() => setCycle("monthly")}>Monthly</button>
              <button role="radio" aria-checked={cycle === "yearly"} className={cycle === "yearly" ? "on" : ""} onClick={() => setCycle("yearly")}>Yearly{bestSaving > 0 && <em>Save up to {bestSaving}%</em>}</button>
            </div>
          )}
          {viewer === "owner" && owner && owner.shops.length > 1 && (
            <label className="pricing-shop">For <select value={shopId} onChange={(e) => setShopId(e.target.value)}>{owner.shops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          )}
          {pending && (
            <div className="pricing-pending" role="status">
              <Clock3 size={18} /><span><b>{pending.plan_name}</b> requested for {shop?.name} — we&apos;ll switch it on after verifying your payment.</span>
              <button className="ghost smallbtn" disabled={busy} onClick={() => send("cancel", { id: pending.id })}>Cancel request</button>
            </div>
          )}
        </div>
      </section>

      <section className="landing-wrap pricing-grid" style={{ ["--cols" as string]: Math.min(plans.length, 4) }}>
        {plans.map((p) => {
          const price = priceOf(p), yearly = cycleOf(p) === "yearly";
          return (
            <article key={p.id} className={"plan-card" + (p.popular ? " popular" : "")}>
              {p.popular && <span className="plan-ribbon"><Crown size={13} /> Most popular</span>}
              <h2>{p.name}</h2>
              <p className="plan-tagline">{p.tagline}</p>
              <div className="plan-price">
                {price ? <><b>{inr(yearly ? Math.round(price / 12) : price)}</b><span>/month</span></> : <b>Free</b>}
              </div>
              <p className="plan-billed">{!price ? "No payment needed" : yearly ? `Billed ${inr(price)} yearly · save ${yearlySaving(p)}%` : cycle === "yearly" ? "Monthly billing only" : "Billed monthly"}</p>
              {cta(p)}
              <ul className="plan-list">
                {FEATURE_KEYS.map((k) => {
                  const on = p.features.includes(k);
                  return <li key={k} className={on ? "" : "off"}>{on ? <Check size={16} strokeWidth={3} /> : <Minus size={16} />}{FEATURE_INFO[k].name}</li>;
                })}
                {p.extras.map((x) => <li key={x} className="extra"><Sparkles size={15} />{x}</li>)}
              </ul>
            </article>
          );
        })}
      </section>
      <p className="landing-wrap pricing-core-note"><CheckCircle2 size={16} /> All plans include: {CORE_FEATURES.map((c) => c.name).join(" · ")}</p>

      <section className="landing-wrap pricing-compare">
        <h2>Compare plans</h2>
        <div className="compare-scroll">
          <table>
            <thead><tr><th>Module</th>{plans.map((p) => <th key={p.id} className={p.popular ? "popular" : ""}>{p.name}<small>{priceOf(p) ? `${inr(cycleOf(p) === "yearly" ? Math.round(priceOf(p) / 12) : priceOf(p))}/mo` : "Free"}</small></th>)}</tr></thead>
            <tbody>
              {CORE_FEATURES.map((c, i) => { const Icon = CORE_ICONS[i]; return <tr key={c.name}><td><Icon size={17} /> <b>{c.name}</b></td>{plans.map((p) => <td key={p.id}><Check className="yes" size={18} strokeWidth={3} /></td>)}</tr>; })}
              {FEATURE_KEYS.map((k) => { const Icon = ICONS[k]; return <tr key={k}><td><Icon size={17} /> <b>{FEATURE_INFO[k].name}</b><small>{FEATURE_INFO[k].description}</small></td>{plans.map((p) => <td key={p.id}>{p.features.includes(k) ? <Check className="yes" size={18} strokeWidth={3} /> : <Minus className="no" size={18} />}</td>)}</tr>; })}
            </tbody>
          </table>
        </div>
      </section>

      {Object.keys(addons).length > 0 && (
        <section className="landing-wrap pricing-addons">
          <div><h2>Need just one more module?</h2><p>Add a single module to any plan. Ask for it when you request your plan.</p></div>
          <div className="addon-cards">
            {FEATURE_KEYS.filter((k) => addons[k]).map((k) => { const Icon = ICONS[k]; return <div key={k}><span><Icon size={18} /></span><b>{FEATURE_INFO[k].name}</b><small>{inr(addons[k]!)}/month</small></div>; })}
          </div>
        </section>
      )}

      <section className="landing-wrap pricing-steps">
        <h2>How it works</h2>
        <ol>
          <li><span><Crown size={20} /></span><b>Choose a plan</b><p>Pick monthly or yearly billing for your restaurant.</p></li>
          <li><span><Wallet size={20} /></span><b>Pay by UPI</b><p>Scan the QR and pay RestroView. Add the transaction ID so we can match it.</p></li>
          <li><span><CheckCircle2 size={20} /></span><b>Your modules switch on</b><p>Once the payment is verified, your plan&apos;s features turn on automatically.</p></li>
        </ol>
      </section>

      <section className="landing-wrap pricing-faq">
        <h2>Questions</h2>
        <details><summary>Does RestroView take a share of my restaurant&apos;s bills?</summary><p>No. Guests pay your own UPI directly. Your plan price is the only thing you pay RestroView.</p></details>
        <details><summary>Can I change my plan later?</summary><p>Yes. Choose another plan on this page; once it&apos;s activated, your modules update to match the new plan.</p></details>
        <details><summary>What happens when my plan period ends?</summary><p>Renew before the end date to keep your dashboard and guest ordering running. Your menu, tables and records are kept.</p></details>
        <details><summary>What does yearly billing mean?</summary><p>You pay for 12 months at once, usually at a lower price than paying monthly.</p></details>
      </section>

      {choice && shop && (
        <div className="modalback" onClick={() => !busy && setChoice(null)}>
          <section className="modal pricing-modal" role="dialog" aria-modal="true" aria-label={`Choose ${choice.name}`} onClick={(e) => e.stopPropagation()}>
            <div className="modalhead"><h2>{sent ? "Request sent" : `${choice.name} plan`}</h2><button className="iconbutton" onClick={() => setChoice(null)} aria-label="Close"><X /></button></div>
            {sent ? (
              <div className="pricing-sent">
                <CheckCircle2 size={44} />
                <p>{sent}</p>
                <a className="primary wide" href="/dashboard">Back to dashboard</a>
              </div>
            ) : (
              <>
                <div className="pricing-modal-sum">
                  <div><small>Restaurant</small><b>{shop.name}</b></div>
                  <div><small>{cycleOf(choice) === "yearly" ? "Yearly" : "Monthly"} price</small><b>{inr(priceFor(choice, cycleOf(choice)))}</b></div>
                </div>
                {priceFor(choice, cycleOf(choice)) > 0 && (payment?.upi ? (
                  <div className="pricing-pay">
                    <QrCode text={upiLink(payment.upi, payment.name, priceFor(choice, cycleOf(choice)), choice.name + " plan")} />
                    <div>
                      <b>Scan & pay {inr(priceFor(choice, cycleOf(choice)))}</b>
                      <small>To {payment.name} · {payment.upi}</small>
                      <a className="secondary smallbtn" href={upiLink(payment.upi, payment.name, priceFor(choice, cycleOf(choice)), choice.name + " plan")}><Smartphone size={15} /> Open UPI app</a>
                    </div>
                  </div>
                ) : <p className="notice">Payment details will be shared with you by RestroView after you send this request.</p>)}
                {payment?.note && <p className="muted">{payment.note}</p>}
                {priceFor(choice, cycleOf(choice)) > 0 && (
                  <label className="field"><span>UPI transaction ID (optional)</span><input value={reference} maxLength={80} placeholder="e.g. 4271 8890 1234" onChange={(e) => setReference(e.target.value)} /></label>
                )}
                {error && <p className="error" role="alert">{error}</p>}
                <button className="primary wide" disabled={busy} onClick={async () => {
                  if (await send("request", { plan: choice.id, cycle: cycleOf(choice), reference })) setSent(`We've received your request for ${choice.name}. Your modules switch on as soon as the payment is verified.`);
                }}>{busy ? "Sending…" : priceFor(choice, cycleOf(choice)) > 0 ? "I've paid — send request" : "Request this plan"}</button>
              </>
            )}
          </section>
        </div>
      )}
    </>
  );
}
