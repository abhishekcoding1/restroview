<?php
/** Super Admin panel: every restaurant, plan requests, payments, pricing and password resets. */

function admin_snapshot(): array
{
    [$shops, $payments, $events, $requests, $resets] = db_tx(fn () => [
        db_all('SELECT ' . SHOP_COLUMNS . ', u.email, u.phone FROM shops s JOIN users u ON u.id = s.owner_id ORDER BY s.created_at DESC'),
        db_all('SELECT id, shop, amount, recorded_at, expires_at, reference FROM subscription_payments ORDER BY recorded_at DESC LIMIT 500'),
        db_all('SELECT id, shop, action, recorded_at, note FROM access_events ORDER BY recorded_at DESC LIMIT 200'),
        db_all("SELECT * FROM plan_requests WHERE status <> 'checkout' ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, created_at DESC LIMIT 200"),
        // Owners who forgot their password (staff ask their own restaurant owner instead).
        admin_reset_requests(),
    ]);
    $keys = razorpayKeys();
    $pricing = loadPricing();
    // Add-on prices are a map: keep it a JSON object even when empty.
    if (is_array($pricing) && array_key_exists('addons', $pricing)) $pricing['addons'] = obj((array) $pricing['addons']);
    return [
        'businesses' => array_map(fn (array $r) => summarize($r, 'Owner', $r), $shops),
        'payments' => $payments,
        'events' => $events,
        'defaultFeatures' => parseFeatures(defaultFeatures()),
        'pricing' => $pricing,
        // gateway_key is a MySQL-only helper column (unique Razorpay order), not part of the TS rows.
        'requests' => array_map(function (array $r) { unset($r['gateway_key']); return $r; }, $requests),
        'resets' => $resets,
        'paymentQr' => platformQrUrl(),
        // Whether the Razorpay keys (and webhook secret) are set in the config.
        'gateway' => ['ready' => (bool) $keys, 'webhook' => (bool) ($keys && $keys['webhookSecret'] !== '')],
    ];
}

/**
 * Owners who asked for a password reset, with the names of their restaurants joined by ", "
 * (TS: GROUP_CONCAT(json_extract(s.settings, '$.name'), ', '), null when there are none).
 */
function admin_reset_requests(): array
{
    $rows = db_all(
        "SELECT u.id, u.name, u.email, u.phone, r.requested_at
         FROM reset_requests r JOIN users u ON u.id = r.user_id WHERE u.created_by = '' AND u.is_admin = 0 ORDER BY r.requested_at DESC LIMIT 100",
    );
    foreach ($rows as &$row) {
        $names = [];
        foreach (db_all('SELECT s.settings FROM shops s WHERE s.owner_id = ?', [$row['id']]) as $s) {
            $settings = json_decode((string) $s['settings'], true);
            $name = is_array($settings) ? ($settings['name'] ?? null) : null;
            if ($name === null) continue;
            $names[] = is_bool($name) ? ($name ? '1' : '0') : (is_array($name) ? to_json($name) : js_string($name));
        }
        $row['shops'] = $names ? implode(', ', $names) : null;
    }
    unset($row);
    return $rows;
}

/** JS truthiness of a JSON value. */
function admin_truthy(mixed $v): bool
{
    return !($v === null || $v === false || $v === '' || $v === 0 || $v === 0.0 || (is_float($v) && is_nan($v)));
}

/** JS `Number(p[key])`: NaN when the key is missing (undefined). */
function admin_number(array $p, string $key): float
{
    return array_key_exists($key, $p) ? js_number($p[$key]) : NAN;
}

/** JS `Math.round(x)`. */
function admin_round(float|int $x): int
{
    return (int) floor($x + 0.5);
}

/** Activates a plan from an owner's request, or assigns one directly with a new request. */
function admin_activate_plan(array $p, string $adminId, int $now, string $note): Response
{
    $request = admin_truthy($p['request'] ?? null) ? db_first('SELECT * FROM plan_requests WHERE id = ?', [clean($p['request'], 40)]) : null;
    if (admin_truthy($p['request'] ?? null) && (!$request || $request['status'] !== 'pending')) return json(['error' => 'This request is no longer pending.'], 409);
    $shopId = $request['shop'] ?? clean($p['id'] ?? null, 40);
    if (!db_first('SELECT id FROM shops WHERE id = ?', [$shopId])) return json(['error' => 'Business not found.'], 404);
    $paid = !array_key_exists('paidAmount', $p) || $p['paidAmount'] === '' ? ($request ? $request['amount'] / 100 : NAN) : js_number($p['paidAmount']);
    if (!$request) {
        $want = clean($p['plan'] ?? null, 24);
        $plan = null;
        foreach (loadPricing()['plans'] as $x) if ($x['id'] === $want) { $plan = $x; break; }
        if (!$plan) return json(['error' => 'Choose a plan.'], 400);
        $cycle = ($p['cycle'] ?? null) === 'yearly' ? 'yearly' : 'monthly';
        if ($cycle === 'yearly' && !$plan['yearly']) return json(['error' => 'Yearly billing is not set for this plan.'], 400);
        $request = [
            'id' => uid(), 'shop' => $shopId, 'plan_id' => $plan['id'], 'plan_name' => $plan['name'], 'cycle' => $cycle, 'amount' => admin_round(priceFor($plan, $cycle) * 100),
            'features' => to_json(array_values($plan['features'])), 'status' => 'pending', 'reference' => '', 'note' => '', 'created_at' => $now, 'resolved_at' => 0, 'method' => 'upi',
        ];
        db_run(
            "INSERT INTO plan_requests (id, shop, plan_id, plan_name, cycle, amount, features, reference, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, '', ?)",
            [$request['id'], $shopId, $request['plan_id'], $request['plan_name'], $request['cycle'], $request['amount'], $request['features'], $now],
        );
    }
    $received = is_float($paid) && is_nan($paid) ? $request['amount'] / 100 : $paid;
    if (!is_finite($received) || $received < 0 || $received > 1000000) return json(['error' => 'Enter a valid amount received.'], 400);
    $reference = clean($p['reference'] ?? null, 150);
    $done = activateRequest($request, ['actor' => $adminId, 'paid' => $received, 'reference' => $reference !== '' ? $reference : $request['reference'], 'note' => $note, 'now' => $now]);
    if (!$done) return json(['error' => 'This request is no longer pending.'], 409);
    return json(admin_snapshot());
}

function admin_require(): ?array
{
    $user = getUser();
    return $user && $user['isAdmin'] ? $user : null;
}

function handle_GET(Req $req): Response
{
    if (!admin_require()) return json(['error' => 'Super Admin access required.'], 403);
    try {
        return json(admin_snapshot());
    } catch (Throwable) {
        return json(['error' => 'Could not load platform records.'], 500);
    }
}

function handle_POST(Req $req): Response
{
    if (!sameOrigin($req)) return json(['error' => 'Invalid request origin.'], 403);
    $admin = admin_require();
    if (!$admin) return json(['error' => 'Super Admin access required.'], 403);
    try {
        $p = $req->json();
        // TS: reading a property of null throws (→ 500); of any other non-object it is undefined.
        if ($p === null) throw new RuntimeException('Empty body');
        if (!is_array($p)) $p = [];
        $id = clean($p['id'] ?? null, 40);
        $action = clean($p['action'] ?? null, 25);
        $note = clean($p['note'] ?? null, 300);
        $now = now_ms();

        if ($action === 'resetLink' || $action === 'dismissReset') {
            // Answers an owner's forgotten-password request with a one-time link the admin sends them.
            $user = db_first("SELECT id, email, phone, name FROM users WHERE id = ? AND is_admin = 0 AND created_by = ''", [clean($p['user'] ?? null, 40)]);
            if (!$user) return json(['error' => 'Account not found.'], 404);
            if ($action === 'dismissReset') {
                db_run('DELETE FROM reset_requests WHERE user_id = ?', [$user['id']]);
                return json(admin_snapshot());
            }
            $link = issueResetLink($req, $user['id'], $admin['id']);
            return json(admin_snapshot() + ['resetLink' => $link + ['name' => $user['name'], 'email' => $user['email'], 'phone' => $user['phone']]]);
        }

        if ($action === 'defaultFeatures') {
            db_run(
                "INSERT INTO platform_settings (`key`, value) VALUES ('default_features', ?) ON DUPLICATE KEY UPDATE value = VALUES(value)",
                [to_json(sanitizeFeatures($p['features'] ?? null))],
            );
            return json(admin_snapshot());
        }

        if ($action === 'paymentQr') {
            // RestroView's own UPI scanner, shown to owners paying for a plan.
            $qr = is_string($p['qr'] ?? null) ? $p['qr'] : '';
            if ($qr !== '' && !isValidImage($qr)) return json(['error' => 'Scanner must be a PNG, JPG or WebP under 180 KB.'], 400);
            db_run("INSERT INTO platform_settings (`key`, value) VALUES ('payment_qr', ?) ON DUPLICATE KEY UPDATE value = VALUES(value)", [$qr]);
            return json(admin_snapshot());
        }

        if ($action === 'pricing') {
            $pricing = sanitizePricing($p['pricing'] ?? null);
            if (is_string($pricing)) return json(['error' => $pricing], 400);
            if (!empty($pricing['payment']['online']) && !razorpayKeys()) return json(['error' => 'Add your Razorpay keys before turning on online payments.'], 400);
            savePricing($pricing);
            return json(admin_snapshot());
        }

        if ($action === 'declinePlan') {
            $done = db_run("UPDATE plan_requests SET status = 'declined', note = ?, resolved_at = ? WHERE id = ? AND status = 'pending'", [$note, $now, clean($p['request'] ?? null, 40)]);
            if (!$done) return json(['error' => 'This request is no longer pending.'], 409);
            return json(admin_snapshot());
        }

        if ($action === 'activatePlan') return admin_activate_plan($p, $admin['id'], $now, $note);

        if ($action === 'addon') {
            // Give one restaurant a module outside its plan, or take that add-on back.
            $feature = array_key_exists('feature', $p) ? js_string($p['feature']) : 'undefined';
            if (!in_array($feature, FEATURE_KEYS, true)) return json(['error' => 'Choose a module.'], 400);
            $shop = db_first('SELECT addons FROM shops WHERE id = ?', [$id]);
            if (!$shop) return json(['error' => 'Business not found.'], 404);
            $current = parseAddons($shop['addons']);
            $on = ($p['on'] ?? null) === true;
            $next = $on
                ? array_values(array_unique([...$current, $feature]))
                : array_values(array_filter($current, fn ($k) => $k !== $feature));
            db_tx(function () use ($next, $id, $now, $feature, $on, $admin) {
                db_run('UPDATE shops SET addons = ?, version = version + 1 WHERE id = ?', [to_json($next), $id]);
                db_run(
                    "INSERT INTO access_events (id, shop, action, recorded_at, note, actor) VALUES (?, ?, 'add-on', ?, ?, ?)",
                    [uid(), $id, $now, FEATURE_INFO[$feature]['name'] . ' add-on ' . ($on ? 'given' : 'removed'), $admin['id']],
                );
            });
            return json(admin_snapshot());
        }

        if ($action === 'setPlan') {
            $shop = db_first('SELECT * FROM shops WHERE id = ?', [$id]);
            if (!$shop) return json(['error' => 'Business not found.'], 404);
            $pricing = loadPricing();
            $planId = clean($p['plan'] ?? null, 24);
            $plan = null;
            foreach ($pricing['plans'] as $x) if ($x['id'] === $planId) { $plan = $x; break; }
            if ($planId !== '' && !$plan) return json(['error' => 'Choose a plan.'], 400);
            $after = $plan ? planFeatures($plan['features']) : parseFeatures(defaultFeatures());
            $change = describeChange(ownFeatures($shop), $after);
            $eventNote = implode(' · ', array_filter([$plan ? $plan['name'] : 'No plan (default features)', $change], fn ($s) => $s !== '' && $s !== null));
            db_tx(function () use ($plan, $after, $id, $now, $eventNote, $admin) {
                db_run('UPDATE shops SET plan = ?, features = ?, version = version + 1 WHERE id = ?', [$plan['id'] ?? '', to_json($after), $id]);
                db_run("INSERT INTO access_events (id, shop, action, recorded_at, note, actor) VALUES (?, ?, 'plan changed', ?, ?, ?)", [uid(), $id, $now, $eventNote, $admin['id']]);
            });
            return json(admin_snapshot());
        }

        $row = db_first('SELECT * FROM shops WHERE id = ?', [$id]);
        if (!$row) return json(['error' => 'Business not found.'], 404);

        if ($action === 'resetPassword') {
            $owner = db_first('SELECT id, email, is_admin FROM users WHERE id = ?', [$row['owner_id']]);
            if (!$owner || $owner['is_admin']) return json(['error' => "This account's password cannot be reset here."], 400);
            $password = temporaryPassword();
            $hash = hashPassword($password);
            db_tx(function () use ($hash, $owner, $id, $now, $admin) {
                db_run('UPDATE users SET password_hash = ? WHERE id = ?', [$hash, $owner['id']]);
                db_run("INSERT INTO access_events (id, shop, action, recorded_at, note, actor) VALUES (?, ?, 'password reset', ?, '', ?)", [uid(), $id, $now, $admin['id']]);
                db_run('DELETE FROM reset_requests WHERE user_id = ?', [$owner['id']]);
            });
            destroyAllSessions($owner['id']);
            return json(admin_snapshot() + ['credentials' => ['email' => $owner['email'], 'password' => $password]]);
        }

        $status = $row['access_status'];
        $expiry = $row['expiry_at'];
        $fee = $row['monthly_fee'];
        $payment = null;

        if ($action === 'approve' || $action === 'renew') {
            if ($action === 'approve' && $status === 'active') return json(['error' => 'Business is already approved. Use renewal.'], 409);
            if ($action === 'renew' && $status === 'pending') return json(['error' => 'Approve this business first.'], 409);
            $expiry = dayEndIndia(js_string($p['expiry'] ?? ''));
            $monthly = admin_number($p, 'monthlyFee');
            if (!is_finite($expiry) || $expiry <= $now || !is_finite($monthly) || $monthly < 0 || $monthly > 1000000) {
                return json(['error' => 'Enter a future expiry date and a valid monthly fee.'], 400);
            }
            $fee = admin_round($monthly * 100);
            $status = 'active';
            if (($p['recordPayment'] ?? null) === true) {
                $paid = admin_number($p, 'paidAmount');
                if (!is_finite($paid) || $paid <= 0 || $paid > 1000000) return json(['error' => 'Enter a positive payment amount.'], 400);
                $payment = [uid(), $id, admin_round($paid * 100), $now, $expiry, clean($p['reference'] ?? null, 150), $admin['id']];
            }
        } elseif ($action === 'reject') {
            if ($status !== 'pending') return json(['error' => 'Only pending applications can be rejected.'], 409);
            $status = 'rejected';
        } elseif ($action === 'suspend') {
            if ($status !== 'active') return json(['error' => 'Only approved businesses can be suspended.'], 409);
            $status = 'suspended';
        } elseif ($action === 'remove') {
            $status = 'removed';
        } else {
            return json(['error' => 'Unknown action.'], 400);
        }

        db_tx(function () use ($status, $expiry, $fee, $note, $id, $action, $now, $admin, $payment) {
            db_run('UPDATE shops SET access_status = ?, expiry_at = ?, monthly_fee = ?, review_note = ?, version = version + 1 WHERE id = ?', [$status, $expiry, $fee, $note, $id]);
            db_run('INSERT INTO access_events (id, shop, action, recorded_at, note, actor) VALUES (?, ?, ?, ?, ?, ?)', [uid(), $id, $action, $now, $note, $admin['id']]);
            if ($payment) {
                db_run('INSERT INTO subscription_payments (id, shop, amount, recorded_at, expires_at, reference, recorded_by) VALUES (?, ?, ?, ?, ?, ?, ?)', $payment);
            }
        });
        return json(admin_snapshot());
    } catch (Throwable) {
        return json(['error' => 'Could not update the business. Please refresh and try again.'], 500);
    }
}
