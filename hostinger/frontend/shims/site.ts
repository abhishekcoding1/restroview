// The live address comes from PHP (config.php SITE_URL), not from the Cloudflare setting.
import { rv } from "./data";
export { SITE, KEYWORDS, PRIVATE_PATHS } from "@/lib/seo/site";
export const SITE_URL = rv().site || "https://__RV_SITE__";
export const absoluteUrl = (path = "/") => new URL(path, SITE_URL).toString();
