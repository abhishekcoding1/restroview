import { db, json } from "@/lib/account/auth";
import { activateRequest } from "@/lib/billing/plans";
import type { PlanRequest } from "@/lib/billing/pricing";
import { razorpayKeys, validWebhookSignature } from "@/lib/billing/razorpay";

export const dynamic = "force-dynamic";

type PaymentEvent = { event: string; payload?: { payment?: { entity?: { id: string; order_id: string; amount: number; status: string } } } };

/**
 * Razorpay webhook (events: payment.captured, order.paid). Activates the plan even if the owner
 * closed the browser before checkout reported back. Set RAZORPAY_WEBHOOK_SECRET to enable.
 */
export async function POST(req: Request) {
  const keys = razorpayKeys();
  const body = await req.text();
  if (!keys?.webhookSecret || !(await validWebhookSignature(keys.webhookSecret, body, req.headers.get("x-razorpay-signature") ?? ""))) {
    return json({ error: "Invalid signature." }, 401);
  }
  try {
    const event = JSON.parse(body) as PaymentEvent;
    const payment = event.payload?.payment?.entity;
    if (!["payment.captured", "order.paid"].includes(event.event) || !payment?.order_id) return json({ ok: true });
    const request = await db().prepare("SELECT * FROM plan_requests WHERE gateway_order = ?").bind(payment.order_id).first<PlanRequest>();
    // Only activate for the exact amount the order was created for.
    if (request?.status === "checkout" && payment.amount === request.amount) {
      await activateRequest(request, { actor: "razorpay", paid: payment.amount / 100, reference: payment.id, note: "Paid online via Razorpay", gatewayPayment: payment.id, now: Date.now() });
    }
    return json({ ok: true });
  } catch {
    return json({ error: "Could not process event." }, 500);
  }
}
