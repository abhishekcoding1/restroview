<?php
/** POST /api/auth/password (TS: app/api/auth/password/route.ts). Changes the signed-in user's password and signs out their other devices. */

function handle_POST(Req $req): Response
{
    if (!sameOrigin($req)) return json(['error' => 'Invalid request origin.'], 403);
    $user = getUser();
    if (!$user) return json(['error' => 'Please sign in again.'], 401);
    try {
        $p = $req->json();
        if ($p === null) throw new TypeError('Empty body');
        if (!is_array($p)) $p = [];
        $current = js_string($p['current'] ?? '');
        $next = js_string($p['next'] ?? '');
        if (!validPassword($next)) return json(['error' => 'New password must be at least 8 characters.'], 400);

        $row = db_first('SELECT password_hash FROM users WHERE id = ?', [$user['id']]);
        if (!$row || !verifyPassword($current, (string) $row['password_hash'])) return json(['error' => 'Current password is incorrect.'], 400);

        db_run('UPDATE users SET password_hash = ? WHERE id = ?', [hashPassword($next), $user['id']]);
        destroyAllSessions($user['id']);
        return json(['ok' => true], 200, ['Set-Cookie' => createSession($req, $user['id'])]);
    } catch (Throwable) {
        return json(['error' => 'Could not change your password. Please try again.'], 500);
    }
}
