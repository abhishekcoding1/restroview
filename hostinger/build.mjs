// Builds the Hostinger (PHP) upload: npm run build:hostinger
//
// 1. The same React screens as the Cloudflare version become plain .js/.css files in
//    hostinger/public_html/assets (Hostinger only serves them; no Node.js needed there).
// 2. Public pages (home, pricing, city pages, login, signup, forgot) are drawn once here as HTML,
//    so Google and visitors get the full page straight away; PHP adds the live data.
// 3. Every page's title, description and share tags go to app/views/seo.json for PHP.
// Then upload everything inside hostinger/public_html to public_html on Hostinger.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build, createServer } from "vite";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..");
const out = resolve(here, "public_html");
const views = resolve(out, "app/views");
const pagesDir = resolve(here, "frontend/pages");

/** Entry name → page file. */
const PAGES = ["home", "pricing", "services", "city-batala", "city-amritsar", "city-gurdaspur", "login", "signup", "forgot", "reset", "setup", "dashboard", "business-account", "admin", "restaurant-site"];
/** Pages drawn ahead as HTML (the same for every visitor). */
const PRERENDER = ["home", "pricing", "services", "city-batala", "city-amritsar", "city-gurdaspur", "login", "signup", "forgot"];
/** Where each page's title and description are defined (Next.js `metadata` exports). */
const METADATA = {
  home: "app/(marketing)/page.tsx", pricing: "app/(marketing)/pricing/page.tsx", services: "app/(marketing)/services/page.tsx",
  "city-batala": "app/(cities)/restaurant-software-batala/page.tsx", "city-amritsar": "app/(cities)/restaurant-software-amritsar/page.tsx", "city-gurdaspur": "app/(cities)/restaurant-software-gurdaspur/page.tsx",
  login: "app/(auth)/login/page.tsx", signup: "app/(auth)/signup/page.tsx", forgot: "app/(auth)/forgot/page.tsx", reset: "app/(auth)/reset/page.tsx",
  setup: "app/(restaurant)/setup/page.tsx", dashboard: "app/(restaurant)/dashboard/page.tsx", "business-account": "app/(restaurant)/business-account/page.tsx", admin: "app/(admin)/admin/page.tsx",
};
const SITE_PLACEHOLDER = "https://__RV_SITE__";

// Server-only modules of the Cloudflare version are swapped for small stand-ins that read what PHP sends.
const SHIMS = {
  [resolve(repo, "lib/seo/site.ts")]: resolve(here, "frontend/shims/site.ts"),
  [resolve(repo, "lib/account/auth.ts")]: resolve(here, "frontend/shims/auth.ts"),
  [resolve(repo, "lib/account/business-access.ts")]: resolve(here, "frontend/shims/business-access.ts"),
  // PHP prints the WhatsApp button itself, with the number the Super Admin saved (app/lib/core/view.php).
  [resolve(repo, "components/layout/whatsapp-button.tsx")]: resolve(here, "frontend/shims/whatsapp-button.tsx"),
};
const norm = (p) => p.replace(/\\/g, "/").toLowerCase();
const shimPlugin = {
  name: "restroview-hostinger-shims",
  enforce: "pre",
  async resolveId(source, importer, options) {
    if (source === "next/navigation") return resolve(here, "frontend/shims/next-navigation.ts");
    if (source === "next/headers") return resolve(here, "frontend/shims/next-headers.ts");
    if (!importer || Object.values(SHIMS).some((s) => norm(s) === norm(importer))) return null;
    const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
    if (!resolved) return null;
    const hit = Object.keys(SHIMS).find((real) => norm(real) === norm(resolved.id));
    return hit ? SHIMS[hit] : null;
  },
};
const shared = {
  configFile: false,
  root: repo,
  logLevel: "warn",
  resolve: { alias: { "@": repo } },
  plugins: [shimPlugin],
  esbuild: { jsx: "automatic" },
};

// Fresh build output (only what this script makes).
for (const dir of ["assets", "brand", "fonts", "icons", "images"]) rmSync(resolve(out, dir), { recursive: true, force: true });
rmSync(resolve(out, "sw.js"), { force: true });
mkdirSync(views, { recursive: true });

console.log("• Checking database updates…");
execFileSync(process.execPath, [resolve(repo, "scripts/check-migrations.mjs"), resolve(out, "app/database")], { stdio: "inherit" });

console.log("• Building screens…");
await build({
  ...shared,
  mode: "production",
  publicDir: resolve(repo, "public"),
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: {
    outDir: out,
    emptyOutDir: false,
    assetsDir: "assets",
    manifest: "app/views/manifest.json",
    target: "es2022",
    rollupOptions: {
      input: Object.fromEntries(PAGES.map((p) => [p, resolve(pagesDir, p + ".tsx")])),
      onwarn(warning, warn) { if (warning.code !== "MODULE_LEVEL_DIRECTIVE") warn(warning); },
    },
  },
});

console.log("• Drawing public pages…");
const server = await createServer({ ...shared, server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom", optimizeDeps: { noDiscovery: true, include: [] } });
try {
  const { DEFAULT_PRICING } = await server.ssrLoadModule(resolve(repo, "lib/billing/pricing.ts"));
  globalThis.__RV = { site: SITE_PLACEHOLDER, user: null, pricing: DEFAULT_PRICING, home: "/dashboard" };
  // prerender() waits for every part of the page, like the Cloudflare version's server rendering.
  const { prerenderToNodeStream } = await import("react-dom/static");
  const { text } = await import("node:stream/consumers");
  for (const page of PRERENDER) {
    const { render } = await server.ssrLoadModule(resolve(pagesDir, page + ".tsx"));
    const { prelude } = await prerenderToNodeStream(await render(), { onError: (e) => console.error(`  ${page}:`, e) });
    writeFileSync(resolve(views, page + ".html"), await text(prelude));
  }
  // Titles, descriptions, share previews and other search-engine details, for PHP.
  const { rootMetadata } = await server.ssrLoadModule(resolve(repo, "lib/seo/metadata.ts"));
  const site = await server.ssrLoadModule(resolve(here, "frontend/shims/site.ts"));
  const { LOCATIONS } = await server.ssrLoadModule(resolve(repo, "lib/seo/locations.ts"));
  const pages = {};
  for (const [page, file] of Object.entries(METADATA)) pages[page] = (await server.ssrLoadModule(resolve(repo, file))).metadata ?? {};
  writeFileSync(resolve(views, "seo.json"), JSON.stringify({
    placeholder: SITE_PLACEHOLDER,
    root: rootMetadata,
    pages,
    site: site.SITE,
    privatePaths: site.PRIVATE_PATHS,
    locations: LOCATIONS.map((l) => ({ slug: l.slug })),
  }, null, 1));
} finally {
  await server.close();
}

if (!existsSync(resolve(views, "manifest.json"))) throw new Error("Build manifest missing.");
const files = Object.keys(JSON.parse(readFileSync(resolve(views, "manifest.json"), "utf8"))).length;
console.log(`✓ Hostinger build ready (${files} files). Upload everything inside hostinger/public_html to public_html.`);
