<?php
/** /robots.txt — public pages open to search engines; dashboards, admin and the API are not. */
function page(Req $req): Response
{
    $lines = ['User-Agent: *', 'Allow: /'];
    foreach ([...PRIVATE_PATHS, '/*?t='] as $p) $lines[] = "Disallow: $p";
    $body = implode("\n", $lines) . "\n\nHost: " . site_url() . "\nSitemap: " . absoluteUrl('/sitemap.xml') . "\n";
    return new Response($body, 200, ['Content-Type' => 'text/plain; charset=utf-8', 'Cache-Control' => 'public, max-age=3600']);
}
