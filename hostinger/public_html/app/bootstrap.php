<?php
/** Loads settings and every library file. Library files only define functions and constants. */

declare(strict_types=0);

error_reporting(E_ALL);
ini_set('display_errors', '0');
ini_set('log_errors', '1');
date_default_timezone_set('UTC');
mb_internal_encoding('UTF-8');

define('APP_DIR', __DIR__);
define('PUBLIC_DIR', dirname(__DIR__));

$libs = array_merge(glob(APP_DIR . '/lib/core/*.php') ?: [], glob(APP_DIR . '/lib/*/*.php') ?: []);
foreach (array_unique($libs) as $lib) require_once $lib;

/** The live address, e.g. https://restroview.in (TS: SITE_URL). Falls back to this request's address. */
function site_url(): string
{
    return rtrim((string) config('SITE_URL', request()->origin), '/');
}

/** The domain restaurants get their own address under, e.g. restroview.in. */
function root_domain(): string
{
    $configured = (string) config('ROOT_DOMAIN', '');
    if ($configured !== '') return strtolower($configured);
    return strtolower((string) (parse_url(site_url(), PHP_URL_HOST) ?: 'localhost'));
}
