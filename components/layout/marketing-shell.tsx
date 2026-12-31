import { BrandIcon } from "@/components/brand/brand-mark";
import SignOutButton from "./sign-out";
import MobileNav from "./mobile-nav";
import { LOCATIONS } from "@/lib/seo/locations";

export function Brand() {
  return <a href="/" className="landing-brand" aria-label="RestroView home"><BrandIcon size={43} className="landing-logo" /><b>Restro<span>View</span></b></a>;
}

const links = [["Home", "/"], ["Features", "/#features"], ["How it works", "/#how-it-works"], ["For restaurants", "/#your-brand"], ["Pricing", "/pricing"]];

export function MarketingHeader({ signedIn = false, superAdmin = false, current = "home" }: { signedIn?: boolean; superAdmin?: boolean; current?: string }) {
  return (
    <header className="landing-header"><div className="landing-wrap header-inner">
      <Brand />
      <nav className="landing-nav" aria-label="Main navigation">{links.map(([label, href]) => <a key={label} href={href} aria-current={(label === "Home" && current === "home") || (label === "Pricing" && current === "pricing") ? "page" : undefined}>{label}</a>)}</nav>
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
        <div className="footer-brand-col"><Brand /><p>QR menu, table ordering, billing and inventory software for restaurants, cafés and dhabas in Batala, Amritsar and across India.</p><p className="footer-mini">Built for a simpler dining experience.</p></div>
        <div className="footer-col"><h3>Product</h3><a href="/#features">Features</a><a href="/#how-it-works">How it works</a><a href="/#your-brand">Custom branding</a><a href="/pricing">Pricing</a></div>
        <div className="footer-col"><h3>Restaurants in</h3>{LOCATIONS.map((l) => <a key={l.slug} href={"/" + l.slug}>{l.place}{l.kind === "State" ? " (all cities)" : ""}</a>)}<a href="/#faq">Questions</a></div>
        <div className="footer-col"><h3>Account</h3>{signedIn ? <><a href="/dashboard">My dashboard</a><SignOutButton className="footer-signout" /></> : <><a href="/login">Log in</a><a href="/signup">Register your restaurant</a></>}</div>
      </div>
      <div className="landing-wrap footer-bottom"><span>© {new Date().getUTCFullYear()} RestroView. All rights reserved.</span><a href="/">Back to home</a></div>
    </footer>
  );
}
