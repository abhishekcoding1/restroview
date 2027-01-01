<?php
/** POST /api/auth/reset (TS: app/api/auth/reset/route.ts). Sets a new password from a one-time reset link, signs out every device and signs this one in. */

function handle_POST(Req $req): Response
{
    if (!sameOrigin($req)) return json(['error' => 'Invalid request origin.'], 403);
    try {
        $p = $req->json();
        if ($p === null) throw new TypeError('Empty body');
        if (!is_array($p)) $p = [];
        $password = js_string($p['password'] ?? '');
        if (!validPassword($password)) return json(['error' => 'Use 8 to 128 characters for your new password.'], 400);
        $user = resetLinkUser(js_string($p['token'] ?? ''));
        if (!$user) return json(['error' => 'This reset link has expired or was already used. Ask for a new one.'], 400);
        $hash = hashPassword($password);
        db_tx(function () use ($user, $hash) {
            db_run('UPDATE users SET password_hash = ? WHERE id = ?', [$hash, $user['id']]);
            db_run('DELETE FROM reset_tokens WHERE user_id = ?', [$user['id']]);
            db_run('DELETE FROM reset_requests WHERE user_id = ?', [$user['id']]);
            db_run('DELETE FROM login_attempts WHERE email = ?', [$user['email']]);
        });
        destroyAllSessions($user['id']);
        $full = db_first('SELECT id, email, name, phone, is_admin FROM users WHERE id = ?', [$user['id']]);
        if (!$full) throw new RuntimeException('User vanished');
        $redirect = homePath(['id' => (string) $full['id'], 'email' => (string) $full['email'], 'name' => (string) $full['name'], 'phone' => (string) $full['phone'], 'isAdmin' => false]);
        return json(['redirect' => $redirect], 200, ['Set-Cookie' => createSession($req, $user['id'])]);
    } catch (Throwable $e) {
        error_log('[RestroView] reset: ' . $e->getMessage());
        return json(['error' => 'Could not change your password. Please try again.'], 500);
    }
}
