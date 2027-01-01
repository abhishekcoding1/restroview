<?php
/** /dashboard (TS: app/(restaurant)/dashboard/page.tsx). */
function page(Req $req): Response
{
    $user = require_user_or_login();
    if ($user instanceof Response) return $user;
    $home = homePath($user);
    if ($home !== '/dashboard') return redirect_to($home, 307);
    // A restaurant added later (or moved from the Cloudflare version) gets its web address now.
    foreach (myShops($user) as $shop) if (($shop['role'] ?? '') === 'Owner' && empty($shop['slug'])) assignSlug((string) $shop['id'], (string) (parseSettings($shop['settings'])['name'] ?? ''));
    return render_page('dashboard', page_metadata('dashboard'));
}
