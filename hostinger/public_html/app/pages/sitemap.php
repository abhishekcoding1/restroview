<?php
/** /sitemap.xml — every public page, most important first. Add new public pages here. */
function page(Req $req): Response
{
    $now = gmdate('Y-m-d\TH:i:s.v\Z');
    $pages = [['/', 1, 'weekly'], ['/pricing', 0.9, 'weekly'], ['/services', 0.8, 'monthly']];
    foreach (seo_data()['locations'] as $l) $pages[] = ['/' . $l['slug'], 0.9, 'monthly'];
    $pages[] = ['/signup', 0.7, 'monthly'];
    $pages[] = ['/login', 0.3, 'yearly'];
    $xml = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n";
    foreach ($pages as [$path, $priority, $freq]) {
        $xml .= "<url>\n<loc>" . htmlspecialchars(absoluteUrl($path)) . "</loc>\n<lastmod>$now</lastmod>\n<changefreq>$freq</changefreq>\n<priority>$priority</priority>\n</url>\n";
    }
    return new Response($xml . "</urlset>\n", 200, ['Content-Type' => 'application/xml', 'Cache-Control' => 'public, max-age=3600']);
}
