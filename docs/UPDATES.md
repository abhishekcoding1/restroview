# Shipping updates without breaking restaurants

Every restaurant's menu, tables, orders, bills, staff, stamps and settings live in the D1 database
`tabletap`. A deploy only replaces the code. The data stays where it is, so an update must work with
what is already stored. These rules keep it that way.

## How a deploy runs

`npm run deploy` does, in order:

1. `scripts/check-migrations.mjs` stops the deploy if any migration drops, empties or renames a table
   or column.
2. Build.
3. `wrangler d1 migrations apply DB --remote` applies only the migrations that have not run yet.
4. `wrangler deploy` puts the new code live. Restaurants keep working during the switch.

## Rules for a new feature

- **Database: only add.** New tables, or new columns with a `DEFAULT`, in a new numbered file in
  `migrations/`. Never edit a migration that has already run.
- **Restaurant settings:** a new field in `Settings` (`lib/core/model.ts`) is either optional with a
  "missing means ..." default (like `upiOn`, `rewardsOn`), or gets its default in `makeSettings`.
  `parseSettings` fills in defaults for restaurants saved before the update.
- **Owner switches default to on.** A missing switch means the restaurant keeps what it had.
- **Plans and prices:** change `DEFAULT_PRICING` and raise `PRICING_VERSION` in
  `lib/billing/pricing.ts`, with a migration step in the same file. Stored pricing is upgraded on the
  next load, and each restaurant keeps its plan and expiry.
- **Features a restaurant paid for stay on.** Never take a module off a plan someone is on without
  a migration step that keeps it for them.
- **Security:** every new action in `app/api/workspace/route.ts` checks the role (`canDo`) and the
  plan (`need`). Owner-only by default; add it to `ROLE_ACTIONS` only for the roles that need it.

## Before you deploy

```
npx tsc --noEmit -p .
npx eslint app components lib worker
npm run db:migrate:local
```

Then try the change on the dev server with an existing restaurant, not only a new one.

## If something goes wrong

D1 keeps a point-in-time history (Time Travel: 7 days on the free plan, 30 days on paid).

```
npx wrangler d1 time-travel info tabletap
npx wrangler d1 time-travel restore tabletap --timestamp=2027-01-01T10:00:00+05:30
```

Restore to a time just before the bad deploy, then redeploy the previous commit. For a copy to keep,
`npx wrangler d1 export tabletap --remote --output=backup.sql`. It holds customer data, so keep it
private and never commit it.

## A change that must remove data

Only with a reason. Export a backup first, write the migration, and add the line
`-- allow-data-loss: <reason>` to it so the check lets it through.
