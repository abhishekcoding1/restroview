/**
 * Local landing pages for the cities we focus on: Batala, Amritsar and Gurdaspur. Each one is a real
 * page for restaurant owners in that city, with its own copy and questions (search engines ignore
 * copy-paste city pages). To add a city, add an entry here and a folder in app/(cities) named after
 * its slug, with a page.tsx like the others.
 */
export type Faq = { q: string; a: string };
/** Live numbers the copy can use, so prices never go stale. */
export type PriceContext = { from: number; trial: string };

export type Location = {
  slug: string;
  place: string;
  /** "in Batala": how the place reads inside a sentence. */
  inPlace: string;
  title: string;
  description: string;
  keywords: string[];
  h1: string;
  intro: string;
  /** Short paragraphs about how restaurants in this place work and where RestroView helps. */
  /** art: which live mini screen sits on top of the card (a key of SERVICE_ART). */
  story: { title: string; text: string; art: "staff" | "qr-ordering" | "billing" | "inventory" }[];
  faqs: (p: PriceContext) => Faq[];
};

const price = (p: PriceContext) => (p.from ? `plans start at ₹${p.from.toLocaleString("en-IN")} a month` : "you then choose a simple monthly plan");
const trialLine = (p: PriceContext) => (p.trial ? `Your first ${p.trial === "1 month" ? "month" : p.trial} is free with every feature switched on, and after that ${price(p)}.` : `There is no setup fee, and ${price(p)}.`);

export const LOCATIONS: Location[] = [
  {
    slug: "restaurant-software-batala",
    place: "Batala",
    inPlace: "in Batala",
    title: "Restaurant Software & QR Menu in Batala",
    description:
      "QR menu, table ordering, billing and inventory software for restaurants, cafés, dhabas and sweet shops in Batala, Punjab. Guests scan and order from the table. First month free.",
    keywords: ["restaurant software Batala", "QR menu Batala", "restaurant billing software Batala", "cafe software Batala", "dhaba billing Batala"],
    h1: "Restaurant software and QR menus for Batala",
    intro:
      "RestroView gives restaurants, cafés, dhabas and sweet shops in Batala a QR menu on every table, orders that go straight to the kitchen, bills with tax and stock that updates itself. It runs on the phone or laptop you already have.",
    story: [
      { title: "Busy evenings, fewer mistakes", text: "When every table wants to order at once, guests in Batala can scan the QR on their table, see your full menu with prices and send the order themselves. Your kitchen sees it with the table number, so nothing is lost between the table and the tandoor.", art: "staff" },
      { title: "Family restaurants and small cafés", text: "You do not need a POS machine or a computer at the counter. Add your dishes in English, Hindi or Punjabi, print the table QR cards, and you are taking orders the same day.", art: "qr-ordering" },
      { title: "Guests pay you, the way they always have", text: "When food is served, guests get a clear message to pay at your counter and tell you their table. You mark the bill paid. RestroView never takes a share of your bills.", art: "billing" },
    ],
    faqs: (p) => [
      { q: "Is there QR menu software for restaurants in Batala?", a: "Yes. RestroView gives every table in your Batala restaurant its own QR code. Guests scan it with their phone camera, see your menu and order without downloading an app." },
      { q: "How much does restaurant software cost in Batala?", a: trialLine(p) + " The price is the same across India, with no setup fee." },
      { q: "Do I need a computer or POS machine?", a: "No. RestroView works in the browser on any Android phone, iPhone, tablet or laptop. Your kitchen and counter can use the devices they already have." },
      { q: "Can I write my menu in Hindi or Punjabi?", a: "Yes. Dish names and descriptions can be typed in English, Hindi or Punjabi, and guests see them exactly as you wrote them." },
      { q: "Does RestroView take a commission on my bills?", a: "No. Guests pay you at your counter, or by UPI straight to your own account if you add UPI payments. You only pay for your RestroView plan." },
    ],
  },
  {
    slug: "restaurant-software-amritsar",
    place: "Amritsar",
    inPlace: "in Amritsar",
    title: "Restaurant Billing Software & QR Ordering in Amritsar",
    description:
      "QR code menus, table ordering, live kitchen orders, billing and inventory for restaurants, dhabas and cafés in Amritsar. Built for rush hours and visitor crowds. Try it free for one month.",
    keywords: ["restaurant software Amritsar", "QR code menu Amritsar", "restaurant billing software Amritsar", "restaurant POS Amritsar", "dhaba software Amritsar", "cafe billing Amritsar"],
    h1: "Restaurant billing and QR ordering for Amritsar",
    intro:
      "Amritsar restaurants serve locals and visitors from all over the country, often at the same time. RestroView lets guests order from a QR menu on the table, sends each order to the kitchen live, and keeps bills, staff and stock in one dashboard.",
    story: [
      { title: "Built for the rush", text: "During festival days and weekend crowds, waiters cannot reach every table fast enough. With a QR menu on each table, guests order the moment they sit down, and your kitchen works through orders in the order they arrive.", art: "staff" },
      { title: "A menu every visitor can read", text: "Visitors see your full menu with photos and prices on their own phone, so there is less explaining at the table and fewer wrong orders. Change a price or mark a dish sold out and every table sees it at once.", art: "qr-ordering" },
      { title: "One dashboard for the whole team", text: "Give your kitchen, waiters, cashier and manager their own logins. The owner sees today's sales, open bills and what is running low in stock, from anywhere in the city.", art: "inventory" },
    ],
    faqs: (p) => [
      { q: "What is the best restaurant billing software in Amritsar for a small restaurant?", a: "For a small restaurant or dhaba, look for software that works on a phone, needs no machine, and handles QR ordering and bills together. RestroView does all three, and you can try every feature free before you decide." },
      { q: "How much does it cost?", a: trialLine(p) + " There is no setup fee and no commission on your bills." },
      { q: "Can guests order without calling a waiter?", a: "Yes. Each table has its own QR code. Guests scan, choose dishes and place the order, and it reaches your kitchen with the table number." },
      { q: "Can I manage staff and stock as well?", a: "Yes. Staff get their own logins by role, and with inventory you set what each dish uses so stock goes down on its own as the kitchen cooks." },
      { q: "How do guests pay?", a: "At your counter, as they always have. If you add UPI payments, they can also pay your UPI ID or scan your QR from their bill, straight to your bank." },
    ],
  },
  {
    slug: "restaurant-software-gurdaspur",
    place: "Gurdaspur",
    inPlace: "in Gurdaspur",
    title: "Restaurant Software & QR Menu in Gurdaspur",
    description:
      "QR menu, table ordering, billing and inventory software for restaurants, cafés and dhabas in Gurdaspur, Punjab. Guests scan the table QR and order from their own phone. First month free.",
    keywords: ["restaurant software Gurdaspur", "QR menu Gurdaspur", "restaurant billing software Gurdaspur", "digital menu Gurdaspur", "cafe software Gurdaspur", "dhaba billing Gurdaspur"],
    h1: "Restaurant software and QR menus for Gurdaspur",
    intro:
      "RestroView helps restaurants, cafés and dhabas in Gurdaspur take orders from a QR menu on every table, send them straight to the kitchen, and keep bills and stock in one place, on the phone you already have.",
    story: [
      { title: "Orders without the wait", text: "When the dining hall fills up, guests in Gurdaspur can scan the QR on their table and order from their own phone. Each order reaches your kitchen with the table number, so your staff spend less time taking orders and more time serving.", art: "staff" },
      { title: "Made for small teams", text: "Many restaurants run with a small team and the owner at the counter. RestroView needs no POS machine: add your dishes and tables, print the QR cards and start taking orders the same day.", art: "qr-ordering" },
      { title: "Your day on your phone", text: "See today's sales, open bills and stock from anywhere. Give your kitchen, waiters and manager their own logins, so everyone sees only their own work.", art: "billing" },
    ],
    faqs: (p) => [
      { q: "Is there QR menu and billing software for restaurants in Gurdaspur?", a: "Yes. RestroView gives each table in your Gurdaspur restaurant its own QR code, sends orders to your kitchen live, and makes the bill for each table with your taxes." },
      { q: "How much does it cost?", a: trialLine(p) + " There is no setup fee and no commission on your bills." },
      { q: "Will it work on my phone?", a: "Yes. It runs in the browser on any Android phone, iPhone, tablet or laptop. There is nothing to install and no machine to buy." },
      { q: "Can a small dhaba or café use it?", a: "Yes. Start with the QR menu and counter billing, and switch on staff logins, inventory or visit rewards when you need them." },
      { q: "How do guests pay?", a: "At your counter, as they always have, and you or your manager mark the bill paid. With UPI payments switched on, guests can also pay your UPI ID straight to your bank." },
    ],
  },
];

export const locationBySlug = (slug: string) => LOCATIONS.find((l) => l.slug === slug)!;
