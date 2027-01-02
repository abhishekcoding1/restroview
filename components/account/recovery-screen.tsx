import { redirect } from "next/navigation";
import { KeyRound, Link2, LockKeyhole, Mail, ShieldCheck, UserRound } from "lucide-react";
import { getUser, resetLinkUser } from "@/lib/account/auth";
import { homePath } from "@/lib/account/business-access";
import { MarketingFooter, MarketingHeader } from "@/components/layout/marketing-shell";
import RecoveryForm from "./recovery-form";
import { BrandLogo } from "@/components/brand/brand-mark";
import "@/styles/marketing/landing.css";
import "@/styles/app/account.css";

const steps = [
  { icon: Mail, title: "Tell us your login email", text: "The one you sign in to RestroView with." },
  { icon: UserRound, title: "We pass it to the right person", text: "Staff: your restaurant owner. Owners: RestroView support." },
  { icon: LockKeyhole, title: "Choose a new password", text: "From a one-time link, or a temporary password." },
] as const;

/** "Forgot password" and "Choose a new password" (from a reset link). */
export default async function RecoveryScreen({ mode, token = "" }: { mode: "forgot" | "reset"; token?: string }) {
  if (mode === "forgot") {
    const user = await getUser();
    if (user) redirect(await homePath(user));
  }
  const account = mode === "reset" ? await resetLinkUser(token) : null;
  const reset = mode === "reset";
  return (
    <div className="landing account-page">
      <MarketingHeader current="login" />
      <main className="landing-main account-main">
        <div className="landing-wrap account-grid">
          <section className="account-illustration is-login">
            <div className="account-glow" />
            <div className="account-illo-content">
              <span className="account-logo-img"><BrandLogo tone="dark" /></span>
              <h2>{reset ? <>A fresh start, <span>in a minute.</span></> : <>Locked out? <span>We&apos;ll get you back in.</span></>}</h2>
              <p className="account-lead">{reset ? "Pick a new password. Every other device is signed out, so only you can get in." : "Nobody at RestroView can see your password. Here is how resetting it works."}</p>
              <ol className="account-journey">
                {steps.map(({ icon: Icon, title, text }, i) => {
                  const now = reset ? i === 2 : i === 0;
                  return (
                    <li key={title} className={now ? "now" : ""}>
                      <span className="account-journey-dot">{now ? <Icon size={18} /> : i + 1}</span>
                      <div><b>{title}</b><small>{text}</small></div>
                    </li>
                  );
                })}
              </ol>
            </div>
          </section>

          <section className="account-panel">
            <div className="account-card">
              {reset && !account ? (
                <div className="recovery-done">
                  <span className="recovery-icon warn"><Link2 size={26} /></span>
                  <h1>This link has expired</h1>
                  <p className="account-subtitle">Reset links work once and for 24 hours. Ask for a new one and we&apos;ll pass it on again.</p>
                  <a className="account-continue" href="/forgot">Ask for a new link</a>
                  <p className="account-switch">Remembered it? <a href="/login">Log in</a></p>
                </div>
              ) : (
                <>
                  <span className="recovery-icon">{reset ? <ShieldCheck size={26} /> : <KeyRound size={26} />}</span>
                  <h1>{reset ? "Choose a new password" : "Forgot your password?"}</h1>
                  <p className="account-subtitle">{reset ? <>For <b>{account!.email}</b>.</> : "Enter your login email. We'll ask the person who manages your account to help you reset it."}</p>
                  <RecoveryForm mode={mode} token={token} />
                  <p className="account-switch">Remembered it? <a href="/login">Back to log in</a></p>
                </>
              )}
            </div>
          </section>
        </div>
      </main>
      <MarketingFooter />
    </div>
  );
}
