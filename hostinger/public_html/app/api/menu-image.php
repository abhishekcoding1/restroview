<?php
/** GET /api/menu-image?shop=ID&item=ID (TS: app/api/menu-image/route.ts). URLs carry the photo's version, so responses can be cached long-term. */

function handle_GET(Req $req): Response
{
    $row = db_first('SELECT image FROM menu_images WHERE shop = ? AND item = ?', [mb_substr($req->query('shop'), 0, 40), mb_substr($req->query('item'), 0, 40)]);
    return imageResponse($row['image'] ?? null, IMMUTABLE);
}
