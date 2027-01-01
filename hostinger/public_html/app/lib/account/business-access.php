<?php
/**
 * Restaurant access, workspace and sales (port of lib/account/business-access.ts).
 * ShopRow = the DB row selected with SHOP_COLUMNS (snake_case columns, has_logo / has_pay_qr as 0/1).
 */

/** Every column except the (potentially large) logo and UPI scanner images. */
const SHOP_COLUMNS =
    "s.id, s.owner_id, s.settings, s.version, s.access_status, s.expiry_at, s.monthly_fee, s.review_note, s.created_at, s.features, s.addons, s.plan, s.slug, (s.logo <> '') AS has_logo, (s.pay_qr <> '') AS has_pay_qr";

const BA_DAY = 86400000;

/** "Pending" | "Active" | "Expired" | "Suspended" | "Rejected" | "Removed" */
function stateOf(array $r, ?int $now = null): string
{
    $now ??= now_ms();
    switch ($r['access_status'] ?? null) {
        case 'active': return $r['expiry_at'] > $now ? 'Active' : 'Expired';
        case 'suspended': return 'Suspended';
        case 'rejected': return 'Rejected';
        case 'removed': return 'Removed';
        default: return 'Pending';
    }
}

function isActive(array $r): bool
{
    return stateOf($r) === 'Active';
}

function ensureActive(array $r): void
{
    if (!isActive($r)) fail('This restaurant is currently unavailable. Please contact the restaurant.');
}

/** Owners of a pending restaurant may already set it up; customers and staff wait for approval. */
function canSetUp(array $r): bool
{
    $state = stateOf($r);
    return $state === 'Active' || $state === 'Pending';
}

/** Whether the restaurant is on its free trial (which may include add-on modules too). */
function onTrial(array $r): bool
{
    return ($r['plan'] ?? null) === TRIAL_PLAN;
}

/** The modules the restaurant's plan (or free trial) switches on. */
function ownFeatures(array $r): array
{
    return parseFeatures(isset($r['features']) ? (string) $r['features'] : null, onTrial($r));
}

/** Effective features of a restaurant, with dependencies applied. */
function featuresOf(array $r): array
{
    return effectiveFeatures(withAddons(ownFeatures($r), parseAddons($r['addons'] ?? null)));
}

/** Modules the Super Admin added on top of the plan. */
function parseAddons(?string $v): array
{
    try {
        $a = json_decode(($v === null || $v === '') ? '[]' : $v, true, 512, JSON_THROW_ON_ERROR);
        return is_array($a) && array_is_list($a) ? array_values(array_filter(FEATURE_KEYS, fn ($k) => in_array($k, $a, true))) : [];
    } catch (JsonException) {
        return [];
    }
}

function withAddons(array $f, array $addons): array
{
    foreach ($addons as $k) $f[$k] = true;
    return $f;
}

/** Whether this person can open the restaurant's dashboard. */
function canOpen(array $r, string $role): bool
{
    return $role === 'Owner' ? canSetUp($r) : isActive($r) && featuresOf($r)['staff'];
}

/** Keeps only known feature keys, as booleans. Add-on-only modules are never given by default. */
function sanitizeFeatures(mixed $v): array
{
    $input = is_array($v) ? $v : [];
    $out = [];
    foreach (FEATURE_KEYS as $k) {
        $x = $input[$k] ?? null;
        $out[$k] = in_array($k, OFF_WHEN_MISSING, true) ? $x === true : $x !== false;
    }
    return $out;
}

/** Features given to newly registered restaurants, as stored JSON. */
function defaultFeatures(): string
{
    $row = db_first("SELECT value FROM platform_settings WHERE `key` = 'default_features'");
    return to_json($row ? parseFeatures((string) $row['value']) : ALL_FEATURES);
}

function isValidAccent(mixed $v): bool
{
    return (bool) preg_match('/^#[0-9a-f]{6}$/iD', js_string($v));
}

/**
 * A restaurant's saved settings. Fields added in a later update are filled in with their defaults,
 * so a restaurant saved before that update keeps working and keeps all of its own data.
 * Throws JsonException on unreadable settings (like JSON.parse).
 */
function parseSettings(string $raw): array
{
    $saved = json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
    if ($saved === null) throw new TypeError("Cannot read properties of null (reading 'menu')");
    $saved = is_array($saved) && !array_is_list($saved) ? $saved : [];
    $out = makeSettings('', '', '', '');
    foreach ($saved as $k => $v) $out[(string) $k] = $v;
    $out['menu'] = isset($saved['menu']) && is_array($saved['menu']) && array_is_list($saved['menu']) ? $saved['menu'] : [];
    $out['tables'] = isset($saved['tables']) && is_array($saved['tables']) && array_is_list($saved['tables']) ? $saved['tables'] : [];
    return $out;
}

function logoUrl(array $r): string
{
    return model_truthy($r['has_logo'] ?? null) ? "/api/logo?shop={$r['id']}&v={$r['version']}" : '';
}

/** The restaurant's own UPI scanner, shown to its guests at payment. */
function payQrUrl(array $r): string
{
    return model_truthy($r['has_pay_qr'] ?? null) ? "/api/payment-qr?shop={$r['id']}&v={$r['version']}" : '';
}

function getShop(string $id): ?array
{
    return db_first('SELECT ' . SHOP_COLUMNS . ' FROM shops s WHERE s.id = ?', [$id]);
}

/** Restaurants the user owns or works at, with their role in each. */
function myShops(array $user): array
{
    return db_all(
        'SELECT ' . SHOP_COLUMNS . ", CASE WHEN s.owner_id = ? THEN 'Owner' ELSE m.role END AS role
         FROM shops s LEFT JOIN members m ON m.shop = s.id AND m.user_id = ?
         WHERE s.owner_id = ? OR m.user_id IS NOT NULL ORDER BY s.created_at DESC",
        [$user['id'], $user['id'], $user['id']],
    );
}

/** @param array{email: string, phone: string}|null $owner */
function summarize(array $r, string $role, ?array $owner = null): array
{
    $s = parseSettings($r['settings']);
    $isOwner = $role === 'Owner';
    $phone = model_truthy($owner['phone'] ?? null) ? $owner['phone'] : (model_truthy($s['phone'] ?? null) ? $s['phone'] : '');
    return [
        'id' => $r['id'], 'name' => $s['name'], 'ownerName' => $s['ownerName'], 'address' => $s['address'], 'phone' => $phone,
        'email' => $owner['email'] ?? '', 'status' => stateOf($r), 'expiryAt' => $r['expiry_at'], 'monthlyFee' => $isOwner ? model_num($r['monthly_fee'] / 100) : 0,
        'createdAt' => $r['created_at'], 'note' => $isOwner ? $r['review_note'] : '', 'role' => $role,
        'features' => withAddons(ownFeatures($r), parseAddons($r['addons'] ?? null)), 'planFeatures' => ownFeatures($r), 'addons' => parseAddons($r['addons'] ?? null),
        'logo' => logoUrl($r), 'accent' => $s['accent'], 'plan' => $r['plan'] ?? '',
    ];
}

function toOrder(array $r): array
{
    return [
        'id' => $r['id'], 'table' => $r['table_id'], 'session' => $r['session'], 'items' => json_decode($r['items'], true, 512, JSON_THROW_ON_ERROR),
        'status' => $r['status'], 'note' => $r['note'], 'created' => $r['created_at'],
    ];
}

function toBill(array $r): array
{
    $bill = [
        'id' => $r['id'], 'table' => $r['table_id'], 'session' => $r['session'], 'amount' => model_num($r['amount']), 'status' => $r['status'],
        'method' => $r['method'], 'claimed' => $r['claimed'] === 1, 'created' => $r['created_at'],
    ];
    // invoice: r.invoice || undefined; breakdown: parsed JSON, or absent when empty or unreadable.
    if (model_truthy($r['invoice'] ?? null)) $bill['invoice'] = $r['invoice'];
    $raw = $r['breakdown'] ?? null;
    if (is_string($raw) && $raw !== '') {
        try {
            $bill['breakdown'] = json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            // damaged: left out
        }
    }
    $bill['rating'] = $r['rating'] ?? 0;
    return $bill;
}

/**
 * Assembles the dashboard view of one restaurant. Owners get everything; staff get only what the
 * floor needs (orders, bills, tables, menu): no staff list, customer loyalty records or monthly revenue.
 */
function loadWorkspace(array $row, string $role): array
{
    $now = now_ms();
    $isOwner = $role === 'Owner';
    $pricing = model_truthy($row['plan'] ?? null) && !onTrial($row) ? loadPricing() : null;
    $recent = $now - BA_DAY;
    $week = $now - 7 * BA_DAY;
    $canReview = $isOwner || $role === 'Manager';
    $features = featuresOf($row);
    $withStock = $canReview && $features['inventory'];

    $staff = db_all('SELECT m.id, u.name, u.email, m.role, (u.created_by = ?) AS own, COALESCE(r.requested_at, 0) AS resetAsked FROM members m JOIN users u ON u.id = m.user_id LEFT JOIN reset_requests r ON r.user_id = u.id WHERE m.shop = ? ORDER BY u.name', [$row['owner_id'], $row['id']]);
    $orders = db_all("SELECT * FROM orders WHERE shop = ? AND cleared = 0 AND (created_at > ? OR (status <> 'Served' AND created_at > ?)) ORDER BY created_at", [$row['id'], $recent, $week]);
    $bills = db_all("SELECT b.*, r.stars AS rating FROM bills b LEFT JOIN ratings r ON r.bill = b.id WHERE b.shop = ? AND (b.created_at > ? OR (b.status <> 'Paid' AND b.created_at > ?) OR b.session IN (SELECT session FROM orders WHERE shop = b.shop AND cleared = 0 AND status <> 'Served' AND created_at > ?)) ORDER BY b.created_at", [$row['id'], $recent, $week, $week]);
    $loyalty = db_all('SELECT customer, stamps FROM loyalty WHERE shop = ? ORDER BY stamps DESC LIMIT 500', [$row['id']]);
    $t = db_first("SELECT COALESCE(SUM(amount), 0) AS total, COUNT(*) AS n FROM bills WHERE shop = ? AND status = 'Paid' AND paid_at >= ?", [$row['id'], startOfDayIST($now)]);
    $m = db_first("SELECT COALESCE(SUM(amount), 0) AS total, COUNT(*) AS n FROM bills WHERE shop = ? AND status = 'Paid' AND paid_at >= ?", [$row['id'], startOfMonthIST($now)]);
    $ra = db_first('SELECT COALESCE(AVG(stars), 0) AS average, COUNT(*) AS n FROM ratings WHERE shop = ? AND created_at > ?', [$row['id'], $now - 30 * BA_DAY]);
    $ratingRecent = db_all('SELECT stars, comment, table_id, created_at FROM ratings WHERE shop = ? ORDER BY created_at DESC LIMIT 6', [$row['id']]);
    // Ingredients: owner and managers, when Inventory & recipes is on.
    $stock = $withStock ? db_all('SELECT id, name, unit, stock, low_at, updated_at FROM inventory WHERE shop = ? ORDER BY name', [$row['id']]) : [];

    $plan = '';
    if ($isOwner) {
        if (onTrial($row)) $plan = 'Free trial';
        elseif ($pricing) $plan = planOf($pricing, $row)['name'] ?? '';
    }

    $out = parseSettings($row['settings']);
    $out['id'] = $row['id'];
    $out['role'] = $role;
    $out['status'] = stateOf($row, $now);
    $out['features'] = $features;
    $out['plan'] = $plan;
    $out['maxTables'] = $pricing ? tableLimit($pricing, $row) : 0;
    $out['trialEnds'] = $isOwner && onTrial($row) ? $row['expiry_at'] : 0;
    if ($withStock) $out['inventory'] = array_map('toStock', $stock);
    else unset($out['inventory']);
    $out['logo'] = logoUrl($row);
    $out['payQr'] = payQrUrl($row);
    // The restaurant's own web address (Hostinger version only).
    if ($isOwner && array_key_exists('slug', $row)) {
        $site = restaurantSiteUrl($row['slug'] !== null ? (string) $row['slug'] : null);
        if ($site !== '') $out['siteUrl'] = $site;
        else unset($out['siteUrl']);
    }
    $out['staff'] = $isOwner ? array_map(function ($s) {
        $s['own'] = $s['own'] === 1;
        return $s;
    }, $staff) : [];
    $out['orders'] = array_map('toOrder', $orders);
    $out['bills'] = array_map('toBill', $bills);
    $map = [];
    if ($isOwner) foreach ($loyalty as $l) $map[(string) $l['customer']] = $l['stamps'];
    $out['loyalty'] = obj($map);
    $out['stats'] = [
        'todayRevenue' => model_num((float) $t['total']), 'todayBills' => (int) $t['n'],
        'monthRevenue' => $isOwner ? model_num((float) $m['total']) : 0, 'monthBills' => $isOwner ? (int) $m['n'] : 0,
    ];
    if ($canReview) {
        $out['ratings'] = [
            'average' => model_num(model_round((float) $ra['average'] * 10) / 10), 'count' => (int) $ra['n'],
            'recent' => array_map(fn ($r) => ['stars' => $r['stars'], 'comment' => $r['comment'], 'table' => $r['table_id'], 'created' => $r['created_at']], $ratingRecent),
        ];
    } else {
        unset($out['ratings']);
    }
    if ($isOwner) $out['addons'] = parseAddons($row['addons'] ?? null);
    else unset($out['addons']);
    return $out;
}

/** Paid bills, takings and best sellers for one period (owner and managers). */
function loadSales(array $row, string $range): array
{
    $now = now_ms();
    $today = startOfDayIST($now);
    $from = match ($range) {
        'today' => $today,
        'week' => $today - 6 * BA_DAY,
        'month' => startOfMonthIST($now),
        default => 0,
    };
    $sum = db_first("SELECT COALESCE(SUM(amount), 0) AS total, COUNT(*) AS n FROM bills WHERE shop = ? AND status = 'Paid' AND paid_at >= ?", [$row['id'], $from]);
    $methods = db_all("SELECT method, COALESCE(SUM(amount), 0) AS total, COUNT(*) AS n FROM bills WHERE shop = ? AND status = 'Paid' AND paid_at >= ? GROUP BY method ORDER BY total DESC", [$row['id'], $from]);
    $bills = db_all("SELECT b.id, b.invoice, b.table_id, b.session, b.amount, b.method, b.paid_at, r.stars FROM bills b LEFT JOIN ratings r ON r.bill = b.id WHERE b.shop = ? AND b.status = 'Paid' AND b.paid_at >= ? ORDER BY b.paid_at DESC LIMIT 300", [$row['id'], $from]);
    $lines = db_all("SELECT o.items, o.table_id, o.session FROM orders o JOIN bills b ON b.shop = o.shop AND b.table_id = o.table_id AND b.session = o.session
      WHERE o.shop = ? AND b.status = 'Paid' AND b.paid_at >= ? LIMIT 6000", [$row['id'], $from]);
    $rated = db_first('SELECT COALESCE(AVG(stars), 0) AS average, COUNT(*) AS n FROM ratings WHERE shop = ? AND created_at >= ?', [$row['id'], $from]);

    $s = parseSettings($row['settings']);
    $tableName = function ($id) use ($s) {
        foreach ($s['tables'] as $t) if (($t['id'] ?? null) === $id) return $t['name'] ?? 'Table';
        return 'Table';
    };
    $top = [];
    $perVisit = [];
    $items = 0;
    foreach ($lines as $o) {
        $parsed = [];
        try {
            $parsed = json_decode($o['items'], true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            // skip a damaged row
        }
        if (!is_array($parsed)) $parsed = [];
        $key = $o['table_id'] . '|' . $o['session'];
        $list = $perVisit[$key] ?? [];
        foreach ($parsed as $l) {
            $name = js_string($l['name'] ?? null);
            $t = $top["k:$name"] ?? ['name' => $l['name'] ?? null, 'qty' => 0, 'amount' => 0];
            $t['qty'] += $l['qty'];
            $t['amount'] += $l['qty'] * $l['price'];
            $top["k:$name"] = $t;
            $items += $l['qty'];
            $list[] = (is_int($l['qty']) || is_float($l['qty']) ? model_js_str($l['qty']) : js_string($l['qty'])) . '× ' . $name;
        }
        $perVisit[$key] = $list;
    }
    $topList = array_values($top);
    usort($topList, fn ($a, $b) => $b['qty'] <=> $a['qty']);
    $topList = array_map(fn ($t) => ['name' => $t['name'], 'qty' => model_num($t['qty']), 'amount' => model_num($t['amount'])], array_slice($topList, 0, 8));

    $total = (float) $sum['total'];
    $n = (int) $sum['n'];
    return [
        'range' => $range, 'from' => $from,
        'summary' => [
            'revenue' => model_num($total), 'bills' => $n, 'average' => $n ? model_num(model_round(($total / $n) * 100) / 100) : 0,
            'orders' => count($lines), 'items' => model_num($items), 'rating' => model_num(model_round((float) $rated['average'] * 10) / 10), 'ratings' => (int) $rated['n'],
        ],
        'methods' => array_map(fn ($m) => ['method' => ($m['method'] ?? '') !== '' ? $m['method'] : 'UPI', 'amount' => model_num((float) $m['total']), 'bills' => (int) $m['n']], $methods),
        'top' => $topList,
        'bills' => array_map(fn ($b) => [
            'id' => $b['id'], 'invoice' => ($b['invoice'] ?? '') !== '' ? $b['invoice'] : '#' . strtoupper(substr($b['id'], 0, 5)), 'table' => $tableName($b['table_id']),
            'amount' => model_num($b['amount']), 'method' => ($b['method'] ?? '') !== '' ? $b['method'] : 'UPI',
            'paid' => $b['paid_at'], 'rating' => $b['stars'] ?? 0, 'items' => implode(', ', $perVisit[$b['table_id'] . '|' . $b['session']] ?? []),
        ], $bills),
    ];
}

/** End of the given YYYY-MM-DD date in India (IST), as epoch ms; NAN if invalid. */
function dayEndIndia(string $date): int|float
{
    if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D', $date, $m)) return NAN;
    $y = (int) $m[1];
    $mo = (int) $m[2];
    $d = (int) $m[3];
    if ($mo < 1 || $mo > 12 || $d < 1 || $d > 31) return NAN;
    $dim = [31, ($y % 4 === 0 && $y % 100 !== 0) || $y % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][$mo - 1];
    // Days past the month's end roll over (like Date.parse), so the date no longer reads back the same.
    if ($d > $dim) return NAN;
    return model_days_from_civil($y, $mo, $d) * BA_DAY + 86399999 - 19800000;
}

/** Where a signed-in user should land: admin panel, first-time setup, dashboard or business list. */
function homePath(array $user): string
{
    if (!empty($user['isAdmin'])) return '/admin';
    $shops = myShops($user);
    if (!$shops) return '/setup';
    foreach ($shops as $r) if (canOpen($r, (string) $r['role'])) return '/dashboard';
    return '/business-account';
}

/** Plans and prices for /pricing, as set by the Super Admin. */
function loadPricing(): array
{
    $row = db_first("SELECT value FROM platform_settings WHERE `key` = 'pricing'");
    $value = $row ? (string) $row['value'] : null;
    $pricing = parsePricing($value);
    // Pricing saved in an older shape is upgraded once: stored again, with every restaurant on a plan following it.
    if ($value !== null && $value !== '') {
        $stored = null;
        try {
            $p = json_decode($value, true, 512, JSON_THROW_ON_ERROR);
            $v = is_array($p) && array_key_exists('version', $p) ? js_number($p['version']) : NAN;
            $stored = is_nan($v) ? 0.0 : $v;
        } catch (JsonException) {
            // unreadable: leave it as it is
        }
        if ($stored !== null && $stored < PRICING_VERSION) savePricing($pricing);
    }
    return $pricing;
}

/** Stores pricing; restaurants always follow their plan, so a changed plan updates everyone on it. */
function savePricing(array $pricing): void
{
    db_tx(function () use ($pricing) {
        db_run("INSERT INTO platform_settings (`key`, value) VALUES ('pricing', ?) ON DUPLICATE KEY UPDATE value = VALUES(value)", [to_json($pricing)]);
        foreach ($pricing['plans'] as $plan) {
            $f = to_json(planFeatures($plan['features']));
            db_run('UPDATE shops SET features = ?, version = version + 1 WHERE plan = ? AND features <> ?', [$f, $plan['id'], $f]);
        }
        // Restaurants on the free trial get the trial's modules as they are now.
        $f = to_json(trialFeatures($pricing['trial']['features']));
        db_run('UPDATE shops SET features = ?, version = version + 1 WHERE plan = ? AND features <> ?', [$f, TRIAL_PLAN, $f]);
    });
}

/** The plan a restaurant is on, as defined today (none on the free trial). */
function planOf(array $pricing, array $r): ?array
{
    if (onTrial($r)) return null;
    foreach ($pricing['plans'] as $p) if ($p['id'] === ($r['plan'] ?? null)) return $p;
    return null;
}

/** Tables a restaurant can use on its plan; 0 = no limit (also on the free trial). */
function tableLimit(array $pricing, array $r): int|float
{
    return planOf($pricing, $r)['maxTables'] ?? 0;
}

/**
 * Plan and features a newly created restaurant starts with. An owner's first restaurant gets the
 * free trial when it is on (active straight away, `trialDays`); otherwise the default plan, else
 * the default features, waiting for approval.
 * @return array{plan: string, features: string, trialDays: int, free: bool, maxTables: int}
 */
function newShopAccess(bool $first = false): array
{
    $pricing = loadPricing();
    if ($first && $pricing['trial']['enabled']) {
        return ['plan' => TRIAL_PLAN, 'features' => to_json(trialFeatures($pricing['trial']['features'])), 'trialDays' => $pricing['trial']['days'], 'free' => false, 'maxTables' => 0];
    }
    $plan = null;
    foreach ($pricing['plans'] as $p) if ($p['id'] === $pricing['defaultPlan']) { $plan = $p; break; }
    // A free default plan needs no payment, so the restaurant is live straight away.
    return $plan
        ? ['plan' => $plan['id'], 'features' => to_json(planFeatures($plan['features'])), 'trialDays' => 0, 'free' => $plan['monthly'] == 0 && $plan['yearly'] == 0, 'maxTables' => $plan['maxTables']]
        : ['plan' => '', 'features' => defaultFeatures(), 'trialDays' => 0, 'free' => false, 'maxTables' => 0];
}

/** Tables a new restaurant starts with: all its plan allows, or 4 on a plan without a limit (more can be added from Tables). */
const STARTER_TABLES = 4;

function startTables(int|float $maxTables): int|float
{
    return $maxTables > 0 ? min($maxTables, 50) : STARTER_TABLES;
}

function toStock(array $r): array
{
    return [
        'id' => $r['id'], 'name' => $r['name'], 'unit' => in_array($r['unit'], UNIT_KEYS, true) ? $r['unit'] : 'pcs',
        'stock' => model_num(model_round((float) $r['stock'] * 1000) / 1000), 'lowAt' => model_num($r['low_at']), 'updated' => $r['updated_at'],
    ];
}

/** RestroView's uploaded UPI scanner for plan payments, as a cacheable URL, or "". */
function platformQrUrl(): string
{
    $row = db_first("SELECT CHAR_LENGTH(value) AS n FROM platform_settings WHERE `key` = 'payment_qr' AND value <> ''");
    return $row ? '/api/payment-qr?v=' . $row['n'] : '';
}
