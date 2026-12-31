import { clean, currentSessionId, db, getUser, json, sameOrigin } from "@/lib/account/auth";
import { pushKey, readSubscription } from "@/lib/notifications/push";

export const dynamic = "force-dynamic";

/** The public key browsers need to subscribe; "" while Web Push is not set up. */
export function GET() {
  return json({ key: pushKey() });
}

/**
 * Stores or removes this device's push subscription. Signed-in team members get restaurant
 * alerts; guests (with a table QR token and visit session) get alerts about their own order.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "Invalid request origin." }, 403);
  try {
    const p = (await req.json()) as Record<string, unknown>;
    if (p.action === "unsubscribe") {
      await db().prepare("DELETE FROM push_subs WHERE endpoint = ?").bind(clean(p.endpoint, 1000)).run();
      return json({ ok: true });
    }
    if (!pushKey()) return json({ error: "Phone alerts are not set up yet." }, 400);
    const sub = readSubscription(p.subscription);
    if (!sub) return json({ error: "This browser's alert subscription is not valid." }, 400);
    const now = Date.now();

    if (p.token) {
      const link = await db().prepare("SELECT shop FROM table_links WHERE token = ?").bind(clean(p.token, 40)).first<{ shop: string }>();
      const session = clean(p.session, 80);
      if (!link || session.length < 16) return json({ error: "Please rescan the table QR code." }, 400);
      await db().batch([
        db().prepare("DELETE FROM push_subs WHERE user_id = '' AND created_at < ?").bind(now - 2 * 86400000),
        db().prepare(
          `INSERT INTO push_subs (endpoint, p256dh, auth, user_id, login, shop, session, created_at) VALUES (?, ?, ?, '', NULL, ?, ?, ?)
           ON CONFLICT (endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, user_id = '', login = NULL, shop = excluded.shop, session = excluded.session, created_at = excluded.created_at`,
        ).bind(sub.endpoint, sub.p256dh, sub.auth, link.shop, session, now),
      ]);
      return json({ ok: true });
    }

    const user = await getUser();
    if (!user) return json({ error: "Please sign in again." }, 401);
    await db().prepare(
      `INSERT INTO push_subs (endpoint, p256dh, auth, user_id, login, shop, session, created_at) VALUES (?, ?, ?, ?, ?, '', '', ?)
       ON CONFLICT (endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, user_id = excluded.user_id, login = excluded.login, shop = '', session = '', created_at = excluded.created_at`,
    ).bind(sub.endpoint, sub.p256dh, sub.auth, user.id, await currentSessionId(), now).run();
    return json({ ok: true });
  } catch (e) {
    console.error(e);
    return json({ error: "Could not turn on phone alerts. Please try again." }, 500);
  }
}
