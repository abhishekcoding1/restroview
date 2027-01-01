<?php
/** Uploaded images (restaurant logos, UPI scanners) are stored in the database as data URLs (port of lib/core/images.ts). */

/** PNG, JPG or WebP data URL of at most ~180 KB. */
function isValidImage(string $v): bool
{
    return strlen($v) <= 250000 && (bool) preg_match('/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/D', $v);
}

/** Serves a stored data URL as an image, or 404 when there is none. */
function imageResponse(?string $dataUrl, string $cache): Response
{
    if ($dataUrl === null || !preg_match('/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/D', $dataUrl, $match)) {
        return new Response('Not found', 404, ['Content-Type' => 'text/plain;charset=UTF-8']);
    }
    $bytes = base64_decode($match[2], false);
    return new Response((string) $bytes, 200, ['Content-Type' => $match[1], 'Cache-Control' => $cache, 'X-Content-Type-Options' => 'nosniff']);
}

const IMMUTABLE = 'public, max-age=31536000, immutable';
