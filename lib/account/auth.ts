import { env } from "cloudflare:workers";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export type User = { id: string; email: string; name: string; phone: string; isAdmin: boolean };

const COOKIE = "tt_session";
const SESSION_DAYS = 30;
const ITERATIONS = 100_000; // Cloudflare Workers caps PBKDF2 at 100k iterations.
const MAX_FAILED_LOGINS = 5;
const LOCK_WINDOW = 15 * 60 * 1000;

export const db = () => {
  if (!env.DB) throw new Error("Database binding DB is not configured.");
  return env.DB;
};

export const json = (data: unknown, status = 200, extra: HeadersInit = {}) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store", ...extra } });

export const clean = (v: unknown, max = 100) => String(v ?? "").trim().slice(0, max);
export const normalizeEmail = (v: unknown) => clean(v, 254).toLowerCase();
export const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
export const validPassword = (p: string) => p.length >= 8 && p.length <= 128;

/** Rejects cross-site state-changing requests. */
export function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(req.url).host;
  } catch {
    return false;
  }
}

/* ---------- password hashing ---------- */

const b64 = (buf: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)) as Uint8Array<ArrayBuffer>;

async function pbkdf2(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
}

export async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2-sha256$${ITERATIONS}$${b64(salt)}$${b64(await pbkdf2(password, salt, ITERATIONS))}`;
}

function constantTimeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function verifyPassword(password: string, stored: string) {
  const [scheme, iter, salt, hash] = stored.split("$");
  if (scheme !== "pbkdf2-sha256" || !salt || !hash) return false;
  const actual = b64(await pbkdf2(password, unb64(salt), Number(iter)));
  return constantTimeEqual(actual, hash);
}

/* ---------- sessions ---------- */

async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const cookieFlags = (req: Request) => `Path=/; HttpOnly; SameSite=Lax${new URL(req.url).protocol === "https:" ? "; Secure" : ""}`;

const randomToken = () => b64(crypto.getRandomValues(new Uint8Array(32))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** Creates a session and returns the Set-Cookie header value. */
export async function createSession(req: Request, userId: string) {
  const token = randomToken();
  const now = Date.now();
  await db().batch([
    db().prepare("DELETE FROM sessions WHERE user_id = ? AND expires_at < ?").bind(userId, now),
    db().prepare("INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
      .bind(await sha256(token), userId, now + SESSION_DAYS * 86400000, now),
  ]);
  return `${COOKIE}=${token}; Max-Age=${SESSION_DAYS * 86400}; ${cookieFlags(req)}`;
}

export async function destroySession(req: Request) {
  const token = (await cookies()).get(COOKIE)?.value;
  if (token) await db().prepare("DELETE FROM sessions WHERE id = ?").bind(await sha256(token)).run();
  return `${COOKIE}=; Max-Age=0; ${cookieFlags(req)}`;
}

/** Signs a user out of every device (used after a password reset). */
export const destroyAllSessions = (userId: string) => db().prepare("DELETE FROM sessions WHERE user_id = ?").bind(userId).run();

type UserRow = { id: string; email: string; name: string; phone: string; is_admin: number };
const toUser = (r: UserRow): User => ({ id: r.id, email: r.email, name: r.name, phone: r.phone, isAdmin: r.is_admin === 1 });

/** The signed-in browser's session id (a hash), used to tie its push alerts to this login. */
export async function currentSessionId() {
  const token = (await cookies()).get(COOKIE)?.value;
  return token && token.length <= 100 ? sha256(token) : "";
}

export async function getUser(): Promise<User | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const row = await db()
    .prepare("SELECT u.id, u.email, u.name, u.phone, u.is_admin FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND s.expires_at > ?")
    .bind(await sha256(token), Date.now())
    .first<UserRow>();
  return row ? toUser(row) : null;
}

export async function requireUser(): Promise<User> {
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
}

/* ---------- login ---------- */

const DUMMY_HASH = "pbkdf2-sha256$100000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";

export async function attemptLogin(email: string, password: string): Promise<User | "locked" | null> {
  const now = Date.now();
  const recent = await db()
    .prepare("SELECT COUNT(*) AS n FROM login_attempts WHERE email = ? AND created_at > ?")
    .bind(email, now - LOCK_WINDOW)
    .first<{ n: number }>();
  if ((recent?.n ?? 0) >= MAX_FAILED_LOGINS) return "locked";

  const row = await db().prepare("SELECT id, email, name, phone, is_admin, password_hash FROM users WHERE email = ?").bind(email).first<UserRow & { password_hash: string }>();
  const ok = await verifyPassword(password, row?.password_hash ?? DUMMY_HASH);
  if (!row || !ok) {
    await db().batch([
      db().prepare("DELETE FROM login_attempts WHERE created_at < ?").bind(now - 86400000),
      db().prepare("INSERT INTO login_attempts (email, created_at) VALUES (?, ?)").bind(email, now),
    ]);
    return null;
  }
  await db().prepare("DELETE FROM login_attempts WHERE email = ?").bind(email).run();
  return toUser(row);
}

/* ---------- password reset links ---------- */

const RESET_HOURS = 24;

/** A one-time link that lets the account holder choose a new password. Replaces older links. */
export async function issueResetLink(req: Request, userId: string, createdBy: string) {
  const token = randomToken(), now = Date.now();
  await db().batch([
    db().prepare("DELETE FROM reset_tokens WHERE user_id = ? OR expires_at < ?").bind(userId, now),
    db().prepare("INSERT INTO reset_tokens (id, user_id, expires_at, created_by, created_at) VALUES (?, ?, ?, ?, ?)")
      .bind(await sha256(token), userId, now + RESET_HOURS * 3600000, createdBy, now),
    db().prepare("DELETE FROM reset_requests WHERE user_id = ?").bind(userId),
  ]);
  return { url: `${new URL(req.url).origin}/reset?token=${token}`, hours: RESET_HOURS };
}

/** The account a reset link belongs to, while the link is still valid. */
export async function resetLinkUser(token: string) {
  if (!token || token.length > 100) return null;
  return db()
    .prepare("SELECT u.id, u.email, u.name FROM reset_tokens t JOIN users u ON u.id = t.user_id WHERE t.id = ? AND t.expires_at > ? AND u.is_admin = 0")
    .bind(await sha256(token), Date.now()).first<{ id: string; email: string; name: string }>();
}

/** Generates a readable temporary password, e.g. for resets and new staff. */
export function temporaryPassword() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  return Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => chars[b % chars.length]).join("");
}
