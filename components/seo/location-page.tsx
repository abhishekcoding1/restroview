import { ArrowRight, Boxes, CheckCircle2, ChevronRight, ClipboardList, Gift, MapPin, Receipt, Rocket, ScanLine, Smartphone, Users, Utensils, Printer } from "lucide-react";
import { getUser } from "@/lib/account/auth";
import { loadPricing } from "@/lib/account/business-access";
import { trialLabel } from "@/lib/billing/pricing";
import { LOCATIONS, type Location } from "@/lib/seo/locations";
import { absoluteUrl } from "@/lib/seo/site";
import { breadcrumbSchema, faqSchema, graph, localServiceSchema, organizationSchema } from "@/lib/seo/schema";
import { MarketingFooter, MarketingHeader } from "@/components/layout/marketing-shell";
import { QrSvg } from "@/components/landing/art";
import JsonLd from "./json-ld";
import FaqSection from "@/components/layout/faq-section";

const FEATURES = [
  [ScanLine, "QR menu on every table", "Each table gets its own QR code. Guests scan and see your menu, no app needed."],
  [ClipboardList, "Orders straight to the kitchen", "New orders appear live with the table number. Mark them preparing, ready and served."],
  [Receipt, "Bills with tax", "Orders join into one bill per table, with your taxes worked out for you."],
  [Boxes, "Inventory & recipes", "Set what each dish uses. Stock goes down as the kitchen cooks and warns you when it runs low."],
  [Users, "Staff logins", "Kitchen, waiters, cashier and manager each get their own login and see only their work."],
  [Gift, "Visit rewards", "Guests collect a stamp on every visit and unlock a discount, so they come back."],
] as const;

/** The hero picture: a table QR card for this place, with a map pin that drops in. */
function LocalArt({ place, link }: { place: string; link: string }) {
  return (
    <div className="loc-art" aria-hidden="true">
      <div className="loc-rings"><i /><i /><i /></div>
      <div className="loc-card">
        <span className="loc-card-top">Table 05</span>
        <div className="loc-card-qr"><QrSvg value={link} /><i className="lx-tent-beam" /></div>
        <b>Scan to order</b>
        <small>{place}</small>
      </div>
      <div className="loc-pin"><span><MapPin size={18} /></span><div><b>{place}</b><small>Punjab, India</small></div></div>
      <div className="loc-toast"><span><Utensils size={16} /></span><div><b>New order · Table 05</b><small>2× Paneer Tikka, 4× Naan</small></div></div>
    </div>
  );
}

export default async function LocationPage({ location: l }: { location: Location }) {
  const user = await getUser();
  const pricing = await loadPricing();
  const trial = pricing.trial.enabled ? trialLabel(pricing.trial.days) : "";
  const from = pricing.published ? Math.min(...pricing.plans.filter((p) => p.active && p.monthly > 0).map((p) => p.monthly)) : 0;
  const faqs = l.faqs({ from: Number.isFinite(from) ? from : 0, trial });
  const start = user ? (user.isAdmin ? "/admin" : "/dashboard") : "/signup";
  const cta = user ? "Open your dashboard" : trial ? `Start free for ${trial}` : "Register your restaurant";
  const others = LOCATIONS.filter((x) => x.slug !== l.slug);
  const crumbs: [string, string][] = [["Home", "/"], [l.place, "/" + l.slug]];

  return (
    <div className="landing lx loc">
      <MarketingHeader signedIn={!!user} superAdmin={!!user?.isAdmin} current="location" />
      <main className="landing-main">
        <section className="lx-hero loc-hero">
          <div className="lx-hero-bg" aria-hidden="true"><div className="lx-floor" /><div className="lx-glow" /></div>
          <div className="landing-wrap loc-hero-grid">
            <div className="loc-hero-copy">
              <nav className="loc-crumbs" aria-label="Breadcrumb"><a href="/">Home</a><ChevronRight size={14} /><span aria-current="page">{l.place}</span></nav>
              <span className="loc-kicker"><MapPin size={14} /> Restaurants {l.inPlace}</span>
              <h1>{l.h1}</h1>
              <p>{l.intro}</p>
              <div className="lx-hero-actions"><a className="lx-btn-gold" href={start}>{cta}<ArrowRight size={18} /></a><a className="lx-btn-ghost" href="/pricing">See pricing</a></div>
              <div className="lx-hero-note"><CheckCircle2 size={16} /> {trial ? <>No card needed <span /> Live in minutes <span /> No commission</> : <>No machine needed <span /> Live in minutes <span /> No commission</>}</div>
            </div>
            <LocalArt place={l.place} link={absoluteUrl("/" + l.slug)} />
          </div>
        </section>

        <section className="lx-section loc-story">
          <div className="landing-wrap">
            <div className="lx-title"><h2>Why restaurants {l.inPlace} use RestroView</h2><p>Less running between tables, fewer wrong orders, and the whole day&apos;s sales on your phone.</p></div>
            <div className="loc-story-grid">
              {l.story.map((s, i) => <article key={s.title}><span className="loc-no">{String(i + 1).padStart(2, "0")}</span><h3>{s.title}</h3><p>{s.text}</p></article>)}
            </div>
          </div>
        </section>

        <section className="loc-features">
          <div className="landing-wrap">
            <div className="lx-title"><h2>Everything in one dashboard</h2><p>Works on the Android phone, iPhone, tablet or laptop you already have. Nothing to install.</p></div>
            <ul className="loc-feature-grid">
              {FEATURES.map(([Icon, title, text]) => <li key={title}><span><Icon size={21} /></span><div><h3>{title}</h3><p>{text}</p></div></li>)}
            </ul>
            <p className="lx-note"><Smartphone size={17} /> Guests pay at your counter, or by UPI straight to your bank with the UPI add-on. RestroView takes no share of your bills.</p>
          </div>
        </section>

        <section className="lx-section loc-start">
          <div className="landing-wrap loc-start-grid">
            <div>
              <h2>Live in one afternoon</h2>
              <p>{trial ? `Your first ${trial === "1 month" ? "month" : trial} is free with every feature. ` : ""}{from && Number.isFinite(from) ? `After that, plans start at ₹${from.toLocaleString("en-IN")} a month.` : ""}</p>
              <a className="lx-btn-navy" href={start}>{cta}<ArrowRight size={18} /></a>
            </div>
            <ol className="loc-steps">
              <li><span><Rocket size={19} /></span><div><b>Sign up</b><p>Create your restaurant with its name, logo and colour.</p></div></li>
              <li><span><Utensils size={19} /></span><div><b>Add your menu and tables</b><p>Dishes, prices and photos, in English, Hindi or Punjabi.</p></div></li>
              <li><span><Printer size={19} /></span><div><b>Print your table QR cards</b><p>Put one on each table and start taking orders.</p></div></li>
            </ol>
          </div>
        </section>

        <section className="loc-areas">
          <div className="landing-wrap">
            {l.localities && <><h2>Across {l.place}</h2><ul className="loc-chips">{l.localities.map((n) => <li key={n}><MapPin size={14} /> {n}</li>)}</ul></>}
            <h2>{l.nearbyLabel}</h2>
            <ul className="loc-chips">
              {l.nearby.map((n) => {
                const page = LOCATIONS.find((x) => x.place === n);
                return <li key={n}>{page ? <a href={"/" + page.slug}><MapPin size={14} /> {n}<ArrowRight size={13} /></a> : <><MapPin size={14} /> {n}</>}</li>;
              })}
            </ul>
          </div>
        </section>

        <FaqSection title={`Questions from restaurant owners ${l.inPlace}`} intro={`What restaurants, cafés and dhabas ${l.inPlace} ask before they start with RestroView.`} items={faqs} cta={{ href: "/signup", label: trial ? "Start free" : "Create your restaurant" }} />

        <section className="lx-end"><div className="landing-wrap"><div className="lx-end-inner"><div className="lx-end-copy">
          <h2>Bring QR ordering to your restaurant {l.inPlace}</h2>
          <p>{trial ? `Start free today. Every feature for ${trial}, no card needed.` : "Create your restaurant and your first QR menu today."}</p>
          <a href={start} className="lx-btn-gold">{cta}<ArrowRight size={18} /></a>
          <p className="loc-others">Also see: {others.map((o, i) => <span key={o.slug}>{i > 0 && " · "}<a href={"/" + o.slug}>Restaurant software {o.inPlace}</a></span>)}</p>
        </div><div className="lx-end-art" aria-hidden="true"><div className="lx-rings"><i /><i /><i /></div><div className="lx-end-qr"><QrSvg value={absoluteUrl("/" + l.slug)} /></div></div></div></div></section>
      </main>
      <MarketingFooter signedIn={!!user} />
      <JsonLd data={graph(organizationSchema(), localServiceSchema(l), breadcrumbSchema(crumbs), faqSchema(faqs))} />
    </div>
  );
}
