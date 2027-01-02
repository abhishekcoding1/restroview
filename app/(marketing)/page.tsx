import {ScanLine, ClipboardList, Grid2X2, Utensils, Receipt, Gift, Users, CheckCircle2, Store, Settings, CircleCheck, ShieldCheck, ArrowRight, Boxes, Palette, QrCode, Rocket, Sparkles, CalendarCheck} from "lucide-react";
import {getUser} from "@/lib/account/auth";
import {loadPricing} from "@/lib/account/business-access";
import {FEATURE_INFO,type FeatureKey} from "@/lib/core/model";
import {inr,trialLabel} from "@/lib/billing/pricing";
import {MarketingHeader,MarketingFooter} from "@/components/layout/marketing-shell";
import Workspace from "@/components/workspace/workspace";
import {LiveRegions} from "@/components/landing/motion";
import LiveDemo from "@/components/landing/live-demo";
import {MuBill,MuFloor,MuKanban,MuMenu,MuOutlets,MuStamps} from "@/components/landing/mini-ui";
import {BillArt,KitchenArt,QrSvg,ScanArt} from "@/components/landing/art";
import JsonLd from "@/components/seo/json-ld";
import {freePlanOf,homeFaqs} from "@/lib/seo/faqs";
import FaqSection from "@/components/layout/faq-section";
import {SITE_URL} from "@/lib/seo/site";
import {faqSchema,graph,organizationSchema,softwareSchema,websiteSchema} from "@/lib/seo/schema";
import type {Metadata} from "next";
import "@/styles/marketing/landing.css";
import "@/styles/marketing/landing-3d.css";
import "@/styles/marketing/live-demo.css";
import "@/styles/marketing/mini-ui.css";
export const dynamic = "force-dynamic";

/** Static on purpose so it lands in <head>. A guest's table menu (/?t=…) is kept out of search by robots.txt and an X-Robots-Tag header (worker/index.ts). */
export const metadata:Metadata={alternates:{canonical:"/"}};

/** QR codes on this page open the live site, so a curious visitor can scan them. */
const DEMO_LINK = SITE_URL+"/";

const steps=[
 {art:ScanArt,title:"Scan the table QR",description:"Diners open your branded menu on their own phone, without downloading an app."},
 {art:KitchenArt,title:"Order straight to your team",description:"Your kitchen receives orders with the table number and can update every order's status."},
 {art:BillArt,title:"Bill, pay and reward",description:"Once the food is served, guests are asked to pay at your counter. Mark it paid in one tap and the table frees up."},
];

const MOD_ICONS:Record<FeatureKey,typeof Gift>={ordering:ClipboardList,billing:Receipt,loyalty:Gift,staff:Users,branding:Palette,inventory:Boxes,upi:QrCode,qrdesign:ScanLine};

/** The free trial, told as a short timeline: sign up today, use everything, then choose a plan. */
function TrialSection({days,features,from,cta}:{days:number,features:FeatureKey[],from:number,cta:string}){
 const label=trialLabel(days),month=days===30||days===31;
 return <section id="free-trial" className="lx-section lx-trial"><div className="landing-wrap"><div className="lx-trial-card">
  <div className="lx-trial-copy"><h2>{month?<>Your first month<br/>is on us.</>:<>Try it free<br/>for {label}.</>}</h2><p>Sign up and your restaurant is live in minutes, with every feature switched on. No payment details, no approval wait. Pick a plan only when you are sure.</p>
   <a className="lx-btn-gold" href={cta}>{month?'Start my free month':'Start my free trial'}<ArrowRight size={18}/></a>
   <ul className="lx-trial-mods" aria-label="Included in the free trial">{features.map(k=>{const Icon=MOD_ICONS[k];return <li key={k}><Icon size={15}/>{FEATURE_INFO[k].name}</li>})}</ul></div>
  <ol className="lx-trial-line" data-live>
   <li style={{"--i":0} as React.CSSProperties}><span className="lx-trial-dot"><Rocket size={20}/></span><div><small>TODAY</small><b>Create your restaurant</b><p>Add your menu, tables and logo. Print your table QR codes.</p></div></li>
   <li style={{"--i":1} as React.CSSProperties}><span className="lx-trial-dot gold"><Sparkles size={20}/></span><div><small>{month?'DAY 1 TO 30':'FOR '+days+' DAYS'}</small><b>Everything, free</b><p>Take real orders, run your kitchen, bills, inventory and more.</p></div></li>
   <li style={{"--i":2} as React.CSSProperties}><span className="lx-trial-dot"><CalendarCheck size={20}/></span><div><small>{month?'AFTER 1 MONTH':'AFTER '+days+' DAYS'}</small><b>Choose your plan</b><p>{from?'Plans from '+inr(from)+' a month. ':''}Your menu, tables and records stay as they are.</p></div></li>
  </ol>
 </div></div></section>}

export default async function Landing({searchParams}:{searchParams:Promise<{t?:string}>}){
  const params=await searchParams;
  if(params?.t)return <Workspace/>;
  const user=await getUser();
  const admin=!!user?.isAdmin;
  const destination=user?(admin?"/admin":"/dashboard"):"/signup";
  const pricing=await loadPricing();
  const trial=pricing.trial.enabled?pricing.trial:null;
  const trialName=trial?trialLabel(trial.days):"";
  const fromPrice=pricing.published?Math.min(...pricing.plans.filter(p=>p.active&&p.monthly>0).map(p=>p.monthly)):0;
  const faqs=homeFaqs(trial?trialName:null,Number.isFinite(fromPrice)?fromPrice:0,pricing.published?freePlanOf(pricing.plans):null);
  return <div className="landing lx">
  <MarketingHeader signedIn={!!user} superAdmin={admin}/>
  <LiveRegions/>
  <main className="landing-main">
  <section className="lx-hero"><div className="lx-hero-bg" aria-hidden="true"><div className="lx-glow"/></div>
   <div className="hf" aria-hidden="true">
    <div className="hf-card hf-qr"><span className="hf-pill">Table 05</span><div className="hf-qr-box"><QrSvg value={DEMO_LINK}/><i className="hf-beam"/></div><b>Scan to order</b></div>
    <div className="hf-card hf-ticket"><div className="hf-ticket-head"><b>Order #1042</b><span className="hf-status"><i className="a">New</i><i className="b">Preparing</i><i className="c">Paid</i></span></div><div className="hf-row"><span>Margherita</span><span>₹249</span></div><div className="hf-row"><span>Cold Coffee</span><span>₹119</span></div><div className="hf-row total"><span>Total</span><span>₹368</span></div><span className="hf-toast"><CircleCheck size={12}/> ₹368 received</span></div>
   </div>
   <div className="landing-wrap lx-hero-grid"><div className="lx-hero-copy">{trial&&<a className="lx-trial-pill" href="#free-trial"><span className="lx-trial-tag"><Gift size={14}/>{trialName} free</span><span className="lx-trial-text">Every feature included</span><ArrowRight size={15}/></a>}<h1>Great food.<br/><span>Smarter service.</span><br/>Happier guests.</h1><p>One digital workspace for QR menus, table orders, kitchen staff, billing and loyalty, made for restaurants, cafés and dhabas in Batala, Amritsar and across India. Let guests scan and order while you focus on serving.</p><div className="lx-hero-actions"><a className="lx-btn-gold" href={destination}>{user?"Open your dashboard":trial?"Start free for "+trialName:"Create your restaurant"}<ArrowRight size={18}/></a><a className="lx-btn-ghost" href="#how-it-works">See how it works</a></div><div className="lx-hero-note"><CheckCircle2 size={16}/> {trial?<>No card needed <span/> Live in minutes <span/> No auto-charge</>:<>Browser-based ordering <span/> Separate restaurant workspaces</>}</div></div><LiveDemo link={DEMO_LINK}/></div>
   <div className="landing-wrap"><div className="lx-strip">{[[ScanLine,'Table QR codes'],[ClipboardList,'Live orders'],[Receipt,'Automatic billing'],[Boxes,'Inventory & recipes']].map(([Icon,label]:any)=><div key={label}><Icon size={20}/><b>{label}</b></div>)}</div></div>
  </section>

  <section id="how-it-works" className="lx-section"><div className="landing-wrap"><div className="lx-title"><h2>Dining made simple.</h2><p>Three steps to a smoother in-restaurant experience.</p></div>
   <ol className="lx-steps" data-live>{steps.map((s,i)=><li className="lx-step" key={s.title} style={{"--i":i} as React.CSSProperties}><div className="lx-step-surface"><div className="lx-step-art"><span className="lx-step-no" aria-label={"Step "+(i+1)}>{i+1}</span><s.art/></div><h3>{s.title}</h3><p>{s.description}</p></div></li>)}</ol>
  </div></section>

  <section id="features" className="lx-features"><div className="landing-wrap"><div className="lx-title"><h2>Everything in one workspace.</h2><p>Keep daily operations organised, from the first order to the final bill.</p></div>
   <div className="lx-bento" data-live>
    <article className="lx-tile lx-tile-live"><div className="lx-tile-copy"><span className="lx-ico"><Users size={22}/></span><h3>Staff access</h3><p>Give team members assigned restaurant roles and manage incoming orders.</p></div><MuKanban/></article>
    <article className="lx-tile lx-tile-tables"><div className="lx-tile-copy"><span className="lx-ico"><Grid2X2 size={22}/></span><h3>Table management</h3><p>Create a unique scannable QR code for each of your tables and see which ones are busy.</p></div><MuFloor/></article>
    <article className="lx-tile lx-tile-art"><span className="lx-ico"><Utensils size={22}/></span><h3>Digital menu</h3><p>Update food items, prices, categories and availability anytime.</p><MuMenu/></article>
    <article className="lx-tile lx-tile-art"><span className="lx-ico"><Receipt size={22}/></span><h3>Billing</h3><p>Combine table orders, calculate totals and see every day&apos;s sales.</p><MuBill/></article>
    <article className="lx-tile lx-tile-stamps"><div className="lx-tile-copy"><span className="lx-ico"><Gift size={22}/></span><h3>Visit stamps</h3><p>Reward returning guests with configurable stamp goals and discounts.</p></div><MuStamps/></article>
    <article className="lx-tile lx-tile-multi"><div className="lx-tile-copy"><span className="lx-ico"><Store size={22}/></span><h3>Multiple restaurants</h3><p>Manage independent restaurant workspaces with separate records and branding.</p></div><MuOutlets/></article>
   </div>
   <p className="lx-note"><ShieldCheck size={17}/> Guests pay at your counter, as always. RestroView never handles their money, so no gateway and no fees.</p></div></section>

  <section id="your-brand" className="lx-section"><div className="landing-wrap lx-brand-grid"><div className="lx-brand-stage" aria-hidden="true"><div className="lx-plate lx-plate-back"/><div className="lx-plate lx-plate-mid"/><div className="brand-preview-card lx-brand-card"><div className="brand-preview-header"><span><Utensils size={26}/></span><div><b>Your restaurant</b><small>Custom customer menu</small></div></div><div className="brand-options"><div><span className="option-icon"><Store size={22}/></span><div><strong>Identity</strong><small>Restaurant name & logo</small></div><CircleCheck size={19}/></div><div><span className="option-icon"><Settings size={22}/></span><div><strong>Theme</strong><small>Choose your brand colour</small></div><div className="brand-swatches"><i/><i/><i/></div></div><div><span className="option-icon"><ScanLine size={22}/></span><div><strong>Table QR</strong><small>One link per table</small></div><CircleCheck size={19}/></div></div></div></div>
   <div className="lx-brand-copy"><h2>Your restaurant.<br/>Your identity.</h2><p>Set up your own restaurant workspace with your name, logo and brand colour. Manage your tables and team independently, all under one RestroView account.</p><a href={destination} className="lx-btn-navy">{user?"Manage your workspace":"Set up your workspace"}<ArrowRight size={18}/></a></div></div></section>

  {trial&&<TrialSection days={trial.days} features={trial.features} from={Number.isFinite(fromPrice)?fromPrice:0} cta={destination}/>}


  <FaqSection id="faq" title="Questions restaurant owners ask" intro="How RestroView works, what it costs and how your guests pay. Tap a question to see the answer." items={faqs} cta={{href:"/pricing",label:"See plans and prices"}}/>

  <section className="lx-end"><div className="landing-wrap"><div className="lx-end-inner"><div className="lx-end-copy"><h2>Ready for a smarter dining experience?</h2><p>{trial?"Start free today. Your restaurant is live in minutes, with every feature for "+trialName+".":"Apply for restaurant access and create your first QR menu after approval."}</p><a href={destination} className="lx-btn-gold">{user?"Go to dashboard":trial?"Start my free "+(trialName==="1 month"?"month":"trial"):"Register your restaurant"}<ArrowRight size={18}/></a></div><div className="lx-end-art" aria-hidden="true"><div className="lx-rings"><i/><i/><i/></div><div className="lx-end-qr"><QrSvg value={DEMO_LINK}/></div></div></div></div></section>
  </main><MarketingFooter signedIn={!!user}/>
  <JsonLd data={graph(organizationSchema(),websiteSchema(),softwareSchema(pricing),faqSchema(faqs))}/></div>
}
