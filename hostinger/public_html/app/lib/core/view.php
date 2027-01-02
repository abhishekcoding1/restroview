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
    $head = ['<meta charSet="utf-8"/>', '<meta name="viewport" content="width=device-width, initial-scale=1"/>', '<link rel="preload" href="/brand/logo-icon.png" as="image"/>', '<link rel="preload" href="/fonts/yatra-one-latin-400.woff2" as="font" type="font/woff2" crossorigin="anonymous"/>'];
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
    // Outside the page's own HTML, so it never disturbs the screen coming to life.
    if (in_array($entry, WHATSAPP_PAGES, true) && !isset($data['t'])) $html .= whatsapp_button();
    if ($script) {
        $html .= '<script>window.__RV=' . script_json(['site' => site_url()] + $data) . ';</script>'
            . '<script type="module" src="/' . meta_e($assets['script']) . '"></script>';
    }
    $html .= "</body>\n</html>";
    return new Response($html, $status, ['Content-Type' => 'text/html; charset=utf-8', 'Cache-Control' => 'private, no-cache, no-store, max-age=0, must-revalidate']);
}

/** Pages of the public website (the ones with its footer): they show the WhatsApp button. */
const WHATSAPP_PAGES = ['home', 'pricing', 'services', 'city-batala', 'city-amritsar', 'city-gurdaspur', 'login', 'signup', 'forgot', 'reset'];

/** The WhatsApp chat button, with the number the Super Admin saved (TS: components/layout/whatsapp-button.tsx). */
function whatsapp_button(): string
{
    $href = whatsappLink((string) (loadPricing()['whatsapp'] ?? ''), "Hi RestroView, I'd like to know more.");
    if ($href === '') return '';
    return '<a class="wa-float" href="' . meta_e($href) . '" target="_blank" rel="noopener" aria-label="Chat with us on WhatsApp">'
        . '<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path fill="currentColor" d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/></svg></a>';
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
