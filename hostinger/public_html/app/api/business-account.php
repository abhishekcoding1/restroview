<?php
/** GET/POST /api/business-account (TS: app/api/business-account/route.ts). */

function business_account_list(array $user): array
{
    return array_map(fn ($r) => summarize($r, $r['role'], $r['role'] === 'Owner' ? $user : null), myShops($user));
}

function handle_GET(Req $req): Response
{
    $user = getUser();
    if (!$user) return json(['error' => 'Please sign in.'], 401);
    try {
        return json(['name' => $user['name'], 'email' => $user['email'], 'superAdmin' => $user['isAdmin'], 'businesses' => business_account_list($user)]);
    } catch (Throwable) {
        return json(['error' => 'Could not load your businesses.'], 500);
    }
}

/** Apply for an additional restaurant. Only one application may be pending at a time. */
function handle_POST(Req $req): Response
{
    if (!sameOrigin($req)) return json(['error' => 'Invalid request origin.'], 403);
    $user = getUser();
    if (!$user) return json(['error' => 'Please sign in.'], 401);
    try {
        $p = $req->json();
        if ($p === null) throw new TypeError('Empty body');
        if (!is_array($p)) $p = [];
        $name = clean($p['name'] ?? null);
        $ownerName = clean($p['ownerName'] ?? null);
        if ($ownerName === '') $ownerName = $user['name'];
        $address = clean($p['address'] ?? null, 200);
        if ($name === '' || $address === '') return json(['error' => 'Restaurant name and address are required.'], 400);

        $access = newShopAccess();
        $changes = db_run(
            "INSERT INTO shops (id, owner_id, settings, features, plan, created_at)
             SELECT ?, ?, ?, ?, ?, ? FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM shops WHERE owner_id = ? AND access_status = 'pending')",
            [uid(), $user['id'], to_json(makeSettings($name, $ownerName, $address, $user['phone'])), $access['features'], $access['plan'], now_ms(), $user['id']],
        );
        if (!$changes) return json(['error' => 'You already have an application awaiting review.'], 409);
        return json(['businesses' => business_account_list($user)], 201);
    } catch (Throwable) {
        return json(['error' => 'Could not submit your application. Please try again.'], 500);
    }
}
