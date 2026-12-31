import { db, json, normalizeEmail, sameOrigin, validEmail } from "@/lib/account/auth";
import { pushStaff } from "@/lib/notifications/push";

export const dynamic = "force-dynamic";

/**
 * "Forgot password": records a reset request for whoever manages the account. Staff are helped
 * by their restaurant owner (it shows on the owner's Staff page); owners by the Super Admin,
 * who sends a one-time reset link. The answer is the same whether or not the email exists.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "Invalid request origin." }, 403);
  try {
    const p = (await req.json()) as Record<string, unknown>;
    const email = normalizeEmail(p.email);
    if (!validEmail(email)) return json({ error: "Enter the email address you log in with." }, 400);
    const now = Date.now();
    const user = await db().prepare("SELECT id, name, created_by FROM users WHERE email = ? AND is_admin = 0").bind(email).first<{ id: string; name: string; created_by: string }>();
    if (user) {
      // At most one alert every 10 minutes per account.
      const fresh = await db().prepare(
        `INSERT INTO reset_requests (user_id, requested_at) VALUES (?1, ?2)
         ON CONFLICT (user_id) DO UPDATE SET requested_at = excluded.requested_at WHERE reset_requests.requested_at < ?3 RETURNING user_id`,
      ).bind(user.id, now, now - 10 * 60000).first();
      if (fresh && user.created_by) {
        const { results } = await db().prepare("SELECT shop FROM members WHERE user_id = ?").bind(user.id).all<{ shop: string }>();
        for (const { shop } of results) {
          pushStaff(shop, ["Owner"], { title: "Password reset request", body: `${user.name} forgot their password. Open Staff to reset it.`, tag: "reset-" + user.id, url: "/dashboard" });
        }
      }
    }
    return json({ ok: true });
  } catch (e) {
    console.error(e);
    return json({ error: "Could not send your request. Please try again." }, 500);
  }
}
