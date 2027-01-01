<?php
/** Restaurant web addresses: "The Urban Café" → urban-cafe.<domain>. */

/** Labels that belong to RestroView itself and are never given to a restaurant. */
const RESERVED_SLUGS = ['www', 'api', 'app', 'admin', 'mail', 'email', 'smtp', 'imap', 'pop', 'ftp', 'cpanel', 'hpanel', 'webmail', 'ns1', 'ns2', 'dashboard', 'login', 'signup', 'help', 'support', 'blog', 'status', 'static', 'assets', 'cdn', 'restroview', 'test', 'demo'];

function slugify(string $name): string
{
    $s = mb_strtolower(trim($name));
    if (function_exists('iconv')) {
        $t = @iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $s);
        if ($t !== false && trim($t) !== '') $s = strtolower($t);
    }
    // Transliteration may leave marks such as 'e or "o for é and ö: drop them, keep the letter.
    $s = str_replace(["'", '"', '`', '^', '~'], '', $s);
    $s = preg_replace('/&/', ' and ', $s);
    $s = preg_replace('/[^a-z0-9]+/', '-', $s);
    $s = preg_replace('/^(the|a)-/', '', trim($s, '-'));
    $s = substr(trim((string) $s, '-'), 0, 40);
    return trim($s, '-');
}

/** Gives the restaurant an address made from its name (kept if it already has one). Returns it. */
function assignSlug(string $shopId, string $name): string
{
    $row = db_first('SELECT slug FROM shops WHERE id = ?', [$shopId]);
    if (!$row) return '';
    if (!empty($row['slug'])) return (string) $row['slug'];
    $base = slugify($name);
    if ($base === '' || strlen($base) < 2) $base = 'restaurant';
    if (in_array($base, RESERVED_SLUGS, true)) $base .= '-restaurant';
    for ($i = 1; $i <= 50; $i++) {
        $candidate = $i === 1 ? $base : substr($base, 0, 36) . '-' . $i;
        try {
            if (db_run('UPDATE shops SET slug = ? WHERE id = ? AND slug IS NULL', [$candidate, $shopId]) > 0) return $candidate;
            return (string) (db_first('SELECT slug FROM shops WHERE id = ?', [$shopId])['slug'] ?? '');
        } catch (PDOException $e) {
            if (!is_unique_violation($e)) throw $e;
        }
    }
    $fallback = substr($base, 0, 30) . '-' . substr(bin2hex(random_bytes(3)), 0, 5);
    db_run('UPDATE shops SET slug = ? WHERE id = ? AND slug IS NULL', [$fallback, $shopId]);
    return $fallback;
}

/** The restaurant's own page, e.g. https://urban-cafe.restroview.in, or "" before it has an address. */
function restaurantSiteUrl(?string $slug): string
{
    if (!$slug) return '';
    $site = parse_url(site_url());
    $port = isset($site['port']) ? ':' . $site['port'] : '';
    return ($site['scheme'] ?? 'https') . '://' . $slug . '.' . root_domain() . $port;
}

/** Restaurants without an address yet (e.g. moved from the Cloudflare version) get one. */
function backfillSlugs(int $limit = 500): void
{
    foreach (db_all('SELECT id, settings FROM shops WHERE slug IS NULL LIMIT ' . $limit) as $row) {
        $name = (string) (json_decode((string) $row['settings'], true)['name'] ?? '');
        assignSlug((string) $row['id'], $name);
    }
}
