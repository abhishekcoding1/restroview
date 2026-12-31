import { clean, db, destroyAllSessions, getUser, hashPassword, issueResetLink, json, sameOrigin, temporaryPassword } from "@/lib/account/auth";
import { dayEndIndia, defaultFeatures, loadPricing, ownFeatures, parseAddons, platformQrUrl, sanitizeFeatures, SHOP_COLUMNS, summarize, type ShopRow } from "@/lib/account/business-access";
import { activateRequest, describeChange } from "@/lib/billing/plans";
import { planFeatures, priceFor, sanitizePricing, trialFeatures, type PlanRequest } from "@/lib/billing/pricing";
import { parseFeatures, uid, FEATURE_INFO, FEATURE_KEYS, TRIAL_PLAN, type FeatureKey } from "@/lib/core/model";
import { isValidImage } from "@/lib/core/images";
import { razorpayKeys } from "@/lib/billing/razorpay";

export const dynamic = "force-dynamic";

async function snapshot() {
  const [shops, payments, events, requests, resets] = await db().batch([
    db().prepare(`SELECT ${SHOP_COLUMNS}, u.email, u.phone FROM shops s JOIN users u ON u.id = s.owner_id ORDER BY s.created_at DESC`),
    db().prepare("SELECT id, shop, amount, recorded_at, expires_at, reference FROM subscription_payments ORDER BY recorded_at DESC LIMIT 500"),
    db().prepare("SELECT id, shop, action, recorded_at, note FROM access_events ORDER BY recorded_at DESC LIMIT 200"),
    db().prepare("SELECT * FROM plan_requests WHERE status <> 'checkout' ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, created_at DESC LIMIT 200"),
    // Owners who forgot their password (staff ask their own restaurant owner instead).
    db().prepare(
      `SELECT u.id, u.name, u.email, u.phone, r.requested_at, (SELECT GROUP_CONCAT(json_extract(s.settings, '$.name'), ', ') FROM shops s WHERE s.owner_id = u.id) AS shops
       FROM reset_requests r JOIN users u ON u.id = r.user_id WHERE u.created_by = '' AND u.is_admin = 0 ORDER BY r.requested_at DESC LIMIT 100`,
    ),
  ]);
  return {
    businesses: (shops.results as (ShopRow & { email: string; phone: string })[]).map((r) => summarize(r, "Owner", r)),
    payments: payments.results,
    events: events.results,
    defaultFeatures: parseFeatures(await defaultFeatures()),
    pricing: await loadPricing(),
    requests: requests.results as PlanRequest[],
    resets: resets.results as { id: string; name: string; email: string; phone: string; requested_at: number; shops: string | null }[],
    paymentQr: await platformQrUrl(),
    /** Whether the Razorpay keys (and webhook secret) are set as Worker secrets. */
    gateway: { ready: !!razorpayKeys(), webhook: !!razorpayKeys()?.webhookSecret },
  };
}

/** Activates a plan from an owner's request, or assigns one directly with a new request. */
async function activatePlan(p: Record<string, unknown>, adminId: string, now: number, note: string) {
  let request = p.request ? await db().prepare("SELECT * FROM plan_requests WHERE id = ?").bind(clean(p.request, 40)).first<PlanRequest>() : null;
  if (p.request && (!request || request.status !== "pending")) return json({ error: "This request is no longer pending." }, 409);
  const shopId = request?.shop ?? clean(p.id, 40);
  if (!(await db().prepare("SELECT id FROM shops WHERE id = ?").bind(shopId).first())) return json({ error: "Business not found." }, 404);
  const paid = p.paidAmount === undefined || p.paidAmount === "" ? (request ? request.amount / 100 : NaN) : Number(p.paidAmount);
  if (!request) {
    const plan = (await loadPricing()).plans.find((x) => x.id === clean(p.plan, 24));
    if (!plan) return json({ error: "Choose a plan." }, 400);
    const cycle = p.cycle === "yearly" ? "yearly" : "monthly";
    if (cycle === "yearly" && !plan.yearly) return json({ error: "Yearly billing is not set for this plan." }, 400);
    request = {
      id: uid(), shop: shopId, plan_id: plan.id, plan_name: plan.name, cycle, amount: Math.round(priceFor(plan, cycle) * 100),
      features: JSON.stringify(plan.features), status: "pending", reference: "", note: "", created_at: now, resolved_at: 0, method: "upi",
    };
    await db().prepare("INSERT INTO plan_requests (id, shop, plan_id, plan_name, cycle, amount, features, reference, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, '', ?)")
      .bind(request.id, shopId, request.plan_id, request.plan_name, request.cycle, request.amount, request.features, now).run();
  }
  const received = Number.isNaN(paid) ? request.amount / 100 : paid;
  if (!Number.isFinite(received) || received < 0 || received > 1000000) return json({ error: "Enter a valid amount received." }, 400);
  const done = await activateRequest(request, { actor: adminId, paid: received, reference: clean(p.reference, 150) || request.reference, note, now });
  if (!done) return json({ error: "This request is no longer pending." }, 409);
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

    if (action === "resetLink" || action === "dismissReset") {
      // Answers an owner's forgotten-password request with a one-time link the admin sends them.
      const user = await db().prepare("SELECT id, email, phone, name FROM users WHERE id = ? AND is_admin = 0 AND created_by = ''").bind(clean(p.user, 40)).first<{ id: string; email: string; phone: string; name: string }>();
      if (!user) return json({ error: "Account not found." }, 404);
      if (action === "dismissReset") {
        await db().prepare("DELETE FROM reset_requests WHERE user_id = ?").bind(user.id).run();
        return json(await snapshot());
      }
      const link = await issueResetLink(req, user.id, admin.id);
      return json({ ...(await snapshot()), resetLink: { ...link, name: user.name, email: user.email, phone: user.phone } });
    }

    if (action === "defaultFeatures") {
      await db().prepare("INSERT INTO platform_settings (key, value) VALUES ('default_features', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value")
        .bind(JSON.stringify(sanitizeFeatures(p.features))).run();
      return json(await snapshot());
    }

    if (action === "paymentQr") {
      // RestroView's own UPI scanner, shown to owners paying for a plan.
      const qr = typeof p.qr === "string" ? p.qr : "";
      if (qr && !isValidImage(qr)) return json({ error: "Scanner must be a PNG, JPG or WebP under 180 KB." }, 400);
      await db().prepare("INSERT INTO platform_settings (key, value) VALUES ('payment_qr', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").bind(qr).run();
      return json(await snapshot());
    }

    if (action === "pricing") {
      const pricing = sanitizePricing(p.pricing);
      if (typeof pricing === "string") return json({ error: pricing }, 400);
      if (pricing.payment.online && !razorpayKeys()) return json({ error: "Add your Razorpay keys before turning on online payments." }, 400);
      const features = (keys: string[]) => JSON.stringify(planFeatures(keys));
      await db().batch([
        db().prepare("INSERT INTO platform_settings (key, value) VALUES ('pricing', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").bind(JSON.stringify(pricing)),
        // Restaurants always follow their plan: a changed plan updates everyone on it.
        ...pricing.plans.map((plan) =>
          db().prepare("UPDATE shops SET features = ?1, version = version + 1 WHERE plan = ?2 AND features <> ?1").bind(features(plan.features), plan.id)),
        // Restaurants on the free trial get the trial's modules as they are now.
        db().prepare("UPDATE shops SET features = ?1, version = version + 1 WHERE plan = ?2 AND features <> ?1").bind(JSON.stringify(trialFeatures(pricing.trial.features)), TRIAL_PLAN),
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

    if (action === "addon") {
      // Give one restaurant a module outside its plan, or take that add-on back.
      const feature = String(p.feature);
      if (!FEATURE_KEYS.includes(feature as FeatureKey)) return json({ error: "Choose a module." }, 400);
      const shop = await db().prepare("SELECT addons FROM shops WHERE id = ?").bind(id).first<{ addons: string }>();
      if (!shop) return json({ error: "Business not found." }, 404);
      const current = parseAddons(shop.addons), on = p.on === true;
      const next = on ? [...new Set([...current, feature as FeatureKey])] : current.filter((k) => k !== feature);
      await db().batch([
        db().prepare("UPDATE shops SET addons = ?, version = version + 1 WHERE id = ?").bind(JSON.stringify(next), id),
        db().prepare("INSERT INTO access_events (id, shop, action, recorded_at, note, actor) VALUES (?, ?, 'add-on', ?, ?, ?)")
          .bind(uid(), id, now, `${FEATURE_INFO[feature as FeatureKey].name} add-on ${on ? "given" : "removed"}`, admin.id),
      ]);
      return json(await snapshot());
    }

    if (action === "setPlan") {
      const shop = await db().prepare("SELECT * FROM shops WHERE id = ?").bind(id).first<ShopRow>();
      if (!shop) return json({ error: "Business not found." }, 404);
      const pricing = await loadPricing();
      const planId = clean(p.plan, 24);
      const plan = pricing.plans.find((x) => x.id === planId);
      if (planId && !plan) return json({ error: "Choose a plan." }, 400);
      const after = plan ? planFeatures(plan.features) : parseFeatures(await defaultFeatures());
      const change = describeChange(ownFeatures(shop), after);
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
        db().prepare("DELETE FROM reset_requests WHERE user_id = ?").bind(owner.id),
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
