// Pages read plans and where to go from PHP (app/lib/account/business-access.php).
import { DEFAULT_PRICING, type Pricing } from "@/lib/billing/pricing";
import { rv } from "./data";
export type { BusinessSummary } from "@/lib/account/business-access";
export const loadPricing = async (): Promise<Pricing> => (rv().pricing as Pricing) ?? DEFAULT_PRICING;
export const homePath = async (_user: unknown) => rv().home ?? "/dashboard";
