import { ArrowRight, Check, CheckCircle2, ChevronRight } from "lucide-react";
import { getUser } from "@/lib/account/auth";
import { loadPricing } from "@/lib/account/business-access";
import { trialLabel } from "@/lib/billing/pricing";
import { SERVICE_GROUPS, SERVICES } from "@/lib/content/services";
import { MarketingFooter, MarketingHeader } from "@/components/layout/marketing-shell";
import JsonLd from "@/components/seo/json-ld";
import { SERVICE_ART } from "@/components/landing/mini-ui";
import { LiveRegions } from "@/components/landing/motion";
import { pageMetadata } from "@/lib/seo/metadata";
import { absoluteUrl } from "@/lib/seo/site";
import { breadcrumbSchema, graph } from "@/lib/seo/schema";
import "@/styles/marketing/landing.css";
import "@/styles/marketing/landing-3d.css";
import "@/styles/marketing/seo-pages.css";
import "@/styles/marketing/mini-ui.css";
import "@/styles/marketing/services.css";

export const dynamic = "force-dynamic";
export const metadata = pageMetadata({
  title: "Services: QR Menu, Billing Software & Restaurant Websites",
  description: "Everything RestroView offers restaurants, cafés and dhabas in Batala, Amritsar and across India: QR menu and table ordering, billing, UPI payments, staff logins, inventory, visit rewards, and websites built by our team.",
  path: "/services",
  keywords: ["restaurant software services", "restaurant website Batala", "restaurant website development Amritsar", "QR menu Batala", "restaurant billing software Batala"],
});

/** /services: every service on one page, each explained in a card (the header's Services menu opens these). */
export default async function Services() {
  const user = await getUser();
  const pricing = await loadPricing();
  const trial = pricing.trial.enabled ? trialLabel(pricing.trial.days) : "";
  const start = user ? (user.isAdmin ? "/admin" : "/dashboard") : "/signup";
  const cta = user ? "Open your dashboard" : trial ? `Start free for ${trial}` : "Create your restaurant";

  return (
    <div className="landing lx loc svc">
      <MarketingHeader signedIn={!!user} superAdmin={!!user?.isAdmin} current="services" />
      <LiveRegions />
      <main className="landing-main">
        <section className="lx-hero loc-hero svc-hero">
          <div className="lx-hero-bg" aria-hidden="true"><div className="lx-floor" /><div className="lx-glow" /></div>
          <div className="landing-wrap loc-hero-grid">
            <div className="loc-hero-copy">
              <nav className="loc-crumbs" aria-label="Breadcrumb"><a href="/">Home</a><ChevronRight size={14} /><span aria-current="page">Services</span></nav>
              <h1>Everything your restaurant needs, in one place</h1>
              <p>Software that runs your floor, from the QR menu to the final bill, and a website built by our team. Pick what you need; each service is explained below.</p>
              <div className="lx-hero-actions"><a className="lx-btn-gold" href={start}>{cta}<ArrowRight size={18} /></a><a className="lx-btn-ghost" href="/pricing">See pricing</a></div>
              <div className="lx-hero-note"><CheckCircle2 size={16} /> No app for guests <span /> No commission <span /> Made in Batala</div>
            </div>
            <nav className="svc-index" aria-label="Services on this page">
              {SERVICE_GROUPS.map((g) => (
                <div key={g.id} className="svc-index-group">
                  <span>{g.title}</span>
                  <div>{g.items.map(({ id, icon: Icon, title }) => <a key={id} href={"#" + id}><Icon size={18} />{title}</a>)}</div>
                </div>
              ))}
            </nav>
          </div>
        </section>

        {SERVICE_GROUPS.map((g, gi) => (
          <section key={g.id} id={g.id} className={"svc-section" + (gi % 2 ? " alt" : "")}>
            <div className="landing-wrap">
              <div className="lx-title"><h2>{g.title}</h2><p>{g.intro}</p></div>
              <div className="svc-grid" data-live>
                {g.items.map(({ id, icon: Icon, title, text, points, price, cta: link }) => {
                  const Art = SERVICE_ART[id];
                  return (
                  <article key={id} id={id} className={"svc-card" + (price ? " priced" : "")}>
                    {Art && <div className="svc-art"><Art /></div>}
                    <div className="svc-card-head">
                      <span className="svc-ico"><Icon size={22} /></span>
                      {price && <span className="svc-price">{price}</span>}
                    </div>
                    <h3>{title}</h3>
                    <p>{text}</p>
                    <ul>{points.map((x) => <li key={x}><Check size={15} strokeWidth={3} />{x}</li>)}</ul>
                    <a className="svc-link" href={link.href}>{link.label}<ArrowRight size={15} /></a>
                  </article>
                  );
                })}
              </div>
            </div>
          </section>
        ))}

        <section className="lx-end"><div className="landing-wrap"><div className="lx-end-inner"><div className="lx-end-copy">
          <h2>Not sure what you need?</h2>
          <p>{trial ? `Start free and try every feature for ${trial}, or` : "Create your restaurant, or"} see all plans and services with prices.</p>
          <a href={start} className="lx-btn-gold">{cta}<ArrowRight size={18} /></a>
          <p className="loc-others"><a href="/pricing">See plans and prices</a></p>
        </div></div></div></section>
      </main>
      <MarketingFooter signedIn={!!user} />
      <JsonLd data={graph(
        breadcrumbSchema([["Home", "/"], ["Services", "/services"]]),
        { "@type": "ItemList", name: "RestroView services", itemListElement: SERVICES.map((s, i) => ({ "@type": "ListItem", position: i + 1, item: { "@type": "Service", name: s.title, description: s.text, url: absoluteUrl("/services#" + s.id), provider: { "@id": absoluteUrl("/#organization") }, areaServed: "IN" } })) },
      )} />
    </div>
  );
}
