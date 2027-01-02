// Subscription plans shown on /pricing. Managed by the Super Admin; stored in platform_settings.
// A restaurant's features always follow its plan: assigning a plan, or editing what a plan
// includes, switches the matching modules on and the rest off. Owners pay RestroView by UPI
// (the Super Admin verifies and activates) or by Razorpay (activates automatically).
import { FEATURE_KEYS, PLAN_FEATURE_KEYS, type FeatureKey, type Features } from "../core/model";

export type Plan = {
  id: string;
  name: string;
  tagline: string;
  /** Rupees per month. 0 = free. */
  monthly: number;
  /** Rupees per year; 0 = yearly billing not offered. */
  yearly: number;
  features: FeatureKey[];
  /** Tables the restaurant can use on this plan; 0 = no limit. */
  maxTables: number;
  /** Extra selling points shown as bullets, e.g. "Priority WhatsApp support". */
  extras: string[];
  popular: boolean;
  active: boolean;
};

/** Work RestroView does for a restaurant outside the software, e.g. a website. Paid once, separately from plans. */
export type Service = {
  id: string;
  name: string;
  tagline: string;
  /** Rupees, one-time; shown as "from". 0 = price on request. */
  price: number;
  includes: string[];
  active: boolean;
};

export type Pricing = {
  /** Shape of the stored pricing; older saved pricing is upgraded when read (see sanitizePricing). */
  version: number;
  published: boolean;
  plans: Plan[];
  /** Monthly price of each module bought on its own (0 = not sold separately). */
  addons: Partial<Record<FeatureKey, number>>;
  /** Extra services such as website development. */
  services: Service[];
  /**
   * How owners pay RestroView for a plan. Manual: UPI ID and/or an uploaded scanner, verified by the
   * Super Admin. Online: Razorpay checkout that activates the plan automatically (needs API keys).
   */
  payment: { upi: string; name: string; note: string; online: boolean };
  /** WhatsApp number behind the chat button on the public website (digits, country code first). "" = no button. */
  whatsapp: string;
  /** Plan every new restaurant starts on when there is no free trial. Its features are switched on automatically. */
  defaultPlan: string;
  /** Free trial for new restaurants: on/off, its length and the modules it includes (add-ons too). */
  trial: Trial;
};

export type Trial = { enabled: boolean; days: number; features: FeatureKey[] };
/** "1 month" for 30 days, otherwise "14 days". */
export const trialLabel = (days: number) => (days === 30 || days === 31 ? "1 month" : days % 7 === 0 && days <= 28 ? `${days / 7} week${days > 7 ? "s" : ""}` : `${days} days`);

/** What an owner is buying: a plan, a single add-on module, or an extra service. */
export type RequestKind = "plan" | "addon" | "service";

/**
 * An owner buying a plan, an add-on or a service. Manual UPI requests wait for the Super Admin;
 * Razorpay ones activate on payment. For an add-on `plan_id` is the module key; for a service, its id.
 */
export type PlanRequest = {
  id: string; shop: string; kind?: RequestKind; plan_id: string; plan_name: string; cycle: "monthly" | "yearly"; amount: number;
  features: string; status: "pending" | "checkout" | "activated" | "declined" | "cancelled"; reference: string; note: string;
  created_at: number; resolved_at: number; method: "upi" | "razorpay"; gateway_order?: string; gateway_payment?: string;
};

/** Table QR cards made by our designer. Kept for the Super Admin to switch on; off by default. */
const QR_DESIGN_SERVICE: Service = {
  id: "qr-design", name: "Custom QR card design", tagline: "Our designer creates table QR cards that match your restaurant.", price: 999,
  includes: ["Design in your logo, colours & style", "Print-ready files for every table", "Two rounds of changes"], active: false,
};

/** The current shape of stored pricing. */
export const PRICING_VERSION = 3;
/** Website development: a fixed package of pages; hosting and domain belong to the customer. */
const WEBSITE_SERVICE: Service = {
  id: "website", name: "Website development", tagline: "A website for your business, built by our team. Separate from the RestroView software.", price: 14999,
  includes: ["5 pages: Home, About, Gallery, Contact & Blog", "Hosting & domain are yours, bought in your name", "More pages at an extra charge", "Online store (e-commerce) quoted separately"],
  active: true,
};

/** The free plan every restaurant can use: two tables, QR ordering and counter billing. */
const BASIC_PLAN: Plan = {
  id: "basic", name: "Basic", tagline: "Start free: QR ordering and counter billing for 2 tables.", monthly: 0, yearly: 0,
  features: ["ordering", "billing"], maxTables: 2, extras: ["Free for as long as you like"], popular: false, active: true,
};
/** Modules sold on their own (everything else comes with a plan). */
export const SINGLE_ADDONS: readonly FeatureKey[] = ["upi", "loyalty"];
/** Access end date of a free plan: it never runs out. */
export const FREE_FOREVER = Date.UTC(2099, 11, 31, 18, 29, 59);

export const DEFAULT_PRICING: Pricing = {
  version: PRICING_VERSION,
  published: false,
  plans: [
    BASIC_PLAN,
    { id: "starter", name: "Starter", tagline: "Digital menu and QR ordering for a small café.", monthly: 499, yearly: 4990, features: ["ordering", "billing", "branding"], maxTables: 0, extras: ["Unlimited tables & menu items", "Your logo & colours on the menu"], popular: false, active: true },
    { id: "medium", name: "Medium", tagline: "Everything a busy restaurant needs to run the floor.", monthly: 999, yearly: 9990, features: ["ordering", "billing", "staff", "branding"], maxTables: 0, extras: ["Staff logins for kitchen & waiters", "Priority support"], popular: true, active: true },
    { id: "premium", name: "Premium", tagline: "Every module, including UPI payments, visit rewards and inventory.", monthly: 1499, yearly: 14990, features: ["ordering", "billing", "loyalty", "staff", "branding", "inventory", "upi", "qrdesign"], maxTables: 0, extras: ["UPI & QR payments included", "QR card designs included", "Dedicated onboarding call"], popular: false, active: true },
  ],
  addons: { ordering: 0, billing: 0, loyalty: 249, staff: 0, branding: 0, inventory: 0, upi: 199, qrdesign: 0 },
  services: [WEBSITE_SERVICE, QR_DESIGN_SERVICE],
  payment: { upi: "", name: "RestroView", note: "", online: false },
  whatsapp: "",
  defaultPlan: "",
  trial: { enabled: true, days: 30, features: [...FEATURE_KEYS] },
};

const num = (v: unknown, max = 1_000_000) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? Math.min(max, Math.round(n * 100) / 100) : 0; };
const text = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

/** Validates Super Admin input. Returns clean pricing or an error message. */
export function sanitizePricing(v: unknown): Pricing | string {
  const p = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const rawPlans = Array.isArray(p.plans) ? p.plans.slice(0, 6) : [];
  const ids = new Set<string>();
  const plans: Plan[] = [];
  for (const raw of rawPlans) {
    const r = (raw ?? {}) as Record<string, unknown>;
    const name = text(r.name, 30);
    if (!name) return "Every plan needs a name.";
    let id = text(r.id, 24).replace(/[^a-z0-9-]/gi, "").toLowerCase() || name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 24);
    while (ids.has(id)) id += "-2";
    ids.add(id);
    plans.push({
      id, name, tagline: text(r.tagline, 120), monthly: num(r.monthly), yearly: num(r.yearly),
      features: PLAN_FEATURE_KEYS.filter((k) => Array.isArray(r.features) && r.features.includes(k)),
      maxTables: Math.floor(num(r.maxTables, 500)),
      extras: (Array.isArray(r.extras) ? r.extras : []).map((x) => text(x, 80)).filter(Boolean).slice(0, 8),
      popular: r.popular === true, active: r.active !== false,
    });
  }
  // At most one "most popular" badge.
  let seen = false;
  for (const plan of plans) { if (plan.popular && !seen) seen = true; else plan.popular = false; }
  // Every module keeps a price (0 = not sold). A module added later starts at its default price.
  const a = (p.addons ?? {}) as Record<string, unknown>;
  const addons: Pricing["addons"] = {};
  for (const k of FEATURE_KEYS) addons[k] = num(k in a ? a[k] : DEFAULT_PRICING.addons[k]);
  // Pricing saved before the free trial existed: Premium gains Inventory & recipes, and the QR designer service is offered.
  const legacy = p.trial === undefined && Array.isArray(p.plans);
  if (legacy) for (const plan of plans) if (plan.id === "premium" && !plan.features.includes("inventory")) plan.features.push("inventory");
  // Pricing saved before services existed gets the default list.
  const rawServices = Array.isArray(p.services) ? [...p.services.slice(0, 6)] : DEFAULT_PRICING.services;
  if (legacy && Array.isArray(p.services) && !rawServices.some((s) => (s as Service)?.id === QR_DESIGN_SERVICE.id)) rawServices.push(QR_DESIGN_SERVICE);
  const serviceIds = new Set<string>();
  const services: Service[] = [];
  for (const raw of rawServices) {
    const r = (raw ?? {}) as Record<string, unknown>;
    const name = text(r.name, 40);
    if (!name) return "Every service needs a name.";
    let id = text(r.id, 24).replace(/[^a-z0-9-]/gi, "").toLowerCase() || name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 24);
    while (serviceIds.has(id)) id += "-2";
    serviceIds.add(id);
    services.push({
      id, name, tagline: text(r.tagline, 140), price: num(r.price),
      includes: (Array.isArray(r.includes) ? r.includes : []).map((x) => text(x, 80)).filter(Boolean).slice(0, 8), active: r.active !== false,
    });
  }
  const pay = (p.payment ?? {}) as Record<string, unknown>;
  const upi = text(pay.upi, 60);
  if (upi && !/^[\w.\-]{2,}@[a-z][\w.\-]*$/i.test(upi)) return "Enter a valid UPI ID, like restroview@okaxis.";
  const whatsapp = String(p.whatsapp ?? "").replace(/\D/g, "").replace(/^0+/, "");
  if (whatsapp && !/^\d{10,15}$/.test(whatsapp)) return "Enter a valid WhatsApp number, like 98765 43210.";
  const wanted = text(p.defaultPlan, 24);
  const defaultPlan = plans.some((x) => x.id === wanted) ? wanted : "";
  const t = (p.trial && typeof p.trial === "object" ? p.trial : DEFAULT_PRICING.trial) as Record<string, unknown>;
  const trial: Trial = {
    enabled: t.enabled === true, days: Math.max(1, Math.min(90, Math.round(Number(t.days) || 30))),
    features: FEATURE_KEYS.filter((k) => Array.isArray(t.features) && t.features.includes(k)),
  };
  // Version 2: a free Basic plan (2 tables), Premium includes every module, and only UPI & QR
  // payments and visit rewards are sold on their own. The QR designer service starts switched off.
  if ((Number(p.version) || 0) < 2 && Array.isArray(p.plans)) {
    if (!plans.some((x) => x.monthly === 0 && x.yearly === 0)) plans.unshift({ ...BASIC_PLAN, features: [...BASIC_PLAN.features] });
    for (const plan of plans) if (plan.id === "premium") plan.features = PLAN_FEATURE_KEYS.filter((k) => k === "upi" || k === "qrdesign" || plan.features.includes(k));
    for (const k of FEATURE_KEYS) if (!SINGLE_ADDONS.includes(k)) addons[k] = 0;
    for (const s of services) if (s.id === QR_DESIGN_SERVICE.id) s.active = false;
  }
  // Version 3: website development is a fixed package (5 pages, the customer's own hosting and domain).
  if ((Number(p.version) || 0) < 3 && Array.isArray(p.services)) {
    for (const s of services) if (s.id === WEBSITE_SERVICE.id) Object.assign(s, { tagline: WEBSITE_SERVICE.tagline, price: WEBSITE_SERVICE.price, includes: [...WEBSITE_SERVICE.includes] });
  }
  const pricing: Pricing = { version: PRICING_VERSION, published: p.published === true, plans, addons, services, payment: { upi, name: text(pay.name, 40) || "RestroView", note: text(pay.note, 200), online: pay.online === true }, whatsapp, defaultPlan, trial };
  if (pricing.published && !plans.some((x) => x.active)) return "Add at least one active plan before publishing the pricing page.";
  return pricing;
}

export function parsePricing(raw: string | null | undefined): Pricing {
  if (!raw) return DEFAULT_PRICING;
  try { const p = sanitizePricing(JSON.parse(raw)); return typeof p === "string" ? DEFAULT_PRICING : p; } catch { return DEFAULT_PRICING; }
}

/** Feature switches that match a plan: what it includes is on, everything else is off. */
export const planFeatures = (keys: readonly string[]): Features =>
  Object.fromEntries(FEATURE_KEYS.map((k) => [k, PLAN_FEATURE_KEYS.includes(k) && keys.includes(k)])) as Features;

/** Feature switches for a free trial: may include add-on-only modules too. */
export const trialFeatures = (keys: readonly string[]): Features =>
  Object.fromEntries(FEATURE_KEYS.map((k) => [k, keys.includes(k)])) as Features;

export const priceFor = (plan: Plan, cycle: "monthly" | "yearly") => (cycle === "yearly" ? plan.yearly : plan.monthly);
export const yearlySaving = (plan: Plan) => (plan.yearly > 0 && plan.monthly > 0 ? Math.max(0, Math.round((1 - plan.yearly / (plan.monthly * 12)) * 100)) : 0);
/** Chat link for a WhatsApp number; a 10-digit number is taken as Indian (+91). */
export const whatsappLink = (number: string, text = "") => {
  const d = number.replace(/\D/g, "");
  return d ? `https://wa.me/${d.length === 10 ? "91" + d : d}${text ? "?text=" + encodeURIComponent(text) : ""}` : "";
};
export const inr = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
