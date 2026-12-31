/**
 * Structured data (schema.org JSON-LD). It tells Google what RestroView is, what it costs, where it
 * works and which questions a page answers, so results can show prices, FAQs and the logo.
 * Only facts that are visible on the page go in here.
 */
import type { Pricing } from "@/lib/billing/pricing";
import type { Faq, Location } from "./locations";
import { SITE, SITE_URL, absoluteUrl } from "./site";

type Thing = Record<string, unknown>;
const ORG_ID = `${SITE_URL}/#organization`;
const SITE_ID = `${SITE_URL}/#website`;
const APP_ID = `${SITE_URL}/#software`;

const place = (name: string): Thing =>
  name === "India" ? { "@type": "Country", name } : name === "Punjab" ? { "@type": "State", name, containedInPlace: { "@type": "Country", name: "India" } } : { "@type": "City", name, containedInPlace: { "@type": "State", name: "Punjab" } };

export function organizationSchema(): Thing {
  const h = SITE.home;
  return {
    "@type": "Organization",
    "@id": ORG_ID,
    name: SITE.name,
    url: SITE_URL,
    logo: { "@type": "ImageObject", url: absoluteUrl(SITE.logo), width: 288, height: 278 },
    image: absoluteUrl(SITE.ogImage.url),
    description: SITE.description,
    address: { "@type": "PostalAddress", addressLocality: h.city, addressRegion: h.region, addressCountry: h.country, ...(h.street ? { streetAddress: h.street } : {}), ...(h.postalCode ? { postalCode: h.postalCode } : {}) },
    areaServed: SITE.areas.map(place),
    ...(SITE.phone || SITE.email ? { contactPoint: { "@type": "ContactPoint", contactType: "sales", areaServed: "IN", availableLanguage: ["English", "Hindi", "Punjabi"], ...(SITE.phone ? { telephone: SITE.phone } : {}), ...(SITE.email ? { email: SITE.email } : {}) } } : {}),
    ...(SITE.sameAs.length ? { sameAs: SITE.sameAs } : {}),
  };
}

export function websiteSchema(): Thing {
  return { "@type": "WebSite", "@id": SITE_ID, url: SITE_URL, name: SITE.name, description: SITE.description, inLanguage: SITE.lang, publisher: { "@id": ORG_ID } };
}

/** The product itself, with the real plan prices (and the free trial when it is on). */
export function softwareSchema(pricing: Pricing): Thing {
  const plans = pricing.published ? pricing.plans.filter((p) => p.active && p.monthly > 0) : [];
  const offers: Thing[] = plans.map((p) => ({
    "@type": "Offer", name: `${p.name} plan`, price: p.monthly, priceCurrency: "INR", url: absoluteUrl("/pricing"), availability: "https://schema.org/InStock",
    priceSpecification: { "@type": "UnitPriceSpecification", price: p.monthly, priceCurrency: "INR", billingDuration: "P1M", unitText: "MONTH" },
  }));
  if (pricing.trial.enabled) offers.unshift({ "@type": "Offer", name: "Free trial", price: 0, priceCurrency: "INR", url: absoluteUrl("/signup"), availability: "https://schema.org/InStock", description: `${pricing.trial.days} days free with every feature` });
  return {
    "@type": "SoftwareApplication",
    "@id": APP_ID,
    name: SITE.name,
    url: SITE_URL,
    description: SITE.description,
    applicationCategory: "BusinessApplication",
    applicationSubCategory: "Restaurant management software",
    operatingSystem: "Web browser, Android, iOS, Windows, macOS",
    inLanguage: SITE.lang,
    image: absoluteUrl(SITE.ogImage.url),
    featureList: ["QR code menu for every table", "Table ordering from the guest's phone", "Live kitchen orders", "Billing with taxes", "Inventory and recipes", "Staff logins by role", "Visit rewards", "UPI payments add-on"],
    areaServed: SITE.areas.map(place),
    publisher: { "@id": ORG_ID },
    ...(offers.length ? { offers } : {}),
  };
}

export function faqSchema(faqs: Faq[]): Thing {
  return { "@type": "FAQPage", mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) };
}

export function breadcrumbSchema(items: [name: string, path: string][]): Thing {
  return { "@type": "BreadcrumbList", itemListElement: items.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: absoluteUrl(path) })) };
}

/** What a local page offers: the RestroView service, in that place. */
export function localServiceSchema(l: Location): Thing {
  return {
    "@type": "Service",
    "@id": `${absoluteUrl("/" + l.slug)}#service`,
    name: l.title,
    serviceType: "Restaurant QR menu, ordering and billing software",
    description: l.description,
    url: absoluteUrl("/" + l.slug),
    provider: { "@id": ORG_ID },
    areaServed: [place(l.place), ...l.nearby.map(place)],
  };
}

/** Wraps schema objects in one graph, ready for a <script type="application/ld+json">. */
export const graph = (...things: Thing[]): Thing => ({ "@context": "https://schema.org", "@graph": things });
