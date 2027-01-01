<?php
/**
 * Shared types and pure helpers (port of lib/core/model.ts).
 * TS objects are associative arrays with the same camelCase keys; Features = ['ordering' => true, …] in FEATURE_KEYS order.
 */

/* ---------- JavaScript number helpers used by the ported modules ---------- */

/** JS `Math.round(x)`: nearest integer, halves toward +∞. Returns a float (NaN/±∞ pass through). */
function model_round(float|int $x): float
{
    $x = (float) $x;
    if (!is_finite($x)) return $x;
    $f = floor($x);
    return ($x - $f) >= 0.5 ? $f + 1.0 : $f;
}

/** A number as JSON.stringify would write it: whole floats become ints (249.0 → 249, -0.0 → 0). */
function model_num(mixed $x): mixed
{
    if (is_float($x) && is_finite($x) && floor($x) == $x && abs($x) < 9007199254740992) return (int) $x;
    return $x;
}

/** JS truthiness of a value that came from JSON or the database. */
function model_truthy(mixed $v): bool
{
    if ($v === null || $v === false || $v === '' || $v === 0) return false;
    if (is_float($v)) return !is_nan($v) && $v != 0.0;
    return true;
}

/** Shortest decimal digits of |x| that read back as x, written out in full (no exponent), e.g. "1.005". */
function model_decimal_plain(float $x): string
{
    $x = abs($x);
    if ($x == 0.0) return '0';
    $s = '';
    for ($p = 0; $p <= 17; $p++) {
        $s = sprintf('%.' . $p . 'e', $x);
        if ((float) $s === $x) break;
    }
    [$mant, $exp] = explode('e', $s);
    $exp = (int) $exp;
    $digits = str_replace('.', '', $mant);
    $point = 1 + $exp; // digits before the decimal point
    if ($point <= 0) $plain = '0.' . str_repeat('0', -$point) . $digits;
    elseif ($point >= strlen($digits)) $plain = $digits . str_repeat('0', $point - strlen($digits));
    else $plain = substr($digits, 0, $point) . '.' . substr($digits, $point);
    if (str_contains($plain, '.')) $plain = rtrim(rtrim($plain, '0'), '.');
    return $plain === '' ? '0' : $plain;
}

/** Rounds a plain non-negative decimal string to `f` places, halves up; returns exactly `f` decimals. */
function model_round_digits(string $plain, int $f): string
{
    [$int, $frac] = array_pad(explode('.', $plain, 2), 2, '');
    $frac = str_pad($frac, $f + 1, '0');
    $up = ((int) $frac[$f]) >= 5;
    $all = ltrim($int, '0') . substr($frac, 0, $f);
    if ($all === '') $all = '0';
    if ($up) {
        $i = strlen($all) - 1;
        while ($i >= 0) {
            if ($all[$i] === '9') { $all[$i] = '0'; $i--; continue; }
            $all[$i] = chr(ord($all[$i]) + 1);
            break;
        }
        if ($i < 0) $all = '1' . $all;
    }
    $all = str_pad($all, $f + 1, '0', STR_PAD_LEFT);
    $intPart = substr($all, 0, strlen($all) - $f);
    $intPart = ltrim($intPart, '0');
    if ($intPart === '') $intPart = '0';
    return $f > 0 ? $intPart . '.' . substr($all, -$f) : $intPart;
}

/** JS `x.toFixed(f)`: rounds the exact binary value, halves away from zero. */
function model_to_fixed(float|int $x, int $f): string
{
    $x = (float) $x;
    if (is_nan($x)) return 'NaN';
    if (abs($x) >= 1e21 || is_infinite($x)) return model_js_str($x);
    $neg = $x < 0;
    $out = model_round_digits(sprintf('%.53f', abs($x)), $f);
    return ($neg ? '-' : '') . $out;
}

/** JS `String(n)` for a number. */
function model_js_str(float|int $x): string
{
    if (is_int($x)) return (string) $x;
    if (is_nan($x)) return 'NaN';
    if (is_infinite($x)) return $x > 0 ? 'Infinity' : '-Infinity';
    if ($x == 0.0) return '0';
    $neg = $x < 0 ? '-' : '';
    $a = abs($x);
    if ($a >= 1e21 || $a < 1e-6) {
        for ($p = 0; $p <= 17; $p++) {
            $s = sprintf('%.' . $p . 'e', $a);
            if ((float) $s === $a) break;
        }
        [$mant, $exp] = explode('e', $s);
        $e = (int) $exp;
        return $neg . $mant . 'e' . ($e >= 0 ? '+' : '-') . abs($e);
    }
    return $neg . model_decimal_plain($a);
}

/* ---------- inventory ---------- */

/** Stock units. Recipes use the smaller unit: stock in kg, recipe in grams. `per`: recipe units in one stock unit. */
const UNITS = [
    'kg' => ['label' => 'kg', 'recipe' => 'g', 'per' => 1000],
    'g' => ['label' => 'g', 'recipe' => 'g', 'per' => 1],
    'L' => ['label' => 'litre', 'recipe' => 'ml', 'per' => 1000],
    'ml' => ['label' => 'ml', 'recipe' => 'ml', 'per' => 1],
    'pcs' => ['label' => 'pieces', 'recipe' => 'pcs', 'per' => 1],
];
const UNIT_KEYS = ['kg', 'g', 'L', 'ml', 'pcs'];

function stockState(array $i): string
{
    return $i['stock'] <= 0 ? 'Out' : ($i['lowAt'] > 0 && $i['stock'] <= $i['lowAt'] ? 'Low' : 'OK');
}

/** How many more plates of a dish the stock allows; null when it has no recipe. */
function platesLeft(array $m, array $stock): ?int
{
    $lines = array_values(array_filter($m['recipe'] ?? [], fn ($r) => ($r['qty'] ?? 0) > 0));
    if (!$lines) return null;
    $n = INF;
    foreach ($lines as $r) {
        $i = null;
        foreach ($stock as $s) if (($s['id'] ?? null) === ($r['item'] ?? null)) { $i = $s; break; }
        if (!$i) continue;
        $n = min($n, floor((max(0, $i['stock']) * UNITS[$i['unit']]['per']) / $r['qty']));
    }
    return $n === INF ? null : (int) $n;
}

/** Stock each ingredient loses when these dishes are cooked, in stock units. Returns [ingredient id => amount]. */
function stockUsage(array $lines, array $menu, array $stock): array
{
    $used = [];
    foreach ($lines as $l) {
        $recipe = [];
        foreach ($menu as $m) if (($m['id'] ?? null) === ($l['id'] ?? null)) { $recipe = $m['recipe'] ?? []; break; }
        foreach ($recipe ?? [] as $r) {
            $i = null;
            foreach ($stock as $s) if (($s['id'] ?? null) === ($r['item'] ?? null)) { $i = $s; break; }
            if ($i && $r['qty'] > 0) $used[$i['id']] = ($used[$i['id']] ?? 0) + ($r['qty'] * $l['qty']) / UNITS[$i['unit']]['per'];
        }
    }
    return $used;
}

/* ---------- table QR cards ---------- */

const QR_DESIGNS = [
    'classic' => ['name' => 'Classic', 'detail' => 'White card, clean and simple'],
    'bold' => ['name' => 'Bold', 'detail' => 'Full colour card, big table name'],
    'minimal' => ['name' => 'Minimal', 'detail' => 'Thin frame, coloured QR'],
    'elegant' => ['name' => 'Elegant', 'detail' => 'Dark card with a gold frame'],
];
const DEFAULT_QR_TEXT = 'SCAN TO VIEW MENU & ORDER';

/** Whether guests can collect and redeem visit stamps right now: the module is on the plan and the owner has it on. */
function rewardsLive(bool $hasModule, array $s): bool
{
    return $hasModule && ($s['rewardsOn'] ?? null) !== false;
}

/**
 * Whether guests are offered UPI right now: the restaurant has the add-on, the owner has it
 * switched on, and there is a UPI ID or an uploaded scanner to pay to.
 */
function guestUpiLive(bool $hasAddon, array $s, bool $hasScanner): bool
{
    return $hasAddon && ($s['upiOn'] ?? null) !== false && (model_truthy($s['upi'] ?? null) || $hasScanner);
}

/* ---------- feature access (controlled by the Super Admin) ---------- */

const FEATURE_KEYS = ['ordering', 'billing', 'loyalty', 'staff', 'branding', 'inventory', 'upi', 'qrdesign'];
/** Modules that can never be part of a plan. Empty: every module can be in a plan. */
const ADDON_ONLY = [];
/** Add-ons paid for once and kept for good (the rest are billed every month). */
const ONE_TIME_ADDONS = ['qrdesign'];

function isOneTime(string $k): bool
{
    return in_array($k, ONE_TIME_ADDONS, true);
}

/** Modules that are off unless stored as on: added after restaurants already existed, or once sold only as add-ons. */
const OFF_WHEN_MISSING = ['inventory', 'upi', 'qrdesign'];
/** The plan id of a restaurant on its free trial. */
const TRIAL_PLAN = 'trial';
/** Modules a plan can include. */
define('PLAN_FEATURE_KEYS', array_values(array_filter(FEATURE_KEYS, fn ($k) => !in_array($k, ADDON_ONLY, true))));

const FEATURE_INFO = [
    'ordering' => ['name' => 'QR table ordering', 'description' => 'Guests order from their phone and the kitchen sees orders live. When off, the QR menu is view-only.'],
    'billing' => ['name' => 'Billing & counter payments', 'description' => 'Bills with taxes. Guests are asked to pay at the counter; the owner or a manager marks them paid.', 'requires' => 'ordering'],
    'loyalty' => ['name' => 'Visit rewards', 'description' => 'Guests collect a stamp on every paid visit and unlock a discount.', 'requires' => 'billing'],
    'staff' => ['name' => 'Staff accounts', 'description' => 'The owner can create logins for kitchen, waiters, cashiers and managers.'],
    'branding' => ['name' => 'Custom branding', 'description' => "The restaurant's own logo and theme colour on the guest menu and QR codes."],
    'inventory' => ['name' => 'Inventory & recipes', 'description' => 'Keep ingredient stock, set what each dish uses, and stock goes down on its own as the kitchen cooks.'],
    'upi' => ['name' => 'UPI & QR payments', 'description' => 'Guests can also pay your UPI ID or scan your QR code from their bill; you or a manager confirm the payment. In Premium, or bought on its own as an add-on.', 'requires' => 'billing'],
    'qrdesign' => ['name' => 'QR card designs', 'description' => 'Pick a design, colour and line of text for your table QR cards and download them ready to print. Included in Premium.'],
];

/** Core modules every restaurant always has. */
const CORE_FEATURES = [
    ['name' => 'Digital menu', 'description' => 'Menu items, prices, categories and availability.'],
    ['name' => 'Tables & QR codes', 'description' => 'One scannable QR code per table.'],
    ['name' => 'Dashboard & settings', 'description' => 'Overview, restaurant profile and tax settings.'],
];

/** Everything a plan can include. Add-on-only modules stay off until bought. */
const ALL_FEATURES = ['ordering' => true, 'billing' => true, 'loyalty' => true, 'staff' => true, 'branding' => true, 'inventory' => true, 'upi' => false, 'qrdesign' => false];

/**
 * Stored choices: a missing key means on (except modules added later). Add-on-only modules never
 * come from here, except on a free trial, which may include everything (`trial`).
 */
function parseFeatures(?string $raw = null, bool $trial = false): array
{
    $stored = [];
    try {
        $decoded = json_decode(($raw === null || $raw === '') ? '{}' : $raw, true, 512, JSON_THROW_ON_ERROR);
        $stored = is_array($decoded) ? $decoded : [];
    } catch (JsonException) {
        // treat as all on
    }
    $out = [];
    foreach (FEATURE_KEYS as $k) {
        $v = $stored[$k] ?? null;
        $out[$k] = in_array($k, ADDON_ONLY, true) ? $trial && $v === true
            : (in_array($k, OFF_WHEN_MISSING, true) ? $v === true : $v !== false);
    }
    return $out;
}

/** Choices with dependencies applied: billing needs ordering; rewards and UPI payments need billing. */
function effectiveFeatures(array $f): array
{
    $billing = $f['billing'] && $f['ordering'];
    $f['billing'] = $billing;
    $f['loyalty'] = $f['loyalty'] && $billing;
    $f['upi'] = $f['upi'] && $billing;
    return $f;
}

/* ---------- themes ---------- */

const THEMES = [
    ['name' => 'Classic navy', 'color' => '#18364a'],
    ['name' => 'Spice orange', 'color' => '#b4471f'],
    ['name' => 'Forest green', 'color' => '#2f6b4f'],
    ['name' => 'Ocean teal', 'color' => '#0f6674'],
    ['name' => 'Ruby red', 'color' => '#a3243b'],
    ['name' => 'Royal plum', 'color' => '#6b3a6e'],
    ['name' => 'Mocha', 'color' => '#6f4a33'],
    ['name' => 'Charcoal', 'color' => '#2b2f36'],
];
const DEFAULT_ACCENT = '#18364a';

function themeName(string $color): string
{
    foreach (THEMES as $t) if (strtolower($t['color']) === mb_strtolower($color)) return $t['name'];
    return 'Custom colour';
}

const STAFF_ROLES = ['Manager', 'Kitchen', 'Waiter', 'Cashier'];

/**
 * Team roles. Every role works live orders and sees tables and bills. On top of that, a role may
 * run these workspace actions. The owner can do everything.
 */
const ROLE_ACTIONS = [
    // "confirm" = verifying a guest's payment. Only the owner and managers may do it.
    'Manager' => ['menu', 'toggleMenu', 'deleteMenu', 'addTable', 'removeTable', 'confirm', 'clearOrder', 'clearServed', 'sales', 'stockSave', 'stockAdjust', 'stockDelete', 'recipe'],
    'Kitchen' => ['toggleMenu'],
    'Waiter' => [],
    'Cashier' => [],
];
const ROLE_INFO = [
    'Manager' => 'Runs the restaurant: menu, inventory, tables & QR codes, live orders, bills and sales.',
    'Kitchen' => 'Live orders, and marks dishes available or sold out.',
    'Waiter' => 'Live orders and tables.',
    'Cashier' => 'Live orders and bills.',
];

function canDo(string $role, string $action): bool
{
    return $role === 'Owner' || in_array($action, ROLE_ACTIONS[$role] ?? [], true);
}

/** Tables a restaurant can have in total. */
const MAX_TABLES = 500;
/** Periods of the sales report. */
const SALES_RANGES = ['today' => 'Today', 'week' => 'Last 7 days', 'month' => 'This month', 'all' => 'All time'];
const ORDER_STATUSES = ['New', 'Preparing', 'Ready', 'Served'];

/** A random 20-character id (hex). */
function uid(): string
{
    return bin2hex(random_bytes(10));
}

function subtotal(array $o): int|float
{
    $s = 0;
    foreach ($o['items'] ?? [] as $i) $s += $i['qty'] * $i['price'];
    return model_num($s);
}

function itemsTotal(array $orders): int|float
{
    $s = 0;
    foreach ($orders as $o) $s += subtotal($o);
    return model_num($s);
}

function makeSettings(string $name, string $ownerName, string $address, string $phone, string $accent = DEFAULT_ACCENT): array
{
    return [
        'name' => $name, 'ownerName' => $ownerName, 'address' => $address, 'phone' => $phone, 'accent' => $accent,
        'upi' => '', 'tax' => 0, 'rewardVisits' => 10, 'rewardDiscount' => 20, 'menu' => [], 'tables' => [],
    ];
}

const IST_OFFSET_MS = 19800000;

/** Start of the current day in India (IST), as epoch ms. */
function startOfDayIST(?int $now = null): int
{
    $now ??= now_ms();
    return (int) (floor(($now + IST_OFFSET_MS) / 86400000) * 86400000) - IST_OFFSET_MS;
}

/** Days since 1970-01-01 of a proleptic Gregorian date (month 1–12). */
function model_days_from_civil(int $y, int $m, int $d): int
{
    $y -= $m <= 2 ? 1 : 0;
    $era = intdiv($y >= 0 ? $y : $y - 399, 400);
    $yoe = $y - $era * 400;
    $doy = intdiv(153 * ($m + ($m > 2 ? -3 : 9)) + 2, 5) + $d - 1;
    $doe = $yoe * 365 + intdiv($yoe, 4) - intdiv($yoe, 100) + $doy;
    return $era * 146097 + $doe - 719468;
}

/** Start of the current month in India (IST), as epoch ms. */
function startOfMonthIST(?int $now = null): int
{
    $now ??= now_ms();
    $t = (int) floor(($now + IST_OFFSET_MS) / 1000);
    $y = (int) gmdate('Y', $t);
    $m = (int) gmdate('n', $t);
    return model_days_from_civil($y, $m, 1) * 86400000 - IST_OFFSET_MS;
}

/** What a guest's phone says when their order moves on. "#" becomes the order number. */
const GUEST_ALERTS = [
    'Preparing' => ['Order accepted', 'The kitchen is preparing order #.'],
    'Ready' => ['Your order is ready', 'Order # is ready and on its way to your table.'],
    'Served' => ['Food served · enjoy!', 'No rush. When you are ready to leave, pay at the counter and tell them your table.'],
];
/** Who is alerted about bills, and about food ready to take to the table. */
const BILL_ALERT_ROLES = ['Owner', 'Manager', 'Cashier'];
const READY_ALERT_ROLES = ['Owner', 'Manager', 'Waiter'];
