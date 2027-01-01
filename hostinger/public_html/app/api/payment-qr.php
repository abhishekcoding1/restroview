<?php
/**
 * GET /api/payment-qr (TS: app/api/payment-qr/route.ts).
 * Serves an uploaded UPI scanner: a restaurant's (?shop=ID, shown to its guests) or, without
 * a shop, RestroView's own (shown to owners buying a plan). URLs carry a version, so they cache.
 */

function handle_GET(Req $req): Response
{
    $shop = $req->query('shop');
    $row = $shop !== ''
        ? db_first('SELECT pay_qr AS image FROM shops WHERE id = ?', [mb_substr($shop, 0, 40)])
        : db_first("SELECT value AS image FROM platform_settings WHERE `key` = 'payment_qr'");
    return imageResponse($row['image'] ?? null, IMMUTABLE);
}
