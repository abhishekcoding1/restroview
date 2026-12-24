declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    /** Razorpay API keys for plan purchases (Worker secrets). Online checkout stays off until both are set. */
    RAZORPAY_KEY_ID?: string;
    RAZORPAY_KEY_SECRET?: string;
    /** Optional: secret of the Razorpay webhook pointing at /api/razorpay/webhook. */
    RAZORPAY_WEBHOOK_SECRET?: string;
  }
}
