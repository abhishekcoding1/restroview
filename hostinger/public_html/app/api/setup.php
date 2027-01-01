<?php
/**
 * POST /api/setup (TS: app/api/setup/route.ts).
 * First-time restaurant setup, after the owner has created an account.
 * Creates the restaurant with its brand and the tables its plan gives: on the free trial (open straight away)
 * when RestroView offers one, otherwise waiting for approval. Then gives it its own web address.
 */

function handle_POST(Req $req): Response
{
    if (!sameOrigin($req)) return json(['error' => 'Invalid request origin.'], 403);
    $user = getUser();
    if (!$user) return json(['error' => 'Please sign in.'], 401);
    if ($user['isAdmin']) return json(['error' => "Administrators don't need a restaurant."], 403);
    try {
        $p = $req->json();
        if ($p === null) throw new TypeError('Empty body');
        if (!is_array($p)) $p = [];
        $name = clean($p['restaurant'] ?? null);
        $address = clean($p['address'] ?? null, 200);
        $phone = clean($p['phone'] ?? null, 20);
        if ($phone === '') $phone = $user['phone'];
        if ($name === '') return json(['error' => "Please enter your restaurant's name."], 400);
        if ($address === '') return json(['error' => "Please enter your restaurant's address."], 400);
        // JS /^[0-9+\-\s]{10,20}$/ (\s includes Unicode spaces).
        if (!preg_match('/^[0-9+\-\s\x{00A0}\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}]{10,20}$/u', $phone)) return json(['error' => 'Please enter a valid contact number.'], 400);
        $accent = isValidAccent($p['accent'] ?? null) ? js_string($p['accent'] ?? null) : DEFAULT_ACCENT;
        $logo = is_string($p['logo'] ?? null) ? $p['logo'] : '';
        if ($logo !== '' && !isValidImage($logo)) return json(['error' => 'Logo must be a PNG, JPG or WebP under 180 KB.'], 400);

        $already = db_first('SELECT 1 FROM shops WHERE owner_id = ?', [$user['id']]);
        if ($already) return json(['redirect' => '/dashboard'], 200);
        $access = newShopAccess(true);
        // The owner does not pick a number: the plan decides (see startTables).
        $count = (int) startTables($access['maxTables']);

        $tables = [];
        for ($i = 0; $i < $count; $i++) {
            $tables[] = ['id' => uid(), 'name' => 'Table ' . str_pad((string) ($i + 1), 2, '0', STR_PAD_LEFT), 'seats' => 0, 'token' => uid()];
        }
        $settings = makeSettings($name, $user['name'], $address, $phone, $accent);
        $settings['tables'] = $tables;
        $shopId = uid();
        $now = now_ms();
        // The trial runs to the end of its last day, India time; today counts as day 1.
        $trialDays = $access['trialDays'];
        $trialEnd = $trialDays ? dayEndIndia(gmdate('Y-m-d', (int) floor(($now + 19800000 + ($trialDays - 1) * 86400000) / 1000))) : 0;
        // TS: NaN is falsy.
        if (is_float($trialEnd) && is_nan($trialEnd)) $trialEnd = 0;
        $status = ($trialEnd || $access['free']) ? 'active' : 'pending';
        $expiry = $trialEnd ?: ($access['free'] ? FREE_FOREVER : 0);

        $created = db_tx(function () use ($shopId, $user, $settings, $logo, $access, $status, $expiry, $now, $trialEnd, $trialDays, $tables) {
            // Guarded insert: a second, concurrent submit creates nothing.
            $inserted = db_run(
                'INSERT INTO shops (id, owner_id, settings, logo, features, plan, access_status, expiry_at, created_at)
                 SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM shops WHERE owner_id = ?)',
                [$shopId, $user['id'], to_json($settings), $logo, $access['features'], $access['plan'], $status, $expiry, $now, $user['id']],
            );
            if ($inserted < 1) return false;
            if ($trialEnd) {
                db_run("INSERT INTO access_events (id, shop, action, recorded_at, note, actor) VALUES (?, ?, 'free trial', ?, ?, ?)",
                    [uid(), $shopId, $now, js_string($trialDays) . '-day free trial started', $user['id']]);
            }
            foreach ($tables as $t) db_run('INSERT INTO table_links (token, shop) VALUES (?, ?)', [$t['token'], $shopId]);
            return true;
        });
        if ($created) {
            // The restaurant's own address (name.<domain>). Setup never fails because of it.
            try {
                assignSlug($shopId, $name);
            } catch (Throwable $e) {
                error_log('[RestroView] assignSlug: ' . $e->getMessage());
            }
        }
        return json(['redirect' => '/dashboard'], 201);
    } catch (Throwable) {
        return json(['error' => 'Could not set up your restaurant. Please try again.'], 500);
    }
}
