# RestroView

QR-code ordering for restaurants and cafés. Diners scan a table QR, order from their phone and pay to the restaurant's UPI ID; the kitchen sees orders live, staff confirm payments, and returning guests collect visit stamps.

RestroView is multi-restaurant: owners register, the platform **Super Admin** approves them and manages subscriptions.

## Features

| Who | What they can do |
| --- | --- |
| **Customer** (no login) | Scan table QR → browse menu → order → request bill → pay via UPI → collect loyalty stamps with mobile number |
| **Restaurant owner** | Menu, tables & printable QR codes, staff accounts, live orders, billing, loyalty, branding (logo, colour, UPI), taxes & charges (GST as CGST+SGST or IGST with GSTIN, inclusive or exclusive prices, service charge, extra tax or cess, round off, invoice numbering) |
| **Staff** | Kitchen / Waiter: live orders and tables. Cashier / Manager: also confirm payments |
| **Super Admin** | Approve / reject restaurants, set monthly fee and expiry, record payments, suspend / restore, reset owner passwords, create plans with prices (monthly/yearly) and the modules each includes, publish the `/pricing` page, activate plan requests after verifying UPI payment (modules follow the plan automatically), choose the starting plan for new sign-ups, activity log |

New owners pick a logo and theme at sign-up and can set up their dashboard straight away; guests can order once the Super Admin approves the restaurant.

Access is enforced on the server: an expired, suspended or removed restaurant loses its dashboard, staff access and customer ordering until it is renewed, and modules turned off by the Super Admin are blocked for owners, staff and guests. Data is kept, so it can be restored.

## Tech stack

- [vinext](https://github.com/cloudflare/vinext) (Next.js App Router on Vite) + React 19 + TypeScript
- Cloudflare Workers (hosting) and Cloudflare D1 (SQLite database)
- Email + password authentication (PBKDF2 hashing, HttpOnly session cookies, login rate limiting)
- No paid services required — runs on Cloudflare's free plan

## Project structure

```
app/
  page.tsx                landing page
  login/ signup/          account pages (account-screen.tsx, auth-form.tsx)
  setup/                  first-time restaurant setup wizard, shown after sign-up
  business-account/       owner: application status, change password
  dashboard/ workspace.tsx  restaurant dashboard + customer QR menu
  admin/                  Super Admin panel
  api/auth/*              signup (account only), login, logout, change password
  api/setup               creates the owner's first restaurant with brand and tables
  api/workspace           dashboard and customer ordering API
  api/admin               Super Admin API
  api/business-account    owner applications
  api/logo                serves restaurant logos
  auth.ts                 sessions, password hashing
  business-access.ts      restaurant access rules and data loading
  model.ts                shared types
migrations/               D1 database schema
scripts/create-admin.mjs  creates the Super Admin account
worker/index.ts           Worker entry (adds security headers)
```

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

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Local development server |
| `npm run build` | Production build |
| `npm run deploy` | Build, migrate the live database and deploy |
| `npm run admin:create` | Create or reset the Super Admin (`-- --remote` for live) |
| `npm run db:migrate:local` / `db:migrate:remote` | Apply database migrations |
| `npm run typecheck` / `npm run lint` | Code checks |

## Notes

- Customer payments go directly to the restaurant's UPI ID and are confirmed by staff; there is no payment gateway, so no transaction fees.
- Subscription payments from restaurants are recorded manually by the Super Admin.
- Forgotten passwords: the Super Admin can reset an owner's password, and owners can reset passwords of staff accounts they created.
