// Shared types and pure helpers, safe to import on both server and client.
import type { BillBreakdown, TaxConfig } from "../billing/bill";

/** `photo`: version of the uploaded food photo (served by /api/menu-image), empty when there is none. `emoji` is legacy. */
export type MenuItem = {
  id: string; name: string; category: string; price: number; description: string; available: boolean; photo?: string; emoji?: string;
  /** What one plate uses, in each ingredient's recipe unit (g, ml or pcs). Never sent to guests. */
  recipe?: RecipeLine[];
};
export type RecipeLine = { item: string; qty: number };

/* ---------- inventory ---------- */

/** Stock units. Recipes use the smaller unit: stock in kg, recipe in grams. `per`: recipe units in one stock unit. */
export const UNITS = {
  kg: { label: "kg", recipe: "g", per: 1000 },
  g: { label: "g", recipe: "g", per: 1 },
  L: { label: "litre", recipe: "ml", per: 1000 },
  ml: { label: "ml", recipe: "ml", per: 1 },
  pcs: { label: "pieces", recipe: "pcs", per: 1 },
} as const;
export type Unit = keyof typeof UNITS;
export const UNIT_KEYS = Object.keys(UNITS) as Unit[];
/** An ingredient in stock. `lowAt`: warn when stock falls to this level (in the stock unit). */
export type InventoryItem = { id: string; name: string; unit: Unit; stock: number; lowAt: number; updated: number };
export const stockState = (i: InventoryItem) => (i.stock <= 0 ? "Out" : i.lowAt > 0 && i.stock <= i.lowAt ? "Low" : "OK");
/** How many more plates of a dish the stock allows; null when it has no recipe. */
export function platesLeft(m: MenuItem, stock: InventoryItem[]): number | null {
  const lines = (m.recipe ?? []).filter((r) => r.qty > 0);
  if (!lines.length) return null;
  let n = Infinity;
  for (const r of lines) {
    const i = stock.find((s) => s.id === r.item);
    if (!i) continue;
    n = Math.min(n, Math.floor((Math.max(0, i.stock) * UNITS[i.unit].per) / r.qty));
  }
  return n === Infinity ? null : n;
}
/** Stock each ingredient loses when these dishes are cooked, in stock units. */
export function stockUsage(lines: { id: string; qty: number }[], menu: MenuItem[], stock: Pick<InventoryItem, "id" | "unit">[]) {
  const used = new Map<string, number>();
  for (const l of lines) {
    for (const r of menu.find((m) => m.id === l.id)?.recipe ?? []) {
      const i = stock.find((s) => s.id === r.item);
      if (i && r.qty > 0) used.set(i.id, (used.get(i.id) ?? 0) + (r.qty * l.qty) / UNITS[i.unit].per);
    }
  }
  return used;
}

/* ---------- table QR cards ---------- */

export const QR_DESIGNS = {
  classic: { name: "Classic", detail: "White card, clean and simple" },
  bold: { name: "Bold", detail: "Full colour card, big table name" },
  minimal: { name: "Minimal", detail: "Thin frame, coloured QR" },
  elegant: { name: "Elegant", detail: "Dark card with a gold frame" },
} as const;
export type QrDesign = keyof typeof QR_DESIGNS;
/** How the restaurant's table QR cards look (needs the QR card designs add-on to change). */
export type QrStyle = { design: QrDesign; color: string; text: string };
export const DEFAULT_QR_TEXT = "SCAN TO VIEW MENU & ORDER";
export type Table = { id: string; name: string; seats: number; token: string };
/** A team member. `own`: the owner created this login, so the owner may edit its name and email. */
export type Staff = { id: string; name: string; email: string; role: string; own?: boolean; /** when they asked for a password reset; 0 if not */ resetAsked?: number };
export type Line = { id: string; name: string; qty: number; price: number };
export type Order = { id: string; table: string; session: string; items: Line[]; status: string; created: number; note: string };
export type Bill = {
  id: string; table: string; session: string; amount: number; status: string; created: number; claimed?: boolean; method?: string;
  /** Invoice number, e.g. INV-0012, and the frozen tax breakdown. Empty for bills issued before taxes existed. */
  invoice?: string; breakdown?: BillBreakdown;
  /** The guest's rating, 1–5, once given; 0 before. */
  rating?: number;
};
export type Rating = { stars: number; comment: string; table: string; created: number };
export type RatingSummary = { average: number; count: number; recent: Rating[] };

/** Stored in `shops.settings` as JSON. */
export type Settings = {
  name: string; ownerName: string; accent: string; upi: string; address: string; phone: string;
  /** Legacy single tax percentage; superseded by `taxes` once the owner saves tax settings. */
  tax: number; taxes?: TaxConfig;
  rewardVisits: number; rewardDiscount: number; menu: MenuItem[]; tables: Table[];
  /** Table QR card design; missing = classic in the restaurant's colour. */
  qrStyle?: QrStyle;
  /** The owner's switch for guest UPI & QR payments (with the add-on). Missing = on. */
  upiOn?: boolean;
  /** The owner's switch for visit rewards (with the module). Missing = on. Stamps are kept while it is off. */
  rewardsOn?: boolean;
};

/** Whether guests can collect and redeem visit stamps right now: the module is on the plan and the owner has it on. */
export const rewardsLive = (hasModule: boolean, s: Pick<Settings, "rewardsOn">) => hasModule && s.rewardsOn !== false;

/**
 * Whether guests are offered UPI right now: the restaurant has the add-on, the owner has it
 * switched on, and there is a UPI ID or an uploaded scanner to pay to.
 */
export const guestUpiLive = (hasAddon: boolean, s: Pick<Settings, "upi" | "upiOn">, hasScanner: boolean) =>
  hasAddon && s.upiOn !== false && !!(s.upi || hasScanner);

export type Stats = { todayRevenue: number; todayBills: number; monthRevenue: number; monthBills: number };

/* ---------- feature access (controlled by the Super Admin) ---------- */

export const FEATURE_KEYS = ["ordering", "billing", "loyalty", "staff", "branding", "inventory", "upi", "qrdesign"] as const;
export type FeatureKey = (typeof FEATURE_KEYS)[number];
export type Features = Record<FeatureKey, boolean>;
/**
 * Modules that can never be part of a plan. Empty: every module can be in a plan (Premium has them
 * all), and which ones are also sold on their own is set by their add-on price.
 */
export const ADDON_ONLY: readonly FeatureKey[] = [];
/** Add-ons paid for once and kept for good (the rest are billed every month). */
export const ONE_TIME_ADDONS: readonly FeatureKey[] = ["qrdesign"];
export const isOneTime = (k: string) => (ONE_TIME_ADDONS as readonly string[]).includes(k);
/** Modules that are off unless stored as on: added after restaurants already existed, or once sold only as add-ons. */
export const OFF_WHEN_MISSING: readonly FeatureKey[] = ["inventory", "upi", "qrdesign"];
/** The plan id of a restaurant on its free trial. */
export const TRIAL_PLAN = "trial";
/** Modules a plan can include. */
export const PLAN_FEATURE_KEYS = FEATURE_KEYS.filter((k) => !ADDON_ONLY.includes(k));

export const FEATURE_INFO: Record<FeatureKey, { name: string; description: string; requires?: FeatureKey }> = {
  ordering: { name: "QR table ordering", description: "Guests order from their phone and the kitchen sees orders live. When off, the QR menu is view-only." },
  billing: { name: "Billing & counter payments", description: "Bills with taxes. Guests are asked to pay at the counter; the owner or a manager marks them paid.", requires: "ordering" },
  loyalty: { name: "Visit rewards", description: "Guests collect a stamp on every paid visit and unlock a discount.", requires: "billing" },
  staff: { name: "Staff accounts", description: "The owner can create logins for kitchen, waiters, cashiers and managers." },
  branding: { name: "Custom branding", description: "The restaurant's own logo and theme colour on the guest menu and QR codes." },
  inventory: { name: "Inventory & recipes", description: "Keep ingredient stock, set what each dish uses, and stock goes down on its own as the kitchen cooks." },
  upi: { name: "UPI & QR payments", description: "Guests can also pay your UPI ID or scan your QR code from their bill; you or a manager confirm the payment. In Premium, or bought on its own as an add-on.", requires: "billing" },
  qrdesign: { name: "QR card designs", description: "Pick a design, colour and line of text for your table QR cards and download them ready to print. Included in Premium." },
};

/** Core modules every restaurant always has. */
export const CORE_FEATURES = [
  { name: "Digital menu", description: "Menu items, prices, categories and availability." },
  { name: "Tables & QR codes", description: "One scannable QR code per table." },
  { name: "Dashboard & settings", description: "Overview, restaurant profile and tax settings." },
] as const;

/** Everything a plan can include. Add-on-only modules stay off until bought. */
export const ALL_FEATURES: Features = { ordering: true, billing: true, loyalty: true, staff: true, branding: true, inventory: true, upi: false, qrdesign: false };

/**
 * Stored choices: a missing key means on (except modules added later). Add-on-only modules never
 * come from here, except on a free trial, which may include everything (`trial`).
 */
export function parseFeatures(raw?: string | null, trial = false): Features {
  let stored: Record<string, unknown> = {};
  try { stored = JSON.parse(raw || "{}") ?? {}; } catch { /* treat as all on */ }
  return Object.fromEntries(FEATURE_KEYS.map((k) => [k,
    ADDON_ONLY.includes(k) ? trial && stored[k] === true : OFF_WHEN_MISSING.includes(k) ? stored[k] === true : stored[k] !== false,
  ])) as Features;
}

/** Choices with dependencies applied: billing needs ordering; rewards and UPI payments need billing. */
export function effectiveFeatures(f: Features): Features {
  const billing = f.billing && f.ordering;
  return { ...f, billing, loyalty: f.loyalty && billing, upi: f.upi && billing };
}

/* ---------- themes ---------- */

export const THEMES = [
  { name: "Classic navy", color: "#18364a" },
  { name: "Spice orange", color: "#b4471f" },
  { name: "Forest green", color: "#2f6b4f" },
  { name: "Ocean teal", color: "#0f6674" },
  { name: "Ruby red", color: "#a3243b" },
  { name: "Royal plum", color: "#6b3a6e" },
  { name: "Mocha", color: "#6f4a33" },
  { name: "Charcoal", color: "#2b2f36" },
] as const;
export const DEFAULT_ACCENT = THEMES[0].color;
export const themeName = (color: string) => THEMES.find((t) => t.color.toLowerCase() === color.toLowerCase())?.name ?? "Custom colour";

/** Full restaurant workspace as sent to the dashboard. `logo` is an image URL. */
export type Shop = Settings & {
  id: string; logo: string;
  /** URL of the restaurant's uploaded UPI scanner, or "". */
  payQr?: string;
  /** The restaurant's own web address, e.g. https://urban-cafe.restroview.in (Hostinger version, owners only). */
  siteUrl?: string;
  staff: Staff[]; orders: Order[]; bills: Bill[]; loyalty: Record<string, number>; stats: Stats;
  /** Guest ratings of the last 30 days (owner and managers only). */
  ratings?: RatingSummary;
  /** Modules given on top of the plan by the Super Admin (owner only). */
  addons?: FeatureKey[];
  /** Access state, e.g. "Active" or "Pending". */
  status: string;
  /** Effective features (dependencies applied). */
  features: Features;
  /** Tables the plan allows (0 = no limit). Tables past it keep their QR code but take no orders. */
  maxTables?: number;
  /** Active subscription plan name (owners only). */
  plan?: string;
  /** When the free trial ends (owners only; 0 when not on a trial). */
  trialEnds?: number;
  /** Ingredients in stock (owner and managers, with Inventory & recipes). */
  inventory?: InventoryItem[];
};

export const STAFF_ROLES = ["Manager", "Kitchen", "Waiter", "Cashier"] as const;

/**
 * Team roles. Every role works live orders and sees tables and bills. On top of that, a role may
 * run these workspace actions. The owner can do everything; settings, staff, UPI, taxes, branding
 * and plans always stay with the owner.
 */
export const ROLE_ACTIONS: Record<string, readonly string[]> = {
  // "confirm" = verifying a guest's payment. Only the owner and managers may do it.
  Manager: ["menu", "toggleMenu", "deleteMenu", "addTable", "removeTable", "confirm", "clearOrder", "clearServed", "sales", "stockSave", "stockAdjust", "stockDelete", "recipe"],
  Kitchen: ["toggleMenu"],
  Waiter: [],
  Cashier: [],
};
export const ROLE_INFO: Record<string, string> = {
  Manager: "Runs the restaurant: menu, inventory, tables & QR codes, live orders, bills and sales.",
  Kitchen: "Live orders, and marks dishes available or sold out.",
  Waiter: "Live orders and tables.",
  Cashier: "Live orders and bills.",
};
export const canDo = (role: string, action: string) => role === "Owner" || !!ROLE_ACTIONS[role]?.includes(action);
/** Tables a restaurant can have in total; any number up to the room left can be added in one go. */
export const MAX_TABLES = 500;
/** Periods of the sales report. */
export const SALES_RANGES = { today: "Today", week: "Last 7 days", month: "This month", all: "All time" } as const;
export type SalesRange = keyof typeof SALES_RANGES;
export type SalesReport = {
  range: SalesRange; from: number;
  summary: { revenue: number; bills: number; average: number; orders: number; items: number; rating: number; ratings: number };
  methods: { method: string; amount: number; bills: number }[];
  top: { name: string; qty: number; amount: number }[];
  bills: { id: string; invoice: string; table: string; amount: number; method: string; paid: number; rating: number; items: string }[];
};
export const ORDER_STATUSES = ["New", "Preparing", "Ready", "Served"] as const;

/** A random 20-character id. Works in older phone browsers too, where crypto.randomUUID is missing. */
export const uid = () => {
  const c = globalThis.crypto;
  if (typeof c?.randomUUID === "function") return c.randomUUID().replace(/-/g, "").slice(0, 20);
  const bytes = new Uint8Array(10);
  if (typeof c?.getRandomValues === "function") c.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
};
export const subtotal = (o: Order) => o.items.reduce((s, i) => s + i.qty * i.price, 0);
export const itemsTotal = (orders: Order[]) => orders.reduce((s, o) => s + subtotal(o), 0);

export const makeSettings = (name: string, ownerName: string, address: string, phone: string, accent: string = DEFAULT_ACCENT): Settings => ({
  name, ownerName, address, phone, accent, upi: "", tax: 0, rewardVisits: 10, rewardDiscount: 20, menu: [], tables: [],
});

const IST = 19800000;
/** Start of the current day in India (IST), as epoch ms. */
export const startOfDayIST = (now = Date.now()) => Math.floor((now + IST) / 86400000) * 86400000 - IST;
/** Start of the current month in India (IST), as epoch ms. */
export const startOfMonthIST = (now = Date.now()) => {
  const d = new Date(now + IST);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - IST;
};

/** What a guest's phone says when their order moves on. "#" becomes the order number. */
export const GUEST_ALERTS: Record<string, [string, string]> = {
  Preparing: ["Order accepted", "The kitchen is preparing order #."],
  Ready: ["Your order is ready", "Order # is ready and on its way to your table."],
  Served: ["Food served · enjoy!", "No rush. When you are ready to leave, pay at the counter and tell them your table."],
};
/** Who is alerted about bills, and about food ready to take to the table. */
export const BILL_ALERT_ROLES = ["Owner", "Manager", "Cashier"] as const;
export const READY_ALERT_ROLES = ["Owner", "Manager", "Waiter"] as const;
