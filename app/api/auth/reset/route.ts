import { createSession, db, destroyAllSessions, hashPassword, json, resetLinkUser, sameOrigin, validPassword } from "@/lib/account/auth";
import { homePath } from "@/lib/account/business-access";

export const dynamic = "force-dynamic";

/** Sets a new password from a one-time reset link, signs out every device and signs this one in. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "Invalid request origin." }, 403);
  try {
    const p = (await req.json()) as Record<string, unknown>;
    const password = String(p.password ?? "");
    if (!validPassword(password)) return json({ error: "Use 8 to 128 characters for your new password." }, 400);
    const user = await resetLinkUser(String(p.token ?? ""));
    if (!user) return json({ error: "This reset link has expired or was already used. Ask for a new one." }, 400);
    await db().batch([
      db().prepare("UPDATE users SET password_hash = ? WHERE id = ?").bind(await hashPassword(password), user.id),
      db().prepare("DELETE FROM reset_tokens WHERE user_id = ?").bind(user.id),
      db().prepare("DELETE FROM reset_requests WHERE user_id = ?").bind(user.id),
      db().prepare("DELETE FROM login_attempts WHERE email = ?").bind(user.email),
    ]);
    await destroyAllSessions(user.id);
    const full = await db().prepare("SELECT id, email, name, phone, is_admin FROM users WHERE id = ?").bind(user.id).first<{ id: string; email: string; name: string; phone: string; is_admin: number }>();
    const redirect = await homePath({ id: full!.id, email: full!.email, name: full!.name, phone: full!.phone, isAdmin: false });
    return json({ redirect }, 200, { "Set-Cookie": await createSession(req, user.id) });
  } catch (e) {
    console.error(e);
    return json({ error: "Could not change your password. Please try again." }, 500);
  }
}
