import LocationPage from "@/components/seo/location-page";
import { locationBySlug } from "@/lib/seo/locations";
import { pageMetadata } from "@/lib/seo/metadata";
import "@/styles/marketing/landing.css";
import "@/styles/marketing/landing-3d.css";
import "@/styles/marketing/seo-pages.css";

export const dynamic = "force-dynamic";
const location = locationBySlug("restaurant-software-gurdaspur");
export const metadata = pageMetadata({ title: location.title, description: location.description, path: "/" + location.slug, keywords: location.keywords });

export default function Page() {
  return <LocationPage location={location} />;
}
