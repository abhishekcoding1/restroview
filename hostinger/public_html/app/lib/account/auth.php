<?php
/** Passwords, sessions and logins. Same formats as the Cloudflare version, so moved accounts keep working. */

const SESSION_COOKIE = 'tt_session';
const SESSION_DAYS = 30;
const PASSWORD_ITERATIONS = 100000;
const MAX_FAILED_LOGINS = 5;
const LOCK_WINDOW = 15 * 60 * 1000;
const RESET_HOURS = 24;
const DUMMY_HASH = 'pbkdf2-sha256$100000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';

/* ---------- password hashing (PBKDF2-SHA256, same stored format) ---------- */

function hashPassword(string $password): string
{
    $salt = random_bytes(16);
    $hash = hash_pbkdf2('sha256', $password, $salt, PASSWORD_ITERATIONS, 32, true);
    return 'pbkdf2-sha256$' . PASSWORD_ITERATIONS . '$' . base64_encode($salt) . '$' . base64_encode($hash);
}

function verifyPassword(string $password, string $stored): bool
{
    $parts = explode('$', $stored);
    if (count($parts) < 4 || $parts[0] !== 'pbkdf2-sha256' || $parts[2] === '' || $parts[3] === '') return false;
    $iterations = (int) $parts[1];
    $salt = base64_decode($parts[2], true);
    if ($iterations < 1 || $iterations > 1000000 || $salt === false) return false;
    $actual = base64_encode(hash_pbkdf2('sha256', $password, $salt, $iterations, 32, true));
    return hash_equals($parts[3], $actual);
}

/* ---------- sessions ---------- */

function sha256(string $value): string
{
    return hash('sha256', $value);
}

function randomToken(): string
{
    return rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
}

function cookieFlags(Req $req): string
{
    return 'Path=/; HttpOnly; SameSite=Lax' . ($req->scheme === 'https' ? '; Secure' : '');
}

/** Creates a session and returns the Set-Cookie header value. */
function createSession(Req $req, string $userId): string
{
    $token = randomToken();
    $now = now_ms();
    db_tx(function () use ($userId, $now, $token) {
        db_run('DELETE FROM sessions WHERE user_id = ? AND expires_at < ?', [$userId, $now]);
        db_run('INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)', [sha256($token), $userId, $now + SESSION_DAYS * 86400000, $now]);
    });
    return SESSION_COOKIE . "=$token; Max-Age=" . (SESSION_DAYS * 86400) . '; ' . cookieFlags($req);
}

function destroySession(Req $req): string
{
    $token = $req->cookie(SESSION_COOKIE);
    if ($token) db_run('DELETE FROM sessions WHERE id = ?', [sha256($token)]);
    return SESSION_COOKIE . '=; Max-Age=0; ' . cookieFlags($req);
}

/** Signs a user out of every device. */
function destroyAllSessions(string $userId): void
{
    db_run('DELETE FROM sessions WHERE user_id = ?', [$userId]);
}

/** @return array{id:string,email:string,name:string,phone:string,isAdmin:bool} */
function toUser(array $r): array
{
    return ['id' => (string) $r['id'], 'email' => (string) $r['email'], 'name' => (string) $r['name'], 'phone' => (string) $r['phone'], 'isAdmin' => (int) $r['is_admin'] === 1];
}

/** The signed-in browser's session id (a hash), used to tie its push alerts to this login. */
function currentSessionId(): string
{
    $token = request()->cookie(SESSION_COOKIE);
    return $token && strlen($token) <= 100 ? sha256($token) : '';
}

/** The signed-in user, or null. Looked up once per request. */
function getUser(): ?array
{
    static $cache = [];
    $token = request()->cookie(SESSION_COOKIE);
    if (!$token || strlen($token) > 100) return null;
    if (array_key_exists($token, $cache)) return $cache[$token];
    $row = db_first('SELECT u.id, u.email, u.name, u.phone, u.is_admin FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND s.expires_at > ?', [sha256($token), now_ms()]);
    return $cache[$token] = $row ? toUser($row) : null;
}

/** Forgets the cached user (after a login or logout in the same request). */
function forgetUser(): void
{
    // getUser() keys its cache by cookie token; a changed cookie is a new key, so nothing to do.
}

/* ---------- login ---------- */

/** @return array|string|null the user, "locked", or null */
function attemptLogin(string $email, string $password): array|string|null
{
    $now = now_ms();
    $recent = db_first('SELECT COUNT(*) AS n FROM login_attempts WHERE email = ? AND created_at > ?', [$email, $now - LOCK_WINDOW]);
    if ((int) ($recent['n'] ?? 0) >= MAX_FAILED_LOGINS) return 'locked';

    $row = db_first('SELECT id, email, name, phone, is_admin, password_hash FROM users WHERE email = ?', [$email]);
    $ok = verifyPassword($password, $row['password_hash'] ?? DUMMY_HASH);
    if (!$row || !$ok) {
        db_tx(function () use ($now, $email) {
            db_run('DELETE FROM login_attempts WHERE created_at < ?', [$now - 86400000]);
            db_run('INSERT INTO login_attempts (email, created_at) VALUES (?, ?)', [$email, $now]);
        });
        return null;
    }
    db_run('DELETE FROM login_attempts WHERE email = ?', [$email]);
    return toUser($row);
}

/* ---------- password reset links ---------- */

/** A one-time link that lets the account holder choose a new password. Replaces older links. */
function issueResetLink(Req $req, string $userId, string $createdBy): array
{
    $token = randomToken();
    $now = now_ms();
    db_tx(function () use ($userId, $now, $token, $createdBy) {
        db_run('DELETE FROM reset_tokens WHERE user_id = ? OR expires_at < ?', [$userId, $now]);
        db_run('INSERT INTO reset_tokens (id, user_id, expires_at, created_by, created_at) VALUES (?, ?, ?, ?, ?)', [sha256($token), $userId, $now + RESET_HOURS * 3600000, $createdBy, $now]);
        db_run('DELETE FROM reset_requests WHERE user_id = ?', [$userId]);
    });
    return ['url' => $req->origin . '/reset?token=' . $token, 'hours' => RESET_HOURS];
}

/** The account a reset link belongs to, while the link is still valid. */
function resetLinkUser(string $token): ?array
{
    if ($token === '' || strlen($token) > 100) return null;
    return db_first('SELECT u.id, u.email, u.name FROM reset_tokens t JOIN users u ON u.id = t.user_id WHERE t.id = ? AND t.expires_at > ? AND u.is_admin = 0', [sha256($token), now_ms()]);
}

/** A readable temporary password, e.g. for resets and new staff. */
function temporaryPassword(): string
{
    $chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    $out = '';
    foreach (str_split(random_bytes(10)) as $b) $out .= $chars[ord($b) % strlen($chars)];
    return $out;
}
