import { clean, db, getUser, json, sameOrigin, type User } from "@/lib/auth";
import { loadPricing, parseSettings, platformQrUrl, stateOf, type ShopRow } from "@/lib/business-access";
import { uid } from "@/lib/model";
import { activateRequest } from "@/lib/plans";
import { priceFor, type PlanRequest, type Pricing } from "@/lib/pricing";
import { createOrder, razorpayKeys, validPaymentSignature } from "@/lib/razorpay";

export const dynamic = "force-dynamic";

/** Restaurants the signed-in user owns, with their plan and latest requests. */
async function ownerState(userId: string) {
  const [shops, requests] = await db().batch([
    db().prepare("SELECT id, settings, plan, access_status, expiry_at FROM shops WHERE owner_id = ? AND access_status <> 'removed' ORDER BY created_at"),
    db().prepare(
      `SELECT r.* FROM plan_requests r JOIN shops s ON s.id = r.shop
       WHERE s.owner_id = ? AND r.status <> 'checkout' ORDER BY r.created_at DESC LIMIT 20`,
    ),
  ].map((s) => s.bind(userId)));
  return {
    shops: (shops.results as (Pick<ShopRow, "id" | "settings" | "access_status" | "expiry_at"> & { plan: string })[])
      .map((r) => ({ id: r.id, name: parseSettings(r.settings).name, plan: r.plan, status: stateOf(r), expiryAt: r.expiry_at })),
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
      payment: pricing.published && owner
        ? { upi: pricing.payment.upi, name: pricing.payment.name, note: pricing.payment.note, qr: await platformQrUrl(), online: !!onlineKeys(pricing) }
        : null,
      owner,
    });
  } catch {
    return json({ error: "Could not load plans." }, 500);
  }
}

/** Starts a Razorpay checkout. The plan activates once the payment is verified (confirm or webhook). */
async function checkout(pricing: Pricing, user: User, shopId: string, request: Omit<PlanRequest, "id" | "status" | "created_at">) {
  const keys = onlineKeys(pricing);
  if (!keys) return json({ error: "Online payment is not available. Please pay by UPI." }, 409);
  if (request.amount < 100) return json({ error: "This plan cannot be paid online." }, 400);
  const id = uid();
  const order = await createOrder(keys, request.amount, id, { request: id, shop: shopId, plan: request.plan_name });
  await db().prepare(
    `INSERT INTO plan_requests (id, shop, plan_id, plan_name, cycle, amount, features, status, method, gateway_order, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'checkout', 'razorpay', ?, ?)`,
  ).bind(id, shopId, request.plan_id, request.plan_name, request.cycle, request.amount, request.features, order.id, Date.now()).run();
  return json({
    checkout: {
      key: keys.keyId, order: order.id, amount: order.amount, currency: order.currency, name: pricing.payment.name,
      description: `${request.plan_name} plan · ${request.cycle}`, prefill: { name: user.name, email: user.email, contact: user.phone },
    },
  });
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

/** Owner buys a plan: manual UPI request (the Super Admin verifies) or Razorpay checkout (automatic). */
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
    const plan = pricing.plans.find((x) => x.active && x.id === clean(p.plan, 24));
    if (!plan) return json({ error: "This plan is no longer available." }, 404);
    const cycle = p.cycle === "yearly" ? "yearly" : "monthly";
    if (cycle === "yearly" && !plan.yearly) return json({ error: "Yearly billing is not offered for this plan." }, 400);
    const request = {
      shop: shopId, plan_id: plan.id, plan_name: plan.name, cycle, amount: Math.round(priceFor(plan, cycle) * 100),
      features: JSON.stringify(plan.features), reference: clean(p.reference, 80), note: "", resolved_at: 0,
    } as const;

    if (p.action === "checkout") return await checkout(pricing, user, shopId, { ...request, method: "razorpay" });

    const now = Date.now();
    // One open request per restaurant: a new choice replaces the previous one.
    await db().batch([
      db().prepare("UPDATE plan_requests SET status = 'cancelled', resolved_at = ? WHERE shop = ? AND status = 'pending'").bind(now, shopId),
      db().prepare(
        `INSERT INTO plan_requests (id, shop, plan_id, plan_name, cycle, amount, features, reference, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(uid(), shopId, request.plan_id, request.plan_name, cycle, request.amount, request.features, request.reference, now),
    ]);
    return json(await ownerState(user.id), 201);
  } catch {
    return json({ error: "Could not complete this. Please try again." }, 500);
  }
}
