<?php
// Applies database updates by hand (they also run by themselves on the first visit after an upload).
//   php app/cli/migrate.php
if (PHP_SAPI !== 'cli') exit;
require dirname(__DIR__) . '/bootstrap.php';
$applied = runMigrations(fn ($line) => print("  $line\n"));
@file_put_contents(APP_DIR . '/storage/schema-version.txt', latestMigration());
echo $applied ? "Database updated.\n" : "Database already up to date.\n";
