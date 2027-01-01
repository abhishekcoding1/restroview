<?php
/**
 * A restaurant's own page at <slug>.<domain>: a hero with its logo, name and address, how guests
 * order, where to find it, and a button that opens the owner's dashboard on the main site.
 */

function rs_e(mixed $v): string
{
    return htmlspecialchars(js_string($v), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/** A small inline icon (Lucide shapes, the same icon set the app uses). */
function rs_icon(string $name, int $size = 20): string
{
    $paths = [
        'scan' => '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/>',
        'utensils' => '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
        'receipt' => '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 17.5v-11"/>',
        'pin' => '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
        'phone' => '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
        'dashboard' => '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
        'arrow' => '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
        'map' => '<path d="M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z"/><path d="M15 5.764v15"/><path d="M9 3.236v15"/>',
    ];
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' . $size . '" height="' . $size . '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' . ($paths[$name] ?? '') . '</svg>';
}

function rs_initials(string $name): string
{
    $words = array_values(array_filter(preg_split('/\s+/u', trim($name)) ?: []));
    $out = '';
    foreach (array_slice($words, 0, 2) as $w) $out .= mb_strtoupper(mb_substr($w, 0, 1));
    return $out !== '' ? $out : 'R';
}

function restaurant_site(Req $req, string $slug): Response
{
    ensureSchema();
    $site = site_url();
    $row = preg_match('/^[a-z0-9-]{1,63}$/', $slug) ? db_first('SELECT ' . SHOP_COLUMNS . ' FROM shops s WHERE s.slug = ?', [$slug]) : null;
    $state = $row ? stateOf($row) : 'Removed';
    if (!$row || $state === 'Removed' || $state === 'Rejected') return not_found();

    if ($req->path === '/robots.txt') {
        $body = "User-Agent: *\n" . ($state === 'Active' ? "Allow: /\n\nSitemap: https://{$req->host}/sitemap.xml\n" : "Disallow: /\n");
        return new Response($body, 200, ['Content-Type' => 'text/plain; charset=utf-8', 'Cache-Control' => 'public, max-age=3600']);
    }
    if ($req->path === '/sitemap.xml') {
        $xml = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n<url>\n<loc>https://{$req->host}/</loc>\n<changefreq>monthly</changefreq>\n<priority>1</priority>\n</url>\n</urlset>\n";
        return new Response($xml, 200, ['Content-Type' => 'application/xml', 'Cache-Control' => 'public, max-age=3600']);
    }
    // Anything else on this address (dashboard, login, table links …) lives on the main site.
    if ($req->path !== '/') return redirect_to($site . ($_SERVER['REQUEST_URI'] ?? '/'), 301);

    $s = parseSettings((string) $row['settings']);
    $name = (string) ($s['name'] ?: 'Restaurant');
    $address = trim((string) ($s['address'] ?? ''));
    $phone = trim((string) ($s['phone'] ?? ''));
    $accent = isValidAccent($s['accent'] ?? '') ? $s['accent'] : DEFAULT_ACCENT;
    $logo = logoUrl($row) !== '' ? $site . logoUrl($row) : '';
    $features = featuresOf($row);
    $own = restaurantSiteUrl($slug);
    $dashboard = $site . '/dashboard';
    $mapLink = $address !== '' ? 'https://www.google.com/maps/search/?api=1&query=' . rawurlencode($name . ', ' . $address) : '';
    $tel = preg_replace('/[^0-9+]/', '', $phone);
    $live = $state === 'Active';

    $steps = [
        ['scan', 'Scan the QR on your table', 'Every table has its own code. Point your phone camera at it, no app needed.'],
        ['utensils', 'Order from our menu', 'Browse the menu, pick your dishes and send the order straight to our kitchen.'],
        ['receipt', $features['billing'] ? 'Pay when you are done' : 'Enjoy your meal', $features['billing'] ? 'Your bill is ready on your phone. Pay at the counter in one go.' : 'We bring your food to the table as soon as it is ready.'],
    ];

    $description = "$name" . ($address !== '' ? " in $address" : '') . '. Scan the QR code on your table to see the menu and order from your phone.';
    $meta = [
        'title' => $name . ($address !== '' ? ' · ' . mb_substr($address, 0, 60) : ''),
        'description' => $description,
        'robots' => $live ? ['index' => true, 'follow' => true] : ['index' => false, 'follow' => false],
        'alternates' => ['canonical' => $own . '/'],
        'openGraph' => ['type' => 'website', 'siteName' => $name, 'locale' => 'en_IN', 'url' => $own . '/', 'title' => $name, 'description' => $description, 'images' => [$logo ?: absoluteUrl('/images/og/restroview-og.png')]],
        'twitter' => ['card' => 'summary', 'title' => $name, 'description' => $description],
    ];
    $schema = array_filter([
        '@context' => 'https://schema.org', '@type' => 'Restaurant', 'name' => $name, 'url' => $own . '/',
        'image' => $logo ?: null, 'telephone' => $phone ?: null,
        'address' => $address !== '' ? ['@type' => 'PostalAddress', 'streetAddress' => $address, 'addressCountry' => 'IN'] : null,
        'hasMap' => $mapLink ?: null, 'acceptsReservations' => false,
    ], fn ($v) => $v !== null);

    ob_start(); ?>
<div class="rs" style="--rs-accent:<?= rs_e($accent) ?>">
  <header class="rs-top">
    <div class="rs-wrap rs-top-in">
      <a class="rs-brand" href="/" aria-label="<?= rs_e($name) ?> home">
        <span class="rs-logo"><?php if ($logo): ?><img src="<?= rs_e($logo) ?>" alt="" width="40" height="40"/><?php else: ?><?= rs_e(rs_initials($name)) ?><?php endif ?></span>
        <b><?= rs_e($name) ?></b>
      </a>
      <a class="rs-btn rs-btn-ghost" href="<?= rs_e($dashboard) ?>"><?= rs_icon('dashboard', 17) ?>Open dashboard</a>
    </div>
  </header>

  <main>
    <section class="rs-hero">
      <div class="rs-wrap rs-hero-in">
        <div class="rs-hero-copy">
          <span class="rs-kicker"><?= rs_icon('utensils', 15) ?><?= $live ? 'NOW SERVING' : 'COMING SOON' ?></span>
          <h1><?= rs_e($name) ?></h1>
          <?php if ($address !== ''): ?><p class="rs-address"><?= rs_icon('pin', 18) ?><?= rs_e($address) ?></p><?php endif ?>
          <p class="rs-lead">Sit down, scan the QR code on your table and order from your phone. Your food comes straight from our kitchen to your table.</p>
          <div class="rs-actions">
            <a class="rs-btn rs-btn-primary" href="<?= rs_e($dashboard) ?>"><?= rs_icon('dashboard', 18) ?>Open dashboard<?= rs_icon('arrow', 17) ?></a>
            <?php if ($tel !== ''): ?><a class="rs-btn rs-btn-light" href="tel:<?= rs_e($tel) ?>"><?= rs_icon('phone', 17) ?>Call us</a><?php endif ?>
          </div>
        </div>
        <div class="rs-hero-art" aria-hidden="true">
          <div class="rs-card">
            <span class="rs-card-logo"><?php if ($logo): ?><img src="<?= rs_e($logo) ?>" alt=""/><?php else: ?><?= rs_e(rs_initials($name)) ?><?php endif ?></span>
            <b><?= rs_e($name) ?></b>
            <div class="rs-card-qr"><?= rs_icon('scan', 64) ?></div>
            <small>SCAN TO VIEW MENU &amp; ORDER</small>
          </div>
        </div>
      </div>
    </section>

    <section class="rs-section">
      <div class="rs-wrap">
        <p class="rs-eyebrow">HOW TO ORDER</p>
        <h2>Order from your table in three steps</h2>
        <ol class="rs-steps">
          <?php foreach ($steps as $i => [$icon, $title, $text]): ?>
          <li><span class="rs-step-icon"><?= rs_icon($icon, 22) ?></span><em><?= $i + 1 ?></em><b><?= rs_e($title) ?></b><p><?= rs_e($text) ?></p></li>
          <?php endforeach ?>
        </ol>
      </div>
    </section>

    <section class="rs-section rs-visit">
      <div class="rs-wrap rs-visit-in">
        <div>
          <p class="rs-eyebrow">VISIT US</p>
          <h2>Come hungry, leave happy</h2>
          <ul class="rs-contact">
            <?php if ($address !== ''): ?><li><span><?= rs_icon('pin', 19) ?></span><div><small>Address</small><b><?= rs_e($address) ?></b></div></li><?php endif ?>
            <?php if ($phone !== ''): ?><li><span><?= rs_icon('phone', 19) ?></span><div><small>Phone</small><b><a href="tel:<?= rs_e($tel) ?>"><?= rs_e($phone) ?></a></b></div></li><?php endif ?>
          </ul>
          <?php if ($mapLink): ?><a class="rs-btn rs-btn-light" href="<?= rs_e($mapLink) ?>" target="_blank" rel="noopener"><?= rs_icon('map', 17) ?>Get directions</a><?php endif ?>
        </div>
        <div class="rs-owner">
          <span class="rs-owner-icon"><?= rs_icon('dashboard', 22) ?></span>
          <b>Owner or staff?</b>
          <p>Orders, tables, menu and bills are waiting in your dashboard.</p>
          <a class="rs-btn rs-btn-primary" href="<?= rs_e($dashboard) ?>">Open dashboard<?= rs_icon('arrow', 17) ?></a>
        </div>
      </div>
    </section>
  </main>

  <footer class="rs-foot"><div class="rs-wrap">© <?= gmdate('Y') ?> <?= rs_e($name) ?> · Powered by <a href="<?= rs_e($site) ?>/">RestroView</a></div></footer>
  <script type="application/ld+json"><?= script_json($schema) ?></script>
</div>
<?php
    $body = (string) ob_get_clean();
    $res = render_page('restaurant-site', $meta, [], false, 200, $body, false);
    $res->headers['Cache-Control'] = 'public, max-age=300';
    return $res;
}
