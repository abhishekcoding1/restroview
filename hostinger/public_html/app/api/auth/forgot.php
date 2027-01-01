<?php
/**
 * POST /api/auth/forgot (TS: app/api/auth/forgot/route.ts).
 * "Forgot password": records a reset request for whoever manages the account. Staff are helped
 * by their restaurant owner (it shows on the owner's Staff page); owners by the Super Admin,
 * who sends a one-time reset link. The answer is the same whether or not the email exists.
 */

function handle_POST(Req $req): Response
{
    if (!sameOrigin($req)) return json(['error' => 'Invalid request origin.'], 403);
    try {
        $p = $req->json();
        if ($p === null) throw new TypeError('Empty body');
        if (!is_array($p)) $p = [];
        $email = normalizeEmail($p['email'] ?? null);
        if (!validEmail($email)) return json(['error' => 'Enter the email address you log in with.'], 400);
        $now = now_ms();
        $user = db_first('SELECT id, name, created_by FROM users WHERE email = ? AND is_admin = 0', [$email]);
        if ($user) {
            // At most one alert every 10 minutes per account (TS: upsert … WHERE requested_at < ?3 RETURNING).
            $fresh = db_run('UPDATE reset_requests SET requested_at = ? WHERE user_id = ? AND requested_at < ?', [$now, $user['id'], $now - 10 * 60000]) > 0
                || db_run('INSERT IGNORE INTO reset_requests (user_id, requested_at) VALUES (?, ?)', [$user['id'], $now]) > 0;
            if ($fresh && (string) $user['created_by'] !== '') {
                $rows = db_all('SELECT shop FROM members WHERE user_id = ?', [$user['id']]);
                foreach ($rows as $r) {
                    pushStaff($r['shop'], ['Owner'], ['title' => 'Password reset request', 'body' => $user['name'] . ' forgot their password. Open Staff to reset it.', 'tag' => 'reset-' . $user['id'], 'url' => '/dashboard']);
                }
            }
        }
        return json(['ok' => true]);
    } catch (Throwable $e) {
        error_log('[RestroView] forgot: ' . $e->getMessage());
        return json(['error' => 'Could not send your request. Please try again.'], 500);
    }
}
