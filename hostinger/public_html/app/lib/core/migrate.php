<?php
/**
 * Database updates. Files in app/database run once each, in name order, and are remembered in
 * the schema_migrations table. After you upload a new version, the first visit applies any new
 * file by itself: nothing to run by hand.
 *
 * Restaurant data is never removed by an update: migrations only add tables and columns
 * (scripts/check-migrations.mjs refuses anything else before you build the upload).
 */

function migrationFiles(): array
{
    $files = glob(__DIR__ . '/../../database/*.sql') ?: [];
    sort($files, SORT_STRING);
    return $files;
}

function latestMigration(): string
{
    $files = migrationFiles();
    return $files ? basename(end($files)) : '';
}

/** Cheap check on every request: a small file says which update the database is on. */
function ensureSchema(): void
{
    $marker = __DIR__ . '/../../storage/schema-version.txt';
    $latest = latestMigration();
    if (is_file($marker) && trim((string) file_get_contents($marker)) === $latest) return;
    runMigrations();
    backfillSlugs();
    @file_put_contents($marker, $latest);
}

/** Applies every migration not applied yet. Safe to run many times, and from two visits at once. */
function runMigrations(?callable $log = null): array
{
    $pdo = db();
    $got = (int) $pdo->query("SELECT GET_LOCK('restroview_migrate', 30)")->fetchColumn();
    if ($got !== 1) throw new RuntimeException('Another update is running. Try again in a minute.');
    try {
        $pdo->exec('CREATE TABLE IF NOT EXISTS schema_migrations (name VARCHAR(200) NOT NULL PRIMARY KEY, applied_at BIGINT NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
        $done = array_flip($pdo->query('SELECT name FROM schema_migrations')->fetchAll(PDO::FETCH_COLUMN));
        $applied = [];
        foreach (migrationFiles() as $file) {
            $name = basename($file);
            if (isset($done[$name])) continue;
            foreach (splitSql((string) file_get_contents($file)) as $statement) $pdo->exec($statement);
            db_run('INSERT INTO schema_migrations (name, applied_at) VALUES (?, ?)', [$name, now_ms()]);
            $applied[] = $name;
            if ($log) $log("applied $name");
        }
        return $applied;
    } finally {
        $pdo->query("SELECT RELEASE_LOCK('restroview_migrate')");
    }
}

/** Splits a .sql file into statements (comments removed; no semicolons inside strings in our files). */
function splitSql(string $sql): array
{
    $sql = preg_replace('/^\s*--.*$/m', '', $sql);
    return array_values(array_filter(array_map('trim', explode(';', $sql)), fn ($s) => $s !== ''));
}
