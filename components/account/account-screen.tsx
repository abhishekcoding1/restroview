import { redirect } from "next/navigation";
import { CheckCircle2, ClipboardList, Grid2X2, KeyRound, Palette, QrCode, Smartphone, Store, UserRound } from "lucide-react";
import { getUser } from "@/lib/account/auth";
import { homePath } from "@/lib/account/business-access";
import AuthForm from "./auth-form";
import { MarketingFooter, MarketingHeader } from "@/components/layout/marketing-shell";
import { BrandLogo } from "@/components/brand/brand-mark";
import "@/styles/marketing/landing.css";
import "@/styles/app/account.css";

const journey = [
  { icon: UserRound, title: "Create your account", text: "Name, email and a password." },
  { icon: Store, title: "Set up your restaurant", text: "Details, logo, theme and tables." },
  { icon: QrCode, title: "Start taking orders", text: "Guests scan, order and pay at the table." },
] as const;

const perks = [[Smartphone, "No app for guests"], [Palette, "Your own branded menu"], [KeyRound, "Secure login"]] as const;

export default async function AccountScreen({ mode }: { mode: "login" | "signup" }) {
  const user = await getUser();
  if (user) redirect(await homePath(user));
  const signup = mode === "signup";
  return (
    <div className="landing account-page">
      <MarketingHeader current={mode} />
      <main className="landing-main account-main">
        <div className="landing-wrap account-grid">
          <section className={"account-illustration" + (signup ? "" : " is-login")}>
            <div className="account-glow" />
            <div className="account-illo-content">
              <span className="account-logo-img"><BrandLogo tone="dark" /></span>
              <p className="account-eyebrow">RESTROVIEW FOR RESTAURANTS</p>
              <h2>{signup ? <>Your restaurant, <span>live in minutes.</span></> : <>Welcome back to <span>your restaurant.</span></>}</h2>
              <p className="account-lead">{signup ? "Create your account first. Set up your restaurant right after — at your own pace." : "Orders, tables, staff and billing — everything is waiting in your dashboard."}</p>

              {signup ? (
                <ol className="account-journey">
                  {journey.map(({ icon: Icon, title, text }, i) => (
                    <li key={title} className={i === 0 ? "now" : ""}>
                      <span className="account-journey-dot">{i === 0 ? <Icon size={18} /> : i + 1}</span>
                      <div><b>{title}</b><small>{text}</small></div>
                      {i === 0 && <em>You&apos;re here</em>}
                    </li>
                  ))}
                </ol>
              ) : (
                <div className="account-stage" aria-hidden="true">
                  <div className="account-float card-orders">
                    <div className="account-float-head"><ClipboardList size={16} /><b>Live orders</b><em>3 new</em></div>
                    {[["Table 02", "2× Margherita pizza", "New"], ["Table 05", "1× Cold coffee", "Preparing"], ["Table 08", "2× Classic burger", "Ready"]].map(([t, item, s]) => (
                      <div className="account-order" key={t}><b>{t}</b><span>{item}</span><i className={"st-" + s.toLowerCase()}>{s}</i></div>
                    ))}
                  </div>
                  <div className="account-float card-qr"><QrCode size={34} /><small>SCAN TO ORDER</small><b>Table 05</b></div>
                  <div className="account-float card-toast"><CheckCircle2 size={20} /><div><b>Order received</b><small>Table 05 · Kitchen</small></div></div>
                  <div className="account-float card-tables"><Grid2X2 size={16} /><div><small>Tables in use</small><b>8 / 12</b></div></div>
                </div>
              )}
            </div>
          </section>

          <section className="account-panel">
            <div className="account-card">
              <div className="account-tabs" aria-label="Choose account action">
                <a href="/login" className={!signup ? "active" : ""} aria-current={!signup ? "page" : undefined}>Log in</a>
                <a href="/signup" className={signup ? "active" : ""} aria-current={signup ? "page" : undefined}>Sign up</a>
              </div>
              {signup && <p className="account-stepchip"><span>1</span> Step 1 of 2 · Account</p>}
              <h1>{signup ? "Create your account" : "Log in to RestroView"}</h1>
              <p className="account-subtitle">{signup ? "It takes less than a minute. You'll add your restaurant's details on the next screen." : "For restaurant owners, staff members and administrators."}</p>
              <AuthForm mode={mode} />
              <ul className="account-perks">{perks.map(([Icon, label]) => <li key={label}><Icon size={15} />{label}</li>)}</ul>
              <p className="account-note">{signup ? "Staff members don't need to sign up — the restaurant owner creates their login." : "Staff log in with the email and password their restaurant owner created for them."}</p>
              <p className="account-switch">{signup ? "Already have an account?" : "New to RestroView?"} <a href={signup ? "/login" : "/signup"}>{signup ? "Log in" : "Create an account"}</a></p>
            </div>
          </section>
        </div>
      </main>
      <MarketingFooter />
    </div>
  );
}
