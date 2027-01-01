<?php
/** /signup — signed-in people go straight to their dashboard (TS: components/account/account-screen.tsx). */
function page(Req $req): Response
{
    if ($user = getUser()) return redirect_to(homePath($user), 307);
    return render_page('signup', page_metadata('signup'), [], true);
}
