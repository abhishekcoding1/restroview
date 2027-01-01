import handler from "vinext/server/fetch-handler";
import { PRIVATE_PATHS, SITE_URL } from "../lib/seo/site";

const SITE = new URL(SITE_URL);

/**
 * One address for search engines. Once SITE_URL is your own domain, visits to the old workers.dev
 * address or to the www / non-www twin get a permanent redirect there, path and query kept, so
 * printed table QR codes keep working and Google sees one site, not two.
 */
function canonicalRedirect(request: Request): Response | null {
  const url = new URL(request.url);
  if (url.host === SITE.host) return null;
  const twin = url.host === "www." + SITE.host || "www." + url.host === SITE.host;
  if (!twin && !url.host.endsWith(".workers.dev")) return null;
  return Response.redirect(SITE.origin + url.pathname + url.search, request.method === "GET" || request.method === "HEAD" ? 301 : 308);
}

/** Old addresses: files that moved into public/brand, public/icons and public/images, and pages we removed, so old links and caches still land somewhere. */
const MOVED: Record<string, string> = {
  "/restaurant-software-punjab": "/",
  "/logo-icon.png": "/brand/logo-icon.png",
  "/favicon-32.png": "/icons/favicon-32.png",
  "/favicon-64.png": "/icons/favicon-64.png",
  "/favicon.ico": "/icons/favicon-32.png",
  "/apple-touch-icon.png": "/icons/apple-touch-icon.png",
  "/og/restroview-og.png": "/images/og/restroview-og.png",
};

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

const worker = {
  async fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext) {
    const moved = canonicalRedirect(request);
    if (moved) return moved;
    const to = MOVED[new URL(request.url).pathname];
    if (to) return Response.redirect(new URL(to, request.url).toString(), 301);
    const response = await handler.fetch(request, env, ctx);
    const secured = new Response(response.body, response);
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      if (!secured.headers.has(name)) secured.headers.set(name, value);
    }
    // Guest table menus (?t=…), dashboards and the API never belong in search results.
    const url = new URL(request.url);
    if (url.searchParams.has("t") || PRIVATE_PATHS.some((p) => url.pathname.startsWith(p))) secured.headers.set("X-Robots-Tag", "noindex, nofollow");
    if (url.protocol === "https:") {
      secured.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
    return secured;
  },
};

export default worker;
