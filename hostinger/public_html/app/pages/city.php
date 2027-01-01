<?php
/** /restaurant-software-<city> (TS: app/(cities)/…/page.tsx). */
function page(Req $req): Response
{
    $entry = 'city-' . substr($req->path, strlen('/restaurant-software-'));
    return render_page($entry, page_metadata($entry), ['user' => getUser(), 'pricing' => loadPricing()], true);
}
