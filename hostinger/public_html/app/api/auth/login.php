<?php
/** POST /api/auth/login (TS: app/api/auth/login/route.ts). */

function handle_POST(Req $req): Response
{
    if (!sameOrigin($req)) return json(['error' => 'Invalid request origin.'], 403);
    try {
        $p = $req->json();
        if ($p === null) throw new TypeError('Empty body');
        if (!is_array($p)) $p = [];
        $email = normalizeEmail($p['email'] ?? null);
        $password = mb_substr(js_string($p['password'] ?? ''), 0, 128);
        if ($email === '' || $password === '') return json(['error' => 'Enter your email and password.'], 400);

        $user = attemptLogin($email, $password);
        if ($user === 'locked') return json(['error' => 'Too many failed attempts. Please wait 15 minutes and try again.'], 429);
        if (!$user) return json(['error' => 'Incorrect email or password.'], 401);

        return json(['redirect' => homePath($user)], 200, ['Set-Cookie' => createSession($req, $user['id'])]);
    } catch (Throwable) {
        return json(['error' => 'Could not sign you in. Please try again.'], 500);
    }
}
