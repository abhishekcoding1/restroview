<?php
/**
 * Requests, responses and small input helpers. Mirrors the helpers the Cloudflare version
 * takes from lib/account/auth.ts (json, clean, sameOrigin …) so route code reads the same.
 */

/** A message the visitor should see, with its HTTP status (TS: `throw new UserError(...)`). */
final class HttpError extends RuntimeException
{
    public function __construct(string $message, public int $status = 400)
    {
        parent::__construct($message);
    }
}

/** Throws a visitor-facing error (TS: `fail(message)`). */
function fail(string $message, int $status = 400): never
{
    throw new HttpError($message, $status);
}

/** A finished response. Routes return one; index.php sends it. */
final class Response
{
    /** @param array<string, string|string[]> $headers */
    public function __construct(public string $body = '', public int $status = 200, public array $headers = [])
    {
    }

    public function send(): void
    {
        http_response_code($this->status);
        foreach ($this->headers as $name => $value) {
            foreach ((array) $value as $i => $v) header("$name: $v", $i === 0 && strcasecmp($name, 'Set-Cookie') !== 0);
        }
        echo $this->body;
    }
}

/** JSON exactly like the browser version expects it: slashes and Indian text kept as they are. */
function to_json(mixed $data): string
{
    return json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE | JSON_THROW_ON_ERROR);
}

/** TS: `json(data, status, headers)`. Never cached. */
function json(mixed $data, int $status = 200, array $extra = []): Response
{
    return new Response(to_json($data), $status, ['Content-Type' => 'application/json', 'Cache-Control' => 'no-store'] + $extra);
}

function redirect_to(string $location, int $status = 302): Response
{
    return new Response('', $status, ['Location' => $location, 'Cache-Control' => 'no-store']);
}

/** The incoming request, with the few things routes need (TS: `Request`). */
final class Req
{
    public string $method;
    public string $path;
    public string $scheme;
    public string $host;
    /** Full URL, like `new URL(req.url)` in the TS version. */
    public string $url;
    public string $origin;
    /** @var array<string, string> */
    public array $query;
    private ?string $raw = null;

    public function __construct()
    {
        $this->method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
        $uri = $_SERVER['REQUEST_URI'] ?? '/';
        $this->path = rawurldecode(parse_url($uri, PHP_URL_PATH) ?: '/');
        $this->scheme = self::isHttps() ? 'https' : 'http';
        $this->host = strtolower(preg_replace('/[^A-Za-z0-9.\-:\[\]]/', '', $_SERVER['HTTP_HOST'] ?? 'localhost'));
        $this->origin = $this->scheme . '://' . $this->host;
        $this->url = $this->origin . $uri;
        $this->query = array_map(fn ($v) => is_array($v) ? '' : (string) $v, $_GET);
    }

    /** HTTPS directly, or through Cloudflare / a proxy. */
    private static function isHttps(): bool
    {
        if (!empty($_SERVER['HTTPS']) && strtolower((string) $_SERVER['HTTPS']) !== 'off') return true;
        if (strtolower($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https') return true;
        return str_contains($_SERVER['HTTP_CF_VISITOR'] ?? '', '"https"');
    }

    public function query(string $name, string $default = ''): string
    {
        return $this->query[$name] ?? $default;
    }

    public function hasQuery(string $name): bool
    {
        return array_key_exists($name, $this->query);
    }

    public function header(string $name): ?string
    {
        $key = 'HTTP_' . strtoupper(str_replace('-', '_', $name));
        if ($key === 'HTTP_CONTENT_TYPE') return $_SERVER['CONTENT_TYPE'] ?? null;
        return isset($_SERVER[$key]) ? (string) $_SERVER[$key] : null;
    }

    public function cookie(string $name): ?string
    {
        return isset($_COOKIE[$name]) && is_string($_COOKIE[$name]) ? $_COOKIE[$name] : null;
    }

    public function text(): string
    {
        return $this->raw ??= (string) file_get_contents('php://input');
    }

    /** TS: `await req.json()`. Throws on a body that is not JSON. Objects come back as arrays. */
    public function json(): mixed
    {
        return json_decode($this->text(), true, 64, JSON_THROW_ON_ERROR);
    }

    /** Client IP, through Cloudflare when it is in front. */
    public function ip(): string
    {
        return (string) ($_SERVER['HTTP_CF_CONNECTING_IP'] ?? $_SERVER['REMOTE_ADDR'] ?? '');
    }
}

function request(): Req
{
    static $req = null;
    return $req ??= new Req();
}

/** Epoch milliseconds (TS: `Date.now()`). */
function now_ms(): int
{
    return (int) floor(microtime(true) * 1000);
}

/** JS `String(v)` for values that came from JSON. */
function js_string(mixed $v): string
{
    return match (true) {
        $v === null => '',
        $v === true => 'true',
        $v === false => 'false',
        is_float($v) => (floor($v) == $v && abs($v) < 1e15) ? (string) (int) $v : (string) $v,
        is_array($v) => array_is_list($v) ? implode(',', array_map('js_string', $v)) : '[object Object]',
        default => (string) $v,
    };
}

/** TS: `clean(v, max)` — trimmed text, at most `max` characters. */
function clean(mixed $v, int $max = 100): string
{
    return mb_substr(trim(js_string($v), " \t\n\r\0\x0B\u{00A0}\u{FEFF}"), 0, $max);
}

function normalizeEmail(mixed $v): string
{
    return mb_strtolower(clean($v, 254));
}

function validEmail(string $e): bool
{
    return (bool) preg_match('/^[^\s@]+@[^\s@]+\.[^\s@]+$/u', $e);
}

function validPassword(string $p): bool
{
    $n = mb_strlen($p);
    return $n >= 8 && $n <= 128;
}

/** Rejects cross-site state-changing requests (TS: `sameOrigin(req)`). */
function sameOrigin(Req $req): bool
{
    $origin = $req->header('Origin');
    if ($origin === null || $origin === '') return true;
    $host = parse_url($origin, PHP_URL_HOST);
    if (!$host) return false;
    $port = parse_url($origin, PHP_URL_PORT);
    return strtolower($host . ($port ? ":$port" : '')) === $req->host;
}

/** JS `Number(v)` for JSON input: numbers and numeric strings, else NaN. */
function js_number(mixed $v): float
{
    if (is_int($v) || is_float($v)) return (float) $v;
    if (is_bool($v)) return $v ? 1.0 : 0.0;
    if ($v === null) return 0.0;
    if (is_string($v)) {
        $t = trim($v);
        if ($t === '') return 0.0;
        return is_numeric($t) ? (float) $t : NAN;
    }
    return NAN;
}

/** A JSON object, even when empty or keyed by numbers (a PHP array could become `[]`). */
function obj(array $a): stdClass
{
    return (object) $a;
}
