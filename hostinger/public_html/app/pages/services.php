<?php
/** /services (TS: app/(marketing)/services/page.tsx). */
function page(Req $req): Response
{
    return render_page('services', page_metadata('services'), ['user' => getUser(), 'pricing' => loadPricing()], true);
}
