import { createSession, db, destroyAllSessions, getUser, hashPassword, json, sameOrigin, validPassword, verifyPassword } from "@/lib/account/auth";

export const dynamic = "force-dynamic";

/** Changes the signed-in user's password and signs out their other devices. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "Invalid request origin." }, 403);
  const user = await getUser();
  if (!user) return json({ error: "Please sign in again." }, 401);
  try {
    const p = (await req.json()) as Record<string, unknown>;
    const current = String(p.current ?? ""), next = String(p.next ?? "");
    if (!validPassword(next)) return json({ error: "New password must be at least 8 characters." }, 400);

    const row = await db().prepare("SELECT password_hash FROM users WHERE id = ?").bind(user.id).first<{ password_hash: string }>();
    if (!row || !(await verifyPassword(current, row.password_hash))) return json({ error: "Current password is incorrect." }, 400);

    await db().prepare("UPDATE users SET password_hash = ? WHERE id = ?").bind(await hashPassword(next), user.id).run();
    await destroyAllSessions(user.id);
    return json({ ok: true }, 200, { "Set-Cookie": await createSession(req, user.id) });
  } catch {
    return json({ error: "Could not change your password. Please try again." }, 500);
  }
}
