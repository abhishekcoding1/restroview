# RestroView

QR-code ordering for restaurants and cafés. Diners scan a table QR, order from their phone and pay at the counter; the kitchen sees orders live, paid tables free up on their own, and returning guests collect visit stamps.

RestroView is multi-restaurant: owners register, the platform **Super Admin** approves them and manages subscriptions.

## Features

| Who | What they can do |
| --- | --- |
| **Customer** (no login) | Scan table QR → browse menu (with food photos) → order → once served, a popup asks them to **pay at the counter** (they can still **Add more**) → the owner or a manager marks it paid → the guest rates the visit (required) → collect loyalty stamps with mobile number. With the **UPI & QR payments** add-on the guest can also pay the restaurant's own UPI from the bill and tap “I have paid”; the owner or a manager confirms it. Payments never go through RestroView. After a finished visit, the next scan starts a clean visit, so nobody sees an earlier bill |
| **Restaurant owner** | Menu with food photos, inventory & recipes (stock goes down when the kitchen accepts an order), tables & printable QR cards in four designs (in Premium; the QR code itself always stays black), live orders first on the overview, an on/off switch for guest UPI payments, tables filtered by occupied / available, staff accounts, live orders, billing, sales (today / 7 days / month / all time, best sellers, payment methods, CSV export), guest ratings, loyalty, branding (logo, colour), taxes & charges (GST as CGST+SGST or IGST with GSTIN, inclusive or exclusive prices, service charge, extra tax or cess, round off, invoice numbering) |
| **Staff** | Manager: menu, tables, live orders, bills and sales; can remove served orders from the board. Kitchen: live orders, marks dishes sold out. Waiter / Cashier: live orders, tables and bills. Guests pay at the counter; the owner or a manager marks the bill paid |
| **Super Admin** | Approve / reject restaurants, set monthly fee and expiry, record payments, suspend / restore, reset owner passwords, create plans with prices (monthly/yearly) and the modules each includes, publish the `/pricing` page, activate plan requests after verifying UPI payment or take payment online with Razorpay (modules follow the plan automatically), give any restaurant a single module as an add-on outside its plan (it stays through plan changes), sell add-ons (such as **UPI & QR payments**, which is in no plan) and extra services (such as **Website development**) that owners request on `/pricing`, choose the starting plan for new sign-ups, activity log |

New owners pick a logo and theme at sign-up and can set up their dashboard straight away; guests can order once the Super Admin approves the restaurant.

Access is enforced on the server: an expired, suspended or removed restaurant loses its dashboard, staff access and customer ordering until it is renewed, and modules turned off by the Super Admin are blocked for owners, staff and guests. Data is kept, so it can be restored.

## Tech stack

- [vinext](https://github.com/cloudflare/vinext) (Next.js App Router on Vite) + React 19 + TypeScript
- Cloudflare Workers (hosting) and Cloudflare D1 (SQLite database)
- Email + password authentication (PBKDF2 hashing, HttpOnly session cookies, login rate limiting)
- No paid services required — runs on Cloudflare's free plan

## Project structure

Folders in brackets, such as `(marketing)`, are route groups: they sort pages into folders without changing any URL.

```
app/                           Routes only: pages and API endpoints
  layout.tsx                   root HTML, favicons, default SEO tags
  robots.ts  sitemap.ts        /robots.txt and /sitemap.xml
  manifest.ts                  /manifest.webmanifest (installable app)
  (marketing)/                 public pages
    page.tsx                   landing page (/) and customer QR menu (/?t=token)
    pricing/                   /pricing
  (cities)/                    local SEO pages
    restaurant-software-batala/     /restaurant-software-batala
    restaurant-software-amritsar/   /restaurant-software-amritsar
    restaurant-software-gurdaspur/  /restaurant-software-gurdaspur
  (auth)/                      /login  /signup  /forgot  /reset
  (restaurant)/                owner and staff pages
    setup/                     first-time restaurant setup wizard
    dashboard/                 orders, menu, tables, bills, staff, inventory
    business-account/          application status, password
  (admin)/admin/               Super Admin panel (/admin)
  api/
    auth/*                     signup, login, logout, password, forgot, reset
    setup/                     creates the owner's first restaurant
    workspace/                 dashboard and customer ordering API
    business-account/          owner applications
    plans/                     plans, add-ons, services, Razorpay checkout
    razorpay/webhook/          Razorpay payment events
    push/                      order notifications on phones
    admin/                     Super Admin API
    logo/ menu-image/ payment-qr/   serve uploaded images

components/                    UI, grouped by area
  account/                     login, signup, recovery, password, owner account
  admin/                       admin screen, plans & pricing editor, feature access
  brand/                       RestroView logo and loader, logo and colour inputs
  landing/                     landing page art and motion
  layout/                      marketing header, footer, mobile menu, sign-out
  payments/                    UPI scanner upload and display
  pricing/                     pricing page view
  seo/                         structured data tag, city page layout
  setup/                       setup wizard
  workspace/                   dashboard, customer menu, bills, sales, inventory, QR cards

lib/                           Logic shared by pages and APIs (no UI)
  account/                     auth.ts (sessions, passwords), business-access.ts (access rules)
  billing/                     bill.ts (taxes, totals), pricing.ts (plans, add-ons),
                               plans.ts (activation), razorpay.ts (online payments)
  core/                        model.ts (types, features), images.ts (uploads), qr.ts (QR encoder)
  notifications/               notify.ts (browser side), push.ts (server side)
  seo/                         site.ts (domain, business details), metadata.ts, schema.ts,
                               locations.ts (city pages), faqs.ts

styles/
  base/                        globals.css, fonts.css, mobile-nav.css (shared by every page)
  marketing/                   landing, landing-3d, pricing, seo-pages
  app/                         platform (dashboard), account, setup

public/                        Static files, served as they are
  brand/                       logo-icon.png (the logo)
  icons/                       favicons, apple-touch-icon, app icons
  images/og/                   share preview image (WhatsApp, Facebook, X)
  fonts/                       Inter
  sw.js                        notification service worker (must stay at the root)

migrations/                    D1 database schema, applied in order
scripts/                       create-admin.mjs, push-keys.mjs
docs/                          SEO.md (SEO file map, moving to your own domain)
worker/index.ts                Worker entry: redirects, security and robots headers
hostinger/                     the same app for Hostinger in PHP + MySQL (see below)
```

Imports use the `@/` alias for the project root, e.g. `import { getUser } from "@/lib/account/auth"`.

## Run locally

Requires Node.js 22.13 or newer.

```bash
npm install
npm run db:migrate:local     # create the local database
npm run admin:create         # create your Super Admin login
npm run dev                  # http://localhost:5173
```

Then:

1. Open `/signup` to create an account, then finish the setup wizard at `/setup` (the restaurant starts as **Pending**).
2. Log in as the Super Admin at `/login` → approve it with a fee and expiry date.
3. Log in as the owner → add menu items, tables and staff → open a table's QR / customer preview and place an order.

## Deploy to Cloudflare (one-time setup)

1. Create a free Cloudflare account, then in this folder:
   ```bash
   npx wrangler login
   npx wrangler d1 create tabletap
   ```
2. Copy the printed `database_id` into `wrangler.jsonc`.
3. Deploy and create your live admin account:
   ```bash
   npm run deploy
   npm run admin:create -- --remote
   ```
   Your site will be live at `https://restroview.<your-subdomain>.workers.dev`. A custom domain can be added in the Cloudflare dashboard.

### Automatic deploys from GitHub

`.github/workflows/ci-deploy.yml` typechecks, lints and builds every push and pull request, and deploys `main` to Cloudflare. To enable deployment, add two repository secrets (**Settings → Secrets and variables → Actions**):

| Secret | Where to find it |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Cloudflare dashboard → My Profile → API Tokens → *Edit Cloudflare Workers* template (add **D1: Edit** permission) |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare dashboard → Workers & Pages → right sidebar |

Database migrations in `migrations/` are applied automatically on each deploy.

### Online plan payments with Razorpay (optional)

Owners can pay for a plan or an add-on by manual UPI (you verify and activate it in **Plan requests**) or, once connected, by Razorpay, which activates it automatically. Services such as website development are booked by paying the starting price the same way (Razorpay or UPI), or the owner asks for a call back first; you call the owner, agree any extra work and confirm it in **Plan requests**. When an owner taps **I've paid**, the request shows **Paid by UPI** and the UPI transaction ID they entered. Restaurant guests never pay through RestroView: they pay at the restaurant's counter, or to the restaurant's own UPI with the add-on.

1. In the Razorpay Dashboard, open **Account & Settings → API keys** and generate a key (use Test mode first).
2. Save the keys as Worker secrets:
   ```bash
   npx wrangler secret put RAZORPAY_KEY_ID
   npx wrangler secret put RAZORPAY_KEY_SECRET
   ```
3. Recommended: in **Webhooks**, add `https://<your-site>/api/razorpay/webhook` with the events `payment.captured` and `order.paid`, then save its secret:
   ```bash
   npx wrangler secret put RAZORPAY_WEBHOOK_SECRET
   ```
   This activates plans even if an owner closes the page right after paying.
4. In **Super Admin → Plans & pricing → How owners pay you**, switch on **Online checkout · Razorpay** and save.

For local testing, put the same three values in a `.dev.vars` file (it is git-ignored).

### Phone alerts with Web Push

Staff and guests who turn on alerts get them even when RestroView is closed or the phone is locked (new orders, food ready, bills and payments). The public key is in `wrangler.jsonc` (`vars.VAPID_PUBLIC_KEY`); the private key is a Worker secret. To make a new pair:

```bash
npm run push:keys                          # prints VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY
npx wrangler secret put VAPID_PRIVATE_KEY  # paste the private key
```

Put the new public key in `wrangler.jsonc` and deploy. For local testing, put both keys in `.dev.vars`. Without keys, alerts still work while the page is open. iPhones get push alerts only after the site is added to the Home Screen (iOS 16.4+).

## Hostinger version (PHP + MySQL)

The live site runs on Cloudflare. `hostinger/` is the same app for Hostinger's Premium web hosting: the server in plain PHP 8.1+, the database in MySQL/MariaDB, and the same React screens built into plain `.js`/`.css` files (Hostinger only serves them, no Node.js needed). Design, features, addresses and API are the same. One addition: every restaurant gets its own page at `<name>.your-domain` with an **Open dashboard** button; the owner sees the address in **Settings → Your web page**.

```
hostinger/
  build.mjs               npm run build:hostinger: screens, prepared public pages, SEO tags
  export-cloudflare.mjs   npm run export:hostinger: all Cloudflare data → backup-restroview-mysql.sql
  frontend/               page entries, restaurant page styles, stand-ins that read data from PHP
  public_html/            upload everything inside this folder to public_html on Hostinger
    index.php .htaccess   router, redirects, security and robots headers
    app/                  never served: api/, pages/, lib/, database/ (MySQL), config.sample.php
```

**Moving to Hostinger**

1. hPanel → **Databases**: create a MySQL database and user. hPanel → **Advanced → PHP Configuration**: PHP 8.1 or newer with `pdo_mysql`, `openssl`, `curl` and `mbstring` on (the site says so if one is missing).
2. Copy `hostinger/public_html/app/config.sample.php` to `config.php` and fill in the database, `SITE_URL`, `ROOT_DOMAIN`, the Razorpay keys and `VAPID_PRIVATE_KEY` (the same values as the Cloudflare secrets).
3. `npm run build:hostinger`, then upload everything inside `hostinger/public_html` to `public_html` (File Manager or FTP).
4. Restaurants' data: `npm run export:hostinger`, import `backup-restroview-mysql.sql` in hPanel → phpMyAdmin into the empty database, then delete the file (it holds customer data). Passwords keep working; everyone logs in once on the new domain and turns phone alerts on again. Without this step the tables are created on the first visit.
5. Cloudflare DNS (the domain's nameservers on Cloudflare): `A @` and `A *` → your Hostinger IP, `CNAME www` → the domain, all proxied. In hPanel create a wildcard subdomain `*` pointing to `public_html` (or ask Hostinger support). SSL: Cloudflare **SSL/TLS → Full (strict)**, with a Cloudflare Origin Certificate for `domain` and `*.domain` installed in hPanel → SSL.
6. Old links: set `SITE_URL` in `lib/seo/site.ts` to the new domain and run `npm run deploy` once. The workers.dev address then redirects every link, printed table QR codes included, to the new domain.
7. Razorpay webhook URL: `https://your-domain/api/razorpay/webhook`.

**Updates from any computer:** push to `main` on GitHub and GitHub builds and uploads the changed files by itself. Set it up once in GitHub → **Settings → Secrets and variables → Actions**: variables `HOSTINGER_FTP_SERVER` and `HOSTINGER_FTP_USER`, secret `HOSTINGER_FTP_PASSWORD` (hPanel → **Files → FTP Accounts**), and `HOSTINGER_FTP_DIR` only if the FTP account does not open in `public_html`. `config.php` is uploaded by hand once and never overwritten. Without GitHub: build and upload again by hand. New files in `app/database` are applied on the first visit; the build stops if one would delete restaurant data.

**Try it locally:** PHP 8.1+ and MySQL/MariaDB, `app/config.php` pointing at them, then `php -S 127.0.0.1:8080 app/cli/dev-router.php` from `hostinger/public_html`.

## SEO

Public pages have titles, descriptions, canonical links, share previews and structured data; `/robots.txt`, `/sitemap.xml` and `/manifest.webmanifest` are generated. Local pages: `/restaurant-software-batala`, `/restaurant-software-amritsar`, `/restaurant-software-gurdaspur` (the old `/restaurant-software-punjab` redirects home). The domain is set once in `lib/seo/site.ts`. See [docs/SEO.md](docs/SEO.md) for the file map, moving to your own domain, and the steps after going live.

**Updates:** `npm run deploy` refuses migrations that would delete restaurant data, and settings saved before an update get defaults for new fields. Rules and how to restore a backup: [docs/UPDATES.md](docs/UPDATES.md).

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Local development server |
| `npm run build` | Production build |
| `npm run deploy` | Build, migrate the live database and deploy |
| `npm run admin:create` | Create or reset the Super Admin (`-- --remote` for live) |
| `npm run push:keys` | Generate Web Push (VAPID) keys |
| `npm run db:migrate:local` / `db:migrate:remote` | Apply database migrations |
| `npm run build:hostinger` | Build the Hostinger (PHP) upload in `hostinger/public_html` |
| `npm run export:hostinger` | Copy all Cloudflare data into one MySQL file for Hostinger |
| `npm run typecheck` / `npm run lint` | Code checks |

## Notes

- Guests pay at the restaurant's counter; RestroView never takes guest payments. **Billing → Collect at the counter** lists every unpaid table (ready-to-pay first) with a one-tap **Mark paid** for the owner or a manager.
- Every phone that scans a table QR has its own visit and bill, so a new guest never lands in someone else's unpaid order. After paying, a new order on the same phone starts a new visit.
- **Free trial.** When it is on (Super Admin → Plans & pricing → Free trial), an owner's first restaurant is live straight after setup for the trial length (default 30 days) with the modules ticked there, add-ons included. When it ends the dashboard closes until the owner picks a plan on `/pricing` (the free Basic plan switches on in one tap); nothing is deleted. Turning the trial off sends new sign-ups back to approval and the starting plan.
- **Inventory & recipes.** Owners and managers keep ingredient stock (kg, g, litre, ml, pieces) and set what one plate of each dish uses. When an order leaves "New", its ingredients come off stock once. The page shows what is running low and how many more plates each dish can make. Guests never receive recipes.
- **Plans, add-ons and services.** **Basic** is free for good: 2 tables, QR ordering and counter billing. An owner switches to it without payment or approval (not during an active trial), and tables past a plan's limit keep their QR code but take no orders. Starter, Medium and Premium are paid; **Premium includes every module**, UPI & QR payments and QR card designs too. Only **UPI & QR payments** and **Visit rewards** are sold on their own (a module is sold alone when its add-on price is above 0), plus the **Website development** service. Each plan's table limit, prices and modules are edited in **Super Admin → Plans & pricing**. Pricing saved before this change is upgraded automatically the first time it is read.
- **Guest UPI payments.** With Premium or the add-on, the owner turns UPI on or off in **Settings**. Turning it on first asks for their UPI ID or scanner. When it is off, guests only see "pay at the counter".
- **Visit rewards.** Guests collect a stamp only after the owner or a manager marks their bill paid, one stamp per paid bill. The owner can switch rewards off in **Settings**; guests then see no rewards and stamps cannot be collected or redeemed, but every guest's stamps are kept.
- **Setup and tables.** The setup wizard has three steps (restaurant, brand, launch). Owners do not pick a table count: a plan with a table limit starts with that many tables, and a plan without one (or the free trial) starts with 4. More can be added from **Tables & QR codes** when the plan allows.
- **Super Admin account.** **My account** in Super Admin changes the name, login email and password. The current password is needed, and a new email signs out other devices.
- Plan payments from restaurants come to RestroView: by manual UPI (ID and/or scanner, verified by the Super Admin) or by Razorpay when connected.
- Forgotten passwords: **Forgot password?** on the login page sends a request to whoever manages the account. Staff requests appear on the owner's **Staff** page (the owner gives a new temporary password). Owner requests appear in **Super Admin → Password resets**, where the admin creates a one-time reset link (valid 24 hours) and sends it by WhatsApp. Anyone can change their own password from the key icon next to their name in the dashboard.
