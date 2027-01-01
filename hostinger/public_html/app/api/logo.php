<?php
/** GET /api/logo?shop=ID (TS: app/api/logo/route.ts). URLs carry the shop version, so responses can be cached long-term. */

function handle_GET(Req $req): Response
{
    $id = $req->query('shop');
    $row = db_first('SELECT logo FROM shops WHERE id = ?', [mb_substr($id, 0, 40)]);
    return imageResponse($row['logo'] ?? null, IMMUTABLE);
}
