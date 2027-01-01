<?php
/** /business-account (TS: app/(restaurant)/business-account/page.tsx). */
function page(Req $req): Response
{
    $user = require_user_or_login();
    if ($user instanceof Response) return $user;
    if (homePath($user) === '/setup') return redirect_to('/setup', 307);
    return render_page('business-account', page_metadata('business-account'));
}
