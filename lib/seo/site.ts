/**
 * Everything search engines, Google Business and share previews read about RestroView, in one place.
 *
 * Moving to your own domain (for example one bought on Hostinger)? Change SITE_URL below, deploy,
 * and every canonical link, the sitemap, robots.txt, share previews and structured data follow.
 * The old workers.dev address then redirects to it (see worker/index.ts).
 */
export const SITE_URL = "https://restroview.abhishek-project.workers.dev";

export const SITE = {
  name: "RestroView",
  tagline: "QR menu & restaurant ordering software",
  description:
    "RestroView is QR menu, table ordering, billing, inventory and staff software for restaurants, cafés and dhabas in Batala, Amritsar and across India. Start free for one month.",
  lang: "en-IN",
  locale: "en_IN",
  themeColor: "#18364a",
  background: "#f7f4ee",
  logo: "/brand/logo-icon.png",
  ogImage: { url: "/images/og/restroview-og.png", width: 1200, height: 630, alt: "RestroView: QR menu and restaurant ordering software" },
  /** Where RestroView is based. Fill in phone, email and street once they are public; Google uses them. */
  home: { city: "Batala", district: "Gurdaspur", region: "Punjab", regionCode: "IN-PB", country: "IN", postalCode: "", street: "", lat: 31.8186, lng: 75.2028 },
  phone: "",
  email: "",
  /** Public profile links (Instagram, Facebook, YouTube, Google Business). Add them when they exist. */
  sameAs: [] as string[],
  /** Places we focus on, most important first. */
  areas: ["Batala", "Amritsar", "Gurdaspur", "India"],
} as const;

/** Phrases restaurant owners search for, local first. Used for keywords meta and to guide page copy. */
export const KEYWORDS = [
  "restaurant software Batala",
  "QR menu Batala",
  "restaurant billing software Batala",
  "restaurant software Amritsar",
  "QR code menu Amritsar",
  "restaurant billing software Amritsar",
  "restaurant software Gurdaspur",
  "QR menu Gurdaspur",
  "QR menu ordering system India",
  "restaurant management software India",
  "digital menu for restaurant",
  "table ordering system",
  "cafe billing software",
  "dhaba billing software",
  "restaurant inventory software",
];

/** Turns a site path into a full URL on the live domain. */
export const absoluteUrl = (path = "/") => new URL(path, SITE_URL).toString();

/** Pages that only make sense for signed-in people. Kept out of search results and robots.txt. */
export const PRIVATE_PATHS = ["/api/", "/admin", "/dashboard", "/business-account", "/setup", "/reset", "/forgot"];
