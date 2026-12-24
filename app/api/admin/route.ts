import { clean, db, destroyAllSessions, getUser, hashPassword, json, sameOrigin, temporaryPassword } from "../../auth";
import { dayEndIndia, defaultFeatures, loadPricing, sanitizeFeatures, SHOP_COLUMNS, summarize, type ShopRow } from "../../business-access";
import { planFeatures, priceFor, sanitizePricing, type PlanRequest } from "../../pricing";
import { FEATURE_INFO, FEATURE_KEYS, parseFeatures, uid, type Features } from "../../model";

export const dynamic = "force-dynamic";

async function snapshot() {
  const [shops, payments, events, requests] = await db().batch([
    db().prepare(`SELECT ${SHOP_COLUMNS}, u.email, u.phone FROM shops s JOIN users u ON u.id = s.owner_id ORDER BY s.created_at DESC`),
    db().prepare("SELECT id, shop, amount, recorded_at, expires_at, reference FROM subscription_payments ORDER BY recorded_at DESC LIMIT 500"),
    db().prepare("SELECT id, shop, action, recorded_at, note FROM access_events ORDER BY recorded_at DESC LIMIT 200"),
    db().prepare("SELECT * FROM plan_requests ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, created_at DESC LIMIT 200"),
  ]);
  return {
    businesses: (shops.results as (ShopRow & { email: string; phone: string })[]).map((r) => summarize(r, "Owner", r)),
    payments: payments.results,
    events: events.results,
    defaultFeatures: parseFeatures(await defaultFeatures()),
    pricing: await loadPricing(),
    requests: requests.results as PlanRequest[],
  };
}

/** "Turned on: Visit rewards · Turned off: Staff accounts" */
function describeChange(before: Features, after: Features) {
  const on = FEATURE_KEYS.filter((k) => !before[k] && after[k]).map((k) => FEATURE_INFO[k].name);
  const off = FEATURE_KEYS.filter((k) => before[k] && !after[k]).map((k) => FEATURE_INFO[k].name);
  return [on.length ? "Turned on: " + on.join(", ") : "", off.length ? "Turned off: " + off.join(", ") : ""].filter(Boolean).join(" · ");
}

const DAY = 86400000;
const istDate = (t: number) => new Date(t + 19800000).toISOString().slice(0, 10);

/**
 * Activates a plan for a restaurant, from an owner's request or assigned directly:
 * switches on exactly the plan's features, approves the restaurant, extends access by the
 * billing cycle and records the payment.
 */
async function activatePlan(p: Record<string, unknown>, adminId: string, now: number, note: string) {
  let request = p.request ? await db().prepare("SELECT * FROM plan_requests WHERE id = ?").bind(clean(p.request, 40)).first<PlanRequest>() : null;
  if (p.request && (!request || request.status !== "pending")) return json({ error: "This request is no longer pending." }, 409);
  const shopId = request?.shop ?? clean(p.id, 40);
  const row = await db().prepare("SELECT * FROM shops WHERE id = ?").bind(shopId).first<ShopRow>();
  if (!row) return json({ error: "Business not found." }, 404);
  if (!request) {
    const plan = (await loadPricing()).plans.find((x) => x.id === clean(p.plan, 24));
    if (!plan) return json({ error: "Choose a plan." }, 400);
    const cycle = p.cycle === "yearly" ? "yearly" : "monthly";
    if (cycle === "yearly" && !plan.yearly) return json({ error: "Yearly billing is not set for this plan." }, 400);
    request = {
      id: uid(), shop: shopId, plan_id: plan.id, plan_name: plan.name, cycle, amount: Math.round(priceFor(plan, cycle) * 100),
      features: JSON.stringify(plan.features), status: "pending", reference: "", note: "", created_at: now, resolved_at: 0,
    };
    await db().prepare("INSERT INTO plan_requests (id, shop, plan_id, plan_name, cycle, amount, features, reference, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, '', ?)")
      .bind(request.id, shopId, request.plan_id, request.plan_name, request.cycle, request.amount, request.features, now).run();
  }
  const paid = p.paidAmount === undefined || p.paidAmount === "" ? request.amount / 100 : Number(p.paidAmount);
  if (!Number.isFinite(paid) || paid < 0 || paid > 1000000) return json({ error: "Enter a valid amount received." }, 400);
  const yearly = request.cycle === "yearly";
  const from = Math.max(now, row.access_status === "active" ? row.expiry_at : 0);
  const expiry = dayEndIndia(istDate(from + (yearly ? 365 : 30) * DAY));
  const fee = Math.round(yearly ? request.amount / 12 : request.amount);
  const current = (await loadPricing()).plans.find((x) => x.id === request!.plan_id);
  const before = parseFeatures(row.features), after = planFeatures(current?.features ?? (JSON.parse(request.features) as string[]));
  const change = describeChange(before, after);
  const reference = clean(p.reference, 150) || request.reference;
  const statements = [
    db().prepare("UPDATE shops SET access_status = 'active', expiry_at = ?, monthly_fee = ?, features = ?, plan = ?, review_note = ?, version = version + 1 WHERE id = ?")
      .bind(expiry, fee, JSON.stringify(after), request.plan_id, note, shopId),
    db().prepare("UPDATE plan_requests SET status = 'activated', note = ?, resolved_at = ? WHERE id = ?").bind(note, now, request.id),
    db().prepare("INSERT INTO access_events (id, shop, action, recorded_at, note, actor) VALUES (?, ?, 'plan activated', ?, ?, ?)")
      .bind(uid(), shopId, now, [`${request.plan_name} · ${yearly ? "yearly" : "monthly"}`, change].filter(Boolean).join(" · "), adminId),
  ];
  if (paid > 0) statements.push(db().prepare("INSERT INTO subscription_payments (id, shop, amount, recorded_at, expires_at, reference, recorded_by) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(uid(), shopId, Math.round(paid * 100), now, expiry, reference || `${request.plan_name} plan`, adminId));
  await db().batch(statements);
  return json(await snapshot());
}

async function requireAdmin() {
  const user = await getUser();
  return user?.isAdmin ? user : null;
}

export async function GET() {
  if (!(await requireAdmin())) return json({ error: "Super Admin access required." }, 403);
  try {
    return json(await snapshot());
  } catch {
    return json({ error: "Could not load platform records." }, 500);
  }
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "Invalid request origin." }, 403);
  const admin = await requireAdmin();
  if (!admin) return json({ error: "Super Admin access required." }, 403);
  try {
    const p = (await req.json()) as Record<string, unknown>;
    const id = clean(p.id, 40), action = clean(p.action, 25), note = clean(p.note, 300), now = Date.now();

    if (action === "defaultFeatures") {
      await db().prepare("INSERT INTO platform_settings (key, value) VALUES ('default_features', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value")
        .bind(JSON.stringify(sanitizeFeatures(p.features))).run();
      return json(await snapshot());
    }

    if (action === "pricing") {
      const pricing = sanitizePricing(p.pricing);
      if (typeof pricing === "string") return json({ error: pricing }, 400);
      const features = (keys: string[]) => JSON.stringify(planFeatures(keys));
      await db().batch([
        db().prepare("INSERT INTO platform_settings (key, value) VALUES ('pricing', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").bind(JSON.stringify(pricing)),
        // Restaurants always follow their plan: a changed plan updates everyone on it.
        ...pricing.plans.map((plan) =>
          db().prepare("UPDATE shops SET features = ?1, version = version + 1 WHERE plan = ?2 AND features <> ?1").bind(features(plan.features), plan.id)),
      ]);
      return json(await snapshot());
    }

    if (action === "declinePlan") {
      const done = await db().prepare("UPDATE plan_requests SET status = 'declined', note = ?, resolved_at = ? WHERE id = ? AND status = 'pending'")
        .bind(note, now, clean(p.request, 40)).run();
      if (!done.meta.changes) return json({ error: "This request is no longer pending." }, 409);
      return json(await snapshot());
    }

    if (action === "activatePlan") return activatePlan(p, admin.id, now, note);

    if (action === "setPlan") {
      const shop = await db().prepare("SELECT * FROM shops WHERE id = ?").bind(id).first<ShopRow>();
      if (!shop) return json({ error: "Business not found." }, 404);
      const pricing = await loadPricing();
      const planId = clean(p.plan, 24);
      const plan = pricing.plans.find((x) => x.id === planId);
      if (planId && !plan) return json({ error: "Choose a plan." }, 400);
      const after = plan ? planFeatures(plan.features) : parseFeatures(await defaultFeatures());
      const change = describeChange(parseFeatures(shop.features), after);
      await db().batch([
        db().prepare("UPDATE shops SET plan = ?, features = ?, version = version + 1 WHERE id = ?").bind(plan?.id ?? "", JSON.stringify(after), id),
        db().prepare("INSERT INTO access_events (id, shop, action, recorded_at, note, actor) VALUES (?, ?, 'plan changed', ?, ?, ?)")
          .bind(uid(), id, now, [plan ? plan.name : "No plan (default features)", change].filter(Boolean).join(" · "), admin.id),
      ]);
      return json(await snapshot());
    }

    const row = await db().prepare("SELECT * FROM shops WHERE id = ?").bind(id).first<ShopRow>();
    if (!row) return json({ error: "Business not found." }, 404);


    if (action === "resetPassword") {
      const owner = await db().prepare("SELECT id, email, is_admin FROM users WHERE id = ?").bind(row.owner_id).first<{ id: string; email: string; is_admin: number }>();
      if (!owner || owner.is_admin) return json({ error: "This account's password cannot be reset here." }, 400);
      const password = temporaryPassword();
      await db().batch([
        db().prepare("UPDATE users SET password_hash = ? WHERE id = ?").bind(await hashPassword(password), owner.id),
        db().prepare("INSERT INTO access_events (id, shop, action, recorded_at, note, actor) VALUES (?, ?, 'password reset', ?, '', ?)").bind(uid(), id, now, admin.id),
      ]);
      await destroyAllSessions(owner.id);
      return json({ ...(await snapshot()), credentials: { email: owner.email, password } });
    }

    let status = row.access_status, expiry = row.expiry_at, fee = row.monthly_fee;
    let payment: D1PreparedStatement | undefined;

    if (action === "approve" || action === "renew") {
      if (action === "approve" && status === "active") return json({ error: "Business is already approved. Use renewal." }, 409);
      if (action === "renew" && status === "pending") return json({ error: "Approve this business first." }, 409);
      expiry = dayEndIndia(String(p.expiry ?? ""));
      const monthly = Number(p.monthlyFee);
      if (!Number.isFinite(expiry) || expiry <= now || !Number.isFinite(monthly) || monthly < 0 || monthly > 1000000)
        return json({ error: "Enter a future expiry date and a valid monthly fee." }, 400);
      fee = Math.round(monthly * 100);
      status = "active";
      if (p.recordPayment === true) {
        const paid = Number(p.paidAmount);
        if (!Number.isFinite(paid) || paid <= 0 || paid > 1000000) return json({ error: "Enter a positive payment amount." }, 400);
        payment = db().prepare("INSERT INTO subscription_payments (id, shop, amount, recorded_at, expires_at, reference, recorded_by) VALUES (?, ?, ?, ?, ?, ?, ?)")
          .bind(uid(), id, Math.round(paid * 100), now, expiry, clean(p.reference, 150), admin.id);
      }
    } else if (action === "reject") {
      if (status !== "pending") return json({ error: "Only pending applications can be rejected." }, 409);
      status = "rejected";
    } else if (action === "suspend") {
      if (status !== "active") return json({ error: "Only approved businesses can be suspended." }, 409);
      status = "suspended";
    } else if (action === "remove") {
      status = "removed";
    } else {
      return json({ error: "Unknown action." }, 400);
    }

    const statements = [
      db().prepare("UPDATE shops SET access_status = ?, expiry_at = ?, monthly_fee = ?, review_note = ?, version = version + 1 WHERE id = ?").bind(status, expiry, fee, note, id),
      db().prepare("INSERT INTO access_events (id, shop, action, recorded_at, note, actor) VALUES (?, ?, ?, ?, ?, ?)").bind(uid(), id, action, now, note, admin.id),
    ];
    if (payment) statements.push(payment);
    await db().batch(statements);
    return json(await snapshot());
  } catch {
    return json({ error: "Could not update the business. Please refresh and try again." }, 500);
  }
}
