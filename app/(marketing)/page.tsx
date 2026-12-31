import {ScanLine, ClipboardList, Grid2X2, Utensils, Receipt, Gift, Users, CheckCircle2, Wallet, Store, Settings, CircleCheck, ShieldCheck, ArrowRight, BellRing, Pizza, Sandwich, Coffee, Boxes, Palette, QrCode, Rocket, Sparkles, CalendarCheck, MapPin} from "lucide-react";
import {getUser} from "@/lib/account/auth";
import {loadPricing} from "@/lib/account/business-access";
import {FEATURE_INFO,type FeatureKey} from "@/lib/core/model";
import {inr,trialLabel} from "@/lib/billing/pricing";
import {BrandIcon} from "@/components/brand/brand-mark";
import {MarketingHeader,MarketingFooter} from "@/components/layout/marketing-shell";
import Workspace from "@/components/workspace/workspace";
import {HeroStage,LiveRegions} from "@/components/landing/motion";
import {BillArt,FlowLine,KitchenArt,QrSvg,ScanArt,TableTent} from "@/components/landing/art";
import JsonLd from "@/components/seo/json-ld";
import {LOCATIONS} from "@/lib/seo/locations";
import {homeFaqs} from "@/lib/seo/faqs";
import {SITE_URL} from "@/lib/seo/site";
import {faqSchema,graph,organizationSchema,softwareSchema,websiteSchema} from "@/lib/seo/schema";
import type {Metadata} from "next";
import "@/styles/marketing/landing.css";
import "@/styles/marketing/landing-3d.css";
import "@/styles/marketing/seo-pages.css";
export const dynamic = "force-dynamic";

/** Static on purpose so it lands in <head>. A guest's table menu (/?t=…) is kept out of search by robots.txt and an X-Robots-Tag header (worker/index.ts). */
export const metadata:Metadata={alternates:{canonical:"/"}};

/** QR codes on this page open the live site, so a curious visitor can scan them. */
const DEMO_LINK = SITE_URL+"/";

const PLACE_LINES:Record<string,string>={Batala:"Cafés, dhabas, sweet shops and family restaurants.",Amritsar:"Busy restaurants serving locals and visitors.",Punjab:"From highway dhabas to city cafés."};

/** Where we focus: Batala, Amritsar and Punjab, each with its own page. */
function LocalSection(){
 return <section id="locations" className="lx-section lx-local"><div className="landing-wrap lx-local-grid">
  <div className="lx-local-copy"><span className="lx-local-kicker"><MapPin size={14}/> BATALA · AMRITSAR · PUNJAB</span><h2>Built for restaurants in Batala and Amritsar.</h2><p>RestroView works for restaurants anywhere in India, and it is built around how restaurants, cafés and dhabas in Punjab really run: full family tables, a counter where guests pay, and owners who want the day&apos;s sales on their phone.</p></div>
  <ul className="lx-local-list" data-live>{LOCATIONS.map((l,i)=><li key={l.slug} style={{"--i":i} as React.CSSProperties}><a href={"/"+l.slug}><span className="lx-local-pin"><MapPin size={20}/></span><div><b>{l.place}</b><small>{PLACE_LINES[l.place]??l.intro}</small></div><ArrowRight size={18}/></a></li>)}</ul>
 </div></section>}

/** The hero scene: table QR, the guest's phone and the kitchen dashboard, linked by the order's route. */
function Scene(){return <HeroStage><div className="lx-scene">
 <div className="lx-dash" aria-hidden="true"><div className="lx-dash-top"><span className="lx-dots"><i/><i/><i/></span><span>RestroView workspace</span><em>DEMO</em></div>
  <div className="lx-dash-shell"><div className="lx-dash-side"><div className="lx-dash-brand"><BrandIcon size={18}/><b>Restro<span>View</span></b></div>{[[Grid2X2,'Overview'],[ClipboardList,'Live orders'],[Utensils,'Menu'],[Grid2X2,'Tables'],[Receipt,'Billing'],[Gift,'Loyalty']].map(([Icon,label]:any)=><div key={label} className={label==='Live orders'?'sel':''}><Icon size={13}/>{label}</div>)}</div>
  <div className="lx-dash-body"><div className="lx-dash-head"><div><h3>Live orders</h3><p>The Urban Café</p></div><span><i/> Live</span></div>
   <div className="lx-dash-metrics"><div><Wallet size={14}/><small>Today&apos;s revenue</small><strong>₹8,450</strong></div><div><ClipboardList size={14}/><small>Active orders</small><strong>06</strong></div><div><Grid2X2 size={14}/><small>Tables in use</small><strong>8/12</strong></div></div>
   <div className="lx-dash-orders"><div className="lx-dash-new"><b>Table 05</b><span>1× Cold Coffee, 1× Margherita</span><em className="new">New</em></div>{[{t:'Table 02',i:'2× Margherita Pizza',s:'Preparing'},{t:'Table 08',i:'2× Classic Burger',s:'Ready'}].map(o=><div key={o.t}><b>{o.t}</b><span>{o.i}</span><em className={o.s.toLowerCase()}>{o.s}</em></div>)}</div></div></div></div>
 <div className="lx-phone" aria-hidden="true"><div className="lx-phone-notch"/><div className="lx-phone-brand"><span><Utensils size={16}/></span><div><b>The Urban Café</b><small>Table 05</small></div></div><h4>What are you craving?</h4><div className="lx-phone-chips"><span>All</span><span>Pizza</span><span>Drinks</span></div>{([[Pizza,'Margherita','₹249'],[Sandwich,'Classic Burger','₹149'],[Coffee,'Cold Coffee','₹119']] as const).map(([Icon,n,p])=><div className="lx-phone-food" key={n}><span className="lx-food"><Icon size={15}/></span><div><b>{n}</b><small>{p}</small></div><i>+</i></div>)}<div className="lx-phone-cta">Place order <b>₹368</b></div></div>
 <TableTent link={DEMO_LINK}/>
 <FlowLine/>
 <div className="lx-toast" aria-hidden="true"><span><BellRing size={19}/></span><div><b>New order · Table 05</b><small>Sent to the kitchen</small></div></div>
</div></HeroStage>}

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
  <div className="lx-trial-copy"><span className="lx-trial-kicker"><Gift size={15}/> FREE TRIAL</span><h2>{month?<>Your first month<br/>is on us.</>:<>Try it free<br/>for {label}.</>}</h2><p>Sign up and your restaurant is live in minutes, with every feature switched on. No payment details, no approval wait. Pick a plan only when you are sure.</p>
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
  const faqs=homeFaqs(trial?trialName:null,Number.isFinite(fromPrice)?fromPrice:0);
  return <div className="landing lx">
  <MarketingHeader signedIn={!!user} superAdmin={admin}/>
  <LiveRegions/>
  <main className="landing-main">
  <section className="lx-hero"><div className="lx-hero-bg" aria-hidden="true"><div className="lx-floor"/><div className="lx-glow"/></div>
   <div className="landing-wrap lx-hero-grid"><div className="lx-hero-copy">{trial&&<a className="lx-trial-pill" href="#free-trial"><span className="lx-trial-tag"><Gift size={14}/>{trialName} free</span><span className="lx-trial-text">Every feature included</span><ArrowRight size={15}/></a>}<h1>Great food.<br/><span>Smarter service.</span><br/>Happier guests.</h1><p>One digital workspace for QR menus, table orders, kitchen staff, billing and loyalty, made for restaurants, cafés and dhabas in Batala, Amritsar and across India. Let guests scan and order while you focus on serving.</p><div className="lx-hero-actions"><a className="lx-btn-gold" href={destination}>{user?"Open your dashboard":trial?"Start free for "+trialName:"Create your restaurant"}<ArrowRight size={18}/></a><a className="lx-btn-ghost" href="#how-it-works">See how it works</a></div><div className="lx-hero-note"><CheckCircle2 size={16}/> {trial?<>No card needed <span/> Live in minutes <span/> No auto-charge</>:<>Browser-based ordering <span/> Separate restaurant workspaces</>}</div></div><Scene/></div>
   <div className="landing-wrap"><div className="lx-strip">{[[ScanLine,'Table QR codes'],[ClipboardList,'Live orders'],[Receipt,'Automatic billing'],[Boxes,'Inventory & recipes']].map(([Icon,label]:any)=><div key={label}><Icon size={20}/><b>{label}</b></div>)}</div></div>
  </section>

  <section id="how-it-works" className="lx-section"><div className="landing-wrap"><div className="lx-title"><h2>Dining made simple.</h2><p>Three steps to a smoother in-restaurant experience.</p></div>
   <ol className="lx-steps" data-live>{steps.map((s,i)=><li className="lx-step" key={s.title} style={{"--i":i} as React.CSSProperties}><div className="lx-step-surface"><div className="lx-step-art"><span className="lx-step-no" aria-label={"Step "+(i+1)}>{i+1}</span><s.art/></div><h3>{s.title}</h3><p>{s.description}</p></div></li>)}</ol>
  </div></section>

  <section id="features" className="lx-features"><div className="landing-wrap"><div className="lx-title"><h2>Everything in one workspace.</h2><p>Keep daily operations organised, from the first order to the final bill.</p></div>
   <div className="lx-bento" data-live>
    <article className="lx-tile lx-tile-live"><div className="lx-tile-copy"><span className="lx-ico"><Users size={22}/></span><h3>Staff access</h3><p>Give team members assigned restaurant roles and manage incoming orders.</p></div>
     <div className="lx-kanban" aria-hidden="true">{['New','Preparing','Ready'].map(c=><div className="lx-col" key={c}><span className={'lx-col-head '+c.toLowerCase()}>{c}</span><div className="lx-ghost"/><div className="lx-ghost short"/></div>)}<div className="lx-mover"><div><b>Table 05</b><small>2× Margherita</small><em><i className="new">New</i><i className="preparing">Preparing</i><i className="ready">Ready</i></em></div></div></div></article>
    <article className="lx-tile lx-tile-tables"><div className="lx-tile-copy"><span className="lx-ico"><Grid2X2 size={22}/></span><h3>Table management</h3><p>Create a unique scannable QR code for each of your tables.</p></div>
     <div className="lx-qrstack" aria-hidden="true">{['Table 03','Table 02','Table 01'].map((t,i)=><div className="lx-qrcard" key={t} style={{"--i":i} as React.CSSProperties}><QrSvg value={DEMO_LINK+'?t=demo-'+(i+1)}/><b>{t}</b></div>)}</div></article>
    {[[Utensils,"Digital menu","Update food items, prices, categories and availability anytime."],[Receipt,"Billing","Combine table orders, calculate totals and see every day's sales."] ].map(([Icon,title,desc]:any)=><article className="lx-tile" key={title}><span className="lx-ico"><Icon size={22}/></span><h3>{title}</h3><p>{desc}</p></article>)}
    <article className="lx-tile lx-tile-stamps"><span className="lx-ico"><Gift size={22}/></span><div><h3>Visit stamps</h3><p>Reward returning guests with configurable stamp goals and discounts.</p></div><div className="lx-stampline" aria-hidden="true"><i className="on"/><i className="on"/><i className="on"/><i/><i/></div></article>
    <article className="lx-tile lx-tile-multi"><span className="lx-ico"><Store size={22}/></span><div><h3>Multiple restaurants</h3><p>Manage independent restaurant workspaces with separate records and branding.</p></div><div className="lx-shops" aria-hidden="true"><i/><i/><i/></div></article>
   </div>
   <p className="lx-note"><ShieldCheck size={17}/> Guests pay at your counter, as always. RestroView never handles their money, so no gateway and no fees.</p></div></section>

  <section id="your-brand" className="lx-section"><div className="landing-wrap lx-brand-grid"><div className="lx-brand-stage" aria-hidden="true"><div className="lx-plate lx-plate-back"/><div className="lx-plate lx-plate-mid"/><div className="brand-preview-card lx-brand-card"><div className="brand-preview-header"><span><Utensils size={26}/></span><div><b>Your restaurant</b><small>Custom customer menu</small></div></div><div className="brand-options"><div><span className="option-icon"><Store size={22}/></span><div><strong>Identity</strong><small>Restaurant name & logo</small></div><CircleCheck size={19}/></div><div><span className="option-icon"><Settings size={22}/></span><div><strong>Theme</strong><small>Choose your brand colour</small></div><div className="brand-swatches"><i/><i/><i/></div></div><div><span className="option-icon"><ScanLine size={22}/></span><div><strong>Table QR</strong><small>One link per table</small></div><CircleCheck size={19}/></div></div></div></div>
   <div className="lx-brand-copy"><h2>Your restaurant.<br/>Your identity.</h2><p>Set up your own restaurant workspace with your name, logo and brand colour. Manage your tables and team independently, all under one RestroView account.</p><a href={destination} className="lx-btn-navy">{user?"Manage your workspace":"Set up your workspace"}<ArrowRight size={18}/></a></div></div></section>

  {trial&&<TrialSection days={trial.days} features={trial.features} from={Number.isFinite(fromPrice)?fromPrice:0} cta={destination}/>}

  <LocalSection/>

  <section className="landing-wrap seo-faq" id="faq"><h2>Questions restaurant owners ask</h2>{faqs.map(f=><details key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>)}</section>

  <section className="lx-end"><div className="landing-wrap"><div className="lx-end-inner"><div className="lx-end-copy"><h2>Ready for a smarter dining experience?</h2><p>{trial?"Start free today. Your restaurant is live in minutes, with every feature for "+trialName+".":"Apply for restaurant access and create your first QR menu after approval."}</p><a href={destination} className="lx-btn-gold">{user?"Go to dashboard":trial?"Start my free "+(trialName==="1 month"?"month":"trial"):"Register your restaurant"}<ArrowRight size={18}/></a></div><div className="lx-end-art" aria-hidden="true"><div className="lx-rings"><i/><i/><i/></div><div className="lx-end-qr"><QrSvg value={DEMO_LINK}/></div></div></div></div></section>
  </main><MarketingFooter signedIn={!!user}/>
  <JsonLd data={graph(organizationSchema(),websiteSchema(),softwareSchema(pricing),faqSchema(faqs))}/></div>
}
