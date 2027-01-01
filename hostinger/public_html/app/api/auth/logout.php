<?php
/** POST /api/auth/logout (TS: app/api/auth/logout/route.ts). The sign-out button posts a plain form. */

function handle_POST(Req $req): Response
{
    if (!sameOrigin($req)) return new Response('Invalid request origin.', 403, ['Content-Type' => 'text/plain;charset=UTF-8']);
    $cookie = destroySession($req);
    return new Response('', 303, ['Location' => '/', 'Set-Cookie' => $cookie, 'Cache-Control' => 'no-store']);
}
