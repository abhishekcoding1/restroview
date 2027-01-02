import { LOCATIONS } from "@/lib/seo/locations";
import { absoluteUrl } from "@/lib/seo/site";

/** /sitemap.xml: every public page, most important first. Add new public pages here. */
export default function sitemap() {
  const now = new Date();
  const page = (path: string, priority: number, changeFrequency: "daily" | "weekly" | "monthly" | "yearly" = "weekly") => ({ url: absoluteUrl(path), lastModified: now, changeFrequency, priority });
  return [
    page("/", 1, "weekly"),
    page("/pricing", 0.9, "weekly"),
    page("/services", 0.8, "monthly"),
    ...LOCATIONS.map((l) => page("/" + l.slug, 0.9, "monthly")),
    page("/signup", 0.7, "monthly"),
    page("/login", 0.3, "yearly"),
  ];
}
