<?php
/** /reset?token=… — choose a new password from a one-time link. */
function page(Req $req): Response
{
    $token = mb_substr($req->query('token'), 0, 100);
    return render_page('reset', page_metadata('reset'), ['resetUser' => resetLinkUser($token), 'props' => ['token' => $token]]);
}
