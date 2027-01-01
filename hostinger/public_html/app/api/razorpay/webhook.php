<?php
/**
 * Razorpay webhook (events: payment.captured, order.paid). Activates the plan even if the owner
 * closed the browser before checkout reported back. Set RAZORPAY_WEBHOOK_SECRET to enable.
 */

function handle_POST(Req $req): Response
{
    $keys = razorpayKeys();
    $body = $req->text();
    if (!$keys || $keys['webhookSecret'] === '' || !validWebhookSignature($keys['webhookSecret'], $body, $req->header('X-Razorpay-Signature') ?? '')) {
        return json(['error' => 'Invalid signature.'], 401);
    }
    try {
        $event = json_decode($body, true, 512, JSON_THROW_ON_ERROR);
        // TS: `event.payload` on null throws; on other non-objects it is undefined.
        if ($event === null) throw new RuntimeException('Empty event');
        $payload = is_array($event) ? ($event['payload'] ?? null) : null;
        $paymentObj = is_array($payload) ? ($payload['payment'] ?? null) : null;
        $payment = is_array($paymentObj) ? ($paymentObj['entity'] ?? null) : null;
        if (!is_array($payment)) $payment = null;
        $name = is_array($event) ? ($event['event'] ?? null) : null;
        $orderId = $payment['order_id'] ?? null;
        if (!in_array($name, ['payment.captured', 'order.paid'], true) || !webhook_truthy($orderId)) return json(['ok' => true]);
        $request = db_first('SELECT * FROM plan_requests WHERE gateway_order = ?', [$orderId]);
        // Only activate for the exact amount the order was created for.
        $amount = $payment['amount'] ?? null;
        if ($request && $request['status'] === 'checkout' && (is_int($amount) || is_float($amount)) && $amount == $request['amount']) {
            $paymentId = js_string($payment['id'] ?? null);
            activateRequest($request, ['actor' => 'razorpay', 'paid' => $amount / 100, 'reference' => $paymentId, 'note' => 'Paid online via Razorpay', 'gatewayPayment' => $paymentId, 'now' => now_ms()]);
        }
        return json(['ok' => true]);
    } catch (Throwable) {
        return json(['error' => 'Could not process event.'], 500);
    }
}

/** JS truthiness of a JSON value. */
function webhook_truthy(mixed $v): bool
{
    return !($v === null || $v === false || $v === '' || $v === 0 || $v === 0.0 || (is_float($v) && is_nan($v)));
}
