import { clean, createSession, db, destroyAllSessions, getUser, json, normalizeEmail, sameOrigin, validEmail, verifyPassword } from "@/lib/account/auth";

export const dynamic = "force-dynamic";

/**
 * Changes the signed-in user's name and login email. The current password is required, and a new
 * email signs out every other device, so a stolen session cannot take the account over.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "Invalid request origin." }, 403);
  const user = await getUser();
  if (!user) return json({ error: "Please sign in again." }, 401);
  try {
    const p = (await req.json()) as Record<string, unknown>;
    const name = clean(p.name) || user.name, email = normalizeEmail(p.email), current = String(p.current ?? "");
    if (!validEmail(email)) return json({ error: "Please enter a valid email address." }, 400);

    const row = await db().prepare("SELECT password_hash FROM users WHERE id = ?").bind(user.id).first<{ password_hash: string }>();
    if (!row || !(await verifyPassword(current, row.password_hash))) return json({ error: "Current password is incorrect." }, 400);

    const changedEmail = email !== user.email;
    if (changedEmail && (await db().prepare("SELECT 1 FROM users WHERE email = ? AND id <> ?").bind(email, user.id).first()))
      return json({ error: "Another account already uses this email." }, 409);

    await db().prepare("UPDATE users SET name = ?, email = ? WHERE id = ?").bind(name, email, user.id).run();
    if (!changedEmail) return json({ ok: true, name, email }, 200);
    await destroyAllSessions(user.id);
    return json({ ok: true, name, email }, 200, { "Set-Cookie": await createSession(req, user.id) });
  } catch (e) {
    if (String(e).includes("UNIQUE")) return json({ error: "Another account already uses this email." }, 409);
    return json({ error: "Could not update your details. Please try again." }, 500);
  }
}
