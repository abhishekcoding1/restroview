<?php
/**
 * RestroView settings for Hostinger.
 * Copy this file to config.php (same folder) and fill in your values. config.php is private:
 * never share it or commit it to GitHub.
 */
return [
    // MySQL database (hPanel → Databases → MySQL Databases).
    'DB_HOST' => 'localhost',
    'DB_PORT' => 3306,
    'DB_NAME' => 'u123456789_restroview',
    'DB_USER' => 'u123456789_restroview',
    'DB_PASS' => 'change-me',

    // Your domain, without a trailing slash. Every restaurant gets <name>.ROOT_DOMAIN.
    'SITE_URL' => 'https://restroview.in',
    'ROOT_DOMAIN' => 'restroview.in',

    // Razorpay (optional until your account is approved). Leave empty to use manual UPI only.
    'RAZORPAY_KEY_ID' => '',
    'RAZORPAY_KEY_SECRET' => '',
    'RAZORPAY_WEBHOOK_SECRET' => '',

    // Push alerts (same keys the Cloudflare version uses: npm run push:keys).
    'VAPID_PUBLIC_KEY' => 'BAHLHI8ZQTlObrGZ0RxwJUr5-l_RO4bRxbwA5fC-XIEyzgw29EdOXNPB9V3SCA4V-pC-YI-6cUnoWT8tOqPAQ64',
    'VAPID_PRIVATE_KEY' => '',
    'VAPID_SUBJECT' => 'mailto:support@restroview.in',
];
