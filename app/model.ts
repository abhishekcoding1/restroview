// Shared types and pure helpers, safe to import on both server and client.

export type MenuItem = { id: string; name: string; category: string; price: number; description: string; available: boolean; emoji: string };
export type Table = { id: string; name: string; seats: number; token: string };
export type Staff = { id: string; name: string; email: string; role: string };
export type Line = { id: string; name: string; qty: number; price: number };
export type Order = { id: string; table: string; session: string; items: Line[]; status: string; created: number; note: string };
export type Bill = { id: string; table: string; session: string; amount: number; status: string; created: number; claimed?: boolean; method?: string };

/** Stored in `shops.settings` as JSON. */
export type Settings = {
  name: string; ownerName: string; accent: string; upi: string; address: string; phone: string;
  tax: number; rewardVisits: number; rewardDiscount: number; menu: MenuItem[]; tables: Table[];
};

export type Stats = { todayRevenue: number; todayBills: number; monthRevenue: number; monthBills: number };

/** Full restaurant workspace as sent to the dashboard. `logo` is an image URL. */
export type Shop = Settings & {
  id: string; logo: string; staff: Staff[]; orders: Order[]; bills: Bill[]; loyalty: Record<string, number>; stats: Stats;
};

export const STAFF_ROLES = ["Manager", "Kitchen", "Waiter", "Cashier"] as const;
export const ORDER_STATUSES = ["New", "Preparing", "Ready", "Served"] as const;

export const uid = () => crypto.randomUUID().replace(/-/g, "").slice(0, 20);
export const subtotal = (o: Order) => o.items.reduce((s, i) => s + i.qty * i.price, 0);
export const amount = (tax: number, orders: Order[]) =>
  Math.round(orders.reduce((s, o) => s + subtotal(o), 0) * (1 + tax / 100) * 100) / 100;

export const makeSettings = (name: string, ownerName: string, address: string, phone: string): Settings => ({
  name, ownerName, address, phone, accent: "#18364a", upi: "", tax: 0, rewardVisits: 10, rewardDiscount: 20, menu: [], tables: [],
});

const IST = 19800000;
/** Start of the current day in India (IST), as epoch ms. */
export const startOfDayIST = (now = Date.now()) => Math.floor((now + IST) / 86400000) * 86400000 - IST;
/** Start of the current month in India (IST), as epoch ms. */
export const startOfMonthIST = (now = Date.now()) => {
  const d = new Date(now + IST);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - IST;
};
