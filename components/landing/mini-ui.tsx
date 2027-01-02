// Small working pictures of RestroView screens, used on the home page and /services.
// Pure markup + CSS loops (styles/marketing/mini-ui.css); decorative, so hidden from screen readers.
import { BadgeCheck, Cake, Check, ChefHat, Coffee, Cookie, IndianRupee, Package, Pizza, QrCode, Salad, ShoppingBag, Soup, Store } from "lucide-react";
import { QrSvg } from "./art";

/** Staff board: three people on shift and an order moving New → Preparing → Ready. */
export function MuKanban({ compact = false }: { compact?: boolean }) {
  const cols = [
    { head: "New", cls: "new", card: ["Table 07", "1× Masala Dosa", "1 min"] },
    { head: "Preparing", cls: "prep", card: ["Table 02", "2× Classic Burger", "6 min"] },
    { head: "Ready", cls: "ready", card: ["Table 08", "1× Paneer Tikka", "12 min"] },
  ];
  return (
    <div className={"mu mu-kanban" + (compact ? " compact" : "")} aria-hidden="true">
      {!compact && (
        <ul className="mu-feed">
          <li><i className="new" /><span><b>Priya</b> took an order for <b>Table 05</b></span><em>now</em></li>
          <li><i className="prep" /><span><b>Aman</b> started cooking <b>Table 05</b></span><em>now</em></li>
          <li><i className="ready" /><span><b>Table 05</b> is ready to serve</span><em>now</em></li>
        </ul>
      )}
      {!compact && (
        <div className="mu-staff">
          {[["A", "Aman", "Kitchen"], ["P", "Priya", "Waiter"], ["R", "Ravi", "Cashier"]].map(([i, n, r]) => (
            <span key={n} className="mu-person"><i>{i}</i><span><b>{n}</b><small>{r}</small></span><em /></span>
          ))}
        </div>
      )}
      <div className="mu-cols">
        {cols.map((c) => (
          <div key={c.head} className="mu-col">
            <span className={"mu-chip " + c.cls}>{c.head}</span>
            <div className="mu-slot" />
            <div className="mu-card"><b>{c.card[0]}</b><small>{c.card[1]}</small><em>{c.card[2]}</em></div>
          </div>
        ))}
        <div className="mu-mover"><div className="mu-card hot"><b>Table 05</b><small>2× Margherita</small><em><i className="a">New</i><i className="b">Cooking</i><i className="c">Ready</i></em></div></div>
      </div>
    </div>
  );
}

/** Floor plan: tables fill, a new order lights up, each table has its QR. */
export function MuFloor() {
  const tables = ["free", "seated", "order", "seated", "free", "seated", "turn", "free"];
  return (
    <div className="mu mu-floor" aria-hidden="true">
      <div className="mu-floor-grid">
        {tables.map((s, i) => (
          <div key={i} className={"mu-table " + s}><b>T{i + 1}</b><small>{s === "free" ? "Free" : s === "order" ? "New order" : "Seated"}</small><span className="mu-qr-dot"><QrCode /></span></div>
        ))}
      </div>
      <div className="mu-legend"><span><i className="free" />Free</span><span><i className="seated" />Seated</span><span><i className="order" />New order</span></div>
    </div>
  );
}

/** Menu editor: prices and a dish switching to sold out and back. */
export function MuMenu() {
  return (
    <div className="mu mu-menu" aria-hidden="true">
      <div className="mu-menu-tabs"><span className="on">All</span><span>Pizza</span><span>Drinks</span><span>Desserts</span></div>
      <div className="mu-dish"><span className="mu-ico"><Pizza /></span><div><b>Margherita</b><small className="mu-price"><i className="a">₹249</i><i className="b">₹229</i></small></div><span className="mu-switch on" /></div>
      <div className="mu-dish flip"><span className="mu-ico"><Soup /></span><div><b>Tomato Soup</b><small>₹129 <em className="mu-sold">Sold out</em></small></div><span className="mu-switch anim" /></div>
      <div className="mu-dish"><span className="mu-ico"><Coffee /></span><div><b>Cold Coffee</b><small>₹119</small></div><span className="mu-switch on" /></div>
    </div>
  );
}

/** Bill: lines add up, taxes, then it is marked paid. */
export function MuBill() {
  return (
    <div className="mu mu-bill" aria-hidden="true">
      <div className="mu-bill-head"><b>Table 05</b><small>Bill #1042</small></div>
      <div className="mu-line l1"><span>2× Margherita</span><span>₹498</span></div>
      <div className="mu-line l2"><span>1× Cold Coffee</span><span>₹119</span></div>
      <div className="mu-line l3 tax"><span>GST 5%</span><span>₹31</span></div>
      <div className="mu-line total"><span>Total</span><span>₹648</span></div>
      <div className="mu-pay"><span className="a">Mark paid</span><span className="b"><Check /> Paid · Cash</span></div>
      <span className="mu-stamp-paid">PAID</span>
    </div>
  );
}

/** Visit card: stamps fill, the reward unlocks. */
export function MuStamps() {
  return (
    <div className="mu mu-stamps" aria-hidden="true">
      <div className="mu-stamp-card">
        <div className="mu-stamp-head"><b>The Urban Café</b><small>Visit card · Simran</small></div>
        <div className="mu-stamp-row">{[1, 2, 3, 4, 5].map((n) => <i key={n} className={"s" + n}><Check /></i>)}</div>
        <span className="mu-reward"><BadgeCheck /> 10% off unlocked</span>
      </div>
    </div>
  );
}

/** Several restaurants, one login: live orders in each. */
export function MuOutlets() {
  const rows = [["UC", "The Urban Café", "Batala", "4"], ["SR", "Spice Route", "Amritsar", "7"], ["CC", "Chai Corner", "Gurdaspur", "2"]];
  return (
    <div className="mu mu-outlets" aria-hidden="true">
      {rows.map(([i, n, c, o], k) => (
        <div key={n} className={"mu-outlet o" + (k + 1)}><span className="mu-av">{i}</span><div><b>{n}</b><small>{c}</small></div><em><Store /> {o} live</em></div>
      ))}
    </div>
  );
}

/** UPI: the guest scans the restaurant's QR on the bill; the money lands. */
export function MuUpi() {
  return (
    <div className="mu mu-upi" aria-hidden="true">
      <div className="mu-upi-card"><QrSvg value="upi://pay?pa=urbancafe@okaxis&am=368" /><small>urbancafe@okaxis</small></div>
      <div className="mu-upi-side">
        <b className="mu-upi-amt"><IndianRupee />368</b>
        <small>Table 05 · Bill #1042</small>
        <span className="mu-upi-ok"><Check /> Received by UPI</span>
      </div>
    </div>
  );
}

/** Stock: ingredients go down as dishes are cooked; one runs low. */
export function MuStock() {
  return (
    <div className="mu mu-stock" aria-hidden="true">
      {[["Mozzarella", "k1", "kg"], ["Tomatoes", "k2 low", "kg"], ["Coffee beans", "k3", "kg"]].map(([n, k, u]) => (
        <div key={n} className={"mu-stock-row " + k}><div><b>{n}</b><small>{u}</small></div><span className="mu-bar"><i /></span><em>Low</em></div>
      ))}
      <small className="mu-stock-note"><ChefHat /> 2× Margherita cooked</small>
    </div>
  );
}

/** A 5-page restaurant website in a browser. */
export function MuBrowser() {
  return (
    <div className="mu mu-browser" aria-hidden="true">
      <div className="mu-browser-top"><span className="mu-dots"><i /><i /><i /></span><span className="mu-url">urbancafe.in</span></div>
      <div className="mu-site-nav"><b>Urban Café</b>{["Home", "About", "Gallery", "Contact", "Blog"].map((p, i) => <span key={p} className={"p" + (i + 1)}>{p}</span>)}</div>
      <div className="mu-site-hero"><div><b>Wood-fired pizza in Batala</b><small>Open daily · 11 am – 11 pm</small><span>Book a table</span></div><div className="mu-site-img"><Pizza /></div></div>
      <div className="mu-site-gallery"><i><Salad /></i><i><Coffee /></i><i><Cake /></i></div>
    </div>
  );
}

/** Online store: products, add to cart, the cart fills. */
export function MuStore() {
  const items = [[Cake, "Chocolate cake", "₹650"], [Cookie, "Cookie box", "₹299"], [Coffee, "Coffee beans", "₹420"], [Package, "Gift hamper", "₹999"]] as const;
  return (
    <div className="mu mu-store" aria-hidden="true">
      <div className="mu-store-top"><b>Shop</b><span className="mu-cart"><ShoppingBag /><i><em className="a">0</em><em className="b">1</em><em className="c">2</em></i></span></div>
      <div className="mu-store-grid">
        {items.map(([Icon, n, p], k) => <div key={n} className={"mu-product q" + (k + 1)}><span className="mu-ico"><Icon /></span><b>{n}</b><small>{p}</small><span className="mu-add">Add</span></div>)}
      </div>
    </div>
  );
}

/** Table QR cards in three designs. */
export function MuQrCards() {
  return (
    <div className="mu mu-qrcards" aria-hidden="true">
      {[["navy", "Table 01"], ["gold", "Table 02"], ["light", "Table 03"]].map(([c, t]) => (
        <div key={t} className={"mu-qrcard " + c}><small>The Urban Café</small><QrSvg value={"https://restroview.in/?t=" + t} /><b>{t}</b><span>Scan to order</span></div>
      ))}
    </div>
  );
}

/** Which picture goes with which service on /services (ids from lib/content/services.ts). */
export const SERVICE_ART: Record<string, () => React.ReactElement> = {
  "qr-ordering": MuMenu,
  billing: MuBill,
  "upi-payments": MuUpi,
  staff: () => <MuKanban compact />,
  inventory: MuStock,
  "visit-rewards": MuStamps,
  website: MuBrowser,
  "online-store": MuStore,
  "qr-cards": MuQrCards,
};

