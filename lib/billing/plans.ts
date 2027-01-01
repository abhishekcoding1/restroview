// Plan activation, shared by the Super Admin panel (manual UPI payments) and Razorpay checkout.
import { db } from "../account/auth";
import { dayEndIndia, loadPricing, ownFeatures, parseAddons, type ShopRow } from "../account/business-access";
import { FEATURE_INFO, FEATURE_KEYS, uid, type FeatureKey, type Features } from "../core/model";
import { FREE_FOREVER, planFeatures, type PlanRequest } from "./pricing";

const DAY = 86400000;
const istDate = (t: number) => new Date(t + 19800000).toISOString().slice(0, 10);

/** "Turned on: Visit rewards · Turned off: Staff accounts" */
export function describeChange(before: Features, after: Features) {
  const on = FEATURE_KEYS.filter((k) => !before[k] && after[k]).map((k) => FEATURE_INFO[k].name);
  const off = FEATURE_KEYS.filter((k) => before[k] && !after[k]).map((k) => FEATURE_INFO[k].name);
  return [on.length ? "Turned on: " + on.join(", ") : "", off.length ? "Turned off: " + off.join(", ") : ""].filter(Boolean).join(" · ");
}

export type Activation = {
  /** Who activated it: an admin user id, or "razorpay". */
  actor: string;
  /** Rupees received; 0 records no payment. */
  paid: number;
  reference: string;
  note: string;
  gatewayPayment?: string;
  now: number;
};

/**
 * Activates a plan request: switches on exactly the plan's features, approves the restaurant,
 * extends access by the billing cycle, records the payment and closes the restaurant's other
 * open requests. Runs as one transaction and only once; returns false when the request was
 * already resolved (for example a Razorpay webhook arriving after the browser confirmed).
 */
export async function activateRequest(request: PlanRequest, a: Activation) {
  const row = await db().prepare("SELECT * FROM shops WHERE id = ?").bind(request.shop).first<ShopRow>();
  if (!row) return false;
  if (request.kind === "addon" || request.kind === "service") return activateExtra(request, row, a);
  const yearly = request.cycle === "yearly";
  // A free plan never runs out. A paid plan starts after the current paid period (or trial), but
  // straight away when moving up from a free plan.
  const free = request.amount === 0;
  const from = Math.max(a.now, row.access_status === "active" && row.expiry_at < FREE_FOREVER ? row.expiry_at : 0);
  const expiry = free ? FREE_FOREVER : dayEndIndia(istDate(from + (yearly ? 365 : 30) * DAY));
  const fee = Math.round(yearly ? request.amount / 12 : request.amount);
  // Use the plan as it is defined today; fall back to what it included when requested.
  const current = (await loadPricing()).plans.find((x) => x.id === request.plan_id);
  const after = planFeatures(current?.features ?? (JSON.parse(request.features) as string[]));
  const change = describeChange(ownFeatures(row), after);
  const open = "EXISTS (SELECT 1 FROM plan_requests WHERE id = ? AND status IN ('pending', 'checkout'))";
  const statements = [
    db().prepare(`UPDATE shops SET access_status = 'active', expiry_at = ?, monthly_fee = ?, features = ?, plan = ?, review_note = ?, version = version + 1 WHERE id = ? AND ${open}`)
      .bind(expiry, fee, JSON.stringify(after), request.plan_id, a.note, request.shop, request.id),
    db().prepare(`INSERT INTO access_events (id, shop, action, recorded_at, note, actor) SELECT ?, ?, 'plan activated', ?, ?, ? WHERE ${open}`)
      .bind(uid(), request.shop, a.now, [`${request.plan_name} · ${yearly ? "yearly" : "monthly"}`, change].filter(Boolean).join(" · "), a.actor, request.id),
    db().prepare(`UPDATE plan_requests SET status = 'cancelled', resolved_at = ? WHERE shop = ? AND kind = 'plan' AND status = 'pending' AND id <> ? AND ${open}`)
      .bind(a.now, request.shop, request.id, request.id),
  ];
  if (a.paid > 0) statements.push(
    db().prepare(`INSERT INTO subscription_payments (id, shop, amount, recorded_at, expires_at, reference, recorded_by) SELECT ?, ?, ?, ?, ?, ?, ? WHERE ${open}`)
      .bind(uid(), request.shop, Math.round(a.paid * 100), a.now, expiry, a.reference || `${request.plan_name} plan`, a.actor, request.id));
  // Last: closing the request is what makes the statements above run only once.
  statements.push(
    db().prepare("UPDATE plan_requests SET status = 'activated', note = ?, resolved_at = ?, gateway_payment = ? WHERE id = ? AND status IN ('pending', 'checkout')")
      .bind(a.note, a.now, a.gatewayPayment ?? "", request.id));
  const results = await db().batch(statements);
  return (results.at(-1)?.meta.changes ?? 0) > 0;
}

/**
 * Activates an add-on (switches that one module on, on top of the plan) or confirms a service
 * order (e.g. website development, delivered by the RestroView team). Records the payment.
 */
async function activateExtra(request: PlanRequest, row: ShopRow, a: Activation) {
  const open = "EXISTS (SELECT 1 FROM plan_requests WHERE id = ? AND status IN ('pending', 'checkout'))";
  const addon = request.kind === "addon";
  const key = request.plan_id as FeatureKey;
  if (addon && !FEATURE_KEYS.includes(key)) return false;
  const statements = [
    db().prepare(`INSERT INTO access_events (id, shop, action, recorded_at, note, actor) SELECT ?, ?, ?, ?, ?, ? WHERE ${open}`)
      .bind(uid(), request.shop, addon ? "add-on" : "service", a.now, addon ? `${FEATURE_INFO[key].name} add-on bought` : `${request.plan_name} ordered`, a.actor, request.id),
  ];
  if (addon) {
    const next = [...new Set([...parseAddons(row.addons), key])];
    statements.unshift(db().prepare(`UPDATE shops SET addons = ?, version = version + 1 WHERE id = ? AND ${open}`).bind(JSON.stringify(next), request.shop, request.id));
  }
  if (a.paid > 0) statements.push(
    db().prepare(`INSERT INTO subscription_payments (id, shop, amount, recorded_at, expires_at, reference, recorded_by) SELECT ?, ?, ?, ?, ?, ?, ? WHERE ${open}`)
      .bind(uid(), request.shop, Math.round(a.paid * 100), a.now, row.expiry_at, a.reference || (addon ? `${request.plan_name} add-on` : request.plan_name), a.actor, request.id));
  statements.push(
    db().prepare("UPDATE plan_requests SET status = 'activated', note = ?, resolved_at = ?, gateway_payment = ? WHERE id = ? AND status IN ('pending', 'checkout')")
      .bind(a.note, a.now, a.gatewayPayment ?? "", request.id));
  const results = await db().batch(statements);
  return (results.at(-1)?.meta.changes ?? 0) > 0;
}
