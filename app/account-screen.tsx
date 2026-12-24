import { redirect } from "next/navigation";
import { ClipboardList, Gift, Grid2X2, ShieldCheck, Store, Utensils } from "lucide-react";
import { BrandIcon } from "./brand-mark";
import { getUser } from "./auth";
import AuthForm from "./auth-form";
import { MarketingFooter, MarketingHeader } from "./marketing-shell";
import "./landing.css";
import "./account.css";

const features = [[Utensils, "Digital menu"], [Grid2X2, "Table QR codes"], [ClipboardList, "Live orders"], [Gift, "Visit rewards"]] as const;

export default async function AccountScreen({ mode }: { mode: "login" | "signup" }) {
  const user = await getUser();
  if (user) redirect(user.isAdmin ? "/admin" : "/dashboard");
  const signup = mode === "signup";
  return (
    <div className="landing account-page">
      <MarketingHeader current={mode} />
      <main className="landing-main account-main">
        <div className="landing-wrap account-grid">
          <section className="account-illustration">
            <div className="account-illo-content">
              <BrandIcon size={60} className="account-logo-img" />
              <p className="account-eyebrow">RESTROVIEW FOR RESTAURANTS</p>
              <h2>{signup ? "Your restaurant, ready for smarter service." : "Your whole restaurant, in one place."}</h2>
              <p>{signup ? "Register once and your dashboard opens right away. Set up your menu and tables now — guests can order as soon as RestroView approves your restaurant." : "Manage your tables, orders, staff and billing from one dashboard."}</p>
              <div className="account-mini-ui">
                <div className="account-mini-header"><span className="account-mini-icon"><Store size={21} /></span><div><b>Your restaurant</b><small>Owner workspace</small></div><ShieldCheck size={21} /></div>
                <div className="account-mini-grid">{features.map(([Icon, label]) => <div key={label}><Icon size={19} /><span>{label}</span></div>)}</div>
              </div>
            </div>
          </section>
          <section className="account-panel">
            <div className="account-card">
              <div className="account-tabs" aria-label="Choose account action">
                <a href="/login" className={!signup ? "active" : ""} aria-current={!signup ? "page" : undefined}>Log in</a>
                <a href="/signup" className={signup ? "active" : ""} aria-current={signup ? "page" : undefined}>Sign up</a>
              </div>
              <h1>{signup ? "Register your restaurant" : "Welcome back"}</h1>
              <p className="account-subtitle">{signup ? "Create your owner account and start setting up straight away." : "Log in as a restaurant owner, staff member or administrator."}</p>
              <AuthForm mode={mode} />
              <p className="account-note">{signup ? "Staff members don't need to sign up — the restaurant owner creates their login." : "Forgot your password? Staff can ask their restaurant owner; owners can contact RestroView support."}</p>
              <p className="account-switch">{signup ? "Already registered?" : "New to RestroView?"} <a href={signup ? "/login" : "/signup"}>{signup ? "Log in" : "Register your restaurant"}</a></p>
            </div>
          </section>
        </div>
      </main>
      <MarketingFooter />
    </div>
  );
}
