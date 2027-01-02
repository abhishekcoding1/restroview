<?php
/**
 * Subscription plans shown on /pricing (port of lib/billing/pricing.ts). Managed by the Super Admin;
 * stored in platform_settings. A restaurant's features always follow its plan.
 *
 * Plan = ['id','name','tagline','monthly','yearly','features' => [keys],'maxTables','extras' => [..],'popular','active']
 * Service = ['id','name','tagline','price','includes' => [..],'active']
 * Pricing = ['version','published','plans','addons' => [key => price],'services','payment' => ['upi','name','note','online'],'whatsapp','defaultPlan','trial' => ['enabled','days','features']]
 */

/** "1 month" for 30 days, otherwise "14 days". */
function trialLabel(int|float $days): string
{
    if ($days == 30 || $days == 31) return '1 month';
    if (fmod((float) $days, 7) == 0 && $days <= 28) return model_js_str(model_num($days / 7)) . ' week' . ($days > 7 ? 's' : '');
    return model_js_str(model_num($days)) . ' days';
}

/** Table QR cards made by our designer. Kept for the Super Admin to switch on; off by default. */
const QR_DESIGN_SERVICE = [
    'id' => 'qr-design', 'name' => 'Custom QR card design', 'tagline' => 'Our designer creates table QR cards that match your restaurant.', 'price' => 999,
    'includes' => ['Design in your logo, colours & style', 'Print-ready files for every table', 'Two rounds of changes'], 'active' => false,
];

/** The current shape of stored pricing. */
const PRICING_VERSION = 3;
/** Website development: a fixed package of pages; hosting and domain belong to the customer. */
const WEBSITE_SERVICE = [
    'id' => 'website', 'name' => 'Website development', 'tagline' => 'A website for your business, built by our team. Separate from the RestroView software.', 'price' => 14999,
    'includes' => ['5 pages: Home, About, Gallery, Contact & Blog', 'Hosting & domain are yours, bought in your name', 'More pages at an extra charge', 'Online store (e-commerce) quoted separately'],
    'active' => true,
];
/** The free plan every restaurant can use: two tables, QR ordering and counter billing. */
const BASIC_PLAN = [
    'id' => 'basic', 'name' => 'Basic', 'tagline' => 'Start free: QR ordering and counter billing for 2 tables.', 'monthly' => 0, 'yearly' => 0,
    'features' => ['ordering', 'billing'], 'maxTables' => 2, 'extras' => ['Free for as long as you like'], 'popular' => false, 'active' => true,
];
/** Modules sold on their own (everything else comes with a plan). */
const SINGLE_ADDONS = ['upi', 'loyalty'];
/** Access end date of a free plan: it never runs out (Date.UTC(2099, 11, 31, 18, 29, 59)). */
const FREE_FOREVER = 4102424999000;

const DEFAULT_PRICING = [
    'version' => PRICING_VERSION,
    'published' => false,
    'plans' => [
        BASIC_PLAN,
        ['id' => 'starter', 'name' => 'Starter', 'tagline' => 'Digital menu and QR ordering for a small café.', 'monthly' => 499, 'yearly' => 4990, 'features' => ['ordering', 'billing', 'branding'], 'maxTables' => 0, 'extras' => ['Unlimited tables & menu items', 'Your logo & colours on the menu'], 'popular' => false, 'active' => true],
        ['id' => 'medium', 'name' => 'Medium', 'tagline' => 'Everything a busy restaurant needs to run the floor.', 'monthly' => 999, 'yearly' => 9990, 'features' => ['ordering', 'billing', 'staff', 'branding'], 'maxTables' => 0, 'extras' => ['Staff logins for kitchen & waiters', 'Priority support'], 'popular' => true, 'active' => true],
        ['id' => 'premium', 'name' => 'Premium', 'tagline' => 'Every module, including UPI payments, visit rewards and inventory.', 'monthly' => 1499, 'yearly' => 14990, 'features' => ['ordering', 'billing', 'loyalty', 'staff', 'branding', 'inventory', 'upi', 'qrdesign'], 'maxTables' => 0, 'extras' => ['UPI & QR payments included', 'QR card designs included', 'Dedicated onboarding call'], 'popular' => false, 'active' => true],
    ],
    'addons' => ['ordering' => 0, 'billing' => 0, 'loyalty' => 249, 'staff' => 0, 'branding' => 0, 'inventory' => 0, 'upi' => 199, 'qrdesign' => 0],
    'services' => [WEBSITE_SERVICE, QR_DESIGN_SERVICE],
    'payment' => ['upi' => '', 'name' => 'RestroView', 'note' => '', 'online' => false],
    'whatsapp' => '',
    'defaultPlan' => '',
    'trial' => ['enabled' => true, 'days' => 30, 'features' => FEATURE_KEYS],
];

/** TS num(): a non-negative amount with at most 2 decimals, capped; 0 for anything else. */
function pricing_num(mixed $v, float $max = 1000000): int|float
{
    $n = js_number($v);
    return is_finite($n) && $n >= 0 ? model_num(min($max, model_round($n * 100) / 100)) : 0;
}

/** TS text(): String(v ?? "").trim().slice(0, max). */
function pricing_text(mixed $v, int $max): string
{
    return clean($v, $max);
}

/** JS Array.isArray for decoded JSON. */
function pricing_is_list(mixed $v): bool
{
    return is_array($v) && array_is_list($v);
}

/** The id rule shared by plans and services. */
function pricing_id(mixed $rawId, string $name): string
{
    $id = strtolower((string) preg_replace('/[^a-z0-9-]/i', '', pricing_text($rawId, 24)));
    if ($id !== '') return $id;
    return substr((string) preg_replace('/[^a-z0-9]+/', '-', mb_strtolower($name)), 0, 24);
}

/** Text lines (extras, includes): cleaned, empty ones dropped, at most 8. */
function pricing_lines(mixed $v): array
{
    $out = [];
    foreach (pricing_is_list($v) ? $v : [] as $x) {
        $t = pricing_text($x, 80);
        if ($t !== '') $out[] = $t;
    }
    return array_slice($out, 0, 8);
}

/** Validates Super Admin input. Returns clean pricing or an error message. */
function sanitizePricing(mixed $v): array|string
{
    $p = is_array($v) ? $v : [];
    $rawPlans = pricing_is_list($p['plans'] ?? null) ? array_slice($p['plans'], 0, 6) : [];
    $ids = [];
    $plans = [];
    foreach ($rawPlans as $raw) {
        $r = is_array($raw) ? $raw : [];
        $name = pricing_text($r['name'] ?? null, 30);
        if ($name === '') return 'Every plan needs a name.';
        $id = pricing_id($r['id'] ?? null, $name);
        while (isset($ids[$id])) $id .= '-2';
        $ids[$id] = true;
        $features = pricing_is_list($r['features'] ?? null) ? $r['features'] : null;
        $plans[] = [
            'id' => $id, 'name' => $name, 'tagline' => pricing_text($r['tagline'] ?? null, 120),
            'monthly' => pricing_num($r['monthly'] ?? null), 'yearly' => pricing_num($r['yearly'] ?? null),
            'features' => array_values(array_filter(PLAN_FEATURE_KEYS, fn ($k) => $features !== null && in_array($k, $features, true))),
            'maxTables' => (int) floor(pricing_num($r['maxTables'] ?? null, 500)),
            'extras' => pricing_lines($r['extras'] ?? null),
            'popular' => ($r['popular'] ?? null) === true, 'active' => ($r['active'] ?? null) !== false,
        ];
    }
    // At most one "most popular" badge.
    $seen = false;
    foreach ($plans as &$plan) {
        if ($plan['popular'] && !$seen) $seen = true;
        else $plan['popular'] = false;
    }
    unset($plan);
    // Every module keeps a price (0 = not sold). A module added later starts at its default price.
    $a = $p['addons'] ?? null;
    if ($a === null) $a = [];
    if (!is_array($a)) throw new TypeError("Cannot use 'in' operator to search for 'ordering'");
    $addons = [];
    foreach (FEATURE_KEYS as $k) $addons[$k] = pricing_num(array_key_exists($k, $a) ? $a[$k] : DEFAULT_PRICING['addons'][$k]);
    // Pricing saved before the free trial existed: Premium gains Inventory & recipes, and the QR designer service is offered.
    $legacy = !array_key_exists('trial', $p) && pricing_is_list($p['plans'] ?? null);
    if ($legacy) {
        foreach ($plans as &$plan) if ($plan['id'] === 'premium' && !in_array('inventory', $plan['features'], true)) $plan['features'][] = 'inventory';
        unset($plan);
    }
    // Pricing saved before services existed gets the default list.
    $servicesGiven = pricing_is_list($p['services'] ?? null);
    $rawServices = $servicesGiven ? array_slice($p['services'], 0, 6) : DEFAULT_PRICING['services'];
    if ($legacy && $servicesGiven) {
        $has = false;
        foreach ($rawServices as $s) if (is_array($s) && ($s['id'] ?? null) === QR_DESIGN_SERVICE['id']) { $has = true; break; }
        if (!$has) $rawServices[] = QR_DESIGN_SERVICE;
    }
    $serviceIds = [];
    $services = [];
    foreach ($rawServices as $raw) {
        $r = is_array($raw) ? $raw : [];
        $name = pricing_text($r['name'] ?? null, 40);
        if ($name === '') return 'Every service needs a name.';
        $id = pricing_id($r['id'] ?? null, $name);
        while (isset($serviceIds[$id])) $id .= '-2';
        $serviceIds[$id] = true;
        $services[] = [
            'id' => $id, 'name' => $name, 'tagline' => pricing_text($r['tagline'] ?? null, 140), 'price' => pricing_num($r['price'] ?? null),
            'includes' => pricing_lines($r['includes'] ?? null), 'active' => ($r['active'] ?? null) !== false,
        ];
    }
    $pay = is_array($p['payment'] ?? null) ? $p['payment'] : [];
    $upi = pricing_text($pay['upi'] ?? null, 60);
    if ($upi !== '' && !preg_match('/^[\w.\-]{2,}@[a-z][\w.\-]*$/iD', $upi)) return 'Enter a valid UPI ID, like restroview@okaxis.';
    $wa = $p['whatsapp'] ?? '';
    $whatsapp = ltrim((string) preg_replace('/\D/', '', is_scalar($wa) ? (string) $wa : ''), '0');
    if ($whatsapp !== '' && !preg_match('/^\d{10,15}$/D', $whatsapp)) return 'Enter a valid WhatsApp number, like 98765 43210.';
    $wanted = pricing_text($p['defaultPlan'] ?? null, 24);
    $defaultPlan = '';
    foreach ($plans as $x) if ($x['id'] === $wanted) { $defaultPlan = $wanted; break; }
    $t = is_array($p['trial'] ?? null) ? $p['trial'] : DEFAULT_PRICING['trial'];
    $days = array_key_exists('days', $t) ? js_number($t['days']) : NAN;
    if (is_nan($days) || $days == 0) $days = 30.0;
    $trialKeys = pricing_is_list($t['features'] ?? null) ? $t['features'] : null;
    $trial = [
        'enabled' => ($t['enabled'] ?? null) === true,
        'days' => (int) max(1, min(90, model_round($days))),
        'features' => array_values(array_filter(FEATURE_KEYS, fn ($k) => $trialKeys !== null && in_array($k, $trialKeys, true))),
    ];
    // Version 2: a free Basic plan (2 tables), Premium includes every module, and only UPI & QR
    // payments and visit rewards are sold on their own. The QR designer service starts switched off.
    $version = array_key_exists('version', $p) ? js_number($p['version']) : NAN;
    if (is_nan($version)) $version = 0.0;
    if ($version < 2 && pricing_is_list($p['plans'] ?? null)) {
        $hasFree = false;
        foreach ($plans as $x) if ($x['monthly'] == 0 && $x['yearly'] == 0) { $hasFree = true; break; }
        if (!$hasFree) array_unshift($plans, BASIC_PLAN);
        foreach ($plans as &$plan) {
            if ($plan['id'] === 'premium') {
                $had = $plan['features'];
                $plan['features'] = array_values(array_filter(PLAN_FEATURE_KEYS, fn ($k) => $k === 'upi' || $k === 'qrdesign' || in_array($k, $had, true)));
            }
        }
        unset($plan);
        foreach (FEATURE_KEYS as $k) if (!in_array($k, SINGLE_ADDONS, true)) $addons[$k] = 0;
        foreach ($services as &$s) if ($s['id'] === QR_DESIGN_SERVICE['id']) $s['active'] = false;
        unset($s);
    }
    // Version 3: website development is a fixed package (5 pages, the customer's own hosting and domain).
    if ($version < 3 && pricing_is_list($p['services'] ?? null)) {
        foreach ($services as &$s) {
            if ($s['id'] === WEBSITE_SERVICE['id']) {
                $s['tagline'] = WEBSITE_SERVICE['tagline'];
                $s['price'] = WEBSITE_SERVICE['price'];
                $s['includes'] = WEBSITE_SERVICE['includes'];
            }
        }
        unset($s);
    }
    $payName = pricing_text($pay['name'] ?? null, 40);
    $pricing = [
        'version' => PRICING_VERSION, 'published' => ($p['published'] ?? null) === true, 'plans' => $plans, 'addons' => $addons, 'services' => $services,
        'payment' => ['upi' => $upi, 'name' => $payName !== '' ? $payName : 'RestroView', 'note' => pricing_text($pay['note'] ?? null, 200), 'online' => ($pay['online'] ?? null) === true],
        'whatsapp' => $whatsapp, 'defaultPlan' => $defaultPlan, 'trial' => $trial,
    ];
    if ($pricing['published']) {
        $anyActive = false;
        foreach ($plans as $x) if ($x['active']) { $anyActive = true; break; }
        if (!$anyActive) return 'Add at least one active plan before publishing the pricing page.';
    }
    return $pricing;
}

function parsePricing(?string $raw): array
{
    if ($raw === null || $raw === '') return DEFAULT_PRICING;
    try {
        $p = sanitizePricing(json_decode($raw, true, 512, JSON_THROW_ON_ERROR));
        return is_string($p) ? DEFAULT_PRICING : $p;
    } catch (Throwable) {
        return DEFAULT_PRICING;
    }
}

/** Feature switches that match a plan: what it includes is on, everything else is off. */
function planFeatures(array $keys): array
{
    $out = [];
    foreach (FEATURE_KEYS as $k) $out[$k] = in_array($k, PLAN_FEATURE_KEYS, true) && in_array($k, $keys, true);
    return $out;
}

/** Feature switches for a free trial: may include add-on-only modules too. */
function trialFeatures(array $keys): array
{
    $out = [];
    foreach (FEATURE_KEYS as $k) $out[$k] = in_array($k, $keys, true);
    return $out;
}

function priceFor(array $plan, string $cycle): int|float
{
    return $cycle === 'yearly' ? $plan['yearly'] : $plan['monthly'];
}

function yearlySaving(array $plan): int
{
    return $plan['yearly'] > 0 && $plan['monthly'] > 0 ? (int) max(0, model_round((1 - $plan['yearly'] / ($plan['monthly'] * 12)) * 100)) : 0;
}

/** JS n.toLocaleString("en-IN", { maximumFractionDigits }): Indian digit grouping, e.g. 12,34,567.5. */
function pricing_en_in(float|int $n, int $maxFrac = 2): string
{
    $n = (float) $n;
    if (is_nan($n)) return 'NaN';
    if (is_infinite($n)) return ($n < 0 ? '-' : '') . '∞';
    $neg = $n < 0;
    $fixed = model_round_digits(model_decimal_plain($n), $maxFrac);
    [$int, $frac] = array_pad(explode('.', $fixed, 2), 2, '');
    $frac = rtrim($frac, '0');
    if (strlen($int) > 3) {
        $head = substr($int, 0, -3);
        $groups = [];
        while (strlen($head) > 2) {
            array_unshift($groups, substr($head, -2));
            $head = substr($head, 0, -2);
        }
        if ($head !== '') array_unshift($groups, $head);
        $int = implode(',', $groups) . ',' . substr($int, -3);
    }
    return ($neg ? '-' : '') . $int . ($frac !== '' ? '.' . $frac : '');
}

function inr(float|int $n): string
{
    return '₹' . pricing_en_in($n, 2);
}

/** Chat link for a WhatsApp number; a 10-digit number is taken as Indian (+91). */
function whatsappLink(string $number, string $text = ''): string
{
    $d = (string) preg_replace('/\D/', '', $number);
    if ($d === '') return '';
    return 'https://wa.me/' . (strlen($d) === 10 ? '91' . $d : $d) . ($text !== '' ? '?text=' . rawurlencode($text) : '');
}
