<?php
/**
 * Puts a page together: head tags (SEO), the page's styles and scripts from the build, the
 * prepared HTML of public pages, and the live data the screen needs (window.__RV).
 */

/** The build's list of files (app/views/manifest.json). */
function asset_manifest(): array
{
    static $m = null;
    if ($m === null) {
        $file = APP_DIR . '/views/manifest.json';
        if (!is_file($file)) throw new RuntimeException('Run npm run build:hostinger and upload assets and app/views.');
        $m = json_decode((string) file_get_contents($file), true);
    }
    return $m;
}

/** Script, preload and style files for one page of hostinger/frontend/pages. */
function page_assets(string $entry): array
{
    $manifest = asset_manifest();
    $key = "hostinger/frontend/pages/$entry.tsx";
    if (!isset($manifest[$key])) throw new RuntimeException("Page $entry is not in the build.");
    $css = [];
    $preload = [];
    $seen = [];
    $walk = function (string $k, bool $top) use (&$walk, &$css, &$preload, &$seen, $manifest) {
        if (isset($seen[$k]) || !isset($manifest[$k])) return;
        $seen[$k] = true;
        $chunk = $manifest[$k];
        foreach ($chunk['imports'] ?? [] as $imp) $walk($imp, false);
        foreach ($chunk['css'] ?? [] as $c) $css[$c] = true;
        if (!$top) $preload[$chunk['file']] = true;
    };
    $walk($key, true);
    return ['script' => $manifest[$key]['file'], 'css' => array_keys($css), 'preload' => array_keys($preload)];
}

function script_json(mixed $data): string
{
    return str_replace(['<', '>', '&', "\u{2028}", "\u{2029}"], ['\u003c', '\u003e', '\u0026', '\u2028', '\u2029'], to_json($data));
}

/**
 * A full HTML page.
 *   $entry     page file in hostinger/frontend/pages
 *   $meta      merged metadata (page_metadata())
 *   $data      what the screen reads from window.__RV (user, pricing, props …)
 *   $prepared  use the HTML the build drew for this page (public pages)
 *   $script    false for pages drawn by PHP alone (restaurant pages)
 */
function render_page(string $entry, array $meta, array $data = [], bool $prepared = false, int $status = 200, string $body = '', bool $script = true): Response
{
    $assets = page_assets($entry);
    $seo = seo_data();
    $theme = $seo['site']['themeColor'] ?? '#18364a';
    $head = ['<meta charSet="utf-8"/>', '<meta name="viewport" content="width=device-width, initial-scale=1"/>', '<link rel="preload" href="/brand/logo-icon.png" as="image"/>'];
    foreach ($assets['css'] as $c) $head[] = '<link rel="stylesheet" href="/' . meta_e($c) . '"/>';
    if ($script) {
        $head[] = '<link rel="modulepreload" href="/' . meta_e($assets['script']) . '"/>';
        foreach ($assets['preload'] as $p) $head[] = '<link rel="modulepreload" href="/' . meta_e($p) . '"/>';
    }
    $head[] = render_metadata($meta);
    $head[] = '<meta name="theme-color" content="' . meta_e($theme) . '"/>';
    $head[] = '<link rel="icon" href="/icons/favicon-32.png" sizes="32x32" type="image/png"/>';
    $head[] = '<link rel="icon" href="/icons/favicon-64.png" sizes="64x64" type="image/png"/>';
    $head[] = '<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png"/>';

    if ($prepared) {
        $file = APP_DIR . "/views/$entry.html";
        $body = is_file($file) ? with_site_url((string) file_get_contents($file)) : '';
    }
    $lang = meta_e($seo['site']['lang'] ?? 'en-IN');
    $html = "<!DOCTYPE html>\n<html lang=\"$lang\">\n<head>\n" . implode("\n", $head) . "\n</head>\n<body>"
        . '<div id="rv-root" style="display:contents">' . $body . '</div>';
    if ($script) {
        $html .= '<script>window.__RV=' . script_json(['site' => site_url()] + $data) . ';</script>'
            . '<script type="module" src="/' . meta_e($assets['script']) . '"></script>';
    }
    $html .= "</body>\n</html>";
    return new Response($html, $status, ['Content-Type' => 'text/html; charset=utf-8', 'Cache-Control' => 'private, no-cache, no-store, max-age=0, must-revalidate']);
}

/** Simple "page not found", like the Cloudflare version's default. */
function not_found(): Response
{
    $html = '<!DOCTYPE html><html lang="en-IN"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><meta name="robots" content="noindex"/><title>404: This page could not be found.</title></head>'
        . '<body style="margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;height:100vh;display:flex;align-items:center;justify-content:center;color:#000;background:#fff">'
        . '<div style="display:flex;align-items:center"><h1 style="margin:0 20px 0 0;padding:0 23px 0 0;font-size:24px;font-weight:500;border-right:1px solid rgba(0,0,0,.3);line-height:49px">404</h1>'
        . '<h2 style="margin:0;font-size:14px;font-weight:400;line-height:49px">This page could not be found.</h2></div></body></html>';
    return new Response($html, 404, ['Content-Type' => 'text/html; charset=utf-8']);
}

/** Sends a visitor who is not signed in to the login page (TS: requireUser()). */
function require_user_or_login(): array|Response
{
    return getUser() ?? redirect_to('/login', 307);
}
