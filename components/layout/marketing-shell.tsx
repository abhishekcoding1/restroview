import { BrandLogo } from "@/components/brand/brand-mark";
import SignOutButton from "./sign-out";
import MobileNav from "./mobile-nav";
import { LOCATIONS } from "@/lib/seo/locations";
import { ArrowRight, ChevronDown } from "lucide-react";
import { SERVICE_GROUPS } from "@/lib/content/services";
import WhatsAppButton from "./whatsapp-button";
import "@/styles/marketing/site-nav.css";

export function Brand({ tone = "light" }: { tone?: "light" | "dark" }) {
  return <a href="/" className="landing-brand" aria-label="RestroView home"><BrandLogo tone={tone} /></a>;
}

const links = [["Home", "/"], ["Features", "/#features"], ["How it works", "/#how-it-works"]];

/** "Services" in the header: every service at a glance; each one opens its card on /services. */
function ServicesMenu({ current, signedIn }: { current: string; signedIn: boolean }) {
  return (
    <div className="nav-drop">
      <a href="/services" className="nav-drop-link" aria-haspopup="true" aria-current={current === "services" ? "page" : undefined}>Services <ChevronDown size={15} /></a>
      <div className="nav-mega">
        <div className="nav-mega-inner">
          {SERVICE_GROUPS.map((g) => (
            <div key={g.id} className={"nav-mega-group " + g.id}>
              <span className="nav-mega-label">{g.title}</span>
              <div className="nav-mega-items">
                {g.items.map(({ id, icon: Icon, title, short }) => (
                  <a key={id} href={"/services#" + id} className="nav-mega-item">
                    <span className="nav-mega-ico"><Icon size={19} /></span>
                    <span className="nav-mega-text"><b>{title}</b><small>{short}</small></span>
                  </a>
                ))}
              </div>
            </div>
          ))}
          <div className="nav-mega-promo">
            <b>QR ordering, billing and rewards in one dashboard</b>
            <a href={signedIn ? "/dashboard" : "/signup"}>{signedIn ? "Open dashboard" : "Start free"} <ArrowRight size={15} /></a>
            <a href="/services" className="nav-mega-all">All services</a>
          </div>
        </div>
      </div>
    </div>
  );
}

export function MarketingHeader({ signedIn = false, superAdmin = false, current = "home" }: { signedIn?: boolean; superAdmin?: boolean; current?: string }) {
  return (
    <header className="landing-header"><div className="landing-wrap header-inner">
      <Brand />
      <nav className="landing-nav" aria-label="Main navigation">
        {links.map(([label, href]) => <a key={label} href={href} aria-current={label === "Home" && current === "home" ? "page" : undefined}>{label}</a>)}
        <ServicesMenu current={current} signedIn={signedIn} />
        <a href="/pricing" aria-current={current === "pricing" ? "page" : undefined}>Pricing</a>
      </nav>
      <div className="landing-actions">
        {signedIn
          ? <a href={superAdmin ? "/admin" : "/dashboard"} className="landing-primary business-dashboard-link">{superAdmin ? "Super Admin" : "Dashboard"}</a>
          : <><a href="/login" className="landing-login" aria-current={current === "login" ? "page" : undefined}>Log in</a><a href="/signup" className="landing-primary" aria-current={current === "signup" ? "page" : undefined}>Sign up</a></>}
        <MobileNav signedIn={signedIn} superAdmin={superAdmin} current={current} />
      </div>
    </div></header>
  );
}

export function MarketingFooter({ signedIn = false }: { signedIn?: boolean }) {
  return (
    <footer className="landing-footer">
      <div className="landing-wrap footer-grid">
        <div className="footer-brand-col"><Brand tone="dark" /><p>QR menu, table ordering, billing and inventory software for restaurants, cafés and dhabas in Batala, Amritsar, Gurdaspur and across India.</p><p className="footer-mini">Built for a simpler dining experience.</p></div>
        <div className="footer-col"><h3>Product</h3><a href="/#features">Features</a><a href="/#how-it-works">How it works</a><a href="/services">Services</a><a href="/#your-brand">Custom branding</a><a href="/pricing">Pricing</a><a href="/#faq">Questions</a></div>
        <div className="footer-col"><h3>Restaurants in</h3>{LOCATIONS.map((l) => <a key={l.slug} href={"/" + l.slug}>{l.place}</a>)}</div>
        <div className="footer-col"><h3>Account</h3>{signedIn ? <><a href="/dashboard">My dashboard</a><SignOutButton className="footer-signout" /></> : <><a href="/login">Log in</a><a href="/signup">Register your restaurant</a></>}</div>
      </div>
      <div className="landing-wrap footer-bottom"><span>© {new Date().getUTCFullYear()} RestroView. All rights reserved.</span><a href="/">Back to home</a></div>
      <WhatsAppButton />
    </footer>
  );
}
