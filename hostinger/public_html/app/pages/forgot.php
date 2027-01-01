<?php
/** /forgot (TS: components/account/recovery-screen.tsx, mode "forgot"). */
function page(Req $req): Response
{
    if ($user = getUser()) return redirect_to(homePath($user), 307);
    return render_page('forgot', page_metadata('forgot'), [], true);
}
