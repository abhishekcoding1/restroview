"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight, ArrowUpRight, BadgeCheck, Boxes, CalendarCheck, Check, CheckCircle2, ClipboardList, Clock3, CreditCard, Crown, Download, Gift, Globe, Grid2X2, LayoutDashboard, Minus, Palette,
  Phone, Puzzle, QrCode as QrIcon, Receipt, Rocket, ScanLine, Smartphone, Sparkles, Store, Users, Utensils, Wallet, X,
} from "lucide-react";
import { freePlanOf, pricingFaqs } from "@/lib/seo/faqs";
import FaqSection from "@/components/layout/faq-section";
import { CORE_FEATURES, FEATURE_INFO, FEATURE_KEYS, PLAN_FEATURE_KEYS, isOneTime, type FeatureKey } from "@/lib/core/model";
import { inr, priceFor, trialLabel, yearlySaving, type Plan, type PlanRequest, type Pricing, type RequestKind, type Service, type Trial } from "@/lib/billing/pricing";
import { upiLink } from "@/lib/billing/bill";
import { qrMatrix } from "@/lib/core/qr";

type Cycle = "monthly" | "yearly";
type OwnerShop = { id: string; name: string; plan: string; status: string; expiryAt: number; trial: boolean; features: FeatureKey[]; addons: FeatureKey[] };
type OwnerState = { shops: OwnerShop[]; requests: PlanRequest[] };
/** How this owner can pay RestroView: manual UPI (ID and/or scanner) and, when connected, Razorpay. */
type Payment = { upi: string; name: string; note: string; qr: string; online: boolean };
type Checkout = { key: string; order: string; amount: number; currency: string; name: string; description: string; prefill: Record<string, string> };
type RazorpayResult = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type RazorpayInstance = { open: () => void; on: (event: string, cb: (e: { error?: { description?: string } }) => void) => void };
declare global { interface Window { Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance } }

/** Something an owner can buy here: a plan, one add-on module, or a service such as a website. */
type Item = { kind: RequestKind; id: string; name: string; title: string; includes: string[]; amount: number; cycle: Cycle; period: string; callback?: boolean };
/** What the owner wrote on a request they say they already paid by UPI. */
const PAID = "Paid by UPI";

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

const ICONS: Record<FeatureKey, typeof Gift> = { ordering: ClipboardList, billing: Receipt, loyalty: Gift, staff: Users, branding: Palette, inventory: Boxes, upi: QrIcon, qrdesign: ScanLine };
/** How the big add-on cards sell each module that is sold on its own. */
const FEATURED: Partial<Record<FeatureKey, { chips: [typeof Gift, string][]; body: string; points: string[] }>> = {
  upi: {
    chips: [[Store, "Counter"], [Smartphone, "UPI app"], [QrIcon, "Scan QR"]],
    body: "Every plan lets guests pay at your counter. With this, guests can also pay from their phone: they scan your UPI QR or open their UPI app from the bill, straight to your account. You or a manager confirm each payment.",
    points: ["Your UPI ID and your own QR scanner on every bill", "Money goes straight to your bank. RestroView takes no share", "Counter payment stays available too"],
  },
  loyalty: {
    chips: [[Gift, "Stamps"], [Sparkles, "Discounts"], [Users, "Regulars"]],
    body: "Bring regulars back. Guests collect a stamp on every paid visit and unlock the discount you set.",
    points: ["A stamp on every paid visit", "You choose the visits needed and the discount", "Works from the same QR menu, no app"],
  },
  qrdesign: {
    chips: [[Palette, "4 designs"], [Sparkles, "Any colour"], [Download, "Print-ready"]],
    body: "Make the QR card on every table look like your restaurant. Pick Classic, Bold, Minimal or Elegant, choose your colour and your own line of text, then download each card ready to print.",
    points: ["Four card designs, with your logo", "Any colour and your own line under the QR", "Download print-ready cards for every table"],
  },
};
const dateOf = (t: number) => new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "long" });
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

export default function PricingView({ published, plans, addons, services, trial, viewer }: {
  published: boolean; plans: Plan[]; addons: Pricing["addons"]; services: Service[]; trial: Trial; viewer: "guest" | "owner" | "admin";
}) {
  const offersYearly = plans.some((p) => p.yearly > 0);
  const [cycle, setCycle] = useState<Cycle>("monthly");
  const [owner, setOwner] = useState<OwnerState | null>(null);
  const [payment, setPayment] = useState<Payment | null>(null);
  const [choice, setChoice] = useState<Item | null>(null);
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
  const pendingFor = (kind: RequestKind, id?: string) => owner?.requests.find((r) => r.shop === shopId && r.status === "pending" && (r.kind ?? "plan") === kind && (!id || r.plan_id === id));
  const pending = shop ? pendingFor("plan") : undefined;
  const priceOf = (p: Plan) => (cycle === "yearly" && p.yearly ? p.yearly : p.monthly);
  const cycleOf = (p: Plan): Cycle => (cycle === "yearly" && p.yearly ? "yearly" : "monthly");
  // Upgrading means moving to a plan that costs more per month than the active one.
  const activePlan = shop?.status === "Active" ? plans.find((p) => p.id === shop.plan) : undefined;
  const moduleAddons = FEATURE_KEYS.filter((k) => (addons[k] ?? 0) > 0);
  const featured = moduleAddons.filter((k) => !!FEATURED[k]), singles = moduleAddons.filter((k) => !FEATURED[k]);
  /** "Included in Premium" for a module some plans include. */
  const inPlans = (k: FeatureKey) => plans.filter((p) => p.features.includes(k)).map((p) => p.name);
  const isFree = (p: Plan) => !p.monthly && !p.yearly;
  const fromPrice = Math.min(...plans.map((p) => p.monthly).filter((n) => n > 0));
  const trialName = trialLabel(trial.days);
  const trialDaysLeft = shop?.trial ? Math.max(0, Math.ceil((shop.expiryAt - Date.now()) / 86400000)) : 0;
  /** An add-on the restaurant keeps. On the free trial everything is on, so only bought add-ons count. */
  /** "+₹199/mo" for a monthly add-on, "₹149 once" for a one-time one. */
  const addonPrice = (k: FeatureKey) => isOneTime(k) ? `${inr(addons[k] ?? 0)} once` : `+${inr(addons[k] ?? 0)}/mo`;
  const hasAddon = (k: FeatureKey) => (shop?.trial ? shop.addons.includes(k) : !!shop?.features.includes(k));

  const planItem = (p: Plan): Item => ({ kind: "plan", id: p.id, name: p.name, title: `${p.name} plan`, includes: [...(p.maxTables ? [`${p.maxTables} tables with QR codes`] : []), ...p.features.map((k) => FEATURE_INFO[k].name)], amount: priceFor(p, cycleOf(p)), cycle: cycleOf(p), period: cycleOf(p) === "yearly" ? "1 year" : "1 month" });
  const addonItem = (k: FeatureKey): Item => ({ kind: "addon", id: k, name: FEATURE_INFO[k].name, title: `${FEATURE_INFO[k].name} add-on`, includes: [FEATURE_INFO[k].description], amount: addons[k] ?? 0, cycle: "monthly", period: isOneTime(k) ? "once" : "1 month" });
  const serviceItem = (s: Service): Item => ({ kind: "service", id: s.id, name: s.name, title: s.name, includes: s.includes, amount: s.price, cycle: "monthly", period: "one-time" });
  /** A service this restaurant already booked (paid or confirmed by the team). */
  const bookedFor = (id: string) => owner?.requests.find((r) => r.shop === shopId && r.status === "activated" && r.kind === "service" && r.plan_id === id);
  const open = (item: Item) => { setChoice(item); setError(""); setSent(""); setSentTitle("Request sent"); };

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

  /** Razorpay checkout: the server creates the order, verifies the payment and activates the plan or add-on. */
  async function payOnline(item: Item) {
    setBusy(true); setError("");
    try {
      const r = await fetch("/api/plans", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "checkout", shop: shopId, kind: item.kind, plan: item.id, cycle: item.cycle }) });
      const d = (await r.json()) as { checkout?: Checkout; error?: string };
      if (!r.ok || !d.checkout) throw new Error(d.error || "Could not start the payment.");
      await loadRazorpay();
      const c = d.checkout;
      const rz = new window.Razorpay!({
        key: c.key, order_id: c.order, amount: c.amount, currency: c.currency, name: c.name, description: c.description,
        prefill: c.prefill, theme: { color: "#18364a" },
        handler: async (res: RazorpayResult) => {
          const ok = await send("confirm", { order: res.razorpay_order_id, payment: res.razorpay_payment_id, signature: res.razorpay_signature });
          if (!ok) return;
          setSentTitle(item.kind === "service" ? "Booking confirmed" : item.kind === "addon" ? "Add-on activated" : "Plan activated");
          setSent(item.kind === "service"
            ? `Payment received. Our team will call you soon to start ${item.name} for ${shop?.name ?? "your restaurant"}.`
            : `Payment received. ${item.title} is now active for ${shop?.name ?? "your restaurant"}.`);
        },
        modal: { ondismiss: () => setBusy(false) },
      });
      rz.on("payment.failed", (e) => setError(e.error?.description || "The payment did not go through. You have not been charged."));
      rz.open();
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }

  /** The button under a plan: current, waiting, upgrade, switch or choose. */
  const cta = (p: Plan) => {
    if (viewer === "guest") return <a className="plan-cta" href="/signup">{isFree(p) ? "Start free" : "Get started"} <ArrowRight size={16} /></a>;
    if (viewer === "admin") return <a className="plan-cta ghost" href="/admin">Manage plans</a>;
    if (owner && !owner.shops.length) return <a className="plan-cta" href="/setup">Finish restaurant setup</a>;
    if (activePlan?.id === p.id) return <span className="plan-cta current"><BadgeCheck size={16} /> Current plan</span>;
    // A free plan during the free trial would only switch features off: it is offered once the trial ends.
    if (isFree(p) && shop?.trial && shop.status === "Active") return <span className="plan-cta current muted"><Clock3 size={16} /> After your trial</span>;
    if (pending?.plan_id === p.id) return <span className="plan-cta current"><Clock3 size={16} /> Awaiting activation</span>;
    const upgrade = !!activePlan && p.monthly > activePlan.monthly;
    const verb = !activePlan ? "Choose" : upgrade ? "Upgrade to" : "Switch to";
    return <button className={"plan-cta" + (upgrade ? " upgrade" : "")} onClick={() => open(planItem(p))}>{upgrade && <ArrowUpRight size={16} />}{verb} {p.name} {!upgrade && <ArrowRight size={16} />}</button>;
  };

  /** The button on an add-on or service card. */
  const extraCta = (item: Item, owned: boolean) => {
    if (viewer === "guest") return <a className="extra-cta" href="/signup">Get started <ArrowRight size={15} /></a>;
    if (viewer === "admin") return <a className="extra-cta ghost" href="/admin">Manage in Super Admin</a>;
    if (!owner) return null;
    if (!owner.shops.length) return <a className="extra-cta" href="/setup">Finish restaurant setup</a>;
    if (owned) return <span className="extra-cta done"><BadgeCheck size={15} /><span>Active for {shop?.name}</span></span>;
    const service = item.kind === "service";
    if (service && bookedFor(item.id)) return <span className="extra-cta done"><BadgeCheck size={15} /><span>Booked · we&apos;ll call you</span></span>;
    const waiting = pendingFor(item.kind, item.id);
    if (waiting) {
      const paid = waiting.reference?.startsWith(PAID);
      return (
        <span className="extra-cta waiting">
          <Clock3 size={15} /><span>{paid ? "Payment being checked" : service ? "Call back requested" : "Requested"}</span>
          {!paid && <button className="linkbtn" disabled={busy} onClick={() => send("cancel", { id: waiting.id })}>Cancel</button>}
        </span>
      );
    }
    const buy = <button className="extra-cta buy" onClick={() => open(item)}><Wallet size={15} /> {service ? `Pay & book · ${inr(item.amount)}` : item.period === "once" ? "Buy once" : "Buy now"}</button>;
    if (!service) return buy;
    const callback = <button className={item.amount ? "extra-link" : "extra-cta"} onClick={() => open({ ...item, amount: 0, callback: true })}><Phone size={14} /> {item.amount ? "or request a call back first" : "Request a call back"}</button>;
    return item.amount ? <div className="extra-buy">{buy}{callback}</div> : callback;
  };

  if (!published) {
    return (
      <section className="pricing-hero pricing-soon">
        <div className="landing-wrap">
          <span className="pricing-kicker"><Sparkles size={15} /> PRICING</span>
          <h1>Plans are coming soon</h1>
          <p>We&apos;re finalising simple monthly plans for restaurants and cafés. {trial.enabled ? `Create your account today and use every feature free for ${trialName}.` : "You can create your account and set up your restaurant today."}</p>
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
          <h1>{trial.enabled ? <>Start free. <span>Pick a plan later.</span></> : <>Pick the plan that fits <span>your restaurant.</span></>}</h1>
          <p>{trial.enabled ? `Use every feature free for ${trialName}. Then choose a plan: each includes your digital menu, table QR codes, dashboard and counter payments.` : "Every plan includes your digital menu, table QR codes, dashboard and counter payments. Upgrade anytime, and add only the extras you need."}</p>
          {offersYearly && (
            <div className="cycle-toggle" role="radiogroup" aria-label="Billing period">
              <button role="radio" aria-checked={cycle === "monthly"} className={cycle === "monthly" ? "on" : ""} onClick={() => setCycle("monthly")}>Monthly</button>
              <button role="radio" aria-checked={cycle === "yearly"} className={cycle === "yearly" ? "on" : ""} onClick={() => setCycle("yearly")}>Yearly{bestSaving > 0 && <em>Save up to {bestSaving}%</em>}</button>
            </div>
          )}
          {viewer === "owner" && owner && owner.shops.length > 1 && (
            <label className="pricing-shop">For <select value={shopId} onChange={(e) => setShopId(e.target.value)}>{owner.shops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          )}
          {shop?.trial && shop.status === "Active" && <p className="pricing-current trial"><Gift size={16} /><span>{shop.name} is on the free trial until <b>{dateOf(shop.expiryAt)}</b> ({trialDaysLeft <= 1 ? "ends today" : `${trialDaysLeft} days left`}). Choose a plan now: it starts when your trial ends, so you lose no days.</span></p>}
          {shop?.trial && shop.status === "Expired" && <p className="pricing-current ended"><Clock3 size={16} /><span>Your free trial has ended. Choose a plan to switch {shop.name} back on. Your menu, tables and records are saved.</span></p>}
          {activePlan && <p className="pricing-current"><BadgeCheck size={16} /><span>{shop?.name} is on <b>{activePlan.name}</b>. Choose a bigger plan to upgrade; your modules switch on as soon as it is activated.</span></p>}
          {pending && (
            <div className="pricing-pending" role="status">
              <Clock3 size={18} /><span><b>{pending.plan_name}</b> requested for {shop?.name}. We&apos;ll switch it on after verifying your payment.</span>
              <button className="ghost smallbtn" disabled={busy} onClick={() => send("cancel", { id: pending.id })}>Cancel request</button>
            </div>
          )}
        </div>
      </section>

      {trial.enabled && (
        <section className="landing-wrap trial-band" aria-label="Free trial">
          <div className="trial-band-card">
            <div className="trial-band-badge" aria-hidden="true"><b>{trial.days === 30 || trial.days === 31 ? "1" : trial.days}</b><span>{trial.days === 30 || trial.days === 31 ? "month" : "days"}</span><em>FREE</em></div>
            <div className="trial-band-copy">
              <span className="pricing-kicker"><Gift size={14} /> FREE TRIAL</span>
              <h2>Try everything free for {trialName}.</h2>
              <p>No payment to start. Your restaurant goes live the moment you sign up, with every feature switched on. When the trial ends, pick the plan that suits you.</p>
              <ul className="trial-band-mods">{trial.features.slice(0, 8).map((k) => { const Icon = ICONS[k]; return <li key={k}><Icon size={14} /> {FEATURE_INFO[k].name}</li>; })}</ul>
            </div>
            <ol className="trial-band-steps">
              <li><span><Rocket size={17} /></span><div><b>Today</b><small>Sign up and set up your menu and tables</small></div></li>
              <li><span><Sparkles size={17} /></span><div><b>{trialName} free</b><small>Take orders with every feature on</small></div></li>
              <li><span><CalendarCheck size={17} /></span><div><b>Then choose a plan</b><small>{Number.isFinite(fromPrice) ? `From ${inr(fromPrice)}/month. Your data stays.` : "Your data stays."}</small></div></li>
            </ol>
            {/* Owners who already have a plan get no footer: an empty bar only adds a stray line. */}
            {(viewer !== "owner" || (shop?.trial && shop.status === "Active")) && <div className="trial-band-cta">
              {viewer === "guest" && <a className="plan-cta upgrade" href="/signup">Start my free {trialName === "1 month" ? "month" : "trial"} <ArrowRight size={16} /></a>}
              {viewer === "admin" && <a className="plan-cta ghost" href="/admin">Edit the free trial</a>}
              {viewer === "owner" && <span className="trial-band-left"><b>{trialDaysLeft}</b> day{trialDaysLeft === 1 ? "" : "s"} left</span>}
              {viewer === "guest" && <small>No card. No approval wait.</small>}
            </div>}
          </div>
        </section>
      )}

      <section className="landing-wrap pricing-grid" style={{ ["--cols" as string]: Math.min(plans.length, 4) }}>
        {plans.map((p) => {
          const price = priceOf(p), yearly = cycleOf(p) === "yearly";
          return (
            <article key={p.id} className={"plan-card" + (p.popular ? " popular" : "") + (activePlan?.id === p.id ? " mine" : "")}>
              {p.popular && <span className="plan-ribbon"><Crown size={13} /> Most popular</span>}
              <h2>{p.name}</h2>
              <p className="plan-tagline">{p.tagline}</p>
              <div className="plan-price">
                {price ? <><b>{inr(yearly ? Math.round(price / 12) : price)}</b><span>/month</span></> : <b>Free</b>}
              </div>
              <p className="plan-billed">{!price ? "No payment needed" : yearly ? `Billed ${inr(price)} yearly · save ${yearlySaving(p)}%` : cycle === "yearly" ? "Monthly billing only" : "Billed monthly"}</p>
              {cta(p)}
              <ul className="plan-list">
                <li className="tables"><Grid2X2 size={16} />{p.maxTables ? `${p.maxTables} tables with QR codes` : "Unlimited tables"}</li>
                {PLAN_FEATURE_KEYS.map((k) => {
                  const on = p.features.includes(k);
                  return <li key={k} className={on ? "" : "off"}>{on ? <Check size={16} strokeWidth={3} /> : <Minus size={16} />}{FEATURE_INFO[k].name}</li>;
                })}
                {p.extras.map((x) => <li key={x} className="extra"><Sparkles size={15} />{x}</li>)}
              </ul>
              {moduleAddons.some((k) => !p.features.includes(k)) && (
                <div className="plan-addons">
                  <small><Puzzle size={13} /> Optional add-ons</small>
                  <ul>{moduleAddons.filter((k) => !p.features.includes(k)).map((k) => <li key={k}><span>{FEATURE_INFO[k].name}</span><em>{addonPrice(k)}</em></li>)}</ul>
                </div>
              )}
            </article>
          );
        })}
      </section>
      <p className="landing-wrap pricing-core-note"><CheckCircle2 size={16} /> All plans include: {CORE_FEATURES.map((c) => c.name).join(" · ")} · Counter payments</p>

      {moduleAddons.length > 0 && (
        <section id="addons" className="landing-wrap pricing-addons">
          <div className="pricing-section-head">
            <span className="pricing-kicker"><Puzzle size={14} /> ADD-ONS</span>
            <h2>Add only what you need</h2>
            <p>Need one more thing without moving up a plan? Add it on its own, billed monthly.{(() => { const all = plans.find((p) => moduleAddons.every((k) => p.features.includes(k))); return all ? ` ${all.name} already includes all of them.` : ""; })()}</p>
          </div>
          {featured.map((k) => {
            const Icon = ICONS[k], copy = FEATURED[k], req = FEATURE_INFO[k].requires;
            return (
              <article key={k} className={"addon-feature " + k}>
                <div className="addon-feature-art" aria-hidden="true"><span><Icon size={30} /></span>{copy?.chips.map(([C, label]) => <i key={label}><C size={15} /> {label}</i>)}</div>
                <div className="addon-feature-body">
                  <span className="addon-tag">{inPlans(k).length ? `Included in ${inPlans(k).join(" & ")} · or add it on its own` : isOneTime(k) ? "One-time payment" : "Sold separately"}</span>
                  <h3>{FEATURE_INFO[k].name}</h3>
                  <p>{copy?.body ?? FEATURE_INFO[k].description}</p>
                  {copy && <ul>{copy.points.map((x) => <li key={x}><Check size={15} strokeWidth={3} /> {x}</li>)}</ul>}
                </div>
                <div className="addon-feature-buy">
                  <div className="plan-price"><b>{inr(addons[k] ?? 0)}</b><span>{isOneTime(k) ? " once" : "/month"}</span></div>
                  <small>{req ? `Needs ${FEATURE_INFO[req].name}${plans.every((p) => p.features.includes(req)) ? " (in every plan)" : ""}` : "Works with every plan"}</small>
                  {extraCta(addonItem(k), hasAddon(k))}
                  {shop?.trial && !hasAddon(k) && <small className="addon-trial-note">On in your free trial. Buy it to keep it afterwards.</small>}
                </div>
              </article>
            );
          })}
          {singles.length > 0 && (
            <>
              <h3 className="addon-subhead">Single modules <small>Need one more module without changing plan?</small></h3>
              <div className="addon-cards">
                {singles.map((k) => {
                  const Icon = ICONS[k];
                  return (
                    <div key={k}>
                      <span className="addon-card-icon"><Icon size={18} /></span>
                      <div className="addon-card-text"><b>{FEATURE_INFO[k].name}</b><small>{inr(addons[k]!)}{isOneTime(k) ? " once" : "/month"}</small></div>
                      {extraCta(addonItem(k), hasAddon(k))}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}

      {services.length > 0 && (
        <section id="services" className="landing-wrap pricing-services">
          <div className="pricing-section-head">
            <span className="pricing-kicker"><Globe size={14} /> SERVICES</span>
            <h2>We build it for you</h2>
            <p>Done-for-you work by the RestroView team. Not part of any plan; paid once, separately.</p>
          </div>
          <div className="service-cards">
            {services.map((s) => (
              <article key={s.id} className="service-card">
                <div className="service-card-head">
                  <span className="service-icon">{s.id.includes("qr") ? <ScanLine size={24} /> : <Globe size={24} />}</span>
                  <div><h3>{s.name}</h3><p>{s.tagline}</p></div>
                </div>
                <ul>{s.includes.map((x) => <li key={x}><Check size={15} strokeWidth={3} /> {x}</li>)}</ul>
                <div className="service-card-foot">
                  <div className="service-price">{s.price ? <><small>from</small><b>{inr(s.price)}</b><span>one-time</span></> : <b>Price on request</b>}</div>
                  {extraCta(serviceItem(s), false)}
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="landing-wrap pricing-compare">
        <h2>Compare plans</h2>
        <div className="compare-scroll">
          <table>
            <thead><tr><th>Module</th>{plans.map((p) => <th key={p.id} className={p.popular ? "popular" : ""}>{p.name}<small>{priceOf(p) ? `${inr(cycleOf(p) === "yearly" ? Math.round(priceOf(p) / 12) : priceOf(p))}/mo` : "Free"}</small></th>)}</tr></thead>
            <tbody>
              <tr><td><Grid2X2 size={17} /> <b>Tables with QR codes</b><small>How many tables can take orders.</small></td>{plans.map((p) => <td key={p.id}><span className="compare-text">{p.maxTables ? p.maxTables : "Unlimited"}</span></td>)}</tr>
              {CORE_FEATURES.map((c, i) => { const Icon = CORE_ICONS[i]; return <tr key={c.name}><td><Icon size={17} /> <b>{c.name}</b></td>{plans.map((p) => <td key={p.id}><Check className="yes" size={18} strokeWidth={3} /></td>)}</tr>; })}
              <tr><td><Store size={17} /> <b>Counter payments</b><small>Guests pay at your counter; you or a manager mark the bill paid.</small></td>{plans.map((p) => <td key={p.id}>{p.features.includes("billing") ? <Check className="yes" size={18} strokeWidth={3} /> : <Minus className="no" size={18} />}</td>)}</tr>
              {PLAN_FEATURE_KEYS.map((k) => { const Icon = ICONS[k]; return <tr key={k}><td><Icon size={17} /> <b>{FEATURE_INFO[k].name}</b><small>{FEATURE_INFO[k].description}</small></td>{plans.map((p) => <td key={p.id}>{p.features.includes(k) ? <Check className="yes" size={18} strokeWidth={3} /> : (addons[k] ?? 0) > 0 ? <span className="compare-addon">{addonPrice(k)}</span> : <Minus className="no" size={18} />}</td>)}</tr>; })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="landing-wrap pricing-steps">
        <h2>How it works</h2>
        <ol style={{ ["--n" as string]: trial.enabled ? 4 : 3 }}>
          {trial.enabled && <li><span><Gift size={20} /></span><b>Start free</b><p>Sign up and use every feature free for {trialName}. No payment, no waiting for approval.</p></li>}
          <li><span><Crown size={20} /></span><b>Choose a plan</b><p>Stay on the free Basic plan, or pick a paid plan, monthly or yearly. Add UPI &amp; QR payments or visit rewards on their own whenever you need them.</p></li>
          {payment?.online
            ? <li><span><Wallet size={20} /></span><b>Pay online</b><p>Pay securely by card, UPI or netbanking through Razorpay.</p></li>
            : <li><span><Wallet size={20} /></span><b>Pay at checkout</b><p>Scan the UPI QR at checkout and tap “I&apos;ve paid”. That&apos;s it.</p></li>}
          <li><span><CheckCircle2 size={20} /></span><b>Your modules switch on</b><p>{payment?.online ? "Right after payment, your plan's features turn on automatically." : "Once the payment is verified, your plan's features turn on automatically."}</p></li>
        </ol>
      </section>

      <FaqSection className="pricing-faq" title="Questions about plans and payment" intro="Plans, add-ons, the free trial and what happens when a plan ends." items={pricingFaqs(trial.enabled ? trialName : null, freePlanOf(plans))} cta={viewer === "guest" ? { href: "/signup", label: trial.enabled ? "Start free" : "Create your restaurant" } : { href: "/dashboard", label: "Open your dashboard" }}>
        <details><summary>How do I pay for an add-on or a service?</summary><div className="faq-answer"><p>Tap “Buy now” or “Buy once” on the add-on or “Pay &amp; book” on the service, and pay in the checkout. {payment?.online ? "An add-on switches on right after the payment goes through." : "Once we verify the payment, an add-on switches on and our team calls you to start a service."}</p></div></details>
      </FaqSection>

      {choice && shop && (
        <div className="modalback" onClick={() => !busy && setChoice(null)}>
          <section className="modal pricing-modal" role="dialog" aria-modal="true" aria-label={choice.title} onClick={(e) => e.stopPropagation()}>
            <div className="modalhead"><h2>{sent ? sentTitle : choice.callback ? "Request a call back" : choice.kind === "plan" && !choice.amount ? "Switch to a free plan" : "Checkout"}</h2><button className="iconbutton" onClick={() => setChoice(null)} aria-label="Close"><X /></button></div>
            {sent ? (
              <div className="pricing-sent">
                <CheckCircle2 size={44} />
                <p>{sent}</p>
                <a className="primary wide" href="/dashboard">Back to dashboard</a>
              </div>
            ) : choice.kind === "plan" && !choice.amount ? (
              <div className="free-plan-panel">
                <p>Move <b>{shop.name}</b> to the free <b>{choice.name}</b> plan. No payment needed: it switches on right away.</p>
                <ul>{choice.includes.map((x) => <li key={x}><Check size={15} strokeWidth={3} /> {x}</li>)}</ul>
                {activePlan && activePlan.monthly > 0 && <p className="free-plan-warn">Your {activePlan.name} plan ends today, and modules not in {choice.name} switch off.</p>}
                {error && <p className="error" role="alert">{error}</p>}
                <button className="plan-cta upgrade" disabled={busy} onClick={async () => {
                  if (await send("request", { kind: "plan", plan: choice.id, cycle: "monthly" })) {
                    setSentTitle(`You're on ${choice.name}`);
                    setSent(`${shop.name} is now on the free ${choice.name} plan. You can upgrade whenever you need more.`);
                  }
                }}>{busy ? "Switching…" : `Switch to ${choice.name} · Free`}</button>
              </div>
            ) : (
              <CheckoutPanel
                item={choice} restaurant={shop.name} payment={payment} busy={busy} error={error} onPayOnline={() => payOnline(choice)}
                onBuy={async (paid, txn) => {
                  const reference = paid ? [PAID, txn].filter(Boolean).join(" · ") : choice.callback ? "Call back requested" : "";
                  if (await send("request", { kind: choice.kind, plan: choice.id, cycle: choice.cycle, reference })) {
                    const service = choice.kind === "service";
                    setSentTitle(choice.callback ? "Request sent" : paid ? "Thank you!" : "Order placed");
                    setSent(choice.callback
                      ? `Our team will call you about ${choice.name} for ${shop.name} to agree the details and price.`
                      : paid
                        ? service
                          ? `We'll verify your payment for ${choice.name} and call you to start the work for ${shop.name}.`
                          : `We'll switch on ${choice.title} for ${shop.name} as soon as your payment is verified.`
                        : `Your ${choice.title} order for ${shop.name} is placed. RestroView will contact you to complete the payment${service ? " and start the work." : ", then it switches on."}`);
                  }
                }}
              />
            )}
          </section>
        </div>
      )}
    </>
  );
}

/**
 * One-step checkout. Razorpay (when connected) takes the payment and activates the plan or add-on
 * straight away. Otherwise the owner pays RestroView's UPI and taps once; the Super Admin verifies.
 * A service is booked by paying its starting price, or only requested (call back) so the team agrees the price first.
 */
function CheckoutPanel({ item, restaurant, payment, busy, error, onPayOnline, onBuy }: {
  item: Item; restaurant: string; payment: Payment | null; busy: boolean; error: string;
  onPayOnline: () => void; onBuy: (paid: boolean, txn: string) => void;
}) {
  const service = item.kind === "service", callback = !!item.callback;
  const amount = item.amount;
  const [txn, setTxn] = useState("");
  const online = !callback && amount > 0 && !!payment?.online;
  const manual = !callback && amount > 0 && !online && !!(payment?.upi || payment?.qr);
  const link = payment?.upi ? upiLink(payment.upi, payment.name, amount, item.title) : "";
  const Icon = service ? Globe : item.kind === "addon" ? Puzzle : Crown;
  return (
    <div className="checkout">
      <div className="checkout-plan">
        <span className="checkout-icon"><Icon size={20} /></span>
        <div><b>{item.title}</b><small>{restaurant} · {service ? "one-time service" : item.kind === "addon" ? (item.period === "once" ? "one-time payment · yours to keep" : "on top of your plan · monthly") : `billed ${item.cycle}`}</small></div>
      </div>
      <ul className={"checkout-includes" + (item.includes.length === 1 ? " single" : "")}>
        {item.includes.map((x) => <li key={x}><Check size={15} /> {x}</li>)}
      </ul>
      <div className="checkout-total">
        <span>{callback ? "Price" : service ? "Booking amount" : "Total"} <small>{callback ? "agreed with you on the call" : service ? "starting price" : item.period === "once" ? "pay once, no renewal" : `for ${item.period}`}</small></span>
        <b>{amount ? inr(amount) : "On request"}</b>
      </div>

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
      {manual && (
        <label className="checkout-txn">UPI transaction ID <small>optional · helps us find your payment faster</small>
          <input value={txn} onChange={(e) => setTxn(e.target.value.replace(/[^\w-]/g, "").slice(0, 40))} placeholder="e.g. 412345678901" inputMode="numeric" />
        </label>
      )}
      {payment?.note && !service && amount > 0 && <p className="muted checkout-note">{payment.note}</p>}
      {service && !callback && <p className="muted checkout-note">If your website needs more than the starting package, we agree the extra work and price with you on the call before we do it.</p>}
      {error && <p className="error" role="alert">{error}</p>}

      {online ? (
        <button className="primary wide checkout-cta" disabled={busy} onClick={onPayOnline}><CreditCard size={17} /> {busy ? "Opening payment…" : `Pay ${inr(amount)}`}</button>
      ) : (
        <button className="primary wide checkout-cta" disabled={busy} onClick={() => onBuy(manual, txn)}>
          {busy ? "Please wait…" : callback ? <><Phone size={17} /> Request a call back</> : amount === 0 ? `Start ${item.name}` : manual ? <><CheckCircle2 size={17} /> I&apos;ve paid {inr(amount)}</> : <><Wallet size={17} /> Buy {item.name} · {inr(amount)}</>}
        </button>
      )}
      <p className="checkout-foot">
        {callback ? "No payment now. Our team will call you on your registered number."
          : online ? `Secure checkout by Razorpay · UPI, cards, netbanking · ${service ? "we call you right after payment" : "switches on right after payment"}`
            : manual ? `Pay with the QR above, then tap the button. ${service ? "We call you once we see the payment." : "It switches on once we see the payment."}`
              : amount === 0 ? "No payment needed." : "No payment now. We'll contact you to complete it."}
      </p>
    </div>
  );
}
