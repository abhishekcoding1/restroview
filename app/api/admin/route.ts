import { clean, db, destroyAllSessions, getUser, hashPassword, json, sameOrigin, temporaryPassword } from "../../auth";
import { dayEndIndia, defaultFeatures, sanitizeFeatures, SHOP_COLUMNS, summarize, type ShopRow } from "../../business-access";
import { FEATURE_INFO, FEATURE_KEYS, parseFeatures, uid, type Features } from "../../model";

export const dynamic = "force-dynamic";

async function snapshot() {
  const [shops, payments, events] = await db().batch([
    db().prepare(`SELECT ${SHOP_COLUMNS}, u.email, u.phone FROM shops s JOIN users u ON u.id = s.owner_id ORDER BY s.created_at DESC`),
    db().prepare("SELECT id, shop, amount, recorded_at, expires_at, reference FROM subscription_payments ORDER BY recorded_at DESC LIMIT 500"),
    db().prepare("SELECT id, shop, action, recorded_at, note FROM access_events ORDER BY recorded_at DESC LIMIT 200"),
  ]);
  return {
    businesses: (shops.results as (ShopRow & { email: string; phone: string })[]).map((r) => summarize(r, "Owner", r)),
    payments: payments.results,
    events: events.results,
    defaultFeatures: parseFeatures(await defaultFeatures()),
  };
}

/** "Turned on: Visit rewards · Turned off: Staff accounts" */
function describeChange(before: Features, after: Features) {
  const on = FEATURE_KEYS.filter((k) => !before[k] && after[k]).map((k) => FEATURE_INFO[k].name);
  const off = FEATURE_KEYS.filter((k) => before[k] && !after[k]).map((k) => FEATURE_INFO[k].name);
  return [on.length ? "Turned on: " + on.join(", ") : "", off.length ? "Turned off: " + off.join(", ") : ""].filter(Boolean).join(" · ");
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

    const row = await db().prepare("SELECT * FROM shops WHERE id = ?").bind(id).first<ShopRow>();
    if (!row) return json({ error: "Business not found." }, 404);

    if (action === "features") {
      const before = parseFeatures(row.features), after = sanitizeFeatures(p.features);
      const change = describeChange(before, after);
      if (change) {
        await db().batch([
          db().prepare("UPDATE shops SET features = ?, version = version + 1 WHERE id = ?").bind(JSON.stringify(after), id),
          db().prepare("INSERT INTO access_events (id, shop, action, recorded_at, note, actor) VALUES (?, ?, 'features updated', ?, ?, ?)").bind(uid(), id, now, change, admin.id),
        ]);
      }
      return json(await snapshot());
    }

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
