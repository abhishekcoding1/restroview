<?php
/**
 * POST /api/auth/signup (TS: app/api/auth/signup/route.ts).
 * Creates an owner account only. The restaurant itself is added afterwards, from the guided setup at /setup.
 */

function handle_POST(Req $req): Response
{
    if (!sameOrigin($req)) return json(['error' => 'Invalid request origin.'], 403);
    try {
        $p = $req->json();
        if ($p === null) throw new TypeError('Empty body');
        if (!is_array($p)) $p = [];
        $name = clean($p['name'] ?? null);
        $email = normalizeEmail($p['email'] ?? null);
        $phone = clean($p['phone'] ?? null, 20);
        $password = js_string($p['password'] ?? '');

        if ($name === '') return json(['error' => 'Please enter your full name.'], 400);
        if (!validEmail($email)) return json(['error' => 'Please enter a valid email address.'], 400);
        // JS /^[0-9+\-\s]{10,20}$/ (\s includes Unicode spaces).
        if (!preg_match('/^[0-9+\-\s\x{00A0}\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}]{10,20}$/u', $phone)) return json(['error' => 'Please enter a valid mobile number.'], 400);
        if (!validPassword($password)) return json(['error' => 'Password must be at least 8 characters.'], 400);

        $exists = db_first('SELECT 1 FROM users WHERE email = ?', [$email]);
        if ($exists) return json(['error' => 'An account with this email already exists. Please log in.'], 409);

        $userId = uid();
        db_run('INSERT INTO users (id, email, name, phone, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)', [$userId, $email, $name, $phone, hashPassword($password), now_ms()]);
        return json(['redirect' => '/setup'], 201, ['Set-Cookie' => createSession($req, $userId)]);
    } catch (Throwable $e) {
        if (is_unique_violation($e)) return json(['error' => 'An account with this email already exists. Please log in.'], 409);
        return json(['error' => 'Could not create your account. Please try again.'], 500);
    }
}
