<?php
/**
 * Taxes, charges and bill breakdowns (port of lib/billing/bill.ts).
 * Payment always goes to the restaurant directly; RestroView only computes and prints the bill.
 *
 * TaxConfig = ['gst' => ['on','rate','inclusive','mode','gstin'], 'service' => ['on','rate'],
 *              'extra' => ['on','name','rate'], 'roundOff', 'invoicePrefix']
 * BillBreakdown = ['items', 'lines' => [['label','amount','kind','note'?]], 'total', 'gstin', 'inclusive']
 */

const GST_RATES = [5, 12, 18, 28];
const SERVICE_PRESETS = [5, 7.5, 10];
const GSTIN_RE = '/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/';

const NO_TAXES = [
    'gst' => ['on' => false, 'rate' => 5, 'inclusive' => false, 'mode' => 'split', 'gstin' => ''],
    'service' => ['on' => false, 'rate' => 5],
    'extra' => ['on' => false, 'name' => '', 'rate' => 0],
    'roundOff' => false,
    'invoicePrefix' => 'INV-',
];

/** TS r2: Math.round((n + Number.EPSILON) * 100) / 100. */
function bill_r2(float|int $n): int|float
{
    return model_num(model_round(((float) $n + PHP_FLOAT_EPSILON) * 100) / 100);
}

/** TS pct: `${Number(n.toFixed(2))}%` */
function bill_pct(float|int $n): string
{
    return model_js_str((float) model_to_fixed($n, 2)) . '%';
}

/** JS `Number(obj.key)` where a missing key is `undefined` (NaN), not 0. */
function bill_number(array $a, string $key): float
{
    return array_key_exists($key, $a) ? js_number($a[$key]) : NAN;
}

function bill_clamp(array $a, string $key, float $lo, float $hi, float $d): float
{
    $n = bill_number($a, $key);
    return is_finite($n) ? min($hi, max($lo, $n)) : $d;
}

/** JS `String(v ?? "").trim()`. */
function bill_text(mixed $v): string
{
    return trim(js_string($v), " \t\n\r\0\x0B\u{00A0}\u{FEFF}");
}

/** Settings saved before taxes existed only had a single `tax` percentage. */
function taxConfigOf(array $s): array
{
    if (isset($s['taxes']) && is_array($s['taxes'])) return $s['taxes'];
    $legacy = js_number($s['tax'] ?? null);
    if (is_nan($legacy)) $legacy = 0.0; // Number(s.tax) || 0
    if ($legacy > 0) {
        $c = NO_TAXES;
        $c['extra'] = ['on' => true, 'name' => 'Tax', 'rate' => model_num($legacy)];
        return $c;
    }
    return NO_TAXES;
}

/** Validates owner input. Returns the clean config, or an error message. */
function sanitizeTaxes(mixed $v): array|string
{
    $p = is_array($v) ? $v : [];
    $g = is_array($p['gst'] ?? null) ? $p['gst'] : [];
    $s = is_array($p['service'] ?? null) ? $p['service'] : [];
    $e = is_array($p['extra'] ?? null) ? $p['extra'] : [];
    $gstin = mb_substr(mb_strtoupper(bill_text($g['gstin'] ?? null)), 0, 15);
    $rate = bill_number($g, 'rate');
    $cfg = [
        'gst' => [
            'on' => ($g['on'] ?? null) === true,
            'rate' => in_array($rate, GST_RATES) ? model_num($rate) : 5,
            'inclusive' => ($g['inclusive'] ?? null) === true,
            'mode' => ($g['mode'] ?? null) === 'igst' ? 'igst' : 'split',
            'gstin' => $gstin,
        ],
        'service' => ['on' => ($s['on'] ?? null) === true, 'rate' => bill_r2(bill_clamp($s, 'rate', 0, 20, 5))],
        'extra' => ['on' => ($e['on'] ?? null) === true, 'name' => mb_substr(bill_text($e['name'] ?? null), 0, 30), 'rate' => bill_r2(bill_clamp($e, 'rate', 0, 30, 0))],
        'roundOff' => ($p['roundOff'] ?? null) === true,
        'invoicePrefix' => substr(preg_replace('/[^A-Za-z0-9\/\-_]/', '', js_string($p['invoicePrefix'] ?? 'INV-')), 0, 12),
    ];
    if ($cfg['gst']['on'] && !preg_match(GSTIN_RE, $gstin)) return 'Enter a valid 15-character GSTIN to charge GST.';
    if ($cfg['service']['on'] && $cfg['service']['rate'] <= 0) return 'Enter a service charge above 0%.';
    if ($cfg['extra']['on'] && ($cfg['extra']['name'] === '' || $cfg['extra']['rate'] <= 0)) return 'Give the additional tax a name and a rate above 0%.';
    return $cfg;
}

/**
 * Builds the bill for an item total.
 * - Prices exclusive of GST: service charge on items, GST on items + service charge, extra tax on items.
 * - Prices inclusive of GST: the service charge is also GST-inclusive and GST is shown as already included.
 */
function computeBill(array $cfg, float|int $items): array
{
    $items = bill_r2($items);
    $lines = [];
    $gst = $cfg['gst'];
    $service = $cfg['service'];
    $extra = $cfg['extra'];
    $total = (float) $items;

    $svc = $service['on'] ? bill_r2($items * $service['rate'] / 100) : 0;
    if ($service['on']) {
        $lines[] = ['label' => 'Service charge (' . bill_pct($service['rate']) . ')', 'amount' => $svc, 'kind' => 'add', 'note' => 'Optional'];
        $total += $svc;
    }

    if ($gst['on']) {
        $base = (float) $items + $svc;
        $tax = $gst['inclusive'] ? bill_r2($base - $base / (1 + $gst['rate'] / 100)) : bill_r2($base * $gst['rate'] / 100);
        $kind = $gst['inclusive'] ? 'incl' : 'add';
        if ($gst['mode'] === 'igst') {
            $lines[] = ['label' => 'IGST (' . bill_pct($gst['rate']) . ')', 'amount' => $tax, 'kind' => $kind];
        } else {
            $half = bill_r2($tax / 2);
            $lines[] = ['label' => 'CGST (' . bill_pct($gst['rate'] / 2) . ')', 'amount' => $half, 'kind' => $kind];
            $lines[] = ['label' => 'SGST (' . bill_pct($gst['rate'] / 2) . ')', 'amount' => bill_r2($tax - $half), 'kind' => $kind];
        }
        if (!$gst['inclusive']) $total += $tax;
    }

    if ($extra['on'] && $extra['rate'] > 0) {
        $x = bill_r2($items * $extra['rate'] / 100);
        $name = (string) ($extra['name'] ?? '');
        $lines[] = ['label' => ($name !== '' ? $name : 'Tax') . ' (' . bill_pct($extra['rate']) . ')', 'amount' => $x, 'kind' => 'add'];
        $total += $x;
    }

    $total = bill_r2($total);
    if (!empty($cfg['roundOff'])) {
        $rounded = model_num(model_round($total));
        $diff = bill_r2($rounded - $total);
        if ($diff != 0) $lines[] = ['label' => 'Round off', 'amount' => $diff, 'kind' => 'round'];
        $total = $rounded;
    }
    return ['items' => $items, 'lines' => $lines, 'total' => $total, 'gstin' => $gst['on'] ? $gst['gstin'] : '', 'inclusive' => $gst['on'] && $gst['inclusive']];
}

function invoiceNumber(string $prefix, int|float $n): string
{
    return ($prefix !== '' ? $prefix : 'INV-') . str_pad(model_js_str(model_num($n)), 4, '0', STR_PAD_LEFT);
}

/** JS encodeURIComponent. */
function bill_encode_uri_component(string $s): string
{
    return strtr(rawurlencode($s), ['%21' => '!', '%2A' => '*', '%27' => "'", '%28' => '(', '%29' => ')']);
}

/** A UPI payment link with the amount filled in. Kept short enough for the built-in QR encoder. */
function upiLink(string $upi, string $name, float|int $amount, string $note = ''): string
{
    $base = 'upi://pay?pa=' . bill_encode_uri_component($upi) . '&am=' . model_to_fixed($amount, 2) . '&cu=INR';
    $pn = '&pn=' . bill_encode_uri_component(mb_substr($name, 0, 24));
    $tn = $note !== '' ? '&tn=' . bill_encode_uri_component(mb_substr($note, 0, 20)) : '';
    foreach ([$base . $pn . $tn, $base . $pn, $base] as $link) if (strlen($link) <= 106) return $link;
    return $base;
}
