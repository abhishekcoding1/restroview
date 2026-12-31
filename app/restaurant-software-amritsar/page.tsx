import LocationPage from "@/components/seo/location-page";
import { locationBySlug } from "@/lib/seo/locations";
import { pageMetadata } from "@/lib/seo/metadata";
import "@/styles/landing.css";
import "@/styles/landing-3d.css";
import "@/styles/seo-pages.css";

export const dynamic = "force-dynamic";
const location = locationBySlug("restaurant-software-amritsar");
export const metadata = pageMetadata({ title: location.title, description: location.description, path: "/" + location.slug, keywords: location.keywords });

export default function Page() {
  return <LocationPage location={location} />;
}
