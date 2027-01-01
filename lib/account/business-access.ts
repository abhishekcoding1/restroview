import { db, type User } from "./auth";
import { parsePricing, planFeatures, PRICING_VERSION, trialFeatures, type Plan, type Pricing } from "../billing/pricing";
import {
  ALL_FEATURES, OFF_WHEN_MISSING, effectiveFeatures, FEATURE_KEYS, makeSettings, parseFeatures, startOfDayIST, startOfMonthIST, TRIAL_PLAN, UNIT_KEYS,
  type Bill, type FeatureKey, type Features, type InventoryItem, type Order, type Rating, type SalesRange, type SalesReport, type Settings, type Shop, type Unit,
} from "../core/model";

export type ShopRow = {
  id: string; owner_id: string; settings: string; version: number; access_status: string;
  expiry_at: number; monthly_fee: number; review_note: string; created_at: number; has_logo: number; features: string; addons?: string; plan: string; has_pay_qr: number;
};
export type AccessState = "Pending" | "Active" | "Expired" | "Suspended" | "Rejected" | "Removed";
export type BusinessSummary = {
  id: string; name: string; ownerName: string; address: string; phone: string; email: string; status: AccessState;
  expiryAt: number; monthlyFee: number; createdAt: number; note: string; role: string;
  /** Plan features plus add-ons (before dependencies are applied). */
  features: Features;
  /** What the plan alone includes, and what the Super Admin added on top. */
  planFeatures: Features; addons: FeatureKey[];
  logo: string; accent: string;
  /** Name of the plan the Super Admin activated, if any. */
  plan: string;
};

/** Every column except the (potentially large) logo and UPI scanner images. */
export const SHOP_COLUMNS =
  "s.id, s.owner_id, s.settings, s.version, s.access_status, s.expiry_at, s.monthly_fee, s.review_note, s.created_at, s.features, s.addons, s.plan, (s.logo <> '') AS has_logo, (s.pay_qr <> '') AS has_pay_qr";

export const stateOf = (r: Pick<ShopRow, "access_status" | "expiry_at">, now = Date.now()): AccessState => {
  switch (r.access_status) {
    case "active": return r.expiry_at > now ? "Active" : "Expired";
    case "suspended": return "Suspended";
    case "rejected": return "Rejected";
    case "removed": return "Removed";
    default: return "Pending";
  }
};
export const isActive = (r: Pick<ShopRow, "access_status" | "expiry_at">) => stateOf(r) === "Active";
export function ensureActive(r: Pick<ShopRow, "access_status" | "expiry_at">) {
  if (!isActive(r)) throw new Error("This restaurant is currently unavailable. Please contact the restaurant.");
}

/** Owners of a pending restaurant may already set it up; customers and staff wait for approval. */
export const canSetUp = (r: Pick<ShopRow, "access_status" | "expiry_at">) => {
  const state = stateOf(r);
  return state === "Active" || state === "Pending";
};

/** Whether the restaurant is on its free trial (which may include add-on modules too). */
export const onTrial = (r: { plan?: string | null }) => r.plan === TRIAL_PLAN;
/** The modules the restaurant's plan (or free trial) switches on. */
export const ownFeatures = (r: Pick<ShopRow, "features"> & { plan?: string | null }) => parseFeatures(r.features, onTrial(r));
/** Effective features of a restaurant, with dependencies applied. */
export const featuresOf = (r: Pick<ShopRow, "features" | "addons"> & { plan?: string | null }) => effectiveFeatures(withAddons(ownFeatures(r), parseAddons(r.addons)));

/** Modules the Super Admin added on top of the plan. */
export const parseAddons = (v: string | undefined | null): FeatureKey[] => {
  try { const a = JSON.parse(v || "[]"); return Array.isArray(a) ? FEATURE_KEYS.filter((k) => a.includes(k)) : []; } catch { return []; }
};
export const withAddons = (f: Features, addons: FeatureKey[]): Features => ({ ...f, ...Object.fromEntries(addons.map((k) => [k, true])) });

/** Whether this person can open the restaurant's dashboard. */
export const canOpen = (r: ShopRow, role: string) =>
  role === "Owner" ? canSetUp(r) : isActive(r) && featuresOf(r).staff;

/** Keeps only known feature keys, as booleans. Add-on-only modules are never given by default. */
export const sanitizeFeatures = (v: unknown): Features => {
  const input = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return Object.fromEntries(FEATURE_KEYS.map((k) => [k, OFF_WHEN_MISSING.includes(k) ? input[k] === true : input[k] !== false])) as Features;
};

/** Features given to newly registered restaurants, as stored JSON. */
export async function defaultFeatures() {
  const row = await db().prepare("SELECT value FROM platform_settings WHERE key = 'default_features'").first<{ value: string }>();
  return JSON.stringify(row ? parseFeatures(row.value) : ALL_FEATURES);
}

export const isValidAccent = (v: unknown) => /^#[0-9a-f]{6}$/i.test(String(v));

/**
 * A restaurant's saved settings. Fields added in a later update are filled in with their defaults,
 * so a restaurant saved before that update keeps working and keeps all of its own data.
 */
export const parseSettings = (raw: string): Settings => {
  const saved = JSON.parse(raw) as Partial<Settings>;
  return { ...makeSettings("", "", "", ""), ...saved, menu: Array.isArray(saved.menu) ? saved.menu : [], tables: Array.isArray(saved.tables) ? saved.tables : [] };
};
export const logoUrl = (r: Pick<ShopRow, "id" | "version" | "has_logo">) => (r.has_logo ? `/api/logo?shop=${r.id}&v=${r.version}` : "");
/** The restaurant's own UPI scanner, shown to its guests at payment. */
export const payQrUrl = (r: Pick<ShopRow, "id" | "version" | "has_pay_qr">) => (r.has_pay_qr ? `/api/payment-qr?shop=${r.id}&v=${r.version}` : "");

export async function getShop(id: string) {
  return db().prepare(`SELECT ${SHOP_COLUMNS} FROM shops s WHERE s.id = ?`).bind(id).first<ShopRow>();
}

/** Restaurants the user owns or works at, with their role in each. */
export async function myShops(user: User) {
  const rows = await db()
    .prepare(
      `SELECT ${SHOP_COLUMNS}, CASE WHEN s.owner_id = ?1 THEN 'Owner' ELSE m.role END AS role
       FROM shops s LEFT JOIN members m ON m.shop = s.id AND m.user_id = ?1
       WHERE s.owner_id = ?1 OR m.user_id IS NOT NULL ORDER BY s.created_at DESC`,
    )
    .bind(user.id)
    .all<ShopRow & { role: string }>();
  return rows.results;
}

export function summarize(r: ShopRow, role: string, owner?: { email: string; phone: string }): BusinessSummary {
  const s = parseSettings(r.settings);
  const isOwner = role === "Owner";
  return {
    id: r.id, name: s.name, ownerName: s.ownerName, address: s.address, phone: owner?.phone || s.phone || "",
    email: owner?.email ?? "", status: stateOf(r), expiryAt: r.expiry_at, monthlyFee: isOwner ? r.monthly_fee / 100 : 0,
    createdAt: r.created_at, note: isOwner ? r.review_note : "", role,
    features: withAddons(ownFeatures(r), parseAddons(r.addons)), planFeatures: ownFeatures(r), addons: parseAddons(r.addons),
    logo: logoUrl(r), accent: s.accent, plan: r.plan ?? "",
  };
}

type OrderRow = { id: string; table_id: string; session: string; items: string; status: string; note: string; created_at: number };
type BillRow = { id: string; table_id: string; session: string; amount: number; status: string; method: string; claimed: number; created_at: number; breakdown?: string; invoice?: string; rating?: number | null };
const parseBreakdown = (raw?: string) => { try { return raw ? (JSON.parse(raw) as Bill["breakdown"]) : undefined; } catch { return undefined; } };

export const toOrder = (r: OrderRow): Order => ({ id: r.id, table: r.table_id, session: r.session, items: JSON.parse(r.items), status: r.status, note: r.note, created: r.created_at });
export const toBill = (r: BillRow): Bill => ({
  id: r.id, table: r.table_id, session: r.session, amount: r.amount, status: r.status, method: r.method, claimed: r.claimed === 1, created: r.created_at,
  invoice: r.invoice || undefined, breakdown: parseBreakdown(r.breakdown), rating: r.rating ?? 0,
});

const DAY = 86400000;

/**
 * Assembles the dashboard view of one restaurant. Owners get everything; staff get only what the
 * floor needs (orders, bills, tables, menu): no staff list, customer loyalty records or monthly revenue.
 */
export async function loadWorkspace(row: ShopRow, role: string): Promise<Shop & { role: string }> {
  const now = Date.now();
  const isOwner = role === "Owner";
  const pricing = row.plan && !onTrial(row) ? await loadPricing() : null;
  const recent = now - DAY, week = now - 7 * DAY;
  const canReview = isOwner || role === "Manager";
  const features = featuresOf(row);
  const [staff, orders, bills, loyalty, today, month, ratingAvg, ratingRecent, stock] = await db().batch([
    db().prepare("SELECT m.id, u.name, u.email, m.role, (u.created_by = ?2) AS own, COALESCE(r.requested_at, 0) AS resetAsked FROM members m JOIN users u ON u.id = m.user_id LEFT JOIN reset_requests r ON r.user_id = u.id WHERE m.shop = ?1 ORDER BY u.name").bind(row.id, row.owner_id),
    db().prepare("SELECT * FROM orders WHERE shop = ? AND cleared = 0 AND (created_at > ? OR (status <> 'Served' AND created_at > ?)) ORDER BY created_at").bind(row.id, recent, week),
    db().prepare("SELECT b.*, r.stars AS rating FROM bills b LEFT JOIN ratings r ON r.bill = b.id WHERE b.shop = ? AND (b.created_at > ? OR (b.status <> 'Paid' AND b.created_at > ?) OR b.session IN (SELECT session FROM orders WHERE shop = b.shop AND cleared = 0 AND status <> 'Served' AND created_at > ?)) ORDER BY b.created_at").bind(row.id, recent, week, week),
    db().prepare("SELECT customer, stamps FROM loyalty WHERE shop = ? ORDER BY stamps DESC LIMIT 500").bind(row.id),
    db().prepare("SELECT COALESCE(SUM(amount), 0) AS total, COUNT(*) AS n FROM bills WHERE shop = ? AND status = 'Paid' AND paid_at >= ?").bind(row.id, startOfDayIST(now)),
    db().prepare("SELECT COALESCE(SUM(amount), 0) AS total, COUNT(*) AS n FROM bills WHERE shop = ? AND status = 'Paid' AND paid_at >= ?").bind(row.id, startOfMonthIST(now)),
    db().prepare("SELECT COALESCE(AVG(stars), 0) AS average, COUNT(*) AS n FROM ratings WHERE shop = ? AND created_at > ?").bind(row.id, now - 30 * DAY),
    db().prepare("SELECT stars, comment, table_id, created_at FROM ratings WHERE shop = ? ORDER BY created_at DESC LIMIT 6").bind(row.id),
    // Ingredients: owner and managers, when Inventory & recipes is on.
    db().prepare("SELECT id, name, unit, stock, low_at, updated_at FROM inventory WHERE shop = ? AND ? ORDER BY name COLLATE NOCASE").bind(row.id, canReview && features.inventory ? 1 : 0),
  ]);
  const ra = ratingAvg.results[0] as { average: number; n: number };
  const t = today.results[0] as { total: number; n: number }, m = month.results[0] as { total: number; n: number };
  return {
    ...parseSettings(row.settings),
    id: row.id,
    role,
    status: stateOf(row, now),
    features,
    plan: !isOwner ? "" : onTrial(row) ? "Free trial" : (pricing && planOf(pricing, row)?.name) || "",
    maxTables: pricing ? tableLimit(pricing, row) : 0,
    trialEnds: isOwner && onTrial(row) ? row.expiry_at : 0,
    inventory: canReview && features.inventory ? (stock.results as { id: string; name: string; unit: string; stock: number; low_at: number; updated_at: number }[]).map(toStock) : undefined,
    logo: logoUrl(row),
    payQr: payQrUrl(row),
    staff: isOwner ? (staff.results as (Omit<Shop["staff"][number], "own"> & { own: number })[]).map((m) => ({ ...m, own: m.own === 1 })) : [],
    orders: (orders.results as OrderRow[]).map(toOrder),
    bills: (bills.results as BillRow[]).map(toBill),
    loyalty: isOwner ? Object.fromEntries((loyalty.results as { customer: string; stamps: number }[]).map((l) => [l.customer, l.stamps])) : {},
    stats: { todayRevenue: t.total, todayBills: t.n, monthRevenue: isOwner ? m.total : 0, monthBills: isOwner ? m.n : 0 },
    ratings: canReview ? {
      average: Math.round(ra.average * 10) / 10, count: ra.n,
      recent: (ratingRecent.results as { stars: number; comment: string; table_id: string; created_at: number }[]).map((r): Rating => ({ stars: r.stars, comment: r.comment, table: r.table_id, created: r.created_at })),
    } : undefined,
    addons: isOwner ? parseAddons(row.addons) : undefined,
  };
}

/** Paid bills, takings and best sellers for one period (owner and managers). */
export async function loadSales(row: ShopRow, range: SalesRange): Promise<SalesReport> {
  const now = Date.now(), today = startOfDayIST(now);
  const from = range === "today" ? today : range === "week" ? today - 6 * DAY : range === "month" ? startOfMonthIST(now) : 0;
  const [sum, methods, bills, lines, rated] = await db().batch([
    db().prepare("SELECT COALESCE(SUM(amount), 0) AS total, COUNT(*) AS n FROM bills WHERE shop = ? AND status = 'Paid' AND paid_at >= ?").bind(row.id, from),
    db().prepare("SELECT method, COALESCE(SUM(amount), 0) AS total, COUNT(*) AS n FROM bills WHERE shop = ? AND status = 'Paid' AND paid_at >= ? GROUP BY method ORDER BY total DESC").bind(row.id, from),
    db().prepare("SELECT b.id, b.invoice, b.table_id, b.session, b.amount, b.method, b.paid_at, r.stars FROM bills b LEFT JOIN ratings r ON r.bill = b.id WHERE b.shop = ? AND b.status = 'Paid' AND b.paid_at >= ? ORDER BY b.paid_at DESC LIMIT 300").bind(row.id, from),
    db().prepare(`SELECT o.items, o.table_id, o.session FROM orders o JOIN bills b ON b.shop = o.shop AND b.table_id = o.table_id AND b.session = o.session
      WHERE o.shop = ? AND b.status = 'Paid' AND b.paid_at >= ? LIMIT 6000`).bind(row.id, from),
    db().prepare("SELECT COALESCE(AVG(stars), 0) AS average, COUNT(*) AS n FROM ratings WHERE shop = ? AND created_at >= ?").bind(row.id, from),
  ]);
  const s = parseSettings(row.settings);
  const tableName = (id: string) => s.tables.find((t) => t.id === id)?.name ?? "Table";
  const top = new Map<string, { name: string; qty: number; amount: number }>(), perVisit = new Map<string, string[]>();
  let items = 0;
  for (const o of lines.results as { items: string; table_id: string; session: string }[]) {
    let parsed: { name: string; qty: number; price: number }[] = [];
    try { parsed = JSON.parse(o.items); } catch { /* skip a damaged row */ }
    const key = o.table_id + "|" + o.session, list = perVisit.get(key) ?? [];
    for (const l of parsed) {
      const t = top.get(l.name) ?? { name: l.name, qty: 0, amount: 0 };
      t.qty += l.qty; t.amount += l.qty * l.price; top.set(l.name, t);
      items += l.qty; list.push(`${l.qty}× ${l.name}`);
    }
    perVisit.set(key, list);
  }
  const total = sum.results[0] as { total: number; n: number }, r = rated.results[0] as { average: number; n: number };
  return {
    range, from,
    summary: { revenue: total.total, bills: total.n, average: total.n ? Math.round((total.total / total.n) * 100) / 100 : 0, orders: lines.results.length, items, rating: Math.round(r.average * 10) / 10, ratings: r.n },
    methods: (methods.results as { method: string; total: number; n: number }[]).map((m) => ({ method: m.method || "UPI", amount: m.total, bills: m.n })),
    top: [...top.values()].sort((a, b) => b.qty - a.qty).slice(0, 8),
    bills: (bills.results as { id: string; invoice: string; table_id: string; session: string; amount: number; method: string; paid_at: number; stars: number | null }[]).map((b) => ({
      id: b.id, invoice: b.invoice || "#" + b.id.slice(0, 5).toUpperCase(), table: tableName(b.table_id), amount: b.amount, method: b.method || "UPI",
      paid: b.paid_at, rating: b.stars ?? 0, items: (perVisit.get(b.table_id + "|" + b.session) ?? []).join(", "),
    })),
  };
}

/** End of the given YYYY-MM-DD date in India (IST), as epoch ms; NaN if invalid. */
export const dayEndIndia = (date: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN;
  const end = Date.parse(date + "T23:59:59.999+05:30");
  const formatted = Number.isFinite(end) ? new Date(end + 19800000).toISOString().slice(0, 10) : "";
  return formatted === date ? end : NaN;
};

/** Where a signed-in user should land: admin panel, first-time setup, dashboard or business list. */
export async function homePath(user: User) {
  if (user.isAdmin) return "/admin";
  const shops = await myShops(user);
  if (!shops.length) return "/setup";
  return shops.some((r) => canOpen(r, r.role)) ? "/dashboard" : "/business-account";
}

/** Plans and prices for /pricing, as set by the Super Admin. */
export async function loadPricing() {
  const row = await db().prepare("SELECT value FROM platform_settings WHERE key = 'pricing'").first<{ value: string }>();
  const pricing = parsePricing(row?.value);
  // Pricing saved in an older shape is upgraded once: stored again, with every restaurant on a plan following it.
  if (row?.value) {
    let stored: number | null = null;
    try { stored = Number(JSON.parse(row.value)?.version) || 0; } catch { /* unreadable: leave it as it is */ }
    if (stored !== null && stored < PRICING_VERSION) await savePricing(pricing);
  }
  return pricing;
}

/** Stores pricing; restaurants always follow their plan, so a changed plan updates everyone on it. */
export async function savePricing(pricing: Pricing) {
  const features = (keys: string[]) => JSON.stringify(planFeatures(keys));
  await db().batch([
    db().prepare("INSERT INTO platform_settings (key, value) VALUES ('pricing', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").bind(JSON.stringify(pricing)),
    ...pricing.plans.map((plan) =>
      db().prepare("UPDATE shops SET features = ?1, version = version + 1 WHERE plan = ?2 AND features <> ?1").bind(features(plan.features), plan.id)),
    // Restaurants on the free trial get the trial's modules as they are now.
    db().prepare("UPDATE shops SET features = ?1, version = version + 1 WHERE plan = ?2 AND features <> ?1").bind(JSON.stringify(trialFeatures(pricing.trial.features)), TRIAL_PLAN),
  ]);
}

/** The plan a restaurant is on, as defined today (none on the free trial). */
export const planOf = (pricing: Pricing, r: { plan?: string | null }): Plan | undefined => (onTrial(r) ? undefined : pricing.plans.find((p) => p.id === r.plan));
/** Tables a restaurant can use on its plan; 0 = no limit (also on the free trial). */
export const tableLimit = (pricing: Pricing, r: { plan?: string | null }) => planOf(pricing, r)?.maxTables ?? 0;

/**
 * Plan and features a newly created restaurant starts with. An owner's first restaurant gets the
 * free trial when it is on (active straight away, `trialDays`); otherwise the default plan, else
 * the default features, waiting for approval.
 */
export async function newShopAccess(first = false): Promise<{ plan: string; features: string; trialDays: number; free: boolean; maxTables: number }> {
  const pricing = await loadPricing();
  if (first && pricing.trial.enabled) return { plan: TRIAL_PLAN, features: JSON.stringify(trialFeatures(pricing.trial.features)), trialDays: pricing.trial.days, free: false, maxTables: 0 };
  const plan = pricing.plans.find((p) => p.id === pricing.defaultPlan);
  // A free default plan needs no payment, so the restaurant is live straight away.
  return plan
    ? { plan: plan.id, features: JSON.stringify(planFeatures(plan.features)), trialDays: 0, free: plan.monthly === 0 && plan.yearly === 0, maxTables: plan.maxTables }
    : { plan: "", features: await defaultFeatures(), trialDays: 0, free: false, maxTables: 0 };
}

/** Tables a new restaurant starts with: all its plan allows, or 4 on a plan without a limit (more can be added from Tables). */
export const STARTER_TABLES = 4;
export const startTables = (maxTables: number) => (maxTables > 0 ? Math.min(maxTables, 50) : STARTER_TABLES);

type StockRow = { id: string; name: string; unit: string; stock: number; low_at: number; updated_at: number };
export const toStock = (r: StockRow): InventoryItem => ({
  id: r.id, name: r.name, unit: (UNIT_KEYS.includes(r.unit as Unit) ? r.unit : "pcs") as Unit,
  stock: Math.round(r.stock * 1000) / 1000, lowAt: r.low_at, updated: r.updated_at,
});

/** RestroView's uploaded UPI scanner for plan payments, as a cacheable URL, or "". */
export async function platformQrUrl() {
  const row = await db().prepare("SELECT length(value) AS n FROM platform_settings WHERE key = 'payment_qr' AND value <> ''").first<{ n: number }>();
  return row ? `/api/payment-qr?v=${row.n}` : "";
}
