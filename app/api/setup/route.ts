import { clean, db, getUser, json, sameOrigin } from "@/lib/account/auth";
import { dayEndIndia, isValidAccent, newShopAccess } from "@/lib/account/business-access";
import { FREE_FOREVER } from "@/lib/billing/pricing";
import { isValidImage } from "@/lib/core/images";
import { DEFAULT_ACCENT, makeSettings, uid, type Table } from "@/lib/core/model";

export const dynamic = "force-dynamic";

const MAX_SETUP_TABLES = 50;

/**
 * First-time restaurant setup, after the owner has created an account.
 * Creates the restaurant with its brand and starter tables: on the free trial (open straight away)
 * when RestroView offers one, otherwise waiting for approval.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "Invalid request origin." }, 403);
  const user = await getUser();
  if (!user) return json({ error: "Please sign in." }, 401);
  if (user.isAdmin) return json({ error: "Administrators don't need a restaurant." }, 403);
  try {
    const p = (await req.json()) as Record<string, unknown>;
    const name = clean(p.restaurant), address = clean(p.address, 200), phone = clean(p.phone, 20) || user.phone;
    if (!name) return json({ error: "Please enter your restaurant's name." }, 400);
    if (!address) return json({ error: "Please enter your restaurant's address." }, 400);
    if (!/^[0-9+\-\s]{10,20}$/.test(phone)) return json({ error: "Please enter a valid contact number." }, 400);
    const accent = isValidAccent(p.accent) ? String(p.accent) : DEFAULT_ACCENT;
    const logo = typeof p.logo === "string" ? p.logo : "";
    if (logo && !isValidImage(logo)) return json({ error: "Logo must be a PNG, JPG or WebP under 180 KB." }, 400);
    const wanted = Math.max(0, Math.min(MAX_SETUP_TABLES, Math.floor(Number(p.tables) || 0)));

    const already = await db().prepare("SELECT 1 FROM shops WHERE owner_id = ?").bind(user.id).first();
    if (already) return json({ redirect: "/dashboard" }, 200);
    const access = await newShopAccess(true);
    // A plan with a table limit (the free plan) starts with at most that many tables.
    const count = access.maxTables ? Math.min(wanted, access.maxTables) : wanted;

    const tables: Table[] = Array.from({ length: count }, (_, i) => ({ id: uid(), name: "Table " + String(i + 1).padStart(2, "0"), seats: 0, token: uid() }));
    const settings = { ...makeSettings(name, user.name, address, phone, accent), tables };
    const shopId = uid();
    const now = Date.now();
    // The trial runs to the end of its last day, India time; today counts as day 1.
    const trialEnd = access.trialDays ? dayEndIndia(new Date(now + 19800000 + (access.trialDays - 1) * 86400000).toISOString().slice(0, 10)) : 0;
    await db().batch([
      // Guarded insert: a second, concurrent submit creates nothing.
      db().prepare(
        `INSERT INTO shops (id, owner_id, settings, logo, features, plan, access_status, expiry_at, created_at)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM shops WHERE owner_id = ?)`,
      ).bind(shopId, user.id, JSON.stringify(settings), logo, access.features, access.plan, trialEnd || access.free ? "active" : "pending", trialEnd || (access.free ? FREE_FOREVER : 0), now, user.id),
      ...(trialEnd ? [db().prepare("INSERT INTO access_events (id, shop, action, recorded_at, note, actor) SELECT ?, ?, 'free trial', ?, ?, ? WHERE EXISTS (SELECT 1 FROM shops WHERE id = ?)")
        .bind(uid(), shopId, now, `${access.trialDays}-day free trial started`, user.id, shopId)] : []),
      // All table links in one statement (D1 limits queries per request).
      db().prepare("INSERT INTO table_links (token, shop) SELECT value, ?1 FROM json_each(?2) WHERE EXISTS (SELECT 1 FROM shops WHERE id = ?1)")
        .bind(shopId, JSON.stringify(tables.map((t) => t.token))),
    ]);
    return json({ redirect: "/dashboard" }, 201);
  } catch {
    return json({ error: "Could not set up your restaurant. Please try again." }, 500);
  }
}
