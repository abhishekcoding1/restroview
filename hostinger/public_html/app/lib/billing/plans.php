<?php
/**
 * Plan activation (port of lib/billing/plans.ts), shared by the Super Admin panel (manual UPI
 * payments) and Razorpay checkout.
 *
 * Activation = ['actor' => admin user id or "razorpay", 'paid' => rupees (0 records no payment),
 *               'reference' => string, 'note' => string, 'gatewayPayment' => ?string, 'now' => epoch ms]
 */

const PLANS_DAY = 86400000;

function plans_ist_date(int|float $t): string
{
    return gmdate('Y-m-d', (int) floor(($t + 19800000) / 1000));
}

/** "Turned on: Visit rewards · Turned off: Staff accounts" */
function describeChange(array $before, array $after): string
{
    $on = [];
    $off = [];
    foreach (FEATURE_KEYS as $k) {
        if (empty($before[$k]) && !empty($after[$k])) $on[] = FEATURE_INFO[$k]['name'];
        if (!empty($before[$k]) && empty($after[$k])) $off[] = FEATURE_INFO[$k]['name'];
    }
    $parts = array_filter([$on ? 'Turned on: ' . implode(', ', $on) : '', $off ? 'Turned off: ' . implode(', ', $off) : ''], fn ($x) => $x !== '');
    return implode(' · ', $parts);
}

/**
 * Whether the request is still open, locking its row for the rest of the transaction. Stands in for
 * the TS `EXISTS (SELECT 1 FROM plan_requests WHERE id = ? AND status IN ('pending', 'checkout'))`
 * guard on every statement (MySQL cannot use that guard on an UPDATE of plan_requests itself).
 */
function plans_request_open(string $requestId): bool
{
    $row = db_first("SELECT status FROM plan_requests WHERE id = ? FOR UPDATE", [$requestId]);
    return $row !== null && in_array($row['status'], ['pending', 'checkout'], true);
}

/** Closing the request is what makes the other statements run only once. Returns whether it closed it. */
function plans_close_request(array $request, array $a): bool
{
    return db_run(
        "UPDATE plan_requests SET status = 'activated', note = ?, resolved_at = ?, gateway_payment = ? WHERE id = ? AND status IN ('pending', 'checkout')",
        [$a['note'], $a['now'], $a['gatewayPayment'] ?? '', $request['id']],
    ) > 0;
}

/**
 * Activates a plan request: switches on exactly the plan's features, approves the restaurant,
 * extends access by the billing cycle, records the payment and closes the restaurant's other
 * open requests. Runs as one transaction and only once; returns false when the request was
 * already resolved (for example a Razorpay webhook arriving after the browser confirmed).
 */
function activateRequest(array $request, array $a): bool
{
    $row = db_first('SELECT * FROM shops WHERE id = ?', [$request['shop']]);
    if (!$row) return false;
    $kind = $request['kind'] ?? null;
    if ($kind === 'addon' || $kind === 'service') return plans_activate_extra($request, $row, $a);
    $yearly = ($request['cycle'] ?? '') === 'yearly';
    // A free plan never runs out. A paid plan starts after the current paid period (or trial), but
    // straight away when moving up from a free plan.
    $free = (float) $request['amount'] === 0.0;
    $from = max($a['now'], $row['access_status'] === 'active' && $row['expiry_at'] < FREE_FOREVER ? $row['expiry_at'] : 0);
    $expiry = $free ? FREE_FOREVER : dayEndIndia(plans_ist_date($from + ($yearly ? 365 : 30) * PLANS_DAY));
    $fee = (int) model_round($yearly ? $request['amount'] / 12 : $request['amount']);
    // Use the plan as it is defined today; fall back to what it included when requested.
    $current = null;
    foreach (loadPricing()['plans'] as $x) if ($x['id'] === $request['plan_id']) { $current = $x; break; }
    $after = planFeatures($current['features'] ?? json_decode((string) $request['features'], true, 512, JSON_THROW_ON_ERROR));
    $change = describeChange(ownFeatures($row), $after);
    $note = implode(' · ', array_filter([$request['plan_name'] . ' · ' . ($yearly ? 'yearly' : 'monthly'), $change], fn ($x) => $x !== ''));

    return db_tx(function () use ($request, $a, $expiry, $fee, $after, $note) {
        if (!plans_request_open($request['id'])) return false;
        db_run(
            'UPDATE shops SET access_status = \'active\', expiry_at = ?, monthly_fee = ?, features = ?, plan = ?, review_note = ?, version = version + 1 WHERE id = ?',
            [$expiry, $fee, to_json($after), $request['plan_id'], $a['note'], $request['shop']],
        );
        db_run(
            "INSERT INTO access_events (id, shop, action, recorded_at, note, actor) VALUES (?, ?, 'plan activated', ?, ?, ?)",
            [uid(), $request['shop'], $a['now'], $note, $a['actor']],
        );
        db_run(
            "UPDATE plan_requests SET status = 'cancelled', resolved_at = ? WHERE shop = ? AND kind = 'plan' AND status = 'pending' AND id <> ?",
            [$a['now'], $request['shop'], $request['id']],
        );
        if ($a['paid'] > 0) {
            db_run(
                'INSERT INTO subscription_payments (id, shop, amount, recorded_at, expires_at, reference, recorded_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
                [uid(), $request['shop'], (int) model_round($a['paid'] * 100), $a['now'], $expiry, ($a['reference'] ?? '') !== '' ? $a['reference'] : $request['plan_name'] . ' plan', $a['actor']],
            );
        }
        return plans_close_request($request, $a);
    });
}

/**
 * Activates an add-on (switches that one module on, on top of the plan) or confirms a service
 * order (e.g. website development, delivered by the RestroView team). Records the payment.
 */
function plans_activate_extra(array $request, array $row, array $a): bool
{
    $addon = ($request['kind'] ?? null) === 'addon';
    $key = (string) $request['plan_id'];
    if ($addon && !in_array($key, FEATURE_KEYS, true)) return false;
    return db_tx(function () use ($request, $row, $a, $addon, $key) {
        if (!plans_request_open($request['id'])) return false;
        if ($addon) {
            $next = array_values(array_unique([...parseAddons($row['addons'] ?? null), $key]));
            db_run('UPDATE shops SET addons = ?, version = version + 1 WHERE id = ?', [to_json($next), $request['shop']]);
        }
        db_run(
            'INSERT INTO access_events (id, shop, action, recorded_at, note, actor) VALUES (?, ?, ?, ?, ?, ?)',
            [uid(), $request['shop'], $addon ? 'add-on' : 'service', $a['now'], $addon ? FEATURE_INFO[$key]['name'] . ' add-on bought' : $request['plan_name'] . ' ordered', $a['actor']],
        );
        if ($a['paid'] > 0) {
            $reference = ($a['reference'] ?? '') !== '' ? $a['reference'] : ($addon ? $request['plan_name'] . ' add-on' : $request['plan_name']);
            db_run(
                'INSERT INTO subscription_payments (id, shop, amount, recorded_at, expires_at, reference, recorded_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
                [uid(), $request['shop'], (int) model_round($a['paid'] * 100), $a['now'], $row['expiry_at'], $reference, $a['actor']],
            );
        }
        return plans_close_request($request, $a);
    });
}
