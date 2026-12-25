"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight, BadgeCheck, Check, CheckCircle2, ClipboardList, Clock3, CreditCard, Crown, Gift, Grid2X2, LayoutDashboard, Minus, Palette,
  Receipt, Smartphone, Sparkles, Users, Utensils, Wallet, X,
} from "lucide-react";
import { CORE_FEATURES, FEATURE_INFO, FEATURE_KEYS, type FeatureKey } from "@/lib/model";
import { inr, priceFor, yearlySaving, type Plan, type PlanRequest, type Pricing } from "@/lib/pricing";
import { upiLink } from "@/lib/billing";
import { qrMatrix } from "@/lib/qr";

type Cycle = "monthly" | "yearly";
type OwnerShop = { id: string; name: string; plan: string; status: string; expiryAt: number };
type OwnerState = { shops: OwnerShop[]; requests: PlanRequest[] };
/** How this owner can pay RestroView: manual UPI (ID and/or scanner) and, when connected, Razorpay. */
type Payment = { upi: string; name: string; note: string; qr: string; online: boolean };
type Checkout = { key: string; order: string; amount: number; currency: string; name: string; description: string; prefill: Record<string, string> };
type RazorpayResult = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type RazorpayInstance = { open: () => void; on: (event: string, cb: (e: { error?: { description?: string } }) => void) => void };
declare global { interface Window { Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance } }

/** Loads Razorpay Checkout once, only when an owner pays online. */
function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Could not load the payment window. Check your connection and try again."));
    document.head.appendChild(script);
  });
}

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
  const [payment, setPayment] = useState<Payment | null>(null);
  const [choice, setChoice] = useState<Plan | null>(null);
  const [shopId, setShopId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");
  const [sentTitle, setSentTitle] = useState("Request sent");
  const bestSaving = Math.max(0, ...plans.map(yearlySaving));

  useEffect(() => {
    if (viewer !== "owner") return;
    fetch("/api/plans", { cache: "no-store" }).then((r) => r.json() as Promise<{ owner: OwnerState | null; payment: Payment | null }>).then((d) => { setOwner(d.owner); setPayment(d.payment); setShopId(d.owner?.shops?.[0]?.id ?? ""); }).catch(() => {});
  }, [viewer]);

  const shop = owner?.shops.find((s) => s.id === shopId);
  const pendingFor = (id: string) => owner?.requests.find((r) => r.shop === id && r.status === "pending");
  const pending = shop ? pendingFor(shop.id) : undefined;
  const priceOf = (p: Plan) => (cycle === "yearly" && p.yearly ? p.yearly : p.monthly);
  const cycleOf = (p: Plan): Cycle => (cycle === "yearly" && p.yearly ? "yearly" : "monthly");

  async function send(action: "request" | "cancel" | "confirm", body: Record<string, unknown>) {
    setBusy(true); setError("");
    try {
      const r = await fetch("/api/plans", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, shop: shopId, ...body }) });
      const d = (await r.json()) as OwnerState & { error?: string };
      if (!r.ok) throw new Error(d.error || "Something went wrong.");
      setOwner({ shops: d.shops, requests: d.requests });
      return true;
    } catch (e) { setError((e as Error).message); return false; } finally { setBusy(false); }
  }

  /** Razorpay checkout: the server creates the order, verifies the payment and activates the plan. */
  async function payOnline(p: Plan) {
    setBusy(true); setError("");
    try {
      const r = await fetch("/api/plans", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "checkout", shop: shopId, plan: p.id, cycle: cycleOf(p) }) });
      const d = (await r.json()) as { checkout?: Checkout; error?: string };
      if (!r.ok || !d.checkout) throw new Error(d.error || "Could not start the payment.");
      await loadRazorpay();
      const c = d.checkout;
      const rz = new window.Razorpay!({
        key: c.key, order_id: c.order, amount: c.amount, currency: c.currency, name: c.name, description: c.description,
        prefill: c.prefill, theme: { color: "#18364a" },
        handler: async (res: RazorpayResult) => {
          const ok = await send("confirm", { order: res.razorpay_order_id, payment: res.razorpay_payment_id, signature: res.razorpay_signature });
          if (ok) { setSentTitle("Plan activated"); setSent(`Payment received. ${p.name} is now active for ${shop?.name ?? "your restaurant"} and its modules are switched on.`); }
        },
        modal: { ondismiss: () => setBusy(false) },
      });
      rz.on("payment.failed", (e) => setError(e.error?.description || "The payment did not go through. You have not been charged."));
      rz.open();
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }

  const cta = (p: Plan) => {
    if (viewer === "guest") return <a className="plan-cta" href="/signup">Get started <ArrowRight size={16} /></a>;
    if (viewer === "admin") return <a className="plan-cta ghost" href="/admin">Manage plans</a>;
    if (owner && !owner.shops.length) return <a className="plan-cta" href="/setup">Finish restaurant setup</a>;
    if (shop?.plan === p.id && shop.status === "Active") return <span className="plan-cta current"><BadgeCheck size={16} /> Current plan</span>;
    if (pending?.plan_id === p.id) return <span className="plan-cta current"><Clock3 size={16} /> Awaiting activation</span>;
    return <button className="plan-cta" onClick={() => { setChoice(p); setError(""); setSent(""); setSentTitle("Request sent"); }}>Choose {p.name} <ArrowRight size={16} /></button>;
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
          {payment?.online
            ? <li><span><Wallet size={20} /></span><b>Pay online</b><p>Pay securely by card, UPI or netbanking through Razorpay.</p></li>
            : <li><span><Wallet size={20} /></span><b>Pay at checkout</b><p>Scan the UPI QR at checkout and tap “I&apos;ve paid”. That&apos;s it.</p></li>}
          <li><span><CheckCircle2 size={20} /></span><b>Your modules switch on</b><p>{payment?.online ? "Right after payment, your plan's features turn on automatically." : "Once the payment is verified, your plan's features turn on automatically."}</p></li>
        </ol>
      </section>

      <section className="landing-wrap pricing-faq">
        <h2>Questions</h2>
        <details><summary>Does RestroView take a share of my restaurant&apos;s bills?</summary><p>No. Guests pay at your counter, as they always have. Your plan price is the only thing you pay RestroView.</p></details>
        <details><summary>Can I change my plan later?</summary><p>Yes. Choose another plan on this page; once it&apos;s activated, your modules update to match the new plan.</p></details>
        <details><summary>What happens when my plan period ends?</summary><p>Renew before the end date to keep your dashboard and guest ordering running. Your menu, tables and records are kept.</p></details>
        <details><summary>What does yearly billing mean?</summary><p>You pay for 12 months at once, usually at a lower price than paying monthly.</p></details>
      </section>

      {choice && shop && (
        <div className="modalback" onClick={() => !busy && setChoice(null)}>
          <section className="modal pricing-modal" role="dialog" aria-modal="true" aria-label={`Choose ${choice.name}`} onClick={(e) => e.stopPropagation()}>
            <div className="modalhead"><h2>{sent ? sentTitle : "Checkout"}</h2><button className="iconbutton" onClick={() => setChoice(null)} aria-label="Close"><X /></button></div>
            {sent ? (
              <div className="pricing-sent">
                <CheckCircle2 size={44} />
                <p>{sent}</p>
                <a className="primary wide" href="/dashboard">Back to dashboard</a>
              </div>
            ) : (
              <>
                <Checkout
                  plan={choice} cycle={cycleOf(choice)} restaurant={shop.name} amount={priceFor(choice, cycleOf(choice))} payment={payment}
                  busy={busy} error={error} onPayOnline={() => payOnline(choice)}
                  onBuy={async (paid) => {
                    if (await send("request", { plan: choice.id, cycle: cycleOf(choice), reference: "" })) {
                      setSentTitle(paid ? "Thank you!" : "Order placed");
                      setSent(paid
                        ? `We'll switch on ${choice.name} for ${shop.name} as soon as your payment is verified.`
                        : `Your ${choice.name} order for ${shop.name} is placed. RestroView will contact you to complete the payment, then your plan switches on.`);
                    }
                  }}
                />
              </>
            )}
          </section>
        </div>
      )}
    </>
  );
}

/**
 * One-step checkout for a plan. Razorpay (when connected) takes the payment and activates the plan
 * straight away. Otherwise the owner pays RestroView's UPI and taps once; the Super Admin verifies.
 */
function Checkout({ plan, cycle, restaurant, amount, payment, busy, error, onPayOnline, onBuy }: {
  plan: Plan; cycle: Cycle; restaurant: string; amount: number; payment: Payment | null; busy: boolean; error: string;
  onPayOnline: () => void; onBuy: (paid: boolean) => void;
}) {
  const online = amount > 0 && !!payment?.online;
  const manual = amount > 0 && !online && !!(payment?.upi || payment?.qr);
  const link = payment?.upi ? upiLink(payment.upi, payment.name, amount, plan.name + " plan") : "";
  return (
    <div className="checkout">
      <div className="checkout-plan">
        <span className="checkout-icon"><Crown size={20} /></span>
        <div><b>{plan.name} plan</b><small>{restaurant} · billed {cycle}</small></div>
      </div>
      <ul className="checkout-includes">
        {plan.features.map((k) => <li key={k}><Check size={15} /> {FEATURE_INFO[k].name}</li>)}
      </ul>
      <div className="checkout-total"><span>Total <small>for {cycle === "yearly" ? "1 year" : "1 month"}</small></span><b>{inr(amount)}</b></div>

      {manual && (
        <div className="pricing-pay">
          {payment?.qr ? <img className="pricing-qr" src={payment.qr} alt={`UPI scanner of ${payment.name}`} /> : <QrCode text={link} />}
          <div>
            <b>Scan & pay {inr(amount)}</b>
            <small>Any UPI app · to {payment!.name}</small>
            {link && <a className="secondary smallbtn" href={link}><Smartphone size={15} /> Open UPI app</a>}
          </div>
        </div>
      )}
      {payment?.note && <p className="muted checkout-note">{payment.note}</p>}
      {error && <p className="error" role="alert">{error}</p>}

      {online ? (
        <button className="primary wide checkout-cta" disabled={busy} onClick={onPayOnline}><CreditCard size={17} /> {busy ? "Opening payment…" : `Pay ${inr(amount)}`}</button>
      ) : (
        <button className="primary wide checkout-cta" disabled={busy} onClick={() => onBuy(manual)}>
          {busy ? "Please wait…" : amount === 0 ? `Start ${plan.name}` : manual ? "I've paid" : `Buy ${plan.name} · ${inr(amount)}`}
        </button>
      )}
      <p className="checkout-foot">
        {online ? "Secure checkout by Razorpay · UPI, cards, netbanking · plan switches on right after payment"
          : manual ? "Pay with the QR above, then tap the button. Your plan switches on once we see the payment."
            : amount === 0 ? "No payment needed." : "No payment now. We'll contact you to complete it."}
      </p>
    </div>
  );
}
