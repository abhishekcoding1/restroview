import type { Faq } from "./locations";

/**
 * Pricing page questions. The page shows these and its FAQ structured data uses the same list,
 * so what Google reads always matches what visitors see.
 */
export function pricingFaqs(trialName: string | null): Faq[] {
  return [
    ...(trialName
      ? [
          { q: "Is there a free trial?", a: `Yes. Every new restaurant gets ${trialName} free with every feature switched on, straight after sign-up. No payment details needed. Near the end you choose a plan; if you choose early, it starts after your trial so you lose no days.` },
          { q: "What happens when my free trial ends?", a: "Your dashboard and guest ordering pause until you choose a plan. Nothing is deleted: your menu, tables, staff and records are all there when you continue." },
        ]
      : []),
    { q: "How does inventory work?", a: "Add your ingredients with how much you have, then set what one plate of each dish uses. When the kitchen accepts an order, those amounts come off stock automatically. You see what is running low and how many more plates each dish can make." },
    { q: "How do guests pay?", a: "On every plan, guests pay at your counter. When their food is served they get a message to pay at the counter, and you or a manager mark the bill paid. If you want guests to pay from their phone too, add UPI & QR payments." },
    { q: "Does RestroView take a share of my restaurant's bills?", a: "No. Guests pay you directly, at the counter or by UPI to your own account. Your plan and add-ons are the only things you pay RestroView." },
    { q: "Can I upgrade my plan, say from Medium to Premium?", a: "Yes. Tap “Upgrade to” on the bigger plan and pay for it. Once it's activated, the extra modules switch on straight away and the new period is added after your current end date, so you lose no days." },
    { q: "Is website development part of a plan?", a: "No. Website development, branding and SEO is a separate service done by our team. Book it by paying the starting price online, or request a call back first and we'll agree the details and price with you." },
    { q: "What happens when my plan period ends?", a: "Renew before the end date to keep your dashboard and guest ordering running. Your menu, tables and records are kept." },
    { q: "Do I pay for QR card designs every month?", a: "No. QR card designs is a one-time add-on: pay once and the designs, colours and print-ready downloads stay yours for good. If you want a card made for you, book our designer instead." },
    { q: "What does yearly billing mean?", a: "You pay for 12 months at once, usually at a lower price than paying monthly." },
  ];
}

/** Home page questions, shown in the FAQ section and in its structured data. */
export function homeFaqs(trialName: string | null, from: number): Faq[] {
  return [
    { q: "What is RestroView?", a: "RestroView is restaurant software for QR menus, table ordering, kitchen orders, billing, staff, inventory and visit rewards, all in one dashboard. It runs in the browser on any phone, tablet or laptop." },
    { q: "Do guests need to download an app?", a: "No. Guests scan the QR code on their table with their phone camera and the menu opens in the browser. They order from there." },
    { q: "How much does RestroView cost?", a: `${trialName ? `The first ${trialName === "1 month" ? "month" : trialName} is free with every feature. ` : ""}${from ? `After that, plans start at ₹${from.toLocaleString("en-IN")} a month.` : "After that you pick a simple monthly plan."} There is no setup fee and no commission on your bills.` },
    { q: "Which cities do you serve?", a: "RestroView works for restaurants anywhere in India. We focus on Batala and Amritsar, and on restaurants, cafés and dhabas across Punjab." },
    { q: "How do guests pay their bill?", a: "At your counter, as they always have. You or a manager mark the bill paid. With the UPI add-on, guests can also pay your UPI ID or QR from their phone, straight to your bank." },
  ];
}
