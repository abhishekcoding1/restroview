import { getUser } from "@/lib/account/auth";
import { loadPricing } from "@/lib/account/business-access";
import { MarketingFooter, MarketingHeader } from "@/components/layout/marketing-shell";
import PricingView from "@/components/pricing/pricing-view";
import JsonLd from "@/components/seo/json-ld";
import { pageMetadata } from "@/lib/seo/metadata";
import { freePlanOf, pricingFaqs } from "@/lib/seo/faqs";
import { breadcrumbSchema, faqSchema, graph, softwareSchema } from "@/lib/seo/schema";
import { trialLabel } from "@/lib/billing/pricing";
import "@/styles/marketing/landing.css";
import "@/styles/marketing/pricing.css";
import "@/styles/marketing/mini-ui.css";

export const dynamic = "force-dynamic";
export const metadata = pageMetadata({
  title: "Pricing: Restaurant QR Menu & Billing Software Plans",
  description: "RestroView pricing for restaurants, cafés and dhabas in India. Start free for one month, then pick a simple monthly or yearly plan. Add UPI payments, inventory or QR card designs any time.",
  path: "/pricing",
  keywords: ["restaurant software price", "restaurant billing software price India", "QR menu price", "restaurant software price Batala"],
});

export default async function Pricing() {
  const user = await getUser();
  const pricing = await loadPricing();
  const plans = pricing.published ? pricing.plans.filter((p) => p.active) : [];
  return (
    <div className="landing pricing-page">
      <MarketingHeader signedIn={!!user} superAdmin={!!user?.isAdmin} current="pricing" />
      <main className="landing-main">
        <PricingView
          published={pricing.published && plans.length > 0}
          plans={plans}
          addons={pricing.published ? pricing.addons : {}}
          services={pricing.published ? pricing.services.filter((s) => s.active) : []}
          trial={pricing.trial}
          viewer={!user ? "guest" : user.isAdmin ? "admin" : "owner"}
        />
      </main>
      <MarketingFooter signedIn={!!user} />
      <JsonLd data={graph(softwareSchema(pricing), faqSchema(pricingFaqs(pricing.trial.enabled ? trialLabel(pricing.trial.days) : null, pricing.published ? freePlanOf(pricing.plans) : null)), breadcrumbSchema([["Home", "/"], ["Pricing", "/pricing"]]))} />
    </div>
  );
}
