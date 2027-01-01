// Runs before every deploy (npm run deploy). Restaurants' data lives in D1, and a migration that
// drops or empties a table or column would wipe it for every restaurant at once. This stops the
// deploy if a migration contains one of those statements. If one is truly needed, back up first
// (see docs/UPDATES.md) and put the line "-- allow-data-loss: <reason>" in that migration.
import { readdirSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const DANGER = [/\bDROP\s+TABLE\b/i, /\bDROP\s+COLUMN\b/i, /\bDELETE\s+FROM\b/i, /\bTRUNCATE\b/i, /\bALTER\s+TABLE\s+\S+\s+RENAME\b/i];
// Another folder can be checked too: node scripts/check-migrations.mjs hostinger/public_html/app/database
const dir = process.argv[2] ? pathToFileURL(process.argv[2].replace(/[\\/]?$/, "/")) : new URL("../migrations/", import.meta.url);
let bad = 0;
for (const name of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
  const sql = readFileSync(new URL(name, dir), "utf8");
  if (/--\s*allow-data-loss:/i.test(sql)) continue;
  const code = sql.replace(/--.*$/gm, "");
  for (const rule of DANGER) if (rule.test(code)) { console.error(`✘ ${name}: ${rule.source.replace(/\\[bs]\+?/g, " ").trim()} could delete restaurant data.`); bad++; }
}
if (bad) { console.error("Deploy stopped. Read docs/UPDATES.md before changing or removing stored data."); process.exit(1); }
console.log("✓ Migrations only add to the database. Restaurant data is safe.");
