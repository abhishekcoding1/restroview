<?php
/**
 * RestroView on Hostinger: every request that is not a file (images, scripts, styles) comes here.
 *
 *   restroview.in/…            the website, dashboards and API (same addresses as before)
 *   www.restroview.in/…        sent to restroview.in
 *   urban-cafe.restroview.in   that restaurant's own page (app/pages/restaurant-site.php)
 */

// hPanel → Advanced → PHP Configuration: PHP 8.1 or newer with these extensions on.
$missing = array_values(array_filter(['pdo_mysql', 'openssl', 'curl', 'mbstring'], fn ($e) => !extension_loaded($e)));
if (PHP_VERSION_ID < 80100 || $missing) {
    http_response_code(503);
    header('Content-Type: text/plain; charset=utf-8');
    echo 'RestroView needs PHP 8.1 or newer (this server has ' . PHP_VERSION . ')'
        . ($missing ? ' and these PHP extensions: ' . implode(', ', $missing) : '')
        . ". Change it in hPanel → Advanced → PHP Configuration.\n";
    exit;
}

require __DIR__ . '/app/bootstrap.php';

/** API addresses and the file that answers each. */
const API_ROUTES = [
    '/api/admin' => 'admin',
    '/api/auth/forgot' => 'auth/forgot',
    '/api/auth/login' => 'auth/login',
    '/api/auth/logout' => 'auth/logout',
    '/api/auth/password' => 'auth/password',
    '/api/auth/profile' => 'auth/profile',
    '/api/auth/reset' => 'auth/reset',
    '/api/auth/signup' => 'auth/signup',
    '/api/business-account' => 'business-account',
    '/api/logo' => 'logo',
    '/api/menu-image' => 'menu-image',
    '/api/payment-qr' => 'payment-qr',
    '/api/plans' => 'plans',
    '/api/push' => 'push',
    '/api/razorpay/webhook' => 'razorpay/webhook',
    '/api/setup' => 'setup',
    '/api/workspace' => 'workspace',
];

/** Page addresses and the file that draws each. */
const PAGE_ROUTES = [
    '/' => 'home',
    '/pricing' => 'pricing',
    '/services' => 'services',
    '/login' => 'login',
    '/signup' => 'signup',
    '/forgot' => 'forgot',
    '/reset' => 'reset',
    '/setup' => 'setup',
    '/dashboard' => 'dashboard',
    '/business-account' => 'business-account',
    '/admin' => 'admin',
    '/restaurant-software-batala' => 'city',
    '/restaurant-software-amritsar' => 'city',
    '/restaurant-software-gurdaspur' => 'city',
    '/robots.txt' => 'robots',
    '/sitemap.xml' => 'sitemap',
    '/manifest.webmanifest' => 'manifest',
];

/** Old addresses: files that moved and pages that were removed, so old links still land somewhere. */
const MOVED = [
    '/restaurant-software-punjab' => '/',
    '/logo-icon.png' => '/brand/logo-icon.png',
    '/favicon-32.png' => '/icons/favicon-32.png',
    '/favicon-64.png' => '/icons/favicon-64.png',
    '/favicon.ico' => '/icons/favicon-32.png',
    '/apple-touch-icon.png' => '/icons/apple-touch-icon.png',
    '/og/restroview-og.png' => '/images/og/restroview-og.png',
];

const SECURITY_HEADERS = [
    'X-Content-Type-Options' => 'nosniff',
    'X-Frame-Options' => 'DENY',
    'Referrer-Policy' => 'strict-origin-when-cross-origin',
    'Permissions-Policy' => 'camera=(), microphone=(), geolocation=()',
];

function route(Req $req): Response
{
    $root = root_domain();
    $query = $_SERVER['QUERY_STRING'] ?? '';
    $pathAndQuery = ($_SERVER['REQUEST_URI'] ?? '/');
    $hostOnly = preg_replace('/:\d+$/', '', $req->host);

    // One address for search engines: www goes to the bare domain.
    if ($hostOnly === 'www.' . $root) {
        return redirect_to(site_url() . $pathAndQuery, in_array($req->method, ['GET', 'HEAD'], true) ? 301 : 308);
    }

    // A restaurant's own address.
    if ($root !== '' && str_ends_with($hostOnly, '.' . $root)) {
        $label = substr($hostOnly, 0, -strlen('.' . $root));
        if ($label !== '' && !str_contains($label, '.')) {
            require_once APP_DIR . '/pages/restaurant-site.php';
            return restaurant_site($req, $label);
        }
    }

    if (isset(MOVED[$req->path])) return redirect_to(MOVED[$req->path], 301);

    ensureSchema();

    if (isset(API_ROUTES[$req->path])) {
        require_once APP_DIR . '/api/' . API_ROUTES[$req->path] . '.php';
        $handler = 'handle_' . ($req->method === 'HEAD' ? 'GET' : $req->method);
        if (!function_exists($handler)) return new Response('', 405, ['Allow' => implode(', ', array_filter(['GET', 'POST', 'DELETE', 'PUT'], fn ($m) => function_exists("handle_$m")))]);
        return $handler($req);
    }

    $path = $req->path !== '/' ? rtrim($req->path, '/') : '/';
    if ($path !== $req->path) return redirect_to($path . ($query !== '' ? "?$query" : ''), 308);
    if (isset(PAGE_ROUTES[$path])) {
        require_once APP_DIR . '/pages/' . PAGE_ROUTES[$path] . '.php';
        return page($req);
    }
    return not_found();
}

$req = request();
try {
    $res = route($req);
} catch (Throwable $e) {
    error_log('[RestroView] ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    $res = str_starts_with($req->path, '/api/')
        ? json(['error' => 'Something went wrong. Please try again.'], 500)
        : new Response('<!DOCTYPE html><meta charset="utf-8"><title>Something went wrong</title><p style="font-family:sans-serif;padding:40px">Something went wrong. Please try again in a moment.</p>', 500, ['Content-Type' => 'text/html; charset=utf-8']);
}

foreach (SECURITY_HEADERS as $name => $value) $res->headers[$name] ??= $value;
// Guest table menus (?t=…), dashboards and the API never belong in search results.
if ($req->hasQuery('t') || array_filter(PRIVATE_PATHS, fn ($p) => str_starts_with($req->path, $p))) $res->headers['X-Robots-Tag'] = 'noindex, nofollow';
if ($req->scheme === 'https') $res->headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
if ($req->method === 'HEAD') $res->body = '';
$res->send();
