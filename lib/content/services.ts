// Everything RestroView offers, shown on /services and in the header's Services menu.
// Add, remove or reword a service here; both places follow.
import { Boxes, Gift, Globe, QrCode, Receipt, ScanLine, ShoppingBag, Users, Wallet, type LucideIcon } from "lucide-react";

export type ServiceInfo = {
  /** Anchor on /services, e.g. /services#website. */
  id: string;
  icon: LucideIcon;
  title: string;
  /** One line for the menu. */
  short: string;
  text: string;
  points: string[];
  /** Shown on the card, e.g. "₹14,999 one-time". */
  price?: string;
  cta: { label: string; href: string };
};

export type ServiceGroup = { id: string; title: string; intro: string; items: ServiceInfo[] };

const PLANS = { label: "See plans", href: "/pricing" };
const BOOK = { label: "Book or request a call", href: "/pricing#services" };

export const SERVICE_GROUPS: ServiceGroup[] = [
  {
    id: "software",
    title: "Restaurant software",
    intro: "RestroView runs your floor from one dashboard. These come with the plans on the pricing page.",
    items: [
      {
        id: "qr-ordering", icon: ScanLine, title: "QR menu & table ordering", short: "Guests scan, see the menu and order",
        text: "Every table gets its own QR code. Guests open your menu on their own phone, no app needed, and the order reaches your kitchen with the table number.",
        points: ["One QR code for every table", "Menu in your logo & colours", "Change prices or hide a dish any time"], cta: PLANS,
      },
      {
        id: "billing", icon: Receipt, title: "Billing & counter payments", short: "Bills with taxes in one tap",
        text: "A table's orders become one bill with your taxes added. Guests pay at the counter, you mark it paid in one tap, and every day's sales stay in your dashboard.",
        points: ["Taxes worked out for you", "Cash, card or UPI at the counter", "Every day's sales at a glance"], cta: PLANS,
      },
      {
        id: "upi-payments", icon: Wallet, title: "UPI & QR payments", short: "Guests pay your UPI from the bill",
        text: "Guests can pay your UPI ID or scan your QR code straight from their bill. The money goes to your bank; RestroView never touches it.",
        points: ["Money straight to your bank", "No gateway, no commission", "You confirm every payment"], cta: PLANS,
      },
      {
        id: "staff", icon: Users, title: "Staff & kitchen logins", short: "Kitchen, waiters and cashiers",
        text: "Give your kitchen, waiters, cashiers and managers their own logins. Orders move from New to Preparing to Ready on everyone's screen.",
        points: ["A login for every team member", "Each role sees only its work", "Live order board for the kitchen"], cta: PLANS,
      },
      {
        id: "inventory", icon: Boxes, title: "Inventory & recipes", short: "Stock goes down as you cook",
        text: "Keep your ingredient stock, set what each dish uses, and stock goes down on its own as the kitchen cooks.",
        points: ["All ingredients in one list", "A recipe for every dish", "See what is left at a glance"], cta: PLANS,
      },
      {
        id: "visit-rewards", icon: Gift, title: "Visit rewards", short: "Stamps that bring guests back",
        text: "Guests collect a stamp on every paid visit and unlock a discount when they reach your goal, so regulars keep coming back.",
        points: ["You choose the stamp goal", "You choose the discount", "Switch it on or off any time"], cta: PLANS,
      },
    ],
  },
  {
    id: "built-for-you",
    title: "Built for you",
    intro: "Done-for-you work by our team. Not part of the RestroView plans; paid once, separately.",
    items: [
      {
        id: "website", icon: Globe, title: "Website development", short: "5-page website for ₹14,999",
        text: "A website for your restaurant or business, designed and built by our team, with your photos, menu and contact details.",
        points: ["Home, About, Gallery, Contact & Blog pages", "Hosting & domain are yours, bought in your name", "More pages at an extra charge"],
        price: "₹14,999 one-time", cta: BOOK,
      },
      {
        id: "online-store", icon: ShoppingBag, title: "Online store (e-commerce)", short: "Sell your products online",
        text: "An online shop with your products, a cart and orders. It is priced separately from the website, once we know what you sell.",
        points: ["Products, cart & orders", "Priced for what you need", "Hosting & domain in your name"],
        price: "Price on request", cta: BOOK,
      },
      {
        id: "qr-cards", icon: QrCode, title: "QR card designs", short: "Table cards ready to print",
        text: "Pick a design, colour and line of text for your table QR cards and download print-ready files. Our designer can also make cards in your own style.",
        points: ["Included in the Premium plan", "Print-ready files for every table", "Custom designs on request"], cta: PLANS,
      },
    ],
  },
];

export const SERVICES: ServiceInfo[] = SERVICE_GROUPS.flatMap((g) => g.items);
