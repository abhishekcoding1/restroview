<?php
/** /setup — first-time restaurant setup (TS: app/(restaurant)/setup/page.tsx). */
function page(Req $req): Response
{
    $user = require_user_or_login();
    if ($user instanceof Response) return $user;
    $home = homePath($user);
    if ($home !== '/setup') return redirect_to($home, 307);
    $access = newShopAccess(true);
    return render_page('setup', page_metadata('setup'), ['props' => [
        'name' => $user['name'], 'email' => $user['email'], 'phone' => $user['phone'],
        'trialDays' => $access['trialDays'], 'tables' => startTables($access['maxTables']),
    ]]);
}
