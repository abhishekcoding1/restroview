# SEO and going live on your own domain

## Where everything lives

| What | File |
| --- | --- |
| Domain, business details, keywords, private paths | `lib/seo/site.ts` |
| Default and per-page titles, descriptions, share previews | `lib/seo/metadata.ts` |
| Structured data (Organization, SoftwareApplication, FAQ, Service, Breadcrumb) | `lib/seo/schema.ts` |
| Batala / Amritsar / Gurdaspur page copy and questions | `lib/seo/locations.ts` |
| Home and pricing questions (page and structured data share them) | `lib/seo/faqs.ts` |
| Local page layout | `components/seo/location-page.tsx`, `styles/marketing/seo-pages.css` |
| Local page routes | `app/(cities)/restaurant-software-batala`, `-amritsar`, `-gurdaspur` |
| robots.txt, sitemap.xml, manifest | `app/robots.ts`, `app/sitemap.ts`, `app/manifest.ts` |
| Share image and app icons | `public/images/og/restroview-og.png`, `public/icons/`, logo in `public/brand/` |
| Redirect to the real domain, noindex header | `worker/index.ts` |

## Moving to your own domain (for example one bought on Hostinger)

The app runs on Cloudflare Workers with a D1 database. Hostinger shared hosting cannot run it, so keep the app on Cloudflare and use the Hostinger domain:

1. In Cloudflare, add the domain as a site (free plan). Cloudflare gives you two nameservers.
2. In Hostinger, open the domain, choose **DNS / Nameservers**, and set those two Cloudflare nameservers. Wait until Cloudflare shows the site as active (minutes to a few hours).
3. In Cloudflare, open **Workers & Pages → restroview → Settings → Domains & Routes → Add → Custom domain**, and add `yourdomain.com` and `www.yourdomain.com`.
4. In `lib/seo/site.ts`, set `SITE_URL = "https://yourdomain.com"`, then run `npm run deploy`.

After that, the old workers.dev address and the www twin redirect to the new domain, keeping the path, so printed table QR codes keep working. Owners must sign in again on the new domain once, and turn push alerts on again.

## After going live (this is what moves rankings)

1. **Google Search Console**: add the domain, verify it (DNS record in Cloudflare), submit `https://yourdomain.com/sitemap.xml`, and request indexing for `/`, `/pricing`, `/restaurant-software-batala`, `/restaurant-software-amritsar` and `/restaurant-software-gurdaspur`.
2. **Google Business Profile**: create a profile for RestroView in Batala (category: Software company), with the website, phone and photos. This is the biggest factor for "near me" and city searches.
3. **Fill in `SITE.phone`, `SITE.email`, `SITE.home.street`, `SITE.home.postalCode` and `SITE.sameAs`** in `lib/seo/site.ts` with the same details as the Business Profile, then deploy.
4. **Reviews**: ask every restaurant you onboard in Batala, Amritsar and Gurdaspur for a Google review.
5. **Local listings and links**: Justdial, IndiaMART, Sulekha, local Facebook groups, and a "Powered by RestroView" link on restaurant websites you build.
6. **Bing Webmaster Tools**: import from Search Console.
7. Check rich results with Google's Rich Results Test, and share previews with any link preview tool.

## Adding another city

Add an entry to `LOCATIONS` in `lib/seo/locations.ts` with its own copy and questions, and copy one of the `app/(cities)/restaurant-software-*` folders with the new slug. The sitemap, footer links and "also see" links pick it up on their own. Write real, different copy for each city: copy-paste city pages hurt rankings.
