<?php
// Local testing only: php -S 127.0.0.1:8080 app/cli/dev-router.php (from public_html).
// Does what .htaccess does on Hostinger: real files are served, app/ is blocked, the rest goes to index.php.
$path = rawurldecode(parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/');
if (preg_match('#^/app(/|$)#', $path)) { http_response_code(403); exit; }
$file = dirname(__DIR__, 2) . $path;
if ($path !== '/' && is_file($file)) {
    if (str_ends_with($path, '.webmanifest')) header('Content-Type: application/manifest+json');
    return false;
}
require dirname(__DIR__, 2) . '/index.php';
