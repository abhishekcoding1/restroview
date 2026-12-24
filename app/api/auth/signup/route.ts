import { clean, createSession, db, hashPassword, json, normalizeEmail, sameOrigin, validEmail, validPassword } from "../../../auth";
import { defaultFeatures, isValidAccent, isValidLogo } from "../../../business-access";
import { DEFAULT_ACCENT, makeSettings, uid } from "../../../model";

export const dynamic = "force-dynamic";

/**
 * Creates an owner account together with its first restaurant (pending approval).
 * The owner can set up the dashboard straight away; customers can order once it is approved.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "Invalid request origin." }, 403);
  try {
    const p = (await req.json()) as Record<string, unknown>;
    const name = clean(p.name), email = normalizeEmail(p.email), phone = clean(p.phone, 20);
    const password = String(p.password ?? ""), restaurant = clean(p.restaurant), address = clean(p.address, 200);

    if (!name || !restaurant || !address) return json({ error: "Please fill in your name, restaurant name and address." }, 400);
    if (!validEmail(email)) return json({ error: "Please enter a valid email address." }, 400);
    if (!/^[0-9+\-\s]{10,20}$/.test(phone)) return json({ error: "Please enter a valid mobile number." }, 400);
    if (!validPassword(password)) return json({ error: "Password must be at least 8 characters." }, 400);
    const accent = isValidAccent(p.accent) ? String(p.accent) : DEFAULT_ACCENT;
    const logo = typeof p.logo === "string" ? p.logo : "";
    if (logo && !isValidLogo(logo)) return json({ error: "Logo must be a PNG, JPG or WebP under 180 KB." }, 400);

    const exists = await db().prepare("SELECT 1 FROM users WHERE email = ?").bind(email).first();
    if (exists) return json({ error: "An account with this email already exists. Please log in." }, 409);

    const userId = uid(), now = Date.now();
    await db().batch([
      db().prepare("INSERT INTO users (id, email, name, phone, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(userId, email, name, phone, await hashPassword(password), now),
      db().prepare("INSERT INTO shops (id, owner_id, settings, logo, features, created_at) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(uid(), userId, JSON.stringify(makeSettings(restaurant, name, address, phone, accent)), logo, await defaultFeatures(), now),
    ]);
    return json({ redirect: "/dashboard" }, 201, { "Set-Cookie": await createSession(req, userId) });
  } catch (e) {
    if (String(e).includes("UNIQUE")) return json({ error: "An account with this email already exists. Please log in." }, 409);
    return json({ error: "Could not create your account. Please try again." }, 500);
  }
}
