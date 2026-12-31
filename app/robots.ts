import { PRIVATE_PATHS, SITE_URL, absoluteUrl } from "@/lib/seo/site";

/** /robots.txt: public pages are open to search engines; dashboards, admin and the API are not. */
export default function robots() {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: [...PRIVATE_PATHS, "/*?t="] }],
    sitemap: absoluteUrl("/sitemap.xml"),
    host: SITE_URL,
  };
}
