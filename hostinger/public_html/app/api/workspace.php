<?php
/**
 * /api/workspace (TS: app/api/workspace/route.ts).
 * GET ?table=…   a guest's table menu and visit (public, via the table QR token)
 * GET ?sales=…   the sales report of one restaurant (owner and managers)
 * GET            the signed-in person's restaurants
 * POST           guest actions (with `token`) and staff / owner actions (with `shop`)
 */

/** A message the visitor should see (TS: `class UserError`). Shown with status 400. */
final class WorkspaceUserError extends RuntimeException
{
}

/** TS: `fail(message)`. */
function ws_fail(string $message): never
{
    throw new WorkspaceUserError($message);
}

const WS_FRESH_AFTER = 3 * 60 * 60 * 1000; // a phone that paid this long ago starts a new visit
const WS_ABANDONED_AFTER = 12 * 60 * 60 * 1000; // an unpaid visit this old is left for staff; the phone starts over
const WS_UNAVAILABLE = 'This restaurant is currently unavailable. Please contact RestroView.';
const WS_UPI_RE = '/^[A-Za-z0-9_.\-]{2,}@[a-z][A-Za-z0-9_.\-]*$/iD';

/* ---------- small JS-like helpers ---------- */

/** Rejects actions for features the Super Admin has turned off for this restaurant. */
function ws_need(mixed $on, string $feature): void
{
    if (!$on) ws_fail("$feature is not enabled for this restaurant.");
}

/** JS truthiness for values that came from JSON or the database. */
function ws_truthy(mixed $v): bool
{
    if (is_string($v)) return $v !== '';
    if (is_float($v)) return $v != 0.0 && !is_nan($v);
    if (is_array($v) || is_object($v)) return true;
    return (bool) $v;
}

/** `a || b` for strings (PHP's ?: would also skip "0"). */
function ws_or(string $a, string $b): string
{
    return $a !== '' ? $a : $b;
}

/** A number as JSON.stringify writes it: whole numbers without ".0". */
function ws_jsnum(int|float $n): int|float
{
    return is_float($n) && is_finite($n) && floor($n) == $n && abs($n) < 9007199254740992 ? (int) $n : $n;
}

function ws_is_int(float $n): bool
{
    return is_finite($n) && floor($n) == $n;
}

/** JS `Number(p[key])`: NaN when the key is missing (undefined), like the TS version. */
function ws_number(mixed $p, string $key): float
{
    return is_array($p) && array_key_exists($key, $p) ? js_number($p[$key]) : NAN;
}

/** TS: `num(v, min, max, fallback)`. */
function ws_num(mixed $p, string $key, float $min, float $max, float $fallback): float
{
    $n = ws_number($p, $key);
    return is_finite($n) ? max($min, min($max, $n)) : $fallback;
}

/** Index of the first list entry `$match` accepts, or -1 (TS: findIndex). */
function ws_index(array $list, callable $match): int
{
    foreach (array_values($list) as $i => $v) if ($match($v)) return $i;
    return -1;
}

/** First match or null (TS: find). */
function ws_find(array $list, callable $match): ?array
{
    foreach ($list as $v) if ($match($v)) return is_array($v) ? $v : null;
    return null;
}

/** JS `str.replace("#", with)`: only the first one. */
function ws_replace_first(string $search, string $with, string $subject): string
{
    $at = strpos($subject, $search);
    return $at === false ? $subject : substr_replace($subject, $with, $at, strlen($search));
}

/** `toLocaleString("en-IN", { maximumFractionDigits: 2 })`, e.g. 1,23,456.5 */
function ws_inr(float $n): string
{
    if (is_nan($n)) return 'NaN';
    if (is_infinite($n)) return $n > 0 ? '∞' : '-∞';
    $neg = $n < 0;
    $a = abs($n);
    $text = json_encode($a); // shortest form that reads back as the same number, like JS
    if (!preg_match('/^(\d+)(?:\.(\d+))?$/', $text, $m)) $m = [0, ...explode('.', number_format($a, 2, '.', '') . '')];
    $int = $m[1];
    $frac = $m[2] ?? '';
    if (strlen($frac) > 2) {
        $up = $frac[2] >= '5';
        $digits = $int . substr($frac, 0, 2);
        if ($up) {
            for ($i = strlen($digits) - 1; $i >= 0; $i--) {
                if ($digits[$i] === '9') { $digits[$i] = '0'; continue; }
                $digits[$i] = chr(ord($digits[$i]) + 1);
                break;
            }
            if ($i < 0) $digits = '1' . $digits;
        }
        $int = substr($digits, 0, -2);
        $frac = substr($digits, -2);
    }
    $frac = rtrim($frac, '0');
    $int = ltrim($int, '0');
    if ($int === '') $int = '0';
    if (strlen($int) > 3) {
        $head = substr($int, 0, -3);
        $head = strrev(implode(',', str_split(strrev($head), 2)));
        $int = $head . ',' . substr($int, -3);
    }
    return ($neg ? '-' : '') . $int . ($frac !== '' ? '.' . $frac : '');
}

function ws_rupees(mixed $n): string
{
    $v = js_number($n);
    return '₹' . ws_inr(is_nan($v) || $v == 0 ? 0.0 : $v);
}

/** JS encodeURIComponent. */
function ws_encode_uri_component(string $s): string
{
    return strtr(rawurlencode($s), ['%21' => '!', '%2A' => '*', '%27' => "'", '%28' => '(', '%29' => ')']);
}

function ws_guest_url(mixed $token): string
{
    return '/?t=' . ws_encode_uri_component(js_string($token));
}

/** Same order number the dashboard shows. */
function ws_short(string $id): string
{
    return strtoupper(mb_substr($id, 0, 5));
}

/** Keeps only the keys that exist (JSON.stringify leaves out undefined ones). */
function ws_pick(array $a, array $keys): array
{
    $out = [];
    foreach ($keys as $k) if (array_key_exists($k, $a)) $out[$k] = $a[$k];
    return $out;
}

/* ---------- customer (public, via table QR token) ---------- */

/**
 * Resolves a table QR token. Customers can only use approved restaurants; the owner of a
 * pending restaurant may open its menu as a preview while setting it up.
 */
function ws_lookup(string $token): array
{
    $link = db_first('SELECT shop FROM table_links WHERE token = ?', [mb_substr($token, 0, 40)]);
    if (!$link) ws_fail('This table link is invalid.');
    $row = getShop($link['shop']) ?? ws_fail('Restaurant not found.');
    $preview = false;
    if (!isActive($row)) {
        $user = stateOf($row) === 'Pending' ? getUser() : null;
        if (!$user || $user['id'] !== $row['owner_id']) ensureActive($row);
        $preview = true;
    }
    $settings = parseSettings($row['settings']);
    $index = ws_index($settings['tables'], fn ($t) => is_array($t) && ($t['token'] ?? null) === $token);
    if ($index < 0) ws_fail('This table is no longer available.');
    $table = array_values($settings['tables'])[$index];
    // On a plan with a table limit (the free plan), only the first tables take orders.
    if (ws_truthy($row['plan'] ?? null) && !onTrial($row)) {
        $limit = tableLimit(loadPricing(), $row);
        if ($limit && $index >= $limit) ws_fail("This table's QR code is not active on the restaurant's current plan. Please order with the staff.");
    }
    return ['row' => $row, 'settings' => $settings, 'table' => $table, 'preview' => $preview];
}

/**
 * Each phone has its own visit (and bill), so a new guest never sees someone else's order.
 * A visit is shown only while it is going on: once it is paid and rated, the next scan
 * (`fresh`) starts a clean visit, so nobody sees an old bill, not even the same guest.
 */
function ws_resolve_session(string $shop, array $table, string $session, bool $fresh = false): string
{
    $v = db_first(
        'SELECT b.status, b.paid_at, r.stars, (SELECT MAX(created_at) FROM orders WHERE shop = ? AND table_id = ? AND session = ?) AS last_order
         FROM (SELECT 1 AS one) AS x LEFT JOIN bills b ON b.shop = ? AND b.table_id = ? AND b.session = ? LEFT JOIN ratings r ON r.bill = b.id',
        [$shop, $table['id'], $session, $shop, $table['id'], $session],
    );
    $now = now_ms();
    $status = $v['status'] ?? null;
    $done = $status === 'Paid' && (($fresh && ws_truthy($v['stars'])) || (int) ($v['paid_at'] ?? 0) < $now - WS_FRESH_AFTER);
    $abandoned = $status !== 'Paid' && ws_truthy($v['last_order'] ?? null) && (int) $v['last_order'] < $now - WS_ABANDONED_AFTER;
    return $done || $abandoned ? uid() . substr(uid(), 0, 12) : $session;
}

/** The visit's orders and bill. */
function ws_visit(string $shop, array $table, string $session): array
{
    return db_tx(function () use ($shop, $table, $session) {
        $orders = db_all('SELECT * FROM orders WHERE shop = ? AND table_id = ? AND session = ? ORDER BY created_at', [$shop, $table['id'], $session]);
        $bills = db_all('SELECT b.*, r.stars AS rating FROM bills b LEFT JOIN ratings r ON r.bill = b.id WHERE b.shop = ? AND b.table_id = ? AND b.session = ?', [$shop, $table['id'], $session]);
        return ['orders' => array_map('toOrder', $orders), 'bills' => array_map('toBill', $bills)];
    });
}

/** Issues the visit's bill (once). Invoice numbers run 1, 2, 3… per restaurant; MAX()+1 in one statement keeps them unique. */
function ws_create_bill(array $row, array $settings, array $table, string $session, array $orders, int $now): array
{
    $taxes = taxConfigOf($settings);
    $breakdown = computeBill($taxes, itemsTotal($orders));
    $id = uid();
    $prefix = js_string($taxes['invoicePrefix'] ?? '');
    $made = db_run(
        "INSERT IGNORE INTO bills (id, shop, table_id, session, amount, breakdown, invoice_no, invoice, created_at)
         SELECT ?, ?, ?, ?, ?, ?, COALESCE(MAX(invoice_no), 0) + 1,
                CONCAT(?, LPAD(COALESCE(MAX(invoice_no), 0) + 1, GREATEST(4, CHAR_LENGTH(COALESCE(MAX(invoice_no), 0) + 1)), '0')), ?
         FROM bills WHERE shop = ?",
        [$id, $row['id'], $table['id'], $session, $breakdown['total'], to_json($breakdown), $prefix !== '' ? $prefix : 'INV-', $now, $row['id']],
    );
    return ['id' => $id, 'total' => $breakdown['total'], 'made' => $made > 0];
}

function ws_public_view(array $row, array $s, array $table, string $session, bool $preview): array
{
    $f = featuresOf($row);
    $upiLive = guestUpiLive($f['upi'], $s, ws_truthy($row['has_pay_qr'] ?? null));
    // Recipes are the restaurant's own business: guests get the menu without them.
    $menu = [];
    foreach ($s['menu'] as $m) {
        if (!is_array($m) || !ws_truthy($m['available'] ?? null)) continue;
        unset($m['recipe']);
        $menu[] = $m ?: obj([]);
    }
    return array_merge([
        'session' => $session, 'id' => $row['id'], 'name' => $s['name'], 'logo' => $f['branding'] ? logoUrl($row) : '', 'accent' => $f['branding'] ? $s['accent'] : DEFAULT_ACCENT,
        'address' => $s['address'], 'phone' => $s['phone'], 'taxes' => taxConfigOf($s),
        // Guests pay at the counter. With the UPI & QR payments add-on they may also pay the restaurant's UPI directly.
        // The owner can switch UPI off at any time; guests then only see the counter.
        'upi' => $upiLive ? $s['upi'] : '', 'payQr' => $upiLive ? payQrUrl($row) : '',
        'rewardVisits' => $s['rewardVisits'], 'rewardDiscount' => $s['rewardDiscount'],
        'menu' => $menu,
        'features' => ['ordering' => $f['ordering'], 'billing' => $f['billing'], 'loyalty' => rewardsLive($f['loyalty'], $s), 'upi' => $upiLive], 'preview' => $preview,
        'table' => obj(ws_pick($table, ['id', 'name', 'seats', 'token'])),
    ], ws_visit($row['id'], $table, $session));
}

function ws_mobile(mixed $v): string
{
    $digits = substr((string) preg_replace('/\D/', '', js_string($v)), -10);
    return preg_match('/^[6-9]\d{9}$/D', $digits) ? $digits : ws_fail('Enter a valid 10-digit mobile number.');
}

function ws_customer_action(array $p): array
{
    ['row' => $row, 'settings' => $settings, 'table' => $table, 'preview' => $preview] = ws_lookup(clean($p['token'] ?? null, 40));
    $session = ws_resolve_session($row['id'], $table, clean($p['session'] ?? null, 80));
    if (mb_strlen($session) < 16) ws_fail('Invalid session. Please rescan the QR code.');
    ['orders' => $orders, 'bills' => $bills] = ws_visit($row['id'], $table, $session);
    $bill = $bills[0] ?? null;
    $now = now_ms();
    $f = featuresOf($row);
    $action = $p['action'] ?? null;
    if ($action === 'order') ws_need($f['ordering'], 'Ordering');
    elseif ($action === 'bill' || $action === 'rate') ws_need($f['billing'], 'Billing');
    elseif ($action === 'payment') ws_need(guestUpiLive($f['upi'], $settings, ws_truthy($row['has_pay_qr'] ?? null)), 'UPI & QR payments');
    elseif ($action === 'stamp' || $action === 'loyalty') ws_need(rewardsLive($f['loyalty'], $settings), 'Visit rewards');

    switch (is_string($action) ? $action : '') {
        case 'order': {
            if ($bill) ws_fail('The bill for this visit has already been requested.');
            $items = isset($p['items']) && is_array($p['items']) && array_is_list($p['items']) ? $p['items'] : [];
            if (!$items || count($items) > 50) ws_fail('Please choose items from the menu.');
            $lines = [];
            foreach ($items as $i) {
                $itemId = is_array($i) ? ($i['id'] ?? null) : null;
                $m = ws_find($settings['menu'], fn ($x) => is_array($x) && ($x['id'] ?? null) === $itemId && ws_truthy($x['available'] ?? null));
                $qty = ws_number($i, 'qty');
                if (!$m || !ws_is_int($qty) || $qty < 1 || $qty > 30) ws_fail('One of the items is no longer available.');
                $lines[] = ['id' => $m['id'], 'name' => $m['name'], 'qty' => (int) $qty, 'price' => $m['price']];
            }
            $orderId = uid();
            db_run('INSERT INTO orders (id, shop, table_id, session, items, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
                [$orderId, $row['id'], $table['id'], $session, to_json($lines), clean($p['note'] ?? null, 300), $now]);
            if (!$preview) {
                pushStaff($row['id'], ['Owner', ...STAFF_ROLES], [
                    'title' => 'New order · ' . js_string($table['name'] ?? null),
                    'body' => implode(', ', array_map(fn ($l) => $l['qty'] . '× ' . js_string($l['name']), $lines)),
                    'tag' => 'order-' . $orderId, 'url' => '/dashboard',
                ]);
            }
            break;
        }
        case 'bill':
            if (!$bill) {
                if (!$orders) ws_fail('Place an order before requesting the bill.');
                $made = ws_create_bill($row, $settings, $table, $session, $orders, $now);
                if ($made['made'] && !$preview) {
                    pushStaff($row['id'], BILL_ALERT_ROLES, ['title' => 'Bill generated · ' . js_string($table['name'] ?? null), 'body' => ws_rupees($made['total']) . ' · collect at the counter', 'tag' => 'bill-' . $made['id'], 'url' => '/dashboard']);
                }
            }
            break;
        case 'payment': {
            // UPI & QR payments add-on: the guest paid the restaurant's UPI and says so. The owner or a
            // manager checks their UPI app and confirms; until then the bill waits in Verification.
            if (($bill['status'] ?? null) === 'Paid') ws_fail('This bill is already paid.');
            if (!$orders) ws_fail('Place an order first.');
            foreach ($orders as $o) if ($o['status'] !== 'Served') ws_fail('Please pay once all your food is served.');
            $id = $bill['id'] ?? '';
            $amount = $bill['amount'] ?? 0;
            if (!$bill) {
                $made = ws_create_bill($row, $settings, $table, $session, $orders, $now);
                $id = $made['id'];
                $amount = $made['total'];
            }
            $claimed = db_tx(function () use ($row, $table, $session) {
                $c = db_first("SELECT id, amount FROM bills WHERE shop = ? AND table_id = ? AND session = ? AND status = 'Requested' FOR UPDATE", [$row['id'], $table['id'], $session]);
                if ($c) db_run("UPDATE bills SET status = 'Verification', method = 'UPI' WHERE id = ?", [$c['id']]);
                return $c;
            });
            if ($claimed) {
                $id = $claimed['id'];
                $amount = $claimed['amount'];
            }
            if ($claimed && !$preview) {
                pushStaff($row['id'], BILL_ALERT_ROLES, ['title' => 'UPI payment to check · ' . js_string($table['name'] ?? null), 'body' => ws_rupees($amount) . ' · confirm it in your UPI app, then mark paid.', 'tag' => 'bill-' . $id, 'url' => '/dashboard']);
            }
            break;
        }
        case 'rate': {
            // Every paid bill gets one rating; the guest must give it before collecting a stamp.
            if (!$bill || $bill['status'] !== 'Paid') ws_fail('You can rate your visit once the bill is paid.');
            $stars = ws_number($p, 'stars');
            if (!ws_is_int($stars) || $stars < 1 || $stars > 5) ws_fail('Choose 1 to 5 stars.');
            db_run('INSERT IGNORE INTO ratings (bill, shop, table_id, stars, comment, created_at) VALUES (?, ?, ?, ?, ?, ?)',
                [$bill['id'], $row['id'], $table['id'], (int) $stars, clean($p['comment'] ?? null, 300), $now]);
            break;
        }
        case 'stamp': {
            $customer = ws_mobile($p['customer'] ?? null);
            if (!ws_truthy($bill['rating'] ?? null)) ws_fail('Please rate your visit first.');
            $claim = db_run("UPDATE bills SET claimed = 1 WHERE id = ? AND status = 'Paid' AND claimed = 0", [$bill['id'] ?? '']);
            if (!$claim) ws_fail('A visit stamp can be claimed once, after payment is confirmed.');
            $res = db_tx(function () use ($row, $customer) {
                db_run('INSERT INTO loyalty (shop, customer, stamps) VALUES (?, ?, 1) ON DUPLICATE KEY UPDATE stamps = stamps + 1', [$row['id'], $customer]);
                return db_first('SELECT stamps FROM loyalty WHERE shop = ? AND customer = ?', [$row['id'], $customer]);
            });
            return ['shop' => ws_public_view($row, $settings, $table, $session, $preview), 'stamps' => (int) ($res['stamps'] ?? 1)];
        }
        case 'loyalty': {
            $res = db_first('SELECT stamps FROM loyalty WHERE shop = ? AND customer = ?', [$row['id'], ws_mobile($p['customer'] ?? null)]);
            return ['stamps' => (int) ($res['stamps'] ?? 0)];
        }
        default:
            ws_fail('Unknown action.');
    }
    return ws_public_view($row, $settings, $table, $session, $preview);
}

/* ---------- staff and owner ---------- */

function ws_role_in(array $row, array $user): string
{
    if ($row['owner_id'] === $user['id']) return 'Owner';
    $m = db_first('SELECT role FROM members WHERE shop = ? AND user_id = ?', [$row['id'], $user['id']]);
    return $m['role'] ?? ws_fail('You do not have access to this restaurant.');
}

/**
 * Applies an edit to the shop settings with optimistic locking, retrying on concurrent edits.
 * `$edit(array &$settings)` changes the settings and returns a change:
 * ['logo' => …] to replace the logo too, ['after' => [callables]] run afterwards in one
 * transaction (TS: db.batch), ['result' => …] returned to the caller.
 */
function ws_edit_settings(string $id, callable $edit): mixed
{
    for ($attempt = 0; $attempt < 4; $attempt++) {
        $row = getShop($id) ?? ws_fail('Restaurant not found.');
        if (!canSetUp($row)) ws_fail(WS_UNAVAILABLE);
        $settings = parseSettings($row['settings']);
        $change = $edit($settings);
        $json = to_json($settings);
        $changed = array_key_exists('logo', $change)
            ? db_run('UPDATE shops SET settings = ?, logo = ?, version = version + 1 WHERE id = ? AND version = ?', [$json, $change['logo'], $id, $row['version']])
            : db_run('UPDATE shops SET settings = ?, version = version + 1 WHERE id = ? AND version = ?', [$json, $id, $row['version']]);
        if ($changed) {
            if (!empty($change['after'])) {
                db_tx(function () use ($change) {
                    foreach ($change['after'] as $statement) $statement();
                });
            }
            return $change['result'] ?? null;
        }
    }
    ws_fail('Someone else is editing this restaurant. Please try again.');
}

function ws_staff_action(array $p, array $user): array
{
    $row = getShop(clean($p['shop'] ?? null, 40)) ?? ws_fail('Restaurant not found.');
    $role = ws_role_in($row, $user);
    if (!canOpen($row, $role)) ws_fail($role !== 'Owner' && isActive($row) ? 'Staff access is turned off for this restaurant.' : WS_UNAVAILABLE);
    $features = featuresOf($row);
    $id = clean($p['id'] ?? null, 40);
    $extra = null;
    $action = $p['action'] ?? null;

    if ($action === 'status') {
        ws_need($features['ordering'], 'Ordering');
        $status = $p['status'] ?? null;
        if (!is_string($status) || !in_array($status, ORDER_STATUSES, true)) ws_fail('Invalid order status.');
        $changed = db_tx(function () use ($id, $row, $status) {
            $c = db_first('SELECT table_id, session, items, stock_used FROM orders WHERE id = ? AND shop = ? AND status <> ? FOR UPDATE', [$id, $row['id'], $status]);
            if ($c) db_run('UPDATE orders SET status = ? WHERE id = ? AND shop = ?', [$status, $id, $row['id']]);
            return $c;
        });
        // Once the kitchen takes the order on, its dishes' ingredients come off stock (once per order).
        if ($changed && $features['inventory'] && $status !== 'New' && !$changed['stock_used']) ws_take_stock($row, $id, (string) $changed['items']);
        if ($changed) {
            $s = parseSettings($row['settings']);
            $t = ws_find($s['tables'], fn ($x) => is_array($x) && ($x['id'] ?? null) === $changed['table_id']);
            $msg = GUEST_ALERTS[$status] ?? null;
            if ($msg && $t) pushGuests($row['id'], $changed['session'], ['title' => $msg[0] . ' · ' . js_string($s['name']), 'body' => ws_replace_first('#', '#' . ws_short($id), $msg[1]), 'tag' => 'order-' . $id, 'url' => ws_guest_url($t['token'] ?? null)]);
            if ($status === 'Ready') pushStaff($row['id'], READY_ALERT_ROLES, ['title' => 'Ready to serve · ' . js_string($t['name'] ?? 'Table'), 'body' => 'Order #' . ws_short($id) . ' is ready.', 'tag' => 'order-' . $id, 'url' => '/dashboard'], $user['id']);
        }
    } elseif ($action === 'collect') {
        // Payment taken at the counter for a visit: issues its bill if the guest has not, then marks it paid.
        ws_need($features['billing'], 'Billing');
        if (!canDo($role, 'confirm')) ws_fail('Only the owner or a manager can mark a bill paid.');
        $settings = parseSettings($row['settings']);
        $tableId = clean($p['table'] ?? null, 40);
        $table = ws_find($settings['tables'], fn ($t) => is_array($t) && ($t['id'] ?? null) === $tableId) ?? ws_fail('This table no longer exists.');
        $session = clean($p['session'] ?? null, 80);
        ['orders' => $orders, 'bills' => $bills] = ws_visit($row['id'], $table, $session);
        if (!$orders) ws_fail('Nothing to collect for this visit.');
        if (($bills[0]['status'] ?? null) === 'Paid') ws_fail('This bill is already paid.');
        if (!$bills) ws_create_bill($row, $settings, $table, $session, $orders, now_ms());
        $paid = db_tx(function () use ($row, $table, $session) {
            $b = db_first("SELECT id, amount, method, status FROM bills WHERE shop = ? AND table_id = ? AND session = ? AND status <> 'Paid' FOR UPDATE", [$row['id'], $table['id'], $session]);
            if (!$b) return null;
            $method = $b['status'] === 'Verification' && $b['method'] !== '' ? $b['method'] : 'Counter';
            db_run("UPDATE bills SET status = 'Paid', method = ?, paid_at = ? WHERE id = ?", [$method, now_ms(), $b['id']]);
            return ['id' => $b['id'], 'amount' => $b['amount'], 'method' => $method];
        });
        if ($paid) {
            pushGuests($row['id'], $session, ['title' => 'Payment received · ' . js_string($settings['name']), 'body' => 'Thank you for dining with us.', 'tag' => 'bill-' . $paid['id'], 'url' => ws_guest_url($table['token'] ?? null)]);
            pushStaff($row['id'], BILL_ALERT_ROLES, ['title' => 'Bill paid · ' . js_string($table['name'] ?? null), 'body' => ws_rupees($paid['amount']) . ' ' . ($paid['method'] === 'UPI' ? 'by UPI' : 'at the counter') . '.', 'tag' => 'bill-' . $paid['id'], 'url' => '/dashboard'], $user['id']);
        }
        $extra = ['notice' => $paid ? js_string($table['name'] ?? null) . ' · ' . ws_rupees($paid['amount']) . ' received' : 'Already paid'];
    } elseif ($action === 'confirm') {
        ws_need($features['billing'], 'Billing');
        // Guests pay at the counter; the owner or a manager marks the bill paid here.
        if (!canDo($role, 'confirm')) ws_fail('Only the owner or a manager can mark a bill paid.');
        $paid = db_tx(function () use ($id, $row) {
            $b = db_first("SELECT table_id, session, amount, method FROM bills WHERE id = ? AND shop = ? AND status <> 'Paid' FOR UPDATE", [$id, $row['id']]);
            if (!$b) return null;
            $b['method'] = $b['method'] === '' ? 'Counter' : $b['method'];
            db_run("UPDATE bills SET status = 'Paid', paid_at = ?, method = ? WHERE id = ? AND shop = ?", [now_ms(), $b['method'], $id, $row['id']]);
            return $b;
        });
        if ($paid) {
            $s = parseSettings($row['settings']);
            $t = ws_find($s['tables'], fn ($x) => is_array($x) && ($x['id'] ?? null) === $paid['table_id']);
            if ($t) pushGuests($row['id'], $paid['session'], ['title' => 'Payment confirmed · ' . js_string($s['name']), 'body' => 'Thank you for dining with us.', 'tag' => 'bill-' . $id, 'url' => ws_guest_url($t['token'] ?? null)]);
            pushStaff($row['id'], BILL_ALERT_ROLES, ['title' => 'Bill paid · ' . js_string($t['name'] ?? 'Table'), 'body' => ws_rupees($paid['amount']) . ' via ' . ($paid['method'] !== '' ? $paid['method'] : 'Cash') . '.', 'tag' => 'bill-' . $id, 'url' => '/dashboard'], $user['id']);
        }
    } else {
        // Owners can do everything; staff only what their role allows (see ROLE_ACTIONS).
        if (!canDo($role, js_string($action))) ws_fail('Only the restaurant owner can change this.');
        $extra = ws_owner_action($p, $row, $user, $id, $features);
    }
    $fresh = getShop($row['id']);
    $workspace = loadWorkspace($fresh, $role);
    return array_merge(is_object($workspace) ? get_object_vars($workspace) : $workspace, is_array($extra) ? $extra : []);
}

/** Restaurant management actions. Staff reach only the ones their role allows. */
function ws_owner_action(array $p, array $row, array $owner, string $id, array $features): ?array
{
    $action = $p['action'] ?? null;
    if (in_array($action, ['addStaff', 'editStaff', 'removeStaff', 'resetStaffPassword'], true)) ws_need($features['staff'], 'Staff accounts');
    if ($action === 'redeem' || $action === 'rewards') ws_need($features['loyalty'], 'Visit rewards');
    if ($action === 'redeem' && (parseSettings($row['settings'])['rewardsOn'] ?? null) === false) ws_fail('Visit rewards are switched off. Switch them on in Settings to redeem a reward.');

    switch (is_string($action) ? $action : '') {
        case 'branding':
            return ws_edit_settings($row['id'], function (array &$s) use ($p, $features) {
                $s['name'] = ws_or(clean($p['name'] ?? null), js_string($s['name'] ?? null));
                $s['ownerName'] = clean($p['ownerName'] ?? null);
                $s['address'] = clean($p['address'] ?? null, 200);
                $s['phone'] = clean($p['phone'] ?? null, 20);
                if ($features['upi']) {
                    $upi = clean($p['upi'] ?? null, 100);
                    if ($upi !== '' && !preg_match(WS_UPI_RE, $upi)) ws_fail('Enter a valid UPI ID, like yourshop@okaxis.');
                    $s['upi'] = $upi;
                }
                if ($features['loyalty']) {
                    $s['rewardVisits'] = (int) floor(ws_num($p, 'rewardVisits', 1, 50, 10));
                    $s['rewardDiscount'] = ws_jsnum(ws_num($p, 'rewardDiscount', 0, 100, 20));
                }
                if (!$features['branding']) return [];
                if (isValidAccent($p['accent'] ?? null)) $s['accent'] = js_string($p['accent']);
                $logo = isset($p['logo']) && is_string($p['logo']) ? $p['logo'] : null;
                if ($logo === '') return ['logo' => ''];
                if ($logo !== null && str_starts_with($logo, 'data:')) {
                    if (!isValidImage($logo)) ws_fail('Logo must be a PNG, JPG or WebP under 180 KB.');
                    return ['logo' => $logo];
                }
                return [];
            });

        case 'paymentQr': {
            // The restaurant's own UPI scanner (UPI & QR payments add-on). Guests pay the restaurant directly; RestroView never handles it.
            ws_need($features['upi'], 'UPI & QR payments');
            if (!canSetUp($row)) ws_fail(WS_UNAVAILABLE);
            $qr = isset($p['qr']) && is_string($p['qr']) ? $p['qr'] : '';
            if ($qr !== '' && !isValidImage($qr)) ws_fail('Scanner must be a PNG, JPG or WebP under 180 KB.');
            db_run('UPDATE shops SET pay_qr = ?, version = version + 1 WHERE id = ?', [$qr, $row['id']]);
            return [];
        }

        case 'rewards': {
            // The owner's on/off switch for visit rewards. Guests' stamps stay saved while it is off.
            $on = ($p['on'] ?? null) === true;
            ws_edit_settings($row['id'], function (array &$s) use ($on) {
                $s['rewardsOn'] = $on;
                return [];
            });
            return ['notice' => $on ? 'Visit rewards are on. Guests collect a stamp on every paid visit.' : "Visit rewards are off. Guests' stamps are kept for when you switch them back on."];
        }

        case 'upiSetup': {
            // The owner's on/off switch for guest UPI payments. Switching on needs somewhere to pay:
            // a UPI ID or a scanner, which can be sent in the same request.
            ws_need($features['upi'], 'UPI & QR payments');
            if (!canSetUp($row)) ws_fail(WS_UNAVAILABLE);
            $on = ($p['on'] ?? null) === true;
            $upi = isset($p['upi']) && is_string($p['upi']) ? clean($p['upi'], 100) : null;
            if ($upi !== null && $upi !== '' && !preg_match(WS_UPI_RE, $upi)) ws_fail('Enter a valid UPI ID, like yourshop@okaxis.');
            $qr = isset($p['qr']) && is_string($p['qr']) ? $p['qr'] : null;
            if ($qr !== null && $qr !== '' && !isValidImage($qr)) ws_fail('Scanner must be a PNG, JPG or WebP under 180 KB.');
            $hasScanner = $qr !== null ? $qr !== '' : ws_truthy($row['has_pay_qr'] ?? null);
            $settings = parseSettings($row['settings']);
            if ($on && !(ws_truthy($upi ?? ($settings['upi'] ?? null)) || $hasScanner)) ws_fail('Add your UPI ID or upload your scanner to switch on UPI payments.');
            if ($qr !== null) db_run('UPDATE shops SET pay_qr = ?, version = version + 1 WHERE id = ?', [$qr, $row['id']]);
            ws_edit_settings($row['id'], function (array &$s) use ($upi, $on) {
                if ($upi !== null) $s['upi'] = $upi;
                $s['upiOn'] = $on;
                return [];
            });
            return ['notice' => $on ? 'UPI payments are on. Guests can pay you by UPI or at the counter.' : 'UPI payments are off. Guests pay at the counter.'];
        }

        case 'taxes':
            ws_need($features['billing'], 'Billing');
            return ws_edit_settings($row['id'], function (array &$s) use ($p) {
                $cfg = sanitizeTaxes($p['taxes'] ?? null);
                if (is_string($cfg)) ws_fail($cfg);
                $s['taxes'] = $cfg;
                return [];
            });

        case 'addTable': {
            // One named table, or many at once ("Table 03" … "Table 102"), each with its own QR code.
            $limit = tableLimit(loadPricing(), $row);
            return ws_edit_settings($row['id'], function (array &$s) use ($p, $limit, $row) {
                $have = count($s['tables']);
                $count = (int) floor(ws_num($p, 'count', 1, MAX_TABLES, 1));
                if ($limit && $have + $count > $limit) {
                    $left = max(0, $limit - $have);
                    ws_fail($left ? "Your plan includes $limit tables, so you can add $left more. Upgrade your plan for more tables." : "Your plan includes $limit tables. Upgrade your plan to add more.");
                }
                $room = MAX_TABLES - $have;
                if ($room <= 0) ws_fail('You can have up to ' . MAX_TABLES . ' tables.');
                if ($count > $room) ws_fail("You can add $room more table" . ($room === 1 ? '' : 's') . ' (limit ' . MAX_TABLES . ').');
                $taken = [];
                foreach ($s['tables'] as $t) $taken[mb_strtolower(js_string(is_array($t) ? ($t['name'] ?? null) : null))] = true;
                $names = [];
                $named = $count === 1 ? clean($p['name'] ?? null, 40) : '';
                if ($named !== '') {
                    if (isset($taken[mb_strtolower($named)])) ws_fail('A table with this name already exists.');
                    $names[] = $named;
                } else {
                    for ($n = 1; count($names) < $count; $n++) {
                        $name = 'Table ' . str_pad((string) $n, 2, '0', STR_PAD_LEFT);
                        if (!isset($taken[mb_strtolower($name)])) $names[] = $name;
                    }
                }
                $tables = array_map(fn ($name) => ['id' => uid(), 'name' => $name, 'seats' => 0, 'token' => uid()], $names);
                array_push($s['tables'], ...$tables);
                return [
                    'after' => [function () use ($tables, $row) {
                        foreach (array_chunk($tables, 100) as $chunk) {
                            $params = [];
                            foreach ($chunk as $t) array_push($params, $t['token'], $row['id']);
                            db_run('INSERT INTO table_links (token, shop) VALUES ' . implode(', ', array_fill(0, count($chunk), '(?, ?)')), $params);
                        }
                    }],
                    'result' => ['notice' => count($tables) === 1 ? $tables[0]['name'] . ' and its QR code are ready' : count($tables) . ' tables and QR codes created'],
                ];
            });
        }

        case 'removeTable':
            return ws_edit_settings($row['id'], function (array &$s) use ($id, $row) {
                $table = ws_find($s['tables'], fn ($t) => is_array($t) && ($t['id'] ?? null) === $id) ?? ws_fail('Table not found.');
                $s['tables'] = array_values(array_filter($s['tables'], fn ($t) => !(is_array($t) && ($t['id'] ?? null) === $id)));
                return ['after' => [fn () => db_run('DELETE FROM table_links WHERE token = ? AND shop = ?', [$table['token'] ?? null, $row['id']])]];
            });

        case 'menu': {
            $price = ws_number($p, 'price');
            $name = clean($p['name'] ?? null);
            if ($name === '' || !is_finite($price) || $price < 0 || $price > 100000) ws_fail('Enter a valid item name and price.');
            // photo: undefined keeps the current one, "" removes it, a data URL replaces it.
            $photo = isset($p['photo']) && is_string($p['photo']) ? $p['photo'] : null;
            if ($photo !== null && $photo !== '' && !isValidImage($photo)) ws_fail('Food photo must be a PNG, JPG or WebP under 180 KB.');
            return ws_edit_settings($row['id'], function (array &$s) use ($p, $id, $name, $price, $photo, $row) {
                $s['menu'] = array_values($s['menu']);
                $i = ws_index($s['menu'], fn ($x) => is_array($x) && ($x['id'] ?? null) === $id);
                $before = $i >= 0 && is_array($s['menu'][$i]) ? $s['menu'][$i] : null;
                $item = [
                    'id' => $before['id'] ?? uid(), 'name' => $name, 'category' => ws_or(clean($p['category'] ?? null, 40), 'Other'), 'price' => ws_jsnum(floor($price * 100 + 0.5) / 100),
                    'description' => clean($p['description'] ?? null, 200), 'available' => $before !== null ? ($before['available'] ?? null) : (($p['available'] ?? null) !== false),
                    'photo' => $photo === null ? ($before['photo'] ?? '') : ($photo !== '' ? substr(uid(), 0, 10) : ''),
                ];
                if ($before !== null && !array_key_exists('available', $before)) unset($item['available']); // undefined stays out of the JSON
                if ($before !== null && is_array($before['recipe'] ?? null) && $before['recipe']) $item['recipe'] = $before['recipe'];
                if ($before !== null) $s['menu'][$i] = $item;
                elseif (count($s['menu']) >= 500) ws_fail('You can add up to 500 menu items.');
                else $s['menu'][] = $item;
                if ($photo === null) return [];
                return [
                    'after' => [$photo !== ''
                        ? fn () => db_run('INSERT INTO menu_images (shop, item, image) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE image = VALUES(image)', [$row['id'], $item['id'], $photo])
                        : fn () => db_run('DELETE FROM menu_images WHERE shop = ? AND item = ?', [$row['id'], $item['id']])],
                ];
            });
        }

        case 'toggleMenu':
            return ws_edit_settings($row['id'], function (array &$s) use ($id) {
                $s['menu'] = array_values($s['menu']);
                $i = ws_index($s['menu'], fn ($x) => is_array($x) && ($x['id'] ?? null) === $id);
                if ($i >= 0) $s['menu'][$i]['available'] = !ws_truthy($s['menu'][$i]['available'] ?? null);
                return [];
            });

        case 'deleteMenu':
            return ws_edit_settings($row['id'], function (array &$s) use ($id, $row) {
                $s['menu'] = array_values(array_filter($s['menu'], fn ($x) => !(is_array($x) && ($x['id'] ?? null) === $id)));
                return ['after' => [fn () => db_run('DELETE FROM menu_images WHERE shop = ? AND item = ?', [$row['id'], $id])]];
            });

        case 'addStaff': {
            $email = normalizeEmail($p['email'] ?? null);
            $name = clean($p['name'] ?? null);
            $role = array_key_exists('role', $p) ? js_string($p['role']) : 'undefined';
            if ($name === '' || !validEmail($email) || !in_array($role, STAFF_ROLES, true)) ws_fail("Enter the staff member's name, a valid email and a role.");
            if ($email === $owner['email']) ws_fail('You are already the owner of this restaurant.');
            $existing = db_first('SELECT id FROM users WHERE email = ?', [$email]);
            $userId = $existing['id'] ?? null;
            $password = null;
            $statements = [];
            if (!$userId) {
                $password = js_string($p['password'] ?? null);
                if ($password === '') $password = temporaryPassword();
                if (!validPassword($password)) ws_fail('Staff password must be at least 8 characters.');
                $userId = uid();
                $hash = hashPassword($password);
                $now = now_ms();
                $statements[] = fn () => db_run('INSERT INTO users (id, email, name, password_hash, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)', [$userId, $email, $name, $hash, $owner['id'], $now]);
            }
            $memberId = uid();
            $statements[] = fn () => db_run('INSERT INTO members (id, shop, user_id, role) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE role = VALUES(role)', [$memberId, $row['id'], $userId, $role]);
            db_tx(function () use ($statements) {
                foreach ($statements as $statement) $statement();
            });
            return $password !== null ? ['credentials' => ['email' => $email, 'password' => $password]] : ['notice' => 'Existing account added. They can sign in with their own password.'];
        }

        case 'editStaff': {
            // Role can always change. Name and email only for logins the owner created; people with
            // their own RestroView account manage those themselves.
            $role = array_key_exists('role', $p) ? js_string($p['role']) : 'undefined';
            if (!in_array($role, STAFF_ROLES, true)) ws_fail('Choose a role.');
            $member = db_first('SELECT u.id AS user_id, u.email, u.created_by, u.is_admin FROM members m JOIN users u ON u.id = m.user_id WHERE m.id = ? AND m.shop = ?', [$id, $row['id']]);
            if (!$member) ws_fail('Staff member not found.');
            $statements = [fn () => db_run('UPDATE members SET role = ? WHERE id = ? AND shop = ?', [$role, $id, $row['id']])];
            $own = $member['created_by'] === $owner['id'] && !$member['is_admin'];
            if ($own) {
                $name = clean($p['name'] ?? null);
                $email = normalizeEmail($p['email'] ?? null);
                if ($name === '' || !validEmail($email)) ws_fail("Enter the staff member's name and a valid email.");
                if ($email === $owner['email']) ws_fail('This is your own email. Use a different one for staff.');
                if ($email !== $member['email'] && db_first('SELECT id FROM users WHERE email = ? AND id <> ?', [$email, $member['user_id']])) {
                    ws_fail('This email is already used by another RestroView account.');
                }
                $statements[] = fn () => db_run('UPDATE users SET name = ?, email = ? WHERE id = ?', [$name, $email, $member['user_id']]);
            }
            db_tx(function () use ($statements) {
                foreach ($statements as $statement) $statement();
            });
            return ['notice' => $own ? 'Staff details saved' : 'Role updated. This person manages their own name and email.'];
        }

        case 'clearOrder':
        case 'clearServed': {
            // Takes served orders off the live board. They stay in the sales history.
            ws_need($features['ordering'], 'Ordering');
            $changes = $action === 'clearOrder'
                ? db_run("UPDATE orders SET cleared = 1 WHERE id = ? AND shop = ? AND status = 'Served'", [$id, $row['id']])
                : db_run("UPDATE orders SET cleared = 1 WHERE shop = ? AND status = 'Served' AND cleared = 0", [$row['id']]);
            if ($action === 'clearOrder' && !$changes) ws_fail('Only served orders can be removed.');
            return ['notice' => $action === 'clearOrder' ? 'Order removed from the board' : "$changes served order" . ($changes === 1 ? '' : 's') . ' cleared'];
        }

        case 'removeStaff':
            db_run('DELETE FROM members WHERE id = ? AND shop = ?', [$id, $row['id']]);
            return null;

        case 'resetStaffPassword': {
            // Owners may only reset accounts they created themselves, never independent accounts.
            $member = db_first('SELECT u.id, u.email FROM members m JOIN users u ON u.id = m.user_id WHERE m.id = ? AND m.shop = ? AND u.created_by = ? AND u.is_admin = 0', [$id, $row['id'], $owner['id']]);
            if (!$member) ws_fail('This staff member manages their own account and must change the password themselves.');
            $password = temporaryPassword();
            $hash = hashPassword($password);
            db_tx(function () use ($hash, $member) {
                db_run('UPDATE users SET password_hash = ? WHERE id = ?', [$hash, $member['id']]);
                db_run('DELETE FROM reset_requests WHERE user_id = ?', [$member['id']]);
            });
            destroyAllSessions($member['id']);
            return ['credentials' => ['email' => $member['email'], 'password' => $password]];
        }

        case 'dismissReset':
            db_run('DELETE FROM reset_requests WHERE user_id IN (SELECT user_id FROM members WHERE id = ? AND shop = ?)', [$id, $row['id']]);
            return ['notice' => 'Request dismissed'];

        case 'stockSave': {
            // Add an ingredient, or edit its name, unit, alert level and (optionally) the stock counted now.
            ws_need($features['inventory'], 'Inventory & recipes');
            $name = clean($p['name'] ?? null, 40);
            $unit = array_key_exists('unit', $p) ? js_string($p['unit']) : 'undefined';
            if ($name === '') ws_fail("Enter the ingredient's name.");
            if (!in_array($unit, UNIT_KEYS, true)) ws_fail('Choose a unit.');
            $lowAt = ws_jsnum(ws_num($p, 'lowAt', 0, 1000000, 0));
            $stock = !array_key_exists('stock', $p) || $p['stock'] === '' ? null : ws_jsnum(ws_num($p, 'stock', 0, 1000000, 0));
            $clash = db_first('SELECT id FROM inventory WHERE shop = ? AND lower(name) = lower(?) AND id <> ?', [$row['id'], $name, $id]);
            if ($clash) ws_fail("$name is already in your stock list.");
            $now = now_ms();
            if ($id !== '') {
                $changes = db_run('UPDATE inventory SET name = ?, unit = ?, low_at = ?, stock = COALESCE(?, stock), updated_at = ? WHERE id = ? AND shop = ?', [$name, $unit, $lowAt, $stock, $now, $id, $row['id']]);
                if (!$changes) ws_fail('This ingredient no longer exists.');
                return ['notice' => "$name saved"];
            }
            $count = db_first('SELECT COUNT(*) AS n FROM inventory WHERE shop = ?', [$row['id']]);
            if ((int) ($count['n'] ?? 0) >= 300) ws_fail('You can keep up to 300 ingredients.');
            db_run('INSERT INTO inventory (id, shop, name, unit, stock, low_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)', [uid(), $row['id'], $name, $unit, $stock ?? 0, $lowAt, $now]);
            return ['notice' => "$name added to stock"];
        }

        case 'stockAdjust': {
            // Stock bought (+) or wasted (−), or a fresh count ("set").
            ws_need($features['inventory'], 'Inventory & recipes');
            $amount = ws_jsnum(ws_num($p, 'amount', -1000000, 1000000, 0));
            $set = ($p['mode'] ?? null) === 'set';
            if (!$set && !$amount) ws_fail('Enter how much to add or remove.');
            if ($set && $amount < 0) ws_fail('Stock cannot be below zero.');
            $res = db_tx(function () use ($amount, $set, $id, $row) {
                $r = db_first('SELECT name FROM inventory WHERE id = ? AND shop = ? FOR UPDATE', [$id, $row['id']]);
                if ($r) db_run('UPDATE inventory SET stock = ' . ($set ? '?' : 'GREATEST(0, stock + ?)') . ', updated_at = ? WHERE id = ? AND shop = ?', [$amount, now_ms(), $id, $row['id']]);
                return $r;
            });
            if (!$res) ws_fail('This ingredient no longer exists.');
            return ['notice' => $set ? "{$res['name']} stock updated" : ($amount > 0 ? "Added to {$res['name']}" : "Removed from {$res['name']}")];
        }

        case 'stockDelete':
            ws_need($features['inventory'], 'Inventory & recipes');
            // The ingredient also leaves every recipe that used it.
            return ws_edit_settings($row['id'], function (array &$s) use ($id, $row) {
                foreach ($s['menu'] as &$m) {
                    if (is_array($m) && is_array($m['recipe'] ?? null)) {
                        $m['recipe'] = array_values(array_filter($m['recipe'], fn ($r) => !(is_array($r) && ($r['item'] ?? null) === $id)));
                    }
                }
                unset($m);
                return ['after' => [fn () => db_run('DELETE FROM inventory WHERE id = ? AND shop = ?', [$id, $row['id']])], 'result' => ['notice' => 'Ingredient removed']];
            });

        case 'recipe': {
            // What one plate of a dish uses, in the recipe unit of each ingredient (g, ml or pcs).
            ws_need($features['inventory'], 'Inventory & recipes');
            $raw = isset($p['recipe']) && is_array($p['recipe']) && array_is_list($p['recipe']) ? array_slice($p['recipe'], 0, 25) : [];
            $stock = array_column(db_all('SELECT id FROM inventory WHERE shop = ?', [$row['id']]), 'id');
            $lines = [];
            foreach ($raw as $r) {
                $r = is_array($r) ? $r : [];
                $item = clean($r['item'] ?? null, 40);
                $qty = ws_jsnum(floor(ws_num($r, 'qty', 0, 100000, 0) * 100 + 0.5) / 100);
                if ($item === '' && !$qty) continue;
                if (!in_array($item, $stock, true)) ws_fail('Choose an ingredient from your stock list.');
                if ($qty <= 0) ws_fail('Enter how much of each ingredient one plate uses.');
                foreach ($lines as $l) if ($l['item'] === $item) ws_fail('Each ingredient can appear once in a recipe.');
                $lines[] = ['item' => $item, 'qty' => $qty];
            }
            return ws_edit_settings($row['id'], function (array &$s) use ($id, $lines) {
                $s['menu'] = array_values($s['menu']);
                $i = ws_index($s['menu'], fn ($x) => is_array($x) && ($x['id'] ?? null) === $id);
                if ($i < 0) ws_fail('This dish no longer exists.');
                if ($lines) $s['menu'][$i]['recipe'] = $lines;
                else unset($s['menu'][$i]['recipe']);
                $name = js_string($s['menu'][$i]['name'] ?? null);
                return ['result' => ['notice' => $lines ? "Recipe saved for $name" : "Recipe removed from $name"]];
            });
        }

        case 'qrStyle': {
            // Table QR card design (QR card designs add-on).
            ws_need($features['qrdesign'], 'QR card designs');
            $design = array_key_exists('design', $p) ? js_string($p['design']) : 'undefined';
            if (!array_key_exists($design, QR_DESIGNS)) ws_fail('Choose a design.');
            if (!isValidAccent($p['color'] ?? null)) ws_fail('Choose a colour.');
            $color = js_string($p['color']);
            $text = ws_or(clean($p['text'] ?? null, 40), DEFAULT_QR_TEXT);
            return ws_edit_settings($row['id'], function (array &$s) use ($design, $color, $text) {
                $s['qrStyle'] = ['design' => $design, 'color' => $color, 'text' => $text];
                return ['result' => ['notice' => 'QR card design saved']];
            });
        }

        case 'redeem': {
            $s = parseSettings($row['settings']);
            $changes = db_run('UPDATE loyalty SET stamps = stamps - ? WHERE shop = ? AND customer = ? AND stamps >= ?', [$s['rewardVisits'], $row['id'], clean($p['customer'] ?? null, 20), $s['rewardVisits']]);
            if (!$changes) ws_fail('This customer does not have enough stamps yet.');
            return null;
        }

        default:
            ws_fail('Unknown action.');
    }
}

/** Takes one order's ingredients off stock, guarded so it happens only once even if two taps race. */
function ws_take_stock(array $row, string $orderId, string $items): void
{
    $s = parseSettings($row['settings']);
    try {
        $lines = json_decode($items, true, 64, JSON_THROW_ON_ERROR);
    } catch (JsonException) {
        return;
    }
    if (!is_array($lines)) return;
    $stock = db_all('SELECT id, unit FROM inventory WHERE shop = ?', [$row['id']]);
    $used = stockUsage($lines, $s['menu'], $stock);
    // stockUsage gives a Map in TS: here [ingredient id => qty] (or a list of [id, qty] pairs).
    $pairs = [];
    if (is_array($used) && array_is_list($used) && $used && is_array($used[0])) $pairs = $used;
    elseif (is_iterable($used)) foreach ($used as $item => $qty) $pairs[] = [(string) $item, $qty];
    $now = now_ms();
    db_tx(function () use ($pairs, $now, $row, $orderId) {
        // Claim the order first: only the request that flips stock_used takes the stock.
        if (!db_run('UPDATE orders SET stock_used = 1 WHERE id = ? AND stock_used = 0', [$orderId])) return;
        foreach ($pairs as [$item, $qty]) {
            db_run('UPDATE inventory SET stock = GREATEST(0, stock - ?), updated_at = ? WHERE id = ? AND shop = ?', [$qty, $now, $item, $row['id']]);
        }
    });
}

/* ---------- handlers ---------- */

function ws_error_response(Throwable $e): Response
{
    if ($e instanceof WorkspaceUserError || str_contains($e->getMessage(), 'currently unavailable')) return json(['error' => $e->getMessage()], 400);
    error_log('[RestroView] workspace: ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    return json(['error' => 'Something went wrong. Please try again.'], 500);
}

function handle_GET(Req $req): Response
{
    try {
        $token = $req->query('table');
        if ($token !== '') {
            ['row' => $row, 'settings' => $settings, 'table' => $table, 'preview' => $preview] = ws_lookup($token);
            $fresh = $req->query('fresh') === '1'; // the first load after a scan
            return json(ws_public_view($row, $settings, $table, ws_resolve_session($row['id'], $table, clean($req->query('session'), 80), $fresh), $preview));
        }
        $user = getUser();
        if (!$user) return json(['error' => 'Please sign in to open your workspace.'], 401);
        $salesShop = $req->query('sales');
        if ($salesShop !== '') {
            $row = getShop(mb_substr($salesShop, 0, 40)) ?? ws_fail('Restaurant not found.');
            $role = ws_role_in($row, $user);
            if (!canOpen($row, $role) || !canDo($role, 'sales')) ws_fail('Only the owner or a manager can see sales.');
            $range = $req->hasQuery('range') ? $req->query('range') : 'null';
            return json(loadSales($row, array_key_exists($range, SALES_RANGES) ? $range : 'today'));
        }
        $shops = array_values(array_filter(myShops($user), fn ($r) => canOpen($r, $r['role'])));
        return json(['user' => ['name' => $user['name'], 'email' => $user['email']], 'shops' => array_map(fn ($r) => loadWorkspace($r, $r['role']), $shops)]);
    } catch (Throwable $e) {
        return ws_error_response($e);
    }
}

function handle_POST(Req $req): Response
{
    if (!sameOrigin($req)) return json(['error' => 'Invalid request origin.'], 403);
    try {
        $p = $req->json();
        if ($p === null) throw new TypeError('Empty body'); // TS: reading a property of null throws
        if (!is_array($p)) $p = [];
        if (ws_truthy($p['token'] ?? null)) return json(ws_customer_action($p));
        $user = getUser();
        if (!$user) return json(['error' => 'Please sign in again.'], 401);
        return json(ws_staff_action($p, $user));
    } catch (Throwable $e) {
        return ws_error_response($e);
    }
}
