import { db, type User } from "./auth";
import { parsePricing, planFeatures } from "./pricing";
import {
  ALL_FEATURES, effectiveFeatures, FEATURE_KEYS, parseFeatures, startOfDayIST, startOfMonthIST,
  type Bill, type Features, type Order, type Settings, type Shop,
} from "./model";

export type ShopRow = {
  id: string; owner_id: string; settings: string; version: number; access_status: string;
  expiry_at: number; monthly_fee: number; review_note: string; created_at: number; has_logo: number; features: string; plan: string; has_pay_qr: number;
};
export type AccessState = "Pending" | "Active" | "Expired" | "Suspended" | "Rejected" | "Removed";
export type BusinessSummary = {
  id: string; name: string; ownerName: string; address: string; phone: string; email: string; status: AccessState;
  expiryAt: number; monthlyFee: number; createdAt: number; note: string; role: string;
  /** Stored feature choices (before dependencies are applied). */
  features: Features; logo: string; accent: string;
  /** Name of the plan the Super Admin activated, if any. */
  plan: string;
};

/** Every column except the (potentially large) logo and UPI scanner images. */
export const SHOP_COLUMNS =
  "s.id, s.owner_id, s.settings, s.version, s.access_status, s.expiry_at, s.monthly_fee, s.review_note, s.created_at, s.features, s.plan, (s.logo <> '') AS has_logo, (s.pay_qr <> '') AS has_pay_qr";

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

/** Effective features of a restaurant, with dependencies applied. */
export const featuresOf = (r: Pick<ShopRow, "features">) => effectiveFeatures(parseFeatures(r.features));

/** Whether this person can open the restaurant's dashboard. */
export const canOpen = (r: ShopRow, role: string) =>
  role === "Owner" ? canSetUp(r) : isActive(r) && featuresOf(r).staff;

/** Keeps only known feature keys, as booleans. */
export const sanitizeFeatures = (v: unknown): Features => {
  const input = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return Object.fromEntries(FEATURE_KEYS.map((k) => [k, input[k] !== false])) as Features;
};

/** Features given to newly registered restaurants, as stored JSON. */
export async function defaultFeatures() {
  const row = await db().prepare("SELECT value FROM platform_settings WHERE key = 'default_features'").first<{ value: string }>();
  return JSON.stringify(row ? parseFeatures(row.value) : ALL_FEATURES);
}

export const isValidAccent = (v: unknown) => /^#[0-9a-f]{6}$/i.test(String(v));

export const parseSettings = (raw: string) => JSON.parse(raw) as Settings;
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
    features: parseFeatures(r.features), logo: logoUrl(r), accent: s.accent, plan: r.plan ?? "",
  };
}

type OrderRow = { id: string; table_id: string; session: string; items: string; status: string; note: string; created_at: number };
type BillRow = { id: string; table_id: string; session: string; amount: number; status: string; method: string; claimed: number; created_at: number; breakdown?: string; invoice?: string };
const parseBreakdown = (raw?: string) => { try { return raw ? (JSON.parse(raw) as Bill["breakdown"]) : undefined; } catch { return undefined; } };

export const toOrder = (r: OrderRow): Order => ({ id: r.id, table: r.table_id, session: r.session, items: JSON.parse(r.items), status: r.status, note: r.note, created: r.created_at });
export const toBill = (r: BillRow): Bill => ({
  id: r.id, table: r.table_id, session: r.session, amount: r.amount, status: r.status, method: r.method, claimed: r.claimed === 1, created: r.created_at,
  invoice: r.invoice || undefined, breakdown: parseBreakdown(r.breakdown),
});

const DAY = 86400000;

/**
 * Assembles the dashboard view of one restaurant. Owners get everything; staff get only what the
 * floor needs (orders, bills, tables, menu): no staff list, customer loyalty records or monthly revenue.
 */
export async function loadWorkspace(row: ShopRow, role: string): Promise<Shop & { role: string }> {
  const now = Date.now();
  const isOwner = role === "Owner";
  const recent = now - DAY, week = now - 7 * DAY;
  const [staff, orders, bills, loyalty, today, month] = await db().batch([
    db().prepare("SELECT m.id, u.name, u.email, m.role, (u.created_by = ?2) AS own FROM members m JOIN users u ON u.id = m.user_id WHERE m.shop = ?1 ORDER BY u.name").bind(row.id, row.owner_id),
    db().prepare("SELECT * FROM orders WHERE shop = ? AND (created_at > ? OR (status <> 'Served' AND created_at > ?)) ORDER BY created_at").bind(row.id, recent, week),
    db().prepare("SELECT * FROM bills WHERE shop = ? AND (created_at > ? OR (status <> 'Paid' AND created_at > ?)) ORDER BY created_at").bind(row.id, recent, week),
    db().prepare("SELECT customer, stamps FROM loyalty WHERE shop = ? ORDER BY stamps DESC LIMIT 500").bind(row.id),
    db().prepare("SELECT COALESCE(SUM(amount), 0) AS total, COUNT(*) AS n FROM bills WHERE shop = ? AND status = 'Paid' AND paid_at >= ?").bind(row.id, startOfDayIST(now)),
    db().prepare("SELECT COALESCE(SUM(amount), 0) AS total, COUNT(*) AS n FROM bills WHERE shop = ? AND status = 'Paid' AND paid_at >= ?").bind(row.id, startOfMonthIST(now)),
  ]);
  const t = today.results[0] as { total: number; n: number }, m = month.results[0] as { total: number; n: number };
  return {
    ...parseSettings(row.settings),
    id: row.id,
    role,
    status: stateOf(row, now),
    features: featuresOf(row),
    plan: role === "Owner" && row.plan ? (await loadPricing()).plans.find((p) => p.id === row.plan)?.name ?? "" : "",
    logo: logoUrl(row),
    payQr: payQrUrl(row),
    staff: isOwner ? (staff.results as (Omit<Shop["staff"][number], "own"> & { own: number })[]).map((m) => ({ ...m, own: m.own === 1 })) : [],
    orders: (orders.results as OrderRow[]).map(toOrder),
    bills: (bills.results as BillRow[]).map(toBill),
    loyalty: isOwner ? Object.fromEntries((loyalty.results as { customer: string; stamps: number }[]).map((l) => [l.customer, l.stamps])) : {},
    stats: { todayRevenue: t.total, todayBills: t.n, monthRevenue: isOwner ? m.total : 0, monthBills: isOwner ? m.n : 0 },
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
  return parsePricing(row?.value);
}

/** Plan and features a newly created restaurant starts with: the default plan, else the default features. */
export async function newShopAccess() {
  const pricing = await loadPricing();
  const plan = pricing.plans.find((p) => p.id === pricing.defaultPlan);
  return plan ? { plan: plan.id, features: JSON.stringify(planFeatures(plan.features)) } : { plan: "", features: await defaultFeatures() };
}

/** RestroView's uploaded UPI scanner for plan payments, as a cacheable URL, or "". */
export async function platformQrUrl() {
  const row = await db().prepare("SELECT length(value) AS n FROM platform_settings WHERE key = 'payment_qr' AND value <> ''").first<{ n: number }>();
  return row ? `/api/payment-qr?v=${row.n}` : "";
}
