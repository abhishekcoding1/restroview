import type { Metadata } from "next";
import { KEYWORDS, SITE, SITE_URL } from "./site";

/** Site-wide defaults, set once in app/layout.tsx. Pages add their own title, description and path. */
export const rootMetadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${SITE.name}: QR Menu & Restaurant Ordering Software in Batala, Amritsar & India`, template: `%s | ${SITE.name}` },
  description: SITE.description,
  applicationName: SITE.name,
  keywords: KEYWORDS,
  authors: [{ name: SITE.name, url: SITE_URL }],
  creator: SITE.name,
  publisher: SITE.name,
  category: "business",
  formatDetection: { telephone: false, email: false, address: false },
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: SITE.name, locale: SITE.locale, url: "/", title: SITE.name, description: SITE.description, images: [SITE.ogImage] },
  twitter: { card: "summary_large_image", title: SITE.name, description: SITE.description, images: [SITE.ogImage.url] },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 } },
  other: {
    "geo.region": SITE.home.regionCode,
    "geo.placename": `${SITE.home.city}, ${SITE.home.region}`,
    "geo.position": `${SITE.home.lat};${SITE.home.lng}`,
    ICBM: `${SITE.home.lat}, ${SITE.home.lng}`,
  },
};

/** Metadata for a public page: its own title, description, canonical link and share preview. */
export function pageMetadata({ title, description, path, keywords = [] }: { title: string; description: string; path: string; keywords?: string[] }): Metadata {
  return {
    title,
    description,
    keywords: [...keywords, ...KEYWORDS.filter((k) => !keywords.includes(k))].slice(0, 20),
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: SITE.name, locale: SITE.locale, url: path, title: `${title} | ${SITE.name}`, description, images: [SITE.ogImage] },
    twitter: { card: "summary_large_image", title: `${title} | ${SITE.name}`, description, images: [SITE.ogImage.url] },
  };
}

/** Metadata for a page only signed-in people use: titled, but kept out of search results. */
export const privateMetadata = (title: string): Metadata => ({ title, robots: { index: false, follow: false } });
