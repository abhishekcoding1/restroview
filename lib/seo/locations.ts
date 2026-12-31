/**
 * Local landing pages. Each one is a real page for restaurant owners in that place, with its own
 * copy and questions (search engines ignore copy-paste city pages). To add a city, add an entry
 * here and a folder in app/ named after its slug, with a page.tsx like the others.
 */
export type Faq = { q: string; a: string };
/** Live numbers the copy can use, so prices never go stale. */
export type PriceContext = { from: number; trial: string };

export type Location = {
  slug: string;
  place: string;
  /** "in Batala", "across Punjab": how the place reads inside a sentence. */
  inPlace: string;
  region: string;
  kind: "City" | "State";
  title: string;
  description: string;
  keywords: string[];
  h1: string;
  intro: string;
  /** Short paragraphs about how restaurants in this place work and where RestroView helps. */
  story: { title: string; text: string }[];
  /** Nearby towns and cities (also listed as served places in structured data). */
  nearby: string[];
  /** Neighbourhoods and markets inside the city, shown on the page. */
  localities?: string[];
  nearbyLabel: string;
  faqs: (p: PriceContext) => Faq[];
};

const price = (p: PriceContext) => (p.from ? `plans start at ₹${p.from.toLocaleString("en-IN")} a month` : "you then choose a simple monthly plan");
const trialLine = (p: PriceContext) => (p.trial ? `Your first ${p.trial === "1 month" ? "month" : p.trial} is free with every feature switched on, and after that ${price(p)}.` : `There is no setup fee, and ${price(p)}.`);

export const LOCATIONS: Location[] = [
  {
    slug: "restaurant-software-batala",
    place: "Batala",
    inPlace: "in Batala",
    region: "Punjab",
    kind: "City",
    title: "Restaurant Software & QR Menu in Batala",
    description:
      "QR menu, table ordering, billing and inventory software for restaurants, cafés, dhabas and sweet shops in Batala, Punjab. Guests scan and order from the table. First month free.",
    keywords: ["restaurant software Batala", "QR menu Batala", "restaurant billing software Batala", "cafe software Batala", "dhaba billing Batala", "digital menu Gurdaspur"],
    h1: "Restaurant software and QR menus for Batala",
    intro:
      "RestroView gives restaurants, cafés, dhabas and sweet shops in Batala a QR menu on every table, orders that go straight to the kitchen, bills with tax and stock that updates itself. It runs on the phone or laptop you already have.",
    story: [
      { title: "Busy evenings, fewer mistakes", text: "When every table wants to order at once, guests in Batala can scan the QR on their table, see your full menu with prices and send the order themselves. Your kitchen sees it with the table number, so nothing is lost between the table and the tandoor." },
      { title: "Family restaurants and small cafés", text: "You do not need a POS machine or a computer at the counter. Add your dishes in English, Hindi or Punjabi, print the table QR cards, and you are taking orders the same day." },
      { title: "Guests pay you, the way they always have", text: "When food is served, guests get a clear message to pay at your counter and tell you their table. You mark the bill paid. RestroView never takes a share of your bills." },
    ],
    nearby: ["Gurdaspur", "Qadian", "Dera Baba Nanak", "Fatehgarh Churian", "Sri Hargobindpur", "Amritsar"],
    nearbyLabel: "Also for restaurants around Batala",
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
    region: "Punjab",
    kind: "City",
    title: "Restaurant Billing Software & QR Ordering in Amritsar",
    description:
      "QR code menus, table ordering, live kitchen orders, billing and inventory for restaurants, dhabas and cafés in Amritsar. Built for rush hours and visitor crowds. Try it free for one month.",
    keywords: ["restaurant software Amritsar", "QR code menu Amritsar", "restaurant billing software Amritsar", "restaurant POS Amritsar", "dhaba software Amritsar", "cafe billing Amritsar"],
    h1: "Restaurant billing and QR ordering for Amritsar",
    intro:
      "Amritsar restaurants serve locals and visitors from all over the country, often at the same time. RestroView lets guests order from a QR menu on the table, sends each order to the kitchen live, and keeps bills, staff and stock in one dashboard.",
    story: [
      { title: "Built for the rush", text: "During festival days and weekend crowds, waiters cannot reach every table fast enough. With a QR menu on each table, guests order the moment they sit down, and your kitchen works through orders in the order they arrive." },
      { title: "A menu every visitor can read", text: "Visitors see your full menu with photos and prices on their own phone, so there is less explaining at the table and fewer wrong orders. Change a price or mark a dish sold out and every table sees it at once." },
      { title: "One dashboard for the whole team", text: "Give your kitchen, waiters, cashier and manager their own logins. The owner sees today's sales, open bills and what is running low in stock, from anywhere in the city." },
    ],
    nearby: ["Tarn Taran", "Jandiala Guru", "Ajnala", "Batala"],
    localities: ["Ranjit Avenue", "Lawrence Road", "Mall Road", "Hall Bazaar", "Green Avenue", "Putlighar"],
    nearbyLabel: "For restaurants across Amritsar and nearby",
    faqs: (p) => [
      { q: "What is the best restaurant billing software in Amritsar for a small restaurant?", a: "For a small restaurant or dhaba, look for software that works on a phone, needs no machine, and handles QR ordering and bills together. RestroView does all three, and you can try every feature free before you decide." },
      { q: "How much does it cost?", a: trialLine(p) + " There is no setup fee and no commission on your bills." },
      { q: "Can guests order without calling a waiter?", a: "Yes. Each table has its own QR code. Guests scan, choose dishes and place the order, and it reaches your kitchen with the table number." },
      { q: "Can I manage staff and stock as well?", a: "Yes. Staff get their own logins by role, and with inventory you set what each dish uses so stock goes down on its own as the kitchen cooks." },
      { q: "How do guests pay?", a: "At your counter, as they always have. If you add UPI payments, they can also pay your UPI ID or scan your QR from their bill, straight to your bank." },
    ],
  },
  {
    slug: "restaurant-software-punjab",
    place: "Punjab",
    inPlace: "across Punjab",
    region: "Punjab",
    kind: "State",
    title: "Restaurant Management Software in Punjab | QR Menu & Billing",
    description:
      "QR menu, table ordering, billing, staff and inventory software for restaurants, cafés and dhabas across Punjab: Batala, Amritsar, Gurdaspur, Jalandhar, Ludhiana and more. First month free.",
    keywords: ["restaurant software Punjab", "restaurant POS Punjab", "QR menu Punjab", "restaurant billing software Punjab", "dhaba billing software Punjab", "cafe software Punjab"],
    h1: "Restaurant management software for Punjab",
    intro:
      "From highway dhabas to city cafés, RestroView helps Punjab's restaurants take orders from a QR menu, run the kitchen, make bills and track stock, without buying a POS machine.",
    story: [
      { title: "Made with Punjab's restaurants in mind", text: "RestroView is built for how restaurants here work: busy family tables, a counter where guests pay, and owners who want to see the day's sales on their phone." },
      { title: "Start in an afternoon", text: "Sign up, add your dishes and tables, and print the QR cards. There is nothing to install, and your staff learn it in minutes." },
      { title: "Grows with you", text: "Run more than one outlet from one account, each with its own menu, tables and staff. Add inventory, visit rewards or UPI payments when you need them." },
    ],
    nearby: ["Batala", "Amritsar", "Gurdaspur", "Pathankot", "Jalandhar", "Ludhiana", "Hoshiarpur", "Mohali", "Patiala", "Bathinda"],
    nearbyLabel: "Restaurants across Punjab use it in",
    faqs: (p) => [
      { q: "Which restaurant software is good for restaurants in Punjab?", a: "A good choice works on the phones you already have, handles QR ordering, kitchen orders and billing together, and does not charge a commission. RestroView does this and lets you try everything free first." },
      { q: "How much does it cost?", a: trialLine(p) },
      { q: "Does it work for dhabas and sweet shops?", a: "Yes. Any place where guests sit at tables and order can use it. Counter-only shops can still use the digital menu and billing." },
      { q: "Can I run more than one outlet?", a: "Yes. One account can hold several restaurants, each with its own menu, tables, staff and records." },
    ],
  },
];

export const locationBySlug = (slug: string) => LOCATIONS.find((l) => l.slug === slug)!;
