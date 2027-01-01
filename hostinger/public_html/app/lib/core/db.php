<?php
/**
 * MySQL / MariaDB access (Hostinger). Replaces Cloudflare D1.
 *
 *   db_first($sql, $params)  one row as an array, or null        (D1: .first())
 *   db_all($sql, $params)    every row                             (D1: .all().results)
 *   db_run($sql, $params)    rows matched by an UPDATE / DELETE    (D1: .run().meta.changes)
 *   db_tx(fn () => …)        all-or-nothing, like D1's db.batch([...])
 *
 * Numbers: integer columns come back as PHP ints, REAL/DOUBLE as floats. SUM() and AVG() of
 * integer columns come back as strings, so cast them ((int), (float)) before sending them out.
 */

function config(string $key, mixed $default = null): mixed
{
    static $config = null;
    if ($config === null) {
        $file = __DIR__ . '/../../config.php';
        $config = is_file($file) ? (require $file) : [];
        foreach (['DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USER', 'DB_PASS', 'SITE_URL', 'ROOT_DOMAIN', 'RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'] as $k) {
            $env = getenv('RV_' . $k);
            if ($env !== false && $env !== '') $config[$k] = $env;
        }
    }
    $value = $config[$key] ?? null;
    return $value === null || $value === '' ? $default : $value;
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo) return $pdo;
    $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', config('DB_HOST', 'localhost'), (int) config('DB_PORT', 3306), config('DB_NAME', ''));
    $pdo = new PDO($dsn, (string) config('DB_USER', ''), (string) config('DB_PASS', ''), [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
        PDO::ATTR_STRINGIFY_FETCHES => false,
        // rowCount() counts matched rows, like D1's meta.changes, not only rows whose values changed.
        PDO::MYSQL_ATTR_FOUND_ROWS => true,
    ]);
    // Same behaviour on every host: UTC, strict, and "||" is not used anywhere (use CONCAT()).
    $pdo->exec("SET time_zone = '+00:00', sql_mode = 'STRICT_ALL_TABLES,NO_ENGINE_SUBSTITUTION,ERROR_FOR_DIVISION_BY_ZERO'");
    return $pdo;
}

/** @param list<mixed> $params */
function db_query(string $sql, array $params = []): PDOStatement
{
    $st = db()->prepare($sql);
    foreach (array_values($params) as $i => $v) {
        $type = match (true) {
            is_int($v) => PDO::PARAM_INT,
            is_bool($v) => PDO::PARAM_INT,
            $v === null => PDO::PARAM_NULL,
            default => PDO::PARAM_STR,
        };
        if (is_bool($v)) $v = $v ? 1 : 0;
        if (is_float($v)) $v = is_finite($v) ? (floor($v) == $v && abs($v) < 9e15 ? (string) (int) $v : (string) $v) : '0';
        $st->bindValue($i + 1, $v, $type);
    }
    $st->execute();
    return $st;
}

function db_first(string $sql, array $params = []): ?array
{
    $row = db_query($sql, $params)->fetch();
    return $row === false ? null : $row;
}

/** @return list<array<string, mixed>> */
function db_all(string $sql, array $params = []): array
{
    return db_query($sql, $params)->fetchAll();
}

function db_run(string $sql, array $params = []): int
{
    return db_query($sql, $params)->rowCount();
}

/** Runs `$fn` in one transaction (nested calls join the outer one). */
function db_tx(callable $fn): mixed
{
    $pdo = db();
    if ($pdo->inTransaction()) return $fn();
    $pdo->beginTransaction();
    try {
        $result = $fn();
        $pdo->commit();
        return $result;
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}

/** Whether a failed statement broke a UNIQUE rule (TS: `String(e).includes("UNIQUE")`). */
function is_unique_violation(Throwable $e): bool
{
    return $e instanceof PDOException && ($e->errorInfo[1] ?? 0) === 1062;
}
