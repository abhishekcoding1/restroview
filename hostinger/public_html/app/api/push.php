<?php
/**
 * /api/push (TS: app/api/push/route.ts).
 * GET: the public key browsers need to subscribe; "" while Web Push is not set up.
 * POST: stores or removes this device's push subscription. Signed-in team members get restaurant
 * alerts; guests (with a table QR token and visit session) get alerts about their own order.
 */

function handle_GET(Req $req): Response
{
    return json(['key' => pushKey()]);
}

/** JS truthiness for a value that came from JSON. */
function push_api_truthy(mixed $v): bool
{
    if (is_string($v)) return $v !== '';
    if (is_float($v)) return $v != 0.0 && !is_nan($v);
    if (is_array($v)) return true;
    return (bool) $v;
}

function handle_POST(Req $req): Response
{
    if (!sameOrigin($req)) return json(['error' => 'Invalid request origin.'], 403);
    try {
        $p = $req->json();
        if ($p === null) throw new TypeError('Empty body'); // TS: reading a property of null throws
        if (!is_array($p)) $p = [];
        if (($p['action'] ?? null) === 'unsubscribe') {
            db_run('DELETE FROM push_subs WHERE endpoint = ?', [clean($p['endpoint'] ?? null, 1000)]);
            return json(['ok' => true]);
        }
        if (!pushKey()) return json(['error' => 'Phone alerts are not set up yet.'], 400);
        $sub = readSubscription($p['subscription'] ?? null);
        if (!$sub) return json(['error' => "This browser's alert subscription is not valid."], 400);
        $now = now_ms();

        if (push_api_truthy($p['token'] ?? null)) {
            $link = db_first('SELECT shop FROM table_links WHERE token = ?', [clean($p['token'], 40)]);
            $session = clean($p['session'] ?? null, 80);
            if (!$link || mb_strlen($session) < 16) return json(['error' => 'Please rescan the table QR code.'], 400);
            db_tx(function () use ($now, $sub, $link, $session) {
                db_run("DELETE FROM push_subs WHERE user_id = '' AND created_at < ?", [$now - 2 * 86400000]);
                db_run(
                    "INSERT INTO push_subs (endpoint, p256dh, auth, user_id, login, shop, session, created_at) VALUES (?, ?, ?, '', NULL, ?, ?, ?)
                     ON DUPLICATE KEY UPDATE p256dh = VALUES(p256dh), auth = VALUES(auth), user_id = '', login = NULL, shop = VALUES(shop), session = VALUES(session), created_at = VALUES(created_at)",
                    [$sub['endpoint'], $sub['p256dh'], $sub['auth'], $link['shop'], $session, $now],
                );
            });
            return json(['ok' => true]);
        }

        $user = getUser();
        if (!$user) return json(['error' => 'Please sign in again.'], 401);
        db_run(
            "INSERT INTO push_subs (endpoint, p256dh, auth, user_id, login, shop, session, created_at) VALUES (?, ?, ?, ?, ?, '', '', ?)
             ON DUPLICATE KEY UPDATE p256dh = VALUES(p256dh), auth = VALUES(auth), user_id = VALUES(user_id), login = VALUES(login), shop = '', session = '', created_at = VALUES(created_at)",
            [$sub['endpoint'], $sub['p256dh'], $sub['auth'], $user['id'], currentSessionId(), $now],
        );
        return json(['ok' => true]);
    } catch (Throwable $e) {
        error_log('[RestroView] push: ' . $e->getMessage());
        return json(['error' => 'Could not turn on phone alerts. Please try again.'], 500);
    }
}
