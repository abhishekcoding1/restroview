import { clean, db, getUser, json, sameOrigin } from "../../auth";
import { loadPricing, parseSettings, stateOf, type ShopRow } from "../../business-access";
import { uid } from "../../model";
import { priceFor, type PlanRequest } from "../../pricing";

export const dynamic = "force-dynamic";

/** Restaurants the signed-in user owns, with their plan and latest requests. */
async function ownerState(userId: string) {
  const [shops, requests] = await db().batch([
    db().prepare("SELECT id, settings, plan, access_status, expiry_at FROM shops WHERE owner_id = ? AND access_status <> 'removed' ORDER BY created_at"),
    db().prepare(
      `SELECT r.* FROM plan_requests r JOIN shops s ON s.id = r.shop
       WHERE s.owner_id = ? ORDER BY r.created_at DESC LIMIT 20`,
    ),
  ].map((s) => s.bind(userId)));
  return {
    shops: (shops.results as (Pick<ShopRow, "id" | "settings" | "access_status" | "expiry_at"> & { plan: string })[])
      .map((r) => ({ id: r.id, name: parseSettings(r.settings).name, plan: r.plan, status: stateOf(r), expiryAt: r.expiry_at })),
    requests: requests.results as PlanRequest[],
  };
}

export async function GET() {
  try {
    const pricing = await loadPricing();
    const user = await getUser();
    const owner = user && !user.isAdmin ? await ownerState(user.id) : null;
    return json({
      published: pricing.published,
      plans: pricing.published ? pricing.plans.filter((p) => p.active) : [],
      addons: pricing.published ? pricing.addons : {},
      payment: pricing.published && owner ? pricing.payment : null,
      owner,
    });
  } catch {
    return json({ error: "Could not load plans." }, 500);
  }
}

/** Owner asks for a plan after paying RestroView; the Super Admin verifies and activates it. */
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

    const pricing = await loadPricing();
    if (!pricing.published) return json({ error: "Plans are not available yet." }, 409);
    const plan = pricing.plans.find((x) => x.active && x.id === clean(p.plan, 24));
    if (!plan) return json({ error: "This plan is no longer available." }, 404);
    const cycle = p.cycle === "yearly" ? "yearly" : "monthly";
    const price = priceFor(plan, cycle);
    if (cycle === "yearly" && !plan.yearly) return json({ error: "Yearly billing is not offered for this plan." }, 400);
    const now = Date.now();
    // One open request per restaurant: a new choice replaces the previous one.
    await db().batch([
      db().prepare("UPDATE plan_requests SET status = 'cancelled', resolved_at = ? WHERE shop = ? AND status = 'pending'").bind(now, shopId),
      db().prepare(
        `INSERT INTO plan_requests (id, shop, plan_id, plan_name, cycle, amount, features, reference, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(uid(), shopId, plan.id, plan.name, cycle, Math.round(price * 100), JSON.stringify(plan.features), clean(p.reference, 80), now),
    ]);
    return json(await ownerState(user.id), 201);
  } catch {
    return json({ error: "Could not send your request. Please try again." }, 500);
  }
}
