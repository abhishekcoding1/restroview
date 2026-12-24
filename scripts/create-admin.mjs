#!/usr/bin/env node
// Creates (or promotes) the Super Admin account.
//
//   npm run admin:create              -> local development database
//   npm run admin:create -- --remote  -> live Cloudflare D1 database
//
// The password is hashed on your computer; only the hash is sent to the database.

import { spawnSync } from "node:child_process";
import { randomUUID, webcrypto } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";

const remote = process.argv.includes("--remote");

const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
const lines = rl[Symbol.asyncIterator]();
let muted = false;
const write = rl._writeToOutput?.bind(rl);
if (write) rl._writeToOutput = (s) => write(muted && !/[\r\n]/.test(s) ? "*".repeat(s.length) : s);

async function ask(question, { hidden = false } = {}) {
  process.stdout.write(question);
  muted = hidden && process.stdin.isTTY;
  const { value = "" } = await lines.next();
  muted = false;
  if (hidden && !process.stdin.isTTY) process.stdout.write("\n");
  return value.trim();
}

async function hashPassword(password) {
  const iterations = 100000;
  const salt = webcrypto.getRandomValues(new Uint8Array(16));
  const key = await webcrypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await webcrypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
  return `pbkdf2-sha256$${iterations}$${Buffer.from(salt).toString("base64")}$${Buffer.from(bits).toString("base64")}`;
}

const sql = (v) => `'${String(v).replace(/'/g, "''")}'`;

console.log(`\nRestroView — create Super Admin (${remote ? "LIVE database" : "local database"})\n`);
const name = await ask("Your name: ");
const email = (await ask("Admin email: ")).toLowerCase();
const password = await ask("Password (min 8 characters): ", { hidden: true });
const confirm = await ask("Confirm password: ", { hidden: true });
rl.close();

if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Please enter a name and a valid email.");
if (password.length < 8) throw new Error("Password must be at least 8 characters.");
if (password !== confirm) throw new Error("Passwords do not match.");

const id = randomUUID().replace(/-/g, "").slice(0, 20);
const statement =
  `INSERT INTO users (id, email, name, password_hash, is_admin, created_at) ` +
  `VALUES (${sql(id)}, ${sql(email)}, ${sql(name)}, ${sql(await hashPassword(password))}, 1, ${Date.now()}) ` +
  `ON CONFLICT (email) DO UPDATE SET is_admin = 1, name = excluded.name, password_hash = excluded.password_hash;\n`;

const dir = mkdtempSync(join(tmpdir(), "restroview-"));
const file = join(dir, "admin.sql");
writeFileSync(file, statement);
try {
  const command = `npx wrangler d1 execute DB ${remote ? "--remote" : "--local"} --file="${file}"`;
  const result = spawnSync(command, { stdio: "inherit", shell: true });
  if (result.status !== 0) process.exit(result.status ?? 1);
  console.log(`\nDone. Log in at /login with ${email} to open the Super Admin panel.\n`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
