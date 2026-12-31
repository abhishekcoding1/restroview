// Web Push: phone alerts that arrive even when RestroView is closed or the phone is locked.
// Uses VAPID (RFC 8292) and aes128gcm payload encryption (RFC 8291) with Web Crypto only.
// Turned on by the Worker variable VAPID_PUBLIC_KEY and the secret VAPID_PRIVATE_KEY
// (generate them with `npm run push:keys`). Without them the in-page alerts still work.
import { env, waitUntil } from "cloudflare:workers";
import { db } from "../account/auth";
import { SITE_URL } from "../seo/site";

export type PushMessage = { title: string; body: string; tag: string; url: string };
type Sub = { endpoint: string; p256dh: string; auth: string };

const enc = new TextEncoder();
const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};

/** The public VAPID key browsers subscribe with, or "" when push is not set up. */
export function pushKey() {
  const pub = env.VAPID_PUBLIC_KEY?.trim() ?? "", priv = env.VAPID_PRIVATE_KEY?.trim() ?? "";
  return pub && priv ? pub : "";
}

let signer: Promise<CryptoKey> | undefined;
function vapidKey() {
  signer ??= (() => {
    const pub = unb64url(pushKey());
    return crypto.subtle.importKey("jwk", {
      kty: "EC", crv: "P-256", d: env.VAPID_PRIVATE_KEY!.trim(), x: b64url(pub.slice(1, 33)), y: b64url(pub.slice(33, 65)), ext: true,
    }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  })();
  return signer;
}

async function vapidHeader(endpoint: string) {
  const header = b64url(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64url(enc.encode(JSON.stringify({
    aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: env.VAPID_SUBJECT?.trim() || SITE_URL,
  })));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, await vapidKey(), enc.encode(`${header}.${claims}`)));
  return `vapid t=${header}.${claims}.${b64url(sig)}, k=${pushKey()}`;
}

const hkdf = async (salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, bytes: number) =>
  new Uint8Array(await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt: salt as Uint8Array<ArrayBuffer>, info: info as Uint8Array<ArrayBuffer> },
    await crypto.subtle.importKey("raw", ikm as Uint8Array<ArrayBuffer>, "HKDF", false, ["deriveBits"]), bytes * 8,
  ));

/** Encrypts a payload for one subscription (RFC 8291, a single aes128gcm record). */
export async function encryptPayload(sub: Sub, payload: string) {
  const uaPublic = unb64url(sub.p256dh), authSecret = unb64url(sub.auth);
  const local = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  const asPublic = new Uint8Array((await crypto.subtle.exportKey("raw", local.publicKey)) as ArrayBuffer);
  const uaKey = await crypto.subtle.importKey("raw", uaPublic as Uint8Array<ArrayBuffer>, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey } as EcdhKeyDeriveParams, local.privateKey, 256));
  const ikm = await hkdf(authSecret, shared, concat(enc.encode("WebPush: info\0"), uaPublic, asPublic), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek as Uint8Array<ArrayBuffer>, "AES-GCM", false, ["encrypt"]);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce as Uint8Array<ArrayBuffer> }, key, concat(enc.encode(payload), new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]); // record size 4096
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, sealed);
}

/** Sends to one device. Returns false when the subscription is gone and should be deleted. */
async function sendOne(sub: Sub, msg: PushMessage) {
  try {
    const res = await fetch(sub.endpoint, {
      method: "POST",
      headers: {
        Authorization: await vapidHeader(sub.endpoint), "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream",
        TTL: "3600", Urgency: "high", Topic: msg.tag.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32),
      },
      body: (await encryptPayload(sub, JSON.stringify(msg))) as Uint8Array<ArrayBuffer>,
    });
    if (res.status === 404 || res.status === 410) return false;
    if (!res.ok) console.warn("push rejected", res.status, await res.text().catch(() => ""));
  } catch (e) {
    console.warn("push failed", (e as Error).message);
  }
  return true;
}

async function deliver(subs: Sub[], msg: PushMessage) {
  const results = await Promise.all(subs.map((s) => sendOne(s, msg)));
  const gone = subs.filter((_, i) => !results[i]).map((s) => s.endpoint);
  if (gone.length) await db().prepare("DELETE FROM push_subs WHERE endpoint IN (SELECT value FROM json_each(?))").bind(JSON.stringify(gone)).run();
}

/** Runs after the response is sent, so pushes never slow down the person who acted. */
function later(work: () => Promise<void>) {
  if (!pushKey()) return;
  const job = work().catch((e) => console.warn("push job failed", (e as Error).message));
  try { waitUntil(job); } catch { /* outside a request: the promise still runs */ }
}

/**
 * Alerts the restaurant's team members whose role is in `roles` ("Owner" for the owner),
 * except `exclude` (whoever caused the event, who already knows).
 */
export function pushStaff(shop: string, roles: readonly string[], msg: PushMessage, exclude = "") {
  later(async () => {
    const { results } = await db().prepare(
      `SELECT p.endpoint, p.p256dh, p.auth FROM push_subs p WHERE p.user_id <> '' AND p.user_id <> ?1 AND p.user_id IN (
         SELECT owner_id FROM shops WHERE id = ?2 AND 'Owner' IN (SELECT value FROM json_each(?3))
         UNION SELECT user_id FROM members WHERE shop = ?2 AND role IN (SELECT value FROM json_each(?3)))`,
    ).bind(exclude, shop, JSON.stringify(roles)).all<Sub>();
    if (results.length) await deliver(results, msg);
  });
}

/** Alerts every phone that joined this table visit. */
export function pushGuests(shop: string, session: string, msg: PushMessage) {
  later(async () => {
    const { results } = await db().prepare("SELECT endpoint, p256dh, auth FROM push_subs WHERE shop = ? AND session = ? AND user_id = ''").bind(shop, session).all<Sub>();
    if (results.length) await deliver(results, msg);
  });
}

// Only the browsers' own push services: the server never posts to any other address.
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^web\.push\.apple\.com$/, /\.push\.apple\.com$/, /\.notify\.windows\.com$/];

/** Checks a browser subscription before it is stored. */
export function readSubscription(v: unknown): Sub | null {
  const s = v as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  const endpoint = String(s?.endpoint ?? "").slice(0, 1000), p256dh = String(s?.keys?.p256dh ?? ""), auth = String(s?.keys?.auth ?? "");
  let host = "";
  try { const u = new URL(endpoint); if (u.protocol === "https:" && !u.port) host = u.hostname; } catch { return null; }
  if (!PUSH_HOSTS.some((h) => h.test(host)) || !/^[A-Za-z0-9_-]{86,88}$/.test(p256dh) || !/^[A-Za-z0-9_-]{16,24}$/.test(auth)) return null;
  return { endpoint, p256dh, auth };
}
