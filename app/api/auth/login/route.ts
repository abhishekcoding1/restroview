import { attemptLogin, createSession, json, normalizeEmail, sameOrigin } from "@/lib/account/auth";
import { homePath } from "@/lib/account/business-access";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "Invalid request origin." }, 403);
  try {
    const p = (await req.json()) as Record<string, unknown>;
    const email = normalizeEmail(p.email), password = String(p.password ?? "").slice(0, 128);
    if (!email || !password) return json({ error: "Enter your email and password." }, 400);

    const user = await attemptLogin(email, password);
    if (user === "locked") return json({ error: "Too many failed attempts. Please wait 15 minutes and try again." }, 429);
    if (!user) return json({ error: "Incorrect email or password." }, 401);

    return json({ redirect: await homePath(user) }, 200, { "Set-Cookie": await createSession(req, user.id) });
  } catch {
    return json({ error: "Could not sign you in. Please try again." }, 500);
  }
}
