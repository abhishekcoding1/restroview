// Moves every restaurant from Cloudflare to Hostinger: npm run export:hostinger
//
// Reads the live Cloudflare D1 database and writes backup-restroview-mysql.sql: the Hostinger
// tables plus all data (accounts with their passwords, restaurants, menus, tables, orders, bills,
// stamps, plans, payments). Import that one file in hPanel → Databases → phpMyAdmin into the
// EMPTY database named in config.php, then open the site.
//
// Not copied: logins (everyone logs in once on the new domain), push alert devices (turn alerts on
// again) and open password-reset links. The file holds customer data: keep it private, delete it after.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..");
const OUT = resolve(repo, "backup-restroview-mysql.sql");
const TABLES = ["users", "shops", "members", "table_links", "orders", "bills", "loyalty", "subscription_payments", "access_events", "platform_settings", "plan_requests", "menu_images", "ratings", "reset_requests", "inventory"];
const PAGE = 200;
const remote = !process.argv.includes("--local");

function d1(sql) {
  const wrangler = resolve(repo, "node_modules/wrangler/bin/wrangler.js");
  const out = execFileSync(process.execPath, [wrangler, "d1", "execute", "DB", remote ? "--remote" : "--local", "--json", "--command", sql], { cwd: repo, maxBuffer: 512 * 1024 * 1024, encoding: "utf8" });
  return JSON.parse(out)[0].results;
}

/** A value as MySQL text (same escaping as mysqli_real_escape_string). */
function literal(v) {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "0";
  if (typeof v === "boolean") return v ? "1" : "0";
  return "'" + String(v).replace(/[\0\n\r\x1a'"\\]/g, (c) => ({ "\0": "\\0", "\n": "\\n", "\r": "\\r", "\x1a": "\\Z", "'": "\\'", '"': '\\"', "\\": "\\\\" })[c]) + "'";
}

const db = resolve(here, "public_html/app/database");
const migrations = readdirSync(db).filter((f) => f.endsWith(".sql")).sort();
const lines = [
  "-- RestroView: Cloudflare → Hostinger. Import into an EMPTY database (phpMyAdmin → Import).",
  "SET NAMES utf8mb4;", "SET FOREIGN_KEY_CHECKS = 0;", "SET time_zone = '+00:00';", "",
];
for (const m of migrations) lines.push(`-- ${m}`, readFileSync(resolve(db, m), "utf8").trim(), "");
lines.push("CREATE TABLE IF NOT EXISTS schema_migrations (name VARCHAR(200) NOT NULL PRIMARY KEY, applied_at BIGINT NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;");
for (const m of migrations) lines.push(`INSERT INTO schema_migrations (name, applied_at) VALUES (${literal(m)}, ${Date.now()});`);
lines.push("");

let total = 0;
for (const table of TABLES) {
  let count = 0;
  for (let offset = 0; ; offset += PAGE) {
    const rows = d1(`SELECT * FROM ${table} ORDER BY rowid LIMIT ${PAGE} OFFSET ${offset}`);
    for (const row of rows) {
      const cols = Object.keys(row);
      lines.push(`INSERT INTO \`${table}\` (${cols.map((c) => "`" + c + "`").join(", ")}) VALUES (${cols.map((c) => literal(row[c])).join(", ")});`);
    }
    count += rows.length;
    if (rows.length < PAGE) break;
  }
  console.log(`  ${table}: ${count}`);
  total += count;
}
lines.push("", "SET FOREIGN_KEY_CHECKS = 1;", "");
writeFileSync(OUT, lines.join("\n"));
console.log(`✓ ${total} rows → ${OUT}\n  Import it in phpMyAdmin, then delete the file (it holds customer data).`);
