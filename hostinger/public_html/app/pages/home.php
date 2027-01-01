<?php
/** "/" — the website; "/?t=…" — a guest's table menu (TS: app/(marketing)/page.tsx). */
function page(Req $req): Response
{
    if ($req->query('t') !== '') return render_page('home', page_metadata('home'), ['t' => $req->query('t')]);
    $user = getUser();
    return render_page('home', page_metadata('home'), ['user' => $user, 'pricing' => loadPricing()], true);
}
