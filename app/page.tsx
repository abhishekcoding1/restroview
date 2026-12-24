import {ScanLine, ClipboardList, Grid2X2, Utensils, Receipt, Gift, Users, ChefHat, CheckCircle2, Wallet, Store, Settings, CircleCheck, ShieldCheck} from "lucide-react";
import {getUser} from "@/lib/auth";
import {BrandIcon} from "@/components/brand/brand-mark";
import {MarketingHeader,MarketingFooter} from "@/components/layout/marketing-shell";
import Workspace from "@/components/workspace/workspace";
import "@/styles/landing.css";
export const dynamic = "force-dynamic";

function ProductPreview(){return <div className="product-preview" aria-label="Illustration of the restaurant workspace and customer ordering experience">
 <div className="preview-browser"><div className="preview-top"><span className="preview-dots"><i/><i/><i/></span><span>RestroView workspace</span><span className="preview-demo">DEMO</span></div>
 <div className="preview-shell"><div className="preview-sidebar"><div className="mini-brand"><BrandIcon size={17}/><b>Restro<span>View</span></b></div>{[[Grid2X2,'Overview'],[ClipboardList,'Live orders'],[Utensils,'Menu'],[Grid2X2,'Tables'],[Receipt,'Billing'],[Gift,'Loyalty']].map(([Icon,label]:any)=><div key={label} className={label==='Overview'?'sel':''}><Icon size={13}/>{label}</div>)}</div>
 <div className="preview-body"><div className="preview-heading"><div><h3>Restaurant overview</h3><p>The Urban Café</p></div><span><i/> Live</span></div>
 <div className="preview-metrics"><div><Wallet size={15}/><small>Today's revenue</small><strong>₹8,450</strong></div><div><ClipboardList size={15}/><small>Active orders</small><strong>06</strong></div><div><Grid2X2 size={15}/><small>Tables in use</small><strong>8/12</strong></div></div>
 <div className="preview-orders"><h4>Live orders</h4>{[{t:'Table 02',i:'2× Margherita Pizza',s:'Preparing'},{t:'Table 05',i:'1× Cold Coffee',s:'Ready'},{t:'Table 08',i:'2× Classic Burger',s:'New'}].map(o=><div key={o.t}><b>{o.t}</b><span>{o.i}</span><em className={o.s.toLowerCase()}>{o.s}</em></div>)}</div></div></div></div>
 <div className="preview-phone"><div className="phone-notch"/><div className="phone-brand"><span><Utensils size={18}/></span><div><b>The Urban Café</b><small>Table 05</small></div></div><h4>What are you craving?</h4><div className="phone-chips"><span>All</span><span>Pizza</span><span>Drinks</span></div>{[['🍕','Margherita','₹249'],['🍔','Classic Burger','₹149'],['☕','Cold Coffee','₹119']].map(([e,n,p])=><div className="phone-food" key={n}><span>{e}</span><div><b>{n}</b><small>{p}</small></div><i>+</i></div>)}<div className="phone-cta">Place order <b>₹368</b></div></div>
 <div className="preview-float"><span><CheckCircle2 size={23}/></span><div><b>Order received</b><small>Table 05 · Kitchen</small></div></div>
 </div>}
const steps=[{icon:ScanLine,title:"Scan the table QR",description:"Diners open your branded menu on their own phone, without downloading an app."},{icon:ChefHat,title:"Order straight to your team",description:"Your kitchen receives orders with the table number and can update every order's status."},{icon:Receipt,title:"Bill, pay and reward",description:"Item totals are calculated automatically. Confirm payment and let guests collect visit stamps."}];
export default async function Landing({searchParams}:{searchParams:Promise<{t?:string}>}){
  const params=await searchParams;
  if(params?.t)return <Workspace/>;
  const user=await getUser();
  const admin=!!user?.isAdmin;
  const destination=user?(admin?"/admin":"/dashboard"):"/signup";
  return <div className="landing">
  <MarketingHeader signedIn={!!user} superAdmin={admin}/>
  <main className="landing-main">
  <section className="landing-hero"><div className="landing-wrap hero-grid"><div className="hero-copy"><div className="hero-kicker"><span/> QR ordering for restaurants & cafés</div><h1>Great food.<br/> <span>Smarter service.</span><br/> Happier guests.</h1><p>One digital workspace for QR menus, table orders, kitchen staff, billing and loyalty. Let guests scan and order while you focus on serving.</p><div className="hero-actions"><a className="landing-primary huge" href={destination} >{user?"Open your dashboard":"Create your restaurant"}</a><a className="landing-outline huge" href="#how-it-works">See how it works</a></div><div className="hero-note"><CheckCircle2 size={17}/> Browser-based ordering <span/> Separate restaurant workspaces</div></div><ProductPreview/></div></section>
  <section className="landing-strip"><div className="landing-wrap strip-grid">{[[ScanLine,'Table QR codes'],[ClipboardList,'Live orders'],[Receipt,'Automatic billing'],[Gift,'Visit rewards']].map(([Icon,label]:any)=><div key={label}><Icon size={23}/><b>{label}</b></div>)}</div></section>
  <section id="how-it-works" className="landing-section"><div className="landing-wrap"><div className="section-title"><span>FROM TABLE TO KITCHEN</span><h2>Dining made simple.</h2><p>Three steps to a smoother in-restaurant experience.</p></div><div className="steps-grid">{steps.map((s,i)=><article className="step-card" key={s.title}><div className="step-top"><span className="landing-feature-icon"><s.icon size={26}/></span><span className="step-number">0{i+1}</span></div><h3>{s.title}</h3><p>{s.description}</p></article>)}</div></div></section>
  <section id="features" className="landing-feature-section"><div className="landing-wrap"><div className="section-title"><span>YOUR RESTAURANT, CONNECTED</span><h2>Everything in one workspace.</h2><p>Keep daily operations organised, from the first order to the final bill.</p></div><div className="feature-grid">{[
  [Utensils,"Digital menu","Update food items, prices, categories and availability anytime."],
  [Grid2X2,"Table management","Create a unique scannable QR code for each of your tables."],
  [Users,"Staff access","Give team members assigned restaurant roles and manage incoming orders."],
  [Receipt,"Billing","Combine table orders, calculate totals and confirm received payments."],
  [Gift,"Visit stamps","Reward returning guests with configurable stamp goals and discounts."],
  [Store,"Multiple restaurants","Manage independent restaurant workspaces with separate records and branding."]
  ].map(([Icon,title,desc]:any)=><article className="feature-card" key={title}><span className="landing-feature-icon"><Icon size={24}/></span><div><h3>{title}</h3><p>{desc}</p></div></article>)}</div><p className="prototype-note"><ShieldCheck size={17}/> Payments are made directly to your UPI ID and confirmed by your staff — no transaction fees.</p></div></section>
  <section id="your-brand" className="landing-section"><div className="landing-wrap branding-grid"><div className="brand-preview-card"><div className="brand-preview-header"><span><Utensils size={26}/></span><div><b>Your restaurant</b><small>Custom customer menu</small></div></div><div className="brand-options"><div><span className="option-icon"><Store size={22}/></span><div><strong>Identity</strong><small>Restaurant name & logo</small></div><CircleCheck size={19}/></div><div><span className="option-icon"><Settings size={22}/></span><div><strong>Theme</strong><small>Choose your brand colour</small></div><div className="brand-swatches"><i/><i/><i/></div></div><div><span className="option-icon"><ScanLine size={22}/></span><div><strong>Table QR</strong><small>One link per table</small></div><CircleCheck size={19}/></div></div></div><div className="brand-copy"><span>MAKE IT YOURS</span><h2>Your restaurant.<br/>Your identity.</h2><p>Set up your own restaurant workspace with your name, logo and brand colour. Manage your tables and team independently, all under one RestroView account.</p><a href={destination} className="landing-primary huge" >{user?"Manage your workspace":"Set up your workspace"}</a></div></div></section>
  <section className="landing-end"><div className="landing-wrap"><div className="end-inner"><h2>Ready for a smarter dining experience?</h2><p>Apply for restaurant access and create your first QR menu after approval.</p><a href={destination} className="landing-white">{user?"Go to dashboard":"Register your restaurant"}</a></div></div></section>
  </main><MarketingFooter signedIn={!!user}/></div>
}
