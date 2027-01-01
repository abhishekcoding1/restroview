import { clean, db, getUser, json, sameOrigin, type User } from "@/lib/account/auth";
import { featuresOf, loadPricing, onTrial, parseAddons, parseSettings, platformQrUrl, stateOf, type ShopRow } from "@/lib/account/business-access";
import { FEATURE_INFO, FEATURE_KEYS, isOneTime, uid, type FeatureKey } from "@/lib/core/model";
import { activateRequest } from "@/lib/billing/plans";
import { priceFor, type PlanRequest, type Pricing, type RequestKind } from "@/lib/billing/pricing";
import { createOrder, razorpayKeys, validPaymentSignature } from "@/lib/billing/razorpay";

export const dynamic = "force-dynamic";

/** Restaurants the signed-in user owns, with their plan and latest requests. */
async function ownerState(userId: string) {
  const [shops, requests] = await db().batch([
    db().prepare("SELECT id, settings, plan, access_status, expiry_at, features, addons FROM shops WHERE owner_id = ? AND access_status <> 'removed' ORDER BY created_at"),
    db().prepare(
      `SELECT r.* FROM plan_requests r JOIN shops s ON s.id = r.shop
       WHERE s.owner_id = ? AND r.status <> 'checkout' ORDER BY r.created_at DESC LIMIT 20`,
    ),
  ].map((s) => s.bind(userId)));
  return {
    shops: (shops.results as (Pick<ShopRow, "id" | "settings" | "access_status" | "expiry_at" | "features" | "addons"> & { plan: string })[])
      .map((r) => {
        const f = featuresOf(r);
        return {
          id: r.id, name: parseSettings(r.settings).name, plan: r.plan, status: stateOf(r), expiryAt: r.expiry_at, trial: onTrial(r),
          /** Modules this restaurant has now (plan + add-ons), and the add-ons bought separately. */
          features: FEATURE_KEYS.filter((k) => f[k]), addons: parseAddons(r.addons),
        };
      }),
    requests: requests.results as PlanRequest[],
  };
}

/** Online checkout is offered when the Super Admin switched it on and the Razorpay keys are set. */
const onlineKeys = (pricing: Pricing) => (pricing.payment.online ? razorpayKeys() : null);

export async function GET() {
  try {
    const pricing = await loadPricing();
    const user = await getUser();
    const owner = user && !user.isAdmin ? await ownerState(user.id) : null;
    return json({
      published: pricing.published,
      plans: pricing.published ? pricing.plans.filter((p) => p.active) : [],
      addons: pricing.published ? pricing.addons : {},
      services: pricing.published ? pricing.services.filter((s) => s.active) : [],
      payment: pricing.published && owner
        ? { upi: pricing.payment.upi, name: pricing.payment.name, note: pricing.payment.note, qr: await platformQrUrl(), online: !!onlineKeys(pricing) }
        : null,
      owner,
    });
  } catch {
    return json({ error: "Could not load plans." }, 500);
  }
}

type NewRequest = Omit<PlanRequest, "id" | "status" | "created_at" | "method"> & { kind: RequestKind };
const label = (r: NewRequest) => (r.kind === "addon" ? `${r.plan_name} add-on · ${isOneTime(r.plan_id) ? "one-time" : "monthly"}` : r.kind === "service" ? `${r.plan_name} · one-time` : `${r.plan_name} plan · ${r.cycle}`);

/** Starts a Razorpay checkout. The plan or add-on activates (a service is booked) once the payment is verified (confirm or webhook). */
async function checkout(pricing: Pricing, user: User, shopId: string, request: NewRequest) {
  const keys = onlineKeys(pricing);
  if (!keys) return json({ error: "Online payment is not available. Please pay by UPI." }, 409);
  if (request.amount < 100) return json({ error: "This cannot be paid online." }, 400);
  const id = uid();
  const order = await createOrder(keys, request.amount, id, { request: id, shop: shopId, plan: request.plan_name });
  await db().prepare(
    `INSERT INTO plan_requests (id, shop, kind, plan_id, plan_name, cycle, amount, features, status, method, gateway_order, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'checkout', 'razorpay', ?, ?)`,
  ).bind(id, shopId, request.kind, request.plan_id, request.plan_name, request.cycle, request.amount, request.features, order.id, Date.now()).run();
  return json({
    checkout: {
      key: keys.keyId, order: order.id, amount: order.amount, currency: order.currency, name: pricing.payment.name,
      description: label(request), prefill: { name: user.name, email: user.email, contact: user.phone },
    },
  });
}

/** What the owner chose: a plan, an add-on module or a service, priced from today's pricing. */
async function chosen(pricing: Pricing, p: Record<string, unknown>, shopId: string): Promise<NewRequest | string> {
  const base = { shop: shopId, reference: clean(p.reference, 80), note: "", resolved_at: 0 };
  if (p.kind === "addon") {
    const key = clean(p.plan, 24) as FeatureKey;
    const price = FEATURE_KEYS.includes(key) ? pricing.addons[key] ?? 0 : 0;
    if (!price) return "This add-on is not sold separately.";
    const shop = await db().prepare("SELECT features, addons, plan FROM shops WHERE id = ?").bind(shopId).first<Pick<ShopRow, "features" | "addons" | "plan">>();
    // On the free trial everything may be on already: buying an add-on keeps it after the trial.
    const owned = shop && (onTrial(shop) ? parseAddons(shop.addons).includes(key) : featuresOf(shop)[key]);
    if (owned) return `${FEATURE_INFO[key].name} is already switched on for this restaurant.`;
    const req = FEATURE_INFO[key].requires;
    if (shop && req && !featuresOf(shop)[req]) return `${FEATURE_INFO[key].name} needs ${FEATURE_INFO[req].name}. Choose a plan that includes it first.`;
    return { ...base, kind: "addon", plan_id: key, plan_name: FEATURE_INFO[key].name, cycle: "monthly", amount: Math.round(price * 100), features: JSON.stringify([key]) };
  }
  if (p.kind === "service") {
    const s = pricing.services.find((x) => x.active && x.id === clean(p.plan, 24));
    if (!s) return "This service is no longer offered.";
    return { ...base, kind: "service", plan_id: s.id, plan_name: s.name, cycle: "monthly", amount: Math.round(s.price * 100), features: "[]" };
  }
  const plan = pricing.plans.find((x) => x.active && x.id === clean(p.plan, 24));
  if (!plan) return "This plan is no longer available.";
  const cycle = p.cycle === "yearly" ? "yearly" : "monthly";
  if (cycle === "yearly" && !plan.yearly) return "Yearly billing is not offered for this plan.";
  if (!priceFor(plan, cycle)) {
    // A free plan switches on at once. During the free trial it would only take features away.
    const shop = await db().prepare("SELECT plan, access_status, expiry_at FROM shops WHERE id = ?").bind(shopId).first<Pick<ShopRow, "plan" | "access_status" | "expiry_at">>();
    if (shop && ["suspended", "rejected"].includes(shop.access_status)) return "This restaurant is not available right now. Please contact RestroView.";
    if (shop && onTrial(shop) && stateOf(shop) === "Active") return `Your free trial is still running with every feature on. You can move to ${plan.name} when it ends.`;
    if (shop?.plan === plan.id && stateOf(shop) === "Active") return `This restaurant is already on ${plan.name}.`;
  }
  return { ...base, kind: "plan", plan_id: plan.id, plan_name: plan.name, cycle, amount: Math.round(priceFor(plan, cycle) * 100), features: JSON.stringify(plan.features) };
}

/** Verifies the payment Razorpay Checkout reports back, then activates the plan. */
async function confirm(p: Record<string, unknown>, shopId: string) {
  const keys = razorpayKeys();
  if (!keys) return json({ error: "Online payment is not available." }, 409);
  const orderId = clean(p.order, 60), paymentId = clean(p.payment, 60), signature = clean(p.signature, 200);
  if (!(await validPaymentSignature(keys, orderId, paymentId, signature))) return json({ error: "We could not verify this payment. If money was deducted, contact RestroView with the payment ID." }, 400);
  const request = await db().prepare("SELECT * FROM plan_requests WHERE gateway_order = ? AND shop = ?").bind(orderId, shopId).first<PlanRequest>();
  if (!request) return json({ error: "Payment not found." }, 404);
  // A webhook may already have activated it; either way the plan is on.
  if (request.status === "checkout") {
    await activateRequest(request, { actor: "razorpay", paid: request.amount / 100, reference: paymentId, note: "Paid online via Razorpay", gatewayPayment: paymentId, now: Date.now() });
  }
  return null;
}

/** Owner buys a plan, an add-on or a service: manual UPI request (the Super Admin verifies) or Razorpay checkout (automatic). */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "Invalid request origin." }, 403);
  const user = await getUser();
  if (!user) return json({ error: "Please sign in." }, 401);
  if (user.isAdmin) return json({ error: "Administrators assign plans from the Super Admin panel." }, 403);
  try {
    const p = (await req.json()) as Record<string, unknown>;
    const shopId = clean(p.shop, 40);
    const shop = await db().prepare("SELECT id FROM shops WHERE id = ? AND owner_id = ? AND access_status <> 'removed'").bind(shopId, user.id).first();
    if (!shop) return json({ error: "Choose one of your restaurants." }, 404);

    if (p.action === "cancel") {
      await db().prepare("UPDATE plan_requests SET status = 'cancelled', resolved_at = ? WHERE id = ? AND shop = ? AND status = 'pending'")
        .bind(Date.now(), clean(p.id, 40), shopId).run();
      return json(await ownerState(user.id));
    }

    if (p.action === "confirm") return (await confirm(p, shopId)) ?? json({ ...(await ownerState(user.id)), activated: true });

    const pricing = await loadPricing();
    if (!pricing.published) return json({ error: "Plans are not available yet." }, 409);
    const request = await chosen(pricing, p, shopId);
    if (typeof request === "string") return json({ error: request }, 400);

    if (p.action === "checkout") return await checkout(pricing, user, shopId, request);

    const now = Date.now();
    if (request.kind === "plan" && request.amount === 0) {
      // Free plan: no payment to verify, so it is activated straight away.
      const id = uid();
      await db().prepare(
        `INSERT INTO plan_requests (id, shop, kind, plan_id, plan_name, cycle, amount, features, reference, created_at)
         VALUES (?, ?, 'plan', ?, ?, 'monthly', 0, ?, '', ?)`,
      ).bind(id, shopId, request.plan_id, request.plan_name, request.features, now).run();
      const row = await db().prepare("SELECT * FROM plan_requests WHERE id = ?").bind(id).first<PlanRequest>();
      if (row) await activateRequest(row, { actor: user.id, paid: 0, reference: "", note: "Free plan chosen by the owner", now });
      return json({ ...(await ownerState(user.id)), activated: true }, 201);
    }
    // One open plan request per restaurant (a new choice replaces it); add-ons and services are one per item.
    const replaces = request.kind === "plan"
      ? db().prepare("UPDATE plan_requests SET status = 'cancelled', resolved_at = ? WHERE shop = ? AND kind = 'plan' AND status = 'pending'").bind(now, shopId)
      : db().prepare("UPDATE plan_requests SET status = 'cancelled', resolved_at = ? WHERE shop = ? AND kind = ? AND plan_id = ? AND status = 'pending'").bind(now, shopId, request.kind, request.plan_id);
    await db().batch([
      replaces,
      db().prepare(
        `INSERT INTO plan_requests (id, shop, kind, plan_id, plan_name, cycle, amount, features, reference, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(uid(), shopId, request.kind, request.plan_id, request.plan_name, request.cycle, request.amount, request.features, request.reference, now),
    ]);
    return json(await ownerState(user.id), 201);
  } catch {
    return json({ error: "Could not complete this. Please try again." }, 500);
  }
}
