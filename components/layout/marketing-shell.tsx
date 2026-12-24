import { Menu } from "lucide-react";
import { BrandIcon } from "@/components/brand/brand-mark";
import SignOutButton from "./sign-out";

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
        <details className="mobile-nav"><summary aria-label="Open navigation"><Menu size={22} /></summary><nav aria-label="Mobile navigation">{links.map(([label, href]) => <a key={label} href={href}>{label}</a>)}</nav></details>
      </div>
    </div></header>
  );
}

export function MarketingFooter({ signedIn = false }: { signedIn?: boolean }) {
  return (
    <footer className="landing-footer">
      <div className="landing-wrap footer-grid">
        <div className="footer-brand-col"><Brand /><p>Digital ordering, tables, billing and rewards for independent restaurants and cafés.</p><p className="footer-mini">Built for a simpler dining experience.</p></div>
        <div className="footer-col"><h3>Product</h3><a href="/#features">Features</a><a href="/#how-it-works">How it works</a><a href="/#your-brand">Custom branding</a><a href="/pricing">Pricing</a></div>
        <div className="footer-col"><h3>Restaurants</h3><a href="/#your-brand">For restaurant owners</a><a href="/#features">QR menu &amp; ordering</a><a href="/#features">Billing &amp; loyalty</a></div>
        <div className="footer-col"><h3>Account</h3>{signedIn ? <><a href="/dashboard">My dashboard</a><SignOutButton className="footer-signout" /></> : <><a href="/login">Log in</a><a href="/signup">Register your restaurant</a></>}</div>
      </div>
      <div className="landing-wrap footer-bottom"><span>© {new Date().getUTCFullYear()} RestroView. All rights reserved.</span><a href="/">Back to home</a></div>
    </footer>
  );
}
