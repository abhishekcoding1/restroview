import { SITE } from "@/lib/seo/site";

/** /manifest.webmanifest: lets phones install RestroView like an app, with the right name, icon and colours. */
export default function manifest() {
  return {
    name: `${SITE.name}: Restaurant QR Menu & Ordering`,
    short_name: SITE.name,
    description: SITE.description,
    lang: SITE.lang,
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: SITE.background,
    theme_color: SITE.themeColor,
    categories: ["business", "food", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
