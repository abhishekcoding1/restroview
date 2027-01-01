<?php
/**
 * Prints <head> tags from the same metadata the Cloudflare (Next.js) version defines: the site
 * defaults (lib/seo/metadata.ts rootMetadata) merged with the page's own `metadata` export.
 * The tags and their order follow what Next.js prints, so search results look the same.
 */

function meta_e(mixed $v): string
{
    return htmlspecialchars(js_string($v), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/** A path or URL from metadata, resolved against the live site (like Next's metadataBase). */
function meta_url(string $v): string
{
    if (preg_match('#^https?://#i', $v)) return $v;
    $url = absoluteUrl($v);
    return $v === '/' ? rtrim($url, '/') : $url;
}

function meta_robots(array $r): string
{
    $parts = [];
    if (array_key_exists('index', $r)) $parts[] = $r['index'] ? 'index' : 'noindex';
    if (array_key_exists('follow', $r)) $parts[] = $r['follow'] ? 'follow' : 'nofollow';
    foreach ($r as $k => $v) {
        if (in_array($k, ['index', 'follow', 'googleBot'], true)) continue;
        $parts[] = is_bool($v) ? ($v ? $k : '') : "$k:" . js_string($v);
    }
    return implode(', ', array_filter($parts));
}

/** The merged metadata of a page: page keys replace the site defaults, the title uses the template. */
function page_metadata(string $page, array $extra = []): array
{
    $seo = seo_data();
    $root = $seo['root'];
    $own = array_merge($seo['pages'][$page] ?? [], $extra);
    $meta = array_merge($root, $own);
    $title = $own['title'] ?? null;
    if (is_string($title)) $meta['title'] = str_replace('%s', $title, $root['title']['template'] ?? '%s');
    elseif (is_array($root['title'] ?? null)) $meta['title'] = $root['title']['default'] ?? '';
    return $meta;
}

/** All head tags for a page's metadata. */
function render_metadata(array $m): string
{
    $t = [];
    $t[] = '<title>' . meta_e($m['title'] ?? '') . '</title>';
    if (!empty($m['description'])) $t[] = '<meta name="description" content="' . meta_e($m['description']) . '"/>';
    if (!empty($m['applicationName'])) $t[] = '<meta name="application-name" content="' . meta_e($m['applicationName']) . '"/>';
    if (!empty($m['keywords'])) $t[] = '<meta name="keywords" content="' . meta_e(implode(',', (array) $m['keywords'])) . '"/>';
    foreach ($m['authors'] ?? [] as $a) {
        if (!empty($a['name'])) $t[] = '<meta name="author" content="' . meta_e($a['name']) . '"/>';
        if (!empty($a['url'])) $t[] = '<link rel="author" href="' . meta_e(meta_url($a['url'])) . '"/>';
    }
    foreach (['creator', 'publisher', 'category'] as $k) if ($k !== 'category' && !empty($m[$k])) $t[] = "<meta name=\"$k\" content=\"" . meta_e($m[$k]) . '"/>';
    if (isset($m['formatDetection'])) {
        $fd = [];
        foreach (['telephone', 'address', 'email'] as $k) if (($m['formatDetection'][$k] ?? null) === false) $fd[] = "$k=no";
        if ($fd) $t[] = '<meta name="format-detection" content="' . implode(', ', $fd) . '"/>';
    }
    if (!empty($m['category'])) $t[] = '<meta name="category" content="' . meta_e($m['category']) . '"/>';
    if (isset($m['robots'])) {
        $t[] = '<meta name="robots" content="' . meta_e(meta_robots($m['robots'])) . '"/>';
        if (isset($m['robots']['googleBot'])) $t[] = '<meta name="googlebot" content="' . meta_e(meta_robots($m['robots']['googleBot'])) . '"/>';
    }
    if ($og = $m['openGraph'] ?? null) {
        foreach (['title', 'description'] as $k) if (isset($og[$k])) $t[] = "<meta property=\"og:$k\" content=\"" . meta_e($og[$k]) . '"/>';
        if (isset($og['url'])) $t[] = '<meta property="og:url" content="' . meta_e(meta_url($og['url'])) . '"/>';
        if (isset($og['siteName'])) $t[] = '<meta property="og:site_name" content="' . meta_e($og['siteName']) . '"/>';
        if (isset($og['type'])) $t[] = '<meta property="og:type" content="' . meta_e($og['type']) . '"/>';
        if (isset($og['locale'])) $t[] = '<meta property="og:locale" content="' . meta_e($og['locale']) . '"/>';
        foreach ($og['images'] ?? [] as $img) {
            $img = is_string($img) ? ['url' => $img] : $img;
            $t[] = '<meta property="og:image" content="' . meta_e(meta_url($img['url'])) . '"/>';
            foreach (['width', 'height', 'alt'] as $k) if (isset($img[$k])) $t[] = "<meta property=\"og:image:$k\" content=\"" . meta_e($img[$k]) . '"/>';
        }
    }
    if ($tw = $m['twitter'] ?? null) {
        foreach (['card', 'title', 'description'] as $k) if (isset($tw[$k])) $t[] = "<meta name=\"twitter:$k\" content=\"" . meta_e($tw[$k]) . '"/>';
        foreach ($tw['images'] ?? [] as $img) $t[] = '<meta name="twitter:image" content="' . meta_e(meta_url(is_string($img) ? $img : $img['url'])) . '"/>';
    }
    $t[] = '<link rel="manifest" href="/manifest.webmanifest"/>';
    if (isset($m['alternates']['canonical'])) $t[] = '<link rel="canonical" href="' . meta_e(meta_url($m['alternates']['canonical'])) . '"/>';
    foreach ($m['other'] ?? [] as $name => $value) $t[] = '<meta name="' . meta_e($name) . '" content="' . meta_e($value) . '"/>';
    return implode("\n", $t);
}
