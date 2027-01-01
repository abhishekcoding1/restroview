<?php
/** /admin — Super Admin (TS: app/(admin)/admin/page.tsx). */
function page(Req $req): Response
{
    $user = require_user_or_login();
    if ($user instanceof Response) return $user;
    if (!$user['isAdmin']) return redirect_to('/dashboard', 307);
    return render_page('admin', page_metadata('admin'), ['props' => ['name' => $user['name'], 'email' => $user['email']]]);
}
