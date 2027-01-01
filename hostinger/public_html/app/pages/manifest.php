<?php
/** /manifest.webmanifest — lets phones install RestroView like an app. */
function page(Req $req): Response
{
    $s = seo_data()['site'];
    $m = [
        'name' => $s['name'] . ': Restaurant QR Menu & Ordering', 'short_name' => $s['name'], 'description' => $s['description'], 'lang' => $s['lang'],
        'start_url' => '/dashboard', 'scope' => '/', 'display' => 'standalone', 'background_color' => $s['background'], 'theme_color' => $s['themeColor'],
        'categories' => ['business', 'food', 'productivity'],
        'icons' => [
            ['src' => '/icons/icon-192.png', 'sizes' => '192x192', 'type' => 'image/png', 'purpose' => 'any'],
            ['src' => '/icons/icon-512.png', 'sizes' => '512x512', 'type' => 'image/png', 'purpose' => 'any'],
            ['src' => '/icons/maskable-512.png', 'sizes' => '512x512', 'type' => 'image/png', 'purpose' => 'maskable'],
        ],
    ];
    return new Response(json_encode($m, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), 200, ['Content-Type' => 'application/manifest+json', 'Cache-Control' => 'public, max-age=3600']);
}
