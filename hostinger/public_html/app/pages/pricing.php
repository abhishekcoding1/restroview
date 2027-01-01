<?php
/** /pricing (TS: app/(marketing)/pricing/page.tsx). */
function page(Req $req): Response
{
    return render_page('pricing', page_metadata('pricing'), ['user' => getUser(), 'pricing' => loadPricing()], true);
}
