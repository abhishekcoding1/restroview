<?php
/**
 * Search-engine basics (TS: lib/seo/site.ts). The wording of titles, descriptions and share
 * previews comes from the same TypeScript files, copied into app/views/seo.json by the build.
 */

/** Pages that only make sense for signed-in people. Kept out of search results and robots.txt. */
const PRIVATE_PATHS = ['/api/', '/admin', '/dashboard', '/business-account', '/setup', '/reset', '/forgot'];

/** app/views/seo.json, with the build's placeholder address swapped for the live one. */
function seo_data(): array
{
    static $data = null;
    if ($data !== null) return $data;
    $file = APP_DIR . '/views/seo.json';
    if (!is_file($file)) throw new RuntimeException('Run npm run build:hostinger and upload app/views.');
    $raw = (string) file_get_contents($file);
    $placeholder = json_decode($raw, true)['placeholder'] ?? 'https://__RV_SITE__';
    return $data = json_decode(str_replace($placeholder, site_url(), $raw), true);
}

/** A site path as a full URL on the live domain (TS: absoluteUrl). */
function absoluteUrl(string $path = '/'): string
{
    if (preg_match('#^https?://#i', $path)) return $path;
    return site_url() . '/' . ltrim($path, '/');
}

/** Swaps the build's placeholder address in prepared HTML for the live one. */
function with_site_url(string $html): string
{
    return str_replace(seo_data()['placeholder'] ?? 'https://__RV_SITE__', site_url(), $html);
}
