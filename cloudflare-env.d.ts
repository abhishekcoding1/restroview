declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    /** Razorpay API keys for plan purchases (Worker secrets). Online checkout stays off until both are set. */
    RAZORPAY_KEY_ID?: string;
    RAZORPAY_KEY_SECRET?: string;
    /** Optional: secret of the Razorpay webhook pointing at /api/razorpay/webhook. */
    RAZORPAY_WEBHOOK_SECRET?: string;
    /** Web Push (phone alerts while the app is closed). Public key as a variable, private key as a secret: `npm run push:keys`. */
    VAPID_PUBLIC_KEY?: string;
    VAPID_PRIVATE_KEY?: string;
    /** Optional contact for push services: an https URL or mailto: address. */
    VAPID_SUBJECT?: string;
  }
}
