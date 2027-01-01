<?php
/**
 * Web Push: phone alerts that arrive even when RestroView is closed or the phone is locked
 * (TS: lib/notifications/push.ts). VAPID (RFC 8292) and aes128gcm payload encryption (RFC 8291)
 * with PHP's own openssl, hash and curl: no extra packages.
 * Turned on by VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY in config.php (the same values as the
 * Cloudflare version: the public key as base64url raw point, the private key as base64url `d`,
 * from `npm run push:keys`). Without them the in-page alerts still work.
 */

/* ---------- running work after the response ---------- */

/**
 * Runs `$fn` once the response has been sent (TS: `waitUntil`), so pushes never slow down the
 * person who acted. On LiteSpeed / PHP-FPM the visitor's connection is closed first.
 */
function after_response(callable $fn): void
{
    static $registered = false;
    $GLOBALS['__after_response'][] = $fn;
    if ($registered) return;
    $registered = true;
    register_shutdown_function(static function (): void {
        if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
        elseif (function_exists('litespeed_finish_request')) litespeed_finish_request();
        ignore_user_abort(true);
        @set_time_limit(60);
        // Callbacks may queue more work; keep going until the queue is empty.
        while ($GLOBALS['__after_response']) {
            $job = array_shift($GLOBALS['__after_response']);
            try {
                $job();
            } catch (Throwable $e) {
                error_log('[RestroView] background job failed: ' . $e->getMessage());
            }
        }
    });
}

/* ---------- small byte helpers ---------- */

function push_b64url(string $bytes): string
{
    return rtrim(strtr(base64_encode($bytes), '+/', '-_'), '=');
}

function push_unb64url(string $s): string
{
    $out = base64_decode(strtr($s, '-_', '+/') . substr('===', (strlen($s) + 3) % 4), true);
    if ($out === false) throw new RuntimeException('Invalid base64url data.');
    return $out;
}

/** DER length bytes. */
function push_der_len(int $n): string
{
    return $n < 128 ? chr($n) : ($n < 256 ? "\x81" . chr($n) : "\x82" . pack('n', $n));
}

/** A P-256 public key (65-byte uncompressed point) as a PEM SubjectPublicKeyInfo. */
function push_public_pem(string $point): string
{
    if (strlen($point) !== 65 || $point[0] !== "\x04") throw new RuntimeException('Invalid P-256 public key.');
    // SEQUENCE { SEQUENCE { id-ecPublicKey, prime256v1 }, BIT STRING point }
    $der = "\x30\x59\x30\x13\x06\x07\x2a\x86\x48\xce\x3d\x02\x01\x06\x08\x2a\x86\x48\xce\x3d\x03\x01\x07\x03\x42\x00" . $point;
    return "-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode($der), 64, "\n") . "-----END PUBLIC KEY-----\n";
}

/** A P-256 private key (32-byte `d` and its public point) as a PEM SEC1 ECPrivateKey. */
function push_private_pem(string $d, string $point): string
{
    if (strlen($d) !== 32) throw new RuntimeException('Invalid P-256 private key.');
    if (strlen($point) !== 65 || $point[0] !== "\x04") throw new RuntimeException('Invalid P-256 public key.');
    // SEQUENCE { INTEGER 1, OCTET STRING d, [0] prime256v1, [1] BIT STRING point }
    $der = "\x30\x77\x02\x01\x01\x04\x20" . $d . "\xa0\x0a\x06\x08\x2a\x86\x48\xce\x3d\x03\x01\x07\xa1\x44\x03\x42\x00" . $point;
    return "-----BEGIN EC PRIVATE KEY-----\n" . chunk_split(base64_encode($der), 64, "\n") . "-----END EC PRIVATE KEY-----\n";
}

/** ECDSA signature from openssl (DER) to the raw r||s form JWTs use (64 bytes for P-256). */
function push_der_to_raw(string $der): string
{
    $pos = 0;
    $read = static function () use ($der, &$pos): string {
        if (($der[$pos] ?? '') !== "\x02") throw new RuntimeException('Bad ECDSA signature.');
        $len = ord($der[$pos + 1]);
        $int = substr($der, $pos + 2, $len);
        $pos += 2 + $len;
        return str_pad(ltrim($int, "\x00"), 32, "\x00", STR_PAD_LEFT);
    };
    if (($der[0] ?? '') !== "\x30") throw new RuntimeException('Bad ECDSA signature.');
    $pos = ord($der[1]) & 0x80 ? 2 + (ord($der[1]) & 0x7f) : 2;
    $r = $read();
    $s = $read();
    return $r . $s;
}

/* ---------- VAPID ---------- */

/** The public VAPID key browsers subscribe with, or "" when push is not set up. */
function pushKey(): string
{
    $pub = trim((string) config('VAPID_PUBLIC_KEY', ''));
    $priv = trim((string) config('VAPID_PRIVATE_KEY', ''));
    return $pub !== '' && $priv !== '' ? $pub : '';
}

/** The VAPID signing key, built once per request. */
function push_vapid_key(): OpenSSLAsymmetricKey
{
    static $key = null;
    if ($key) return $key;
    $pem = push_private_pem(push_unb64url(trim((string) config('VAPID_PRIVATE_KEY', ''))), push_unb64url(pushKey()));
    $key = openssl_pkey_get_private($pem);
    if (!$key) throw new RuntimeException('The VAPID private key could not be read.');
    return $key;
}

/** The push service's origin (TS: `new URL(endpoint).origin`). */
function push_origin(string $endpoint): string
{
    $scheme = strtolower((string) parse_url($endpoint, PHP_URL_SCHEME));
    $host = strtolower((string) parse_url($endpoint, PHP_URL_HOST));
    $port = parse_url($endpoint, PHP_URL_PORT);
    return $scheme . '://' . $host . ($port && !($scheme === 'https' && $port === 443) ? ':' . $port : '');
}

function vapidHeader(string $endpoint): string
{
    $header = push_b64url(to_json(['typ' => 'JWT', 'alg' => 'ES256']));
    $subject = trim((string) config('VAPID_SUBJECT', ''));
    $claims = push_b64url(to_json([
        'aud' => push_origin($endpoint), 'exp' => intdiv(now_ms(), 1000) + 12 * 3600, 'sub' => $subject !== '' ? $subject : site_url(),
    ]));
    if (!openssl_sign("$header.$claims", $der, push_vapid_key(), OPENSSL_ALGO_SHA256)) throw new RuntimeException('VAPID signing failed.');
    return "vapid t=$header.$claims." . push_b64url(push_der_to_raw($der)) . ', k=' . pushKey();
}

/* ---------- payload encryption (RFC 8291) ---------- */

/**
 * A fresh P-256 key pair for one message. Built from a random private number (openssl works out
 * the public point when it loads the key), because openssl_pkey_new() needs an openssl.cnf that
 * some hosts lack.
 */
function push_ephemeral_key(): OpenSSLAsymmetricKey
{
    $order = hex2bin('ffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
    for ($i = 0; $i < 8; $i++) {
        $d = random_bytes(32);
        if ($d === str_repeat("\x00", 32) || strcmp($d, $order) >= 0) continue;
        // SEQUENCE { INTEGER 1, OCTET STRING d, [0] prime256v1 }
        $der = "\x30\x31\x02\x01\x01\x04\x20" . $d . "\xa0\x0a\x06\x08\x2a\x86\x48\xce\x3d\x03\x01\x07";
        $key = openssl_pkey_get_private("-----BEGIN EC PRIVATE KEY-----\n" . chunk_split(base64_encode($der), 64, "\n") . "-----END EC PRIVATE KEY-----\n");
        if ($key) return $key;
    }
    throw new RuntimeException('Could not create a key for this message.');
}

/** Encrypts a payload for one subscription (RFC 8291, a single aes128gcm record). Returns the body bytes. */
function encryptPayload(array $sub, string $payload): string
{
    $uaPublic = push_unb64url($sub['p256dh']);
    $authSecret = push_unb64url($sub['auth']);
    $uaKey = openssl_pkey_get_public(push_public_pem($uaPublic));
    if (!$uaKey) throw new RuntimeException("The subscription's public key is not valid.");

    $local = push_ephemeral_key();
    $ec = openssl_pkey_get_details($local)['ec'];
    $asPublic = "\x04" . str_pad($ec['x'], 32, "\x00", STR_PAD_LEFT) . str_pad($ec['y'], 32, "\x00", STR_PAD_LEFT);

    $shared = openssl_pkey_derive($uaKey, $local, 32);
    if ($shared === false || strlen($shared) !== 32) throw new RuntimeException('Key agreement failed.');
    $ikm = hash_hkdf('sha256', $shared, 32, "WebPush: info\0" . $uaPublic . $asPublic, $authSecret);
    $salt = random_bytes(16);
    $cek = hash_hkdf('sha256', $ikm, 16, "Content-Encoding: aes128gcm\0", $salt);
    $nonce = hash_hkdf('sha256', $ikm, 12, "Content-Encoding: nonce\0", $salt);
    $sealed = openssl_encrypt($payload . "\x02", 'aes-128-gcm', $cek, OPENSSL_RAW_DATA, $nonce, $tag, '', 16);
    if ($sealed === false) throw new RuntimeException('Encryption failed.');
    $rs = "\x00\x00\x10\x00"; // record size 4096
    return $salt . $rs . chr(strlen($asPublic)) . $asPublic . $sealed . $tag;
}

/* ---------- sending ---------- */

/**
 * Sends one message to these devices at the same time and deletes the subscriptions the push
 * service says are gone (404 / 410).
 * @param list<array{endpoint:string,p256dh:string,auth:string}> $subs
 * @param array{title:string,body:string,tag:string,url:string} $msg
 */
function push_deliver(array $subs, array $msg): void
{
    $body = to_json($msg);
    $topic = substr((string) preg_replace('/[^A-Za-z0-9_-]/', '', $msg['tag']), 0, 32);
    $mh = curl_multi_init();
    $handles = [];
    foreach ($subs as $i => $sub) {
        try {
            $ch = curl_init($sub['endpoint']);
            curl_setopt_array($ch, [
                CURLOPT_POST => true,
                CURLOPT_POSTFIELDS => encryptPayload($sub, $body),
                CURLOPT_HTTPHEADER => [
                    'Authorization: ' . vapidHeader($sub['endpoint']),
                    'Content-Encoding: aes128gcm',
                    'Content-Type: application/octet-stream',
                    'TTL: 3600',
                    'Urgency: high',
                    $topic !== '' ? "Topic: $topic" : 'Topic;',
                    'Expect:',
                ],
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_FOLLOWLOCATION => false,
                CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
                CURLOPT_CONNECTTIMEOUT => 5,
                CURLOPT_TIMEOUT => 10,
            ]);
            curl_multi_add_handle($mh, $ch);
            $handles[$i] = $ch;
        } catch (Throwable $e) {
            error_log('[RestroView] push failed: ' . $e->getMessage());
        }
    }

    $errors = [];
    do {
        $status = curl_multi_exec($mh, $running);
        while ($info = curl_multi_info_read($mh)) {
            if ($info['result'] !== CURLE_OK) $errors[spl_object_id($info['handle'])] = curl_strerror($info['result']) . ' ' . curl_error($info['handle']);
        }
        if ($running && curl_multi_select($mh, 1.0) === -1) usleep(10000);
    } while ($running && $status === CURLM_OK);

    $gone = [];
    foreach ($handles as $i => $ch) {
        $code = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        if ($code === 404 || $code === 410) $gone[] = $subs[$i]['endpoint'];
        elseif ($code === 0) error_log('[RestroView] push failed: ' . trim($errors[spl_object_id($ch)] ?? 'no response'));
        elseif ($code < 200 || $code > 299) error_log('[RestroView] push rejected ' . $code . ' ' . substr((string) curl_multi_getcontent($ch), 0, 300));
        curl_multi_remove_handle($mh, $ch);
    }
    curl_multi_close($mh);

    if ($gone) db_run('DELETE FROM push_subs WHERE endpoint IN (' . implode(', ', array_fill(0, count($gone), '?')) . ')', $gone);
}

/** Runs after the response is sent, so pushes never slow down the person who acted. */
function push_later(callable $work): void
{
    if (!pushKey()) return;
    after_response(static function () use ($work): void {
        try {
            $work();
        } catch (Throwable $e) {
            error_log('[RestroView] push job failed: ' . $e->getMessage());
        }
    });
}

/**
 * Alerts the restaurant's team members whose role is in `$roles` ("Owner" for the owner),
 * except `$exclude` (whoever caused the event, who already knows).
 * @param array{title:string,body:string,tag:string,url:string} $msg
 */
function pushStaff(string $shop, array $roles, array $msg, string $exclude = ''): void
{
    push_later(static function () use ($shop, $roles, $msg, $exclude): void {
        $roles = array_values(array_map('strval', $roles));
        $parts = [];
        $params = [$exclude];
        if (in_array('Owner', $roles, true)) {
            $parts[] = 'SELECT owner_id FROM shops WHERE id = ?';
            $params[] = $shop;
        }
        if ($roles) {
            $parts[] = 'SELECT user_id FROM members WHERE shop = ? AND role IN (' . implode(', ', array_fill(0, count($roles), '?')) . ')';
            array_push($params, $shop, ...$roles);
        }
        if (!$parts) return;
        $results = db_all(
            "SELECT p.endpoint, p.p256dh, p.auth FROM push_subs p WHERE p.user_id <> '' AND p.user_id <> ? AND p.user_id IN (" . implode(' UNION ', $parts) . ')',
            $params,
        );
        if ($results) push_deliver($results, $msg);
    });
}

/** Alerts every phone that joined this table visit. */
function pushGuests(string $shop, string $session, array $msg): void
{
    push_later(static function () use ($shop, $session, $msg): void {
        $results = db_all("SELECT endpoint, p256dh, auth FROM push_subs WHERE shop = ? AND session = ? AND user_id = ''", [$shop, $session]);
        if ($results) push_deliver($results, $msg);
    });
}

/* ---------- subscriptions ---------- */

// Only the browsers' own push services: the server never posts to any other address.
const PUSH_HOSTS = ['/^fcm\.googleapis\.com$/D', '/^android\.googleapis\.com$/D', '/^updates\.push\.services\.mozilla\.com$/D', '/^web\.push\.apple\.com$/D', '/\.push\.apple\.com$/D', '/\.notify\.windows\.com$/D'];

/**
 * Checks a browser subscription before it is stored. Returns ['endpoint', 'p256dh', 'auth'] or null.
 * Stricter than a URL parser on purpose: the address must be plain https://host/path (no login
 * part, no port other than 443, no backslashes or spaces), so curl can never be sent elsewhere.
 */
function readSubscription(mixed $v): ?array
{
    $s = is_array($v) ? $v : [];
    $keys = isset($s['keys']) && is_array($s['keys']) ? $s['keys'] : [];
    $endpoint = mb_substr(js_string($s['endpoint'] ?? null), 0, 1000);
    $p256dh = js_string($keys['p256dh'] ?? null);
    $auth = js_string($keys['auth'] ?? null);
    if (!preg_match('#^https://([A-Za-z0-9.\-]+)(?::443)?(?:[/?\#][^\s\\\\]*)?$#iD', $endpoint, $m)) return null;
    $host = strtolower($m[1]);
    $allowed = false;
    foreach (PUSH_HOSTS as $re) if (preg_match($re, $host)) { $allowed = true; break; }
    if (!$allowed || !preg_match('/^[A-Za-z0-9_-]{86,88}$/D', $p256dh) || !preg_match('/^[A-Za-z0-9_-]{16,24}$/D', $auth)) return null;
    return ['endpoint' => $endpoint, 'p256dh' => $p256dh, 'auth' => $auth];
}
