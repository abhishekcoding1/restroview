<?php
/** Plans for /pricing, and owners buying a plan, an add-on or a service (UPI request or Razorpay checkout). */

/** Restaurants the signed-in user owns, with their plan and latest requests. */
function plans_owner_state(string $userId): array
{
    [$shops, $requests] = db_tx(fn () => [
        db_all("SELECT id, settings, plan, access_status, expiry_at, features, addons FROM shops WHERE owner_id = ? AND access_status <> 'removed' ORDER BY created_at", [$userId]),
        db_all(
            "SELECT r.* FROM plan_requests r JOIN shops s ON s.id = r.shop
             WHERE s.owner_id = ? AND r.status <> 'checkout' ORDER BY r.created_at DESC LIMIT 20",
            [$userId],
        ),
    ]);
    return [
        'shops' => array_map(function (array $r) {
            $f = featuresOf($r);
            return [
                'id' => $r['id'], 'name' => parseSettings($r['settings'])['name'], 'plan' => $r['plan'], 'status' => stateOf($r), 'expiryAt' => $r['expiry_at'], 'trial' => onTrial($r),
                // Modules this restaurant has now (plan + add-ons), and the add-ons bought separately.
                'features' => array_values(array_filter(FEATURE_KEYS, fn ($k) => !empty($f[$k]))), 'addons' => parseAddons($r['addons']),
            ];
        }, $shops),
        // gateway_key is a MySQL-only helper column (unique Razorpay order), not part of the TS rows.
        'requests' => array_map(function (array $r) { unset($r['gateway_key']); return $r; }, $requests),
    ];
}

/** Online checkout is offered when the Super Admin switched it on and the Razorpay keys are set. */
function plans_online_keys(array $pricing): ?array
{
    return !empty($pricing['payment']['online']) ? razorpayKeys() : null;
}

function handle_GET(Req $req): Response
{
    try {
        $pricing = loadPricing();
        $user = getUser();
        $owner = $user && !$user['isAdmin'] ? plans_owner_state($user['id']) : null;
        $published = (bool) $pricing['published'];
        return json([
            'published' => $pricing['published'],
            'plans' => $published ? array_values(array_filter($pricing['plans'], fn ($p) => !empty($p['active']))) : [],
            'addons' => $published ? obj((array) $pricing['addons']) : obj([]),
            'services' => $published ? array_values(array_filter($pricing['services'], fn ($s) => !empty($s['active']))) : [],
            'payment' => $published && $owner
                ? ['upi' => $pricing['payment']['upi'], 'name' => $pricing['payment']['name'], 'note' => $pricing['payment']['note'], 'qr' => platformQrUrl(), 'online' => (bool) plans_online_keys($pricing)]
                : null,
            'owner' => $owner,
        ]);
    } catch (Throwable) {
        return json(['error' => 'Could not load plans.'], 500);
    }
}

function plans_label(array $r): string
{
    if ($r['kind'] === 'addon') return $r['plan_name'] . ' add-on · ' . (isOneTime($r['plan_id']) ? 'one-time' : 'monthly');
    if ($r['kind'] === 'service') return $r['plan_name'] . ' · one-time';
    return $r['plan_name'] . ' plan · ' . $r['cycle'];
}

/** JS Math.round for the positive rupee → paise conversions here. */
function plans_paise(float|int $rupees): int
{
    return (int) floor($rupees * 100 + 0.5);
}

/** Starts a Razorpay checkout. The plan or add-on activates (a service is booked) once the payment is verified (confirm or webhook). */
function plans_checkout(array $pricing, array $user, string $shopId, array $request): Response
{
    $keys = plans_online_keys($pricing);
    if (!$keys) return json(['error' => 'Online payment is not available. Please pay by UPI.'], 409);
    if ($request['amount'] < 100) return json(['error' => 'This cannot be paid online.'], 400);
    $id = uid();
    $order = createOrder($keys, $request['amount'], $id, ['request' => $id, 'shop' => $shopId, 'plan' => $request['plan_name']]);
    db_run(
        "INSERT INTO plan_requests (id, shop, kind, plan_id, plan_name, cycle, amount, features, status, method, gateway_order, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'checkout', 'razorpay', ?, ?)",
        [$id, $shopId, $request['kind'], $request['plan_id'], $request['plan_name'], $request['cycle'], $request['amount'], $request['features'], $order['id'], now_ms()],
    );
    return json([
        'checkout' => [
            'key' => $keys['keyId'], 'order' => $order['id'], 'amount' => $order['amount'], 'currency' => $order['currency'], 'name' => $pricing['payment']['name'],
            'description' => plans_label($request), 'prefill' => ['name' => $user['name'], 'email' => $user['email'], 'contact' => $user['phone']],
        ],
    ]);
}

/** What the owner chose: a plan, an add-on module or a service, priced from today's pricing. Returns the request or an error message. */
function plans_chosen(array $pricing, array $p, string $shopId): array|string
{
    $base = ['shop' => $shopId, 'reference' => clean($p['reference'] ?? null, 80), 'note' => '', 'resolved_at' => 0];
    $kind = $p['kind'] ?? null;
    if ($kind === 'addon') {
        $key = clean($p['plan'] ?? null, 24);
        $addons = (array) $pricing['addons'];
        $price = in_array($key, FEATURE_KEYS, true) ? ($addons[$key] ?? 0) : 0;
        if (!$price) return 'This add-on is not sold separately.';
        $shop = db_first('SELECT features, addons, plan FROM shops WHERE id = ?', [$shopId]);
        // On the free trial everything may be on already: buying an add-on keeps it after the trial.
        $owned = $shop && (onTrial($shop) ? in_array($key, parseAddons($shop['addons']), true) : !empty(featuresOf($shop)[$key]));
        if ($owned) return FEATURE_INFO[$key]['name'] . ' is already switched on for this restaurant.';
        $needs = FEATURE_INFO[$key]['requires'] ?? null;
        if ($shop && $needs && empty(featuresOf($shop)[$needs])) return FEATURE_INFO[$key]['name'] . ' needs ' . FEATURE_INFO[$needs]['name'] . '. Choose a plan that includes it first.';
        return $base + ['kind' => 'addon', 'plan_id' => $key, 'plan_name' => FEATURE_INFO[$key]['name'], 'cycle' => 'monthly', 'amount' => plans_paise($price), 'features' => to_json([$key])];
    }
    if ($kind === 'service') {
        $want = clean($p['plan'] ?? null, 24);
        $s = null;
        foreach ($pricing['services'] as $x) if (!empty($x['active']) && $x['id'] === $want) { $s = $x; break; }
        if (!$s) return 'This service is no longer offered.';
        return $base + ['kind' => 'service', 'plan_id' => $s['id'], 'plan_name' => $s['name'], 'cycle' => 'monthly', 'amount' => plans_paise($s['price']), 'features' => '[]'];
    }
    $want = clean($p['plan'] ?? null, 24);
    $plan = null;
    foreach ($pricing['plans'] as $x) if (!empty($x['active']) && $x['id'] === $want) { $plan = $x; break; }
    if (!$plan) return 'This plan is no longer available.';
    $cycle = ($p['cycle'] ?? null) === 'yearly' ? 'yearly' : 'monthly';
    if ($cycle === 'yearly' && !$plan['yearly']) return 'Yearly billing is not offered for this plan.';
    if (!priceFor($plan, $cycle)) {
        // A free plan switches on at once. During the free trial it would only take features away.
        $shop = db_first('SELECT plan, access_status, expiry_at FROM shops WHERE id = ?', [$shopId]);
        if ($shop && in_array($shop['access_status'], ['suspended', 'rejected'], true)) return 'This restaurant is not available right now. Please contact RestroView.';
        if ($shop && onTrial($shop) && stateOf($shop) === 'Active') return "Your free trial is still running with every feature on. You can move to {$plan['name']} when it ends.";
        if ($shop && $shop['plan'] === $plan['id'] && stateOf($shop) === 'Active') return "This restaurant is already on {$plan['name']}.";
    }
    return $base + ['kind' => 'plan', 'plan_id' => $plan['id'], 'plan_name' => $plan['name'], 'cycle' => $cycle, 'amount' => plans_paise(priceFor($plan, $cycle)), 'features' => to_json(array_values($plan['features']))];
}

/** Verifies the payment Razorpay Checkout reports back, then activates the plan. Null when it went through. */
function plans_confirm(array $p, string $shopId): ?Response
{
    $keys = razorpayKeys();
    if (!$keys) return json(['error' => 'Online payment is not available.'], 409);
    $orderId = clean($p['order'] ?? null, 60);
    $paymentId = clean($p['payment'] ?? null, 60);
    $signature = clean($p['signature'] ?? null, 200);
    if (!validPaymentSignature($keys, $orderId, $paymentId, $signature)) return json(['error' => 'We could not verify this payment. If money was deducted, contact RestroView with the payment ID.'], 400);
    $request = db_first('SELECT * FROM plan_requests WHERE gateway_order = ? AND shop = ?', [$orderId, $shopId]);
    if (!$request) return json(['error' => 'Payment not found.'], 404);
    // A webhook may already have activated it; either way the plan is on.
    if ($request['status'] === 'checkout') {
        activateRequest($request, ['actor' => 'razorpay', 'paid' => $request['amount'] / 100, 'reference' => $paymentId, 'note' => 'Paid online via Razorpay', 'gatewayPayment' => $paymentId, 'now' => now_ms()]);
    }
    return null;
}

/** Owner buys a plan, an add-on or a service: manual UPI request (the Super Admin verifies) or Razorpay checkout (automatic). */
function handle_POST(Req $req): Response
{
    if (!sameOrigin($req)) return json(['error' => 'Invalid request origin.'], 403);
    $user = getUser();
    if (!$user) return json(['error' => 'Please sign in.'], 401);
    if ($user['isAdmin']) return json(['error' => 'Administrators assign plans from the Super Admin panel.'], 403);
    try {
        $p = $req->json();
        // TS: reading a property of null throws (→ 500); of any other non-object it is undefined.
        if ($p === null) throw new RuntimeException('Empty body');
        if (!is_array($p)) $p = [];
        $shopId = clean($p['shop'] ?? null, 40);
        $shop = db_first("SELECT id FROM shops WHERE id = ? AND owner_id = ? AND access_status <> 'removed'", [$shopId, $user['id']]);
        if (!$shop) return json(['error' => 'Choose one of your restaurants.'], 404);
        $action = $p['action'] ?? null;

        if ($action === 'cancel') {
            db_run("UPDATE plan_requests SET status = 'cancelled', resolved_at = ? WHERE id = ? AND shop = ? AND status = 'pending'", [now_ms(), clean($p['id'] ?? null, 40), $shopId]);
            return json(plans_owner_state($user['id']));
        }

        if ($action === 'confirm') return plans_confirm($p, $shopId) ?? json(plans_owner_state($user['id']) + ['activated' => true]);

        $pricing = loadPricing();
        if (!$pricing['published']) return json(['error' => 'Plans are not available yet.'], 409);
        $request = plans_chosen($pricing, $p, $shopId);
        if (is_string($request)) return json(['error' => $request], 400);

        if ($action === 'checkout') return plans_checkout($pricing, $user, $shopId, $request);

        $now = now_ms();
        if ($request['kind'] === 'plan' && $request['amount'] === 0) {
            // Free plan: no payment to verify, so it is activated straight away.
            $id = uid();
            db_run(
                "INSERT INTO plan_requests (id, shop, kind, plan_id, plan_name, cycle, amount, features, reference, created_at)
                 VALUES (?, ?, 'plan', ?, ?, 'monthly', 0, ?, '', ?)",
                [$id, $shopId, $request['plan_id'], $request['plan_name'], $request['features'], $now],
            );
            $row = db_first('SELECT * FROM plan_requests WHERE id = ?', [$id]);
            if ($row) activateRequest($row, ['actor' => $user['id'], 'paid' => 0, 'reference' => '', 'note' => 'Free plan chosen by the owner', 'now' => $now]);
            return json(plans_owner_state($user['id']) + ['activated' => true], 201);
        }
        // One open plan request per restaurant (a new choice replaces it); add-ons and services are one per item.
        db_tx(function () use ($request, $now, $shopId) {
            if ($request['kind'] === 'plan') {
                db_run("UPDATE plan_requests SET status = 'cancelled', resolved_at = ? WHERE shop = ? AND kind = 'plan' AND status = 'pending'", [$now, $shopId]);
            } else {
                db_run("UPDATE plan_requests SET status = 'cancelled', resolved_at = ? WHERE shop = ? AND kind = ? AND plan_id = ? AND status = 'pending'", [$now, $shopId, $request['kind'], $request['plan_id']]);
            }
            db_run(
                "INSERT INTO plan_requests (id, shop, kind, plan_id, plan_name, cycle, amount, features, reference, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                [uid(), $shopId, $request['kind'], $request['plan_id'], $request['plan_name'], $request['cycle'], $request['amount'], $request['features'], $request['reference'], $now],
            );
        });
        return json(plans_owner_state($user['id']), 201);
    } catch (Throwable) {
        return json(['error' => 'Could not complete this. Please try again.'], 500);
    }
}
