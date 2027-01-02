import type { Faq } from "./locations";

/**
 * Pricing page questions. The page shows these and its FAQ structured data uses the same list,
 * so what Google reads always matches what visitors see.
 */
/** The free plan, when one is offered: its name and how many tables it includes (0 = no limit). */
export type FreePlan = { name: string; tables: number } | null;
const tablesOf = (f: NonNullable<FreePlan>) => (f.tables ? `${f.tables} tables` : "your tables");

export function pricingFaqs(trialName: string | null, free: FreePlan = null): Faq[] {
  return [
    ...(free ? [{ q: "Is there a free plan?", a: `Yes. The ${free.name} plan is free for as long as you like: QR ordering and counter billing for ${tablesOf(free)}. Upgrade whenever you need more tables or modules.` }] : []),
    ...(trialName
      ? [
          { q: "Is there a free trial?", a: `Yes. Every new restaurant gets ${trialName} free with every feature switched on, straight after sign-up. No payment details needed. Near the end you choose a plan; if you choose early, it starts after your trial so you lose no days.` },
          { q: "What happens when my free trial ends?", a: free ? `Choose a plan. You can move to the free ${free.name} plan in one tap, or pick a paid plan to keep more modules. Until you choose, your dashboard and guest ordering pause. Nothing is deleted: your menu, tables, staff and records are kept.` : "Your dashboard and guest ordering pause until you choose a plan. Nothing is deleted: your menu, tables, staff and records are all there when you continue." },
        ]
      : []),
    { q: "How does inventory work?", a: "Add your ingredients with how much you have, then set what one plate of each dish uses. When the kitchen accepts an order, those amounts come off stock automatically. You see what is running low and how many more plates each dish can make." },
    { q: "How do guests pay?", a: "On every plan, guests pay at your counter. When their food is served they get a message to pay at the counter, and you or a manager mark the bill paid. If you want guests to pay from their phone too, Premium includes UPI & QR payments, or you can add it to any plan." },
    { q: "Does RestroView take a share of my restaurant's bills?", a: "No. Guests pay you directly, at the counter or by UPI to your own account. Your plan and add-ons are the only things you pay RestroView." },
    { q: "Can I upgrade my plan, say from Medium to Premium?", a: "Yes. Tap “Upgrade to” on the bigger plan and pay for it. Once it's activated, the extra modules switch on straight away and the new period is added after your current end date, so you lose no days." },
    { q: "Is website development part of a plan?", a: "No. A website is a separate service by our team: Home, About, Gallery, Contact and Blog pages, on hosting and a domain bought in your name. More pages cost extra, and an online store is quoted separately. Book it by paying online, or request a call back first." },
    { q: "What happens when my plan period ends?", a: "Renew before the end date to keep your dashboard and guest ordering running. Your menu, tables and records are kept." },
    { q: "Which modules can I buy on their own?", a: "UPI & QR payments and visit rewards can be added to any plan, billed monthly. Everything else comes with a plan, and Premium includes every module, QR card designs too." },
    { q: "What does yearly billing mean?", a: "You pay for 12 months at once, usually at a lower price than paying monthly." },
  ];
}

/** Home page questions, shown in the FAQ section and in its structured data. */
export function homeFaqs(trialName: string | null, from: number, free: FreePlan = null): Faq[] {
  return [
    { q: "What is RestroView?", a: "RestroView is restaurant software for QR menus, table ordering, kitchen orders, billing, staff, inventory and visit rewards, all in one dashboard. It runs in the browser on any phone, tablet or laptop." },
    { q: "Do guests need to download an app?", a: "No. Guests scan the QR code on their table with their phone camera and the menu opens in the browser. They order from there." },
    { q: "How much does RestroView cost?", a: `${trialName ? `The first ${trialName === "1 month" ? "month" : trialName} is free with every feature. ` : ""}${free ? `The ${free.name} plan stays free for ${tablesOf(free)}. ` : ""}${from ? `Paid plans start at ₹${from.toLocaleString("en-IN")} a month.` : "After that you pick a simple monthly plan."} There is no setup fee and no commission on your bills.` },
    { q: "Which cities do you serve?", a: "RestroView works for restaurants anywhere in India. We focus on restaurants, cafés and dhabas in Batala, Amritsar and Gurdaspur." },
    { q: "How do guests pay their bill?", a: "At your counter, as they always have. You or a manager mark the bill paid. With Premium or the UPI & QR add-on, guests can also pay your UPI ID or QR from their phone, straight to your bank." },
  ];
}

/** The first active free plan, for the questions above. */
export const freePlanOf = (plans: { name: string; monthly: number; yearly: number; maxTables: number; active: boolean }[]): FreePlan => {
  const p = plans.find((x) => x.active && !x.monthly && !x.yearly);
  return p ? { name: p.name, tables: p.maxTables } : null;
};
