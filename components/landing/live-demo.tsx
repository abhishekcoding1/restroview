import { Soup, BellRing, Check, ChefHat, ClipboardList, Coffee, Gift, Grid2X2, Pizza, Receipt, Sandwich, ScanLine, Utensils, Wallet } from "lucide-react";
import { BrandIcon } from "@/components/brand/brand-mark";
import { QrSvg } from "./art";

/** The four steps the demo plays, in order. Each one owns a quarter of the loop (styles/marketing/live-demo.css). */
const STEPS = [
  { icon: ScanLine, short: "Scan", title: "Guest scans the table QR.", text: "Your menu opens on their phone, no app needed." },
  { icon: Utensils, short: "Order", title: "They order from the table.", text: "It reaches your dashboard with the table number." },
  { icon: ChefHat, short: "Cook", title: "The kitchen cooks it.", text: "New, preparing, ready: everyone sees it live." },
  { icon: Wallet, short: "Pay", title: "They pay and earn a stamp.", text: "At the counter or by UPI, so regulars come back." },
];

/**
 * The hero's working demo: a guest's phone and the restaurant's dashboard playing one order from scan to
 * payment, with the steps listed beside them. Pure CSS, so it plays before any script loads; people who
 * prefer less motion see one still frame.
 */
export default function LiveDemo({ link }: { link: string }) {
  return (
    <div className="ld" role="img" aria-label="How RestroView works: a guest scans the table QR code, orders from their phone, the order appears on your dashboard while the kitchen cooks it, and the guest pays and earns a visit stamp.">
      <div className="ld-stage">
      <div className="ld-dash" aria-hidden="true">
        <div className="ld-dash-top"><span className="ld-dots"><i /><i /><i /></span><span>Your dashboard</span></div>
        <div className="ld-dash-shell">
          <div className="ld-dash-side">
            <div className="ld-dash-brand"><BrandIcon size={16} /></div>
            {[Grid2X2, ClipboardList, Utensils, Receipt, Gift].map((Icon, i) => <span key={i} className={i === 1 ? "on" : ""}><Icon /></span>)}
          </div>
          <div className="ld-dash-body">
            <div className="ld-dash-head"><div><b>Live orders</b><small>The Urban Café</small></div><span className="ld-live"><i /> Live</span></div>
            <div className="ld-metrics">
              <div><small>Today&apos;s sales</small><strong><span className="ld-rev-a">₹8,450</span><span className="ld-rev-b">₹8,818</span></strong><span className="ld-spark">{[38, 52, 44, 66, 58, 80].map((h, i) => <i key={i} style={{ height: h + "%" }} />)}<i className="ld-spark-new" /></span></div>
              <div><small>Active orders</small><strong><span className="ld-act-a">05</span><span className="ld-act-b">06</span></strong></div>
            </div>
            <div className="ld-orders">
              <div className="ld-order ld-order-new">
                <b>Table 05</b><span>Margherita, Cold Coffee</span>
                <em className="ld-chip"><i className="new">New</i><i className="prep">Preparing</i><i className="ready">Ready</i><i className="paid">Paid</i></em>
              </div>
              <div className="ld-order"><b>Table 02</b><span>2× Classic Burger</span><em className="ld-chip static"><i className="prep">Preparing</i></em></div>
              <div className="ld-order"><b>Table 08</b><span>Paneer Tikka</span><em className="ld-chip static"><i className="ready">Ready</i></em></div>
              <div className="ld-order"><b>Table 11</b><span>Masala Chai, Samosa</span><em className="ld-chip static"><i className="paid">Paid</i></em></div>
            </div>
          </div>
        </div>
      </div>

      <div className="ld-phone" aria-hidden="true">
        <div className="ld-notch" />
        <div className="ld-glass">
        <div className="ld-statusbar"><span>9:41</span><span className="ld-bat"><i /></span></div>
        <div className="ld-screen ld-s1">
          <small className="ld-screen-label">Scan to order</small>
          <div className="ld-viewfinder"><QrSvg value={link} /><i className="ld-scanline" /></div>
          <span className="ld-found"><Check /> Table 05 · The Urban Café</span>
        </div>
        <div className="ld-screen ld-s2">
          <div className="ld-menu-head"><span><Utensils /></span><div><b>The Urban Café</b><small>Table 05</small></div></div>
          <b className="ld-menu-title">What are you craving?</b>
          {([[Pizza, "Margherita", "₹249", "a"], [Sandwich, "Classic Burger", "₹149", ""], [Coffee, "Cold Coffee", "₹119", "b"], [Soup, "Tomato Soup", "₹129", ""]] as const).map(([Icon, n, p, tap]) => (
            <div key={n} className="ld-food"><span className="ld-food-ico"><Icon /></span><div><b>{n}</b><small>{p}</small></div><i className={tap ? "ld-tap-" + tap : ""}>+</i></div>
          ))}
          <div className="ld-cart"><span className="ld-cart-a">Place order · ₹368</span><span className="ld-cart-b"><Check /> Order sent</span></div>
        </div>
        <div className="ld-screen ld-s3">
          <span className="ld-status-ico"><ChefHat /></span>
          <b className="ld-status-title"><span className="ld-st-a">Being prepared</span><span className="ld-st-b">Ready to serve</span></b>
          <small className="ld-status-sub">Table 05 · 2 items</small>
          <div className="ld-progress"><i /></div>
          <div className="ld-s3-list"><span><Pizza /> Margherita<em>Cooking</em></span><span><Coffee /> Cold Coffee<em>Ready</em></span></div>
        </div>
        <div className="ld-screen ld-s4">
          <b className="ld-bill-title">Your bill</b>
          <div className="ld-bill-row"><span>Margherita</span><span>₹249</span></div>
          <div className="ld-bill-row"><span>Cold Coffee</span><span>₹119</span></div>
          <div className="ld-bill-row total"><span>Total</span><span>₹368</span></div>
          <div className="ld-pay"><span className="ld-pay-a">Pay ₹368</span><span className="ld-pay-b"><Check /> Paid</span></div>
          <div className="ld-visit"><b>The Urban Café</b><small>Visit card</small>
            <div className="ld-stamps"><i /><i /><i /><i className="ld-stamp-new" /><i /></div>
            <small className="ld-stamp-note">+1 visit stamp · 1 more for 10% off</small>
          </div>
        </div>
        </div>
      </div>

      <div className="ld-packet" aria-hidden="true"><Check /> Table 05 · ₹368</div>
      <div className="ld-toast" aria-hidden="true"><span><BellRing /></span><div><b>New order · Table 05</b><small>Sent to the kitchen</small></div></div>
      <div className="ld-toast ld-toast-pay" aria-hidden="true"><span><Check /></span><div><b>₹368 received · UPI</b><small>Table 05 · straight to your bank</small></div></div>
      </div>

      <div className="ld-track" aria-hidden="true">
        <i className="ld-track-line"><i /></i>
        <ol>
          {STEPS.map(({ icon: Icon, short }, i) => (
            <li key={short} className={"ld-ts ld-ts-" + (i + 1)}><span><Icon /></span><b>{short}</b></li>
          ))}
        </ol>
        <div className="ld-cap">
          {STEPS.map(({ title, text }, i) => <p key={title} className={"ld-cap-" + (i + 1)}><b>{title}</b> {text}</p>)}
        </div>
      </div>
    </div>
  );
}
