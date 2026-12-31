// Razorpay checkout for plan purchases (owners paying RestroView). Restaurants' guests never go
// through a gateway: they pay the restaurant's own UPI directly.
// Enable by adding the Worker secrets RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.
import { env } from "cloudflare:workers";

export type RazorpayKeys = { keyId: string; keySecret: string; webhookSecret: string };

/** The configured keys, or null when online checkout is not set up. */
export function razorpayKeys(): RazorpayKeys | null {
  const keyId = env.RAZORPAY_KEY_ID?.trim() ?? "", keySecret = env.RAZORPAY_KEY_SECRET?.trim() ?? "";
  if (!keyId || !keySecret) return null;
  return { keyId, keySecret, webhookSecret: env.RAZORPAY_WEBHOOK_SECRET?.trim() ?? "" };
}

export type RazorpayOrder = { id: string; amount: number; currency: string; status: string };

/** Creates an order for `amount` paise. Razorpay enforces this amount at checkout. */
export async function createOrder(keys: RazorpayKeys, amount: number, receipt: string, notes: Record<string, string>) {
  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Basic " + btoa(`${keys.keyId}:${keys.keySecret}`) },
    body: JSON.stringify({ amount, currency: "INR", receipt: receipt.slice(0, 40), notes }),
  });
  if (!res.ok) throw new Error(`Razorpay order failed (${res.status})`);
  return (await res.json()) as RazorpayOrder;
}

async function hmacHex(secret: string, message: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Checks the signature Razorpay Checkout returns after a successful payment. */
export async function validPaymentSignature(keys: RazorpayKeys, orderId: string, paymentId: string, signature: string) {
  return safeEqual(await hmacHex(keys.keySecret, `${orderId}|${paymentId}`), signature);
}

/** Checks the X-Razorpay-Signature header of a webhook call against its raw body. */
export async function validWebhookSignature(secret: string, body: string, signature: string) {
  return !!secret && safeEqual(await hmacHex(secret, body), signature);
}
