import { getUser } from "@/lib/auth";
import { loadPricing } from "@/lib/business-access";
import { MarketingFooter, MarketingHeader } from "@/components/layout/marketing-shell";
import PricingView from "@/components/pricing/pricing-view";
import "@/styles/landing.css";
import "@/styles/pricing.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pricing | RestroView", description: "Simple monthly and yearly plans for restaurants and cafés. Pick the modules you need, add UPI & QR payments, or get a website built." };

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
          viewer={!user ? "guest" : user.isAdmin ? "admin" : "owner"}
        />
      </main>
      <MarketingFooter signedIn={!!user} />
    </div>
  );
}
