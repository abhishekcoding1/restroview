<?php
/**
 * POST /api/auth/profile (TS: app/api/auth/profile/route.ts).
 * Changes the signed-in user's name and login email. The current password is required, and a new
 * email signs out every other device, so a stolen session cannot take the account over.
 */

function handle_POST(Req $req): Response
{
    if (!sameOrigin($req)) return json(['error' => 'Invalid request origin.'], 403);
    $user = getUser();
    if (!$user) return json(['error' => 'Please sign in again.'], 401);
    try {
        $p = $req->json();
        if ($p === null) throw new TypeError('Empty body');
        if (!is_array($p)) $p = [];
        $name = clean($p['name'] ?? null);
        if ($name === '') $name = $user['name'];
        $email = normalizeEmail($p['email'] ?? null);
        $current = js_string($p['current'] ?? '');
        if (!validEmail($email)) return json(['error' => 'Please enter a valid email address.'], 400);

        $row = db_first('SELECT password_hash FROM users WHERE id = ?', [$user['id']]);
        if (!$row || !verifyPassword($current, (string) $row['password_hash'])) return json(['error' => 'Current password is incorrect.'], 400);

        $changedEmail = $email !== $user['email'];
        if ($changedEmail && db_first('SELECT 1 FROM users WHERE email = ? AND id <> ?', [$email, $user['id']]))
            return json(['error' => 'Another account already uses this email.'], 409);

        db_run('UPDATE users SET name = ?, email = ? WHERE id = ?', [$name, $email, $user['id']]);
        if (!$changedEmail) return json(['ok' => true, 'name' => $name, 'email' => $email], 200);
        destroyAllSessions($user['id']);
        return json(['ok' => true, 'name' => $name, 'email' => $email], 200, ['Set-Cookie' => createSession($req, $user['id'])]);
    } catch (Throwable $e) {
        if (is_unique_violation($e)) return json(['error' => 'Another account already uses this email.'], 409);
        return json(['error' => 'Could not update your details. Please try again.'], 500);
    }
}
