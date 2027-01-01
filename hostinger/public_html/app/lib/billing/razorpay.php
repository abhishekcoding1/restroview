<?php
/**
 * Razorpay checkout for plan purchases (owners paying RestroView). Restaurants' guests never go
 * through a gateway: they pay the restaurant's own UPI directly.
 * Enable by setting RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in app/config.php.
 */

/**
 * The configured keys, or null when online checkout is not set up.
 * @return array{keyId: string, keySecret: string, webhookSecret: string}|null
 */
function razorpayKeys(): ?array
{
    $keyId = trim((string) config('RAZORPAY_KEY_ID', ''));
    $keySecret = trim((string) config('RAZORPAY_KEY_SECRET', ''));
    if ($keyId === '' || $keySecret === '') return null;
    return ['keyId' => $keyId, 'keySecret' => $keySecret, 'webhookSecret' => trim((string) config('RAZORPAY_WEBHOOK_SECRET', ''))];
}

/**
 * Creates an order for `amount` paise. Razorpay enforces this amount at checkout.
 * @param array<string, string> $notes
 * @return array{id: string, amount: int, currency: string, status: string}
 */
function createOrder(array $keys, int $amount, string $receipt, array $notes): array
{
    $body = to_json(['amount' => $amount, 'currency' => 'INR', 'receipt' => mb_substr($receipt, 0, 40), 'notes' => obj($notes)]);
    $ch = curl_init('https://api.razorpay.com/v1/orders');
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => $body,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Authorization: Basic ' . base64_encode($keys['keyId'] . ':' . $keys['keySecret'])],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 10,
        CURLOPT_TIMEOUT => 30,
    ]);
    $res = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    $error = curl_error($ch);
    curl_close($ch);
    if ($res === false) throw new RuntimeException('Razorpay order failed: ' . $error);
    if ($status < 200 || $status > 299) throw new RuntimeException("Razorpay order failed ($status)");
    $order = json_decode((string) $res, true, 64, JSON_THROW_ON_ERROR);
    if (!is_array($order)) throw new RuntimeException('Razorpay order failed: unexpected reply');
    return $order;
}

function razorpay_hmac_hex(string $secret, string $message): string
{
    return hash_hmac('sha256', $message, $secret);
}

/** Checks the signature Razorpay Checkout returns after a successful payment. */
function validPaymentSignature(array $keys, string $orderId, string $paymentId, string $signature): bool
{
    return hash_equals(razorpay_hmac_hex($keys['keySecret'], "$orderId|$paymentId"), $signature);
}

/** Checks the X-Razorpay-Signature header of a webhook call against its raw body. */
function validWebhookSignature(string $secret, string $body, string $signature): bool
{
    return $secret !== '' && hash_equals(razorpay_hmac_hex($secret, $body), $signature);
}
