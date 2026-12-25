import {
  clean, db, destroyAllSessions, getUser, hashPassword, json, normalizeEmail, sameOrigin, temporaryPassword, validEmail, validPassword, type User,
} from "@/lib/auth";
import {
  canOpen, canSetUp, ensureActive, featuresOf, getShop, isActive, isValidAccent, loadSales, loadWorkspace, logoUrl, myShops, parseSettings, payQrUrl,
  stateOf, toBill, toOrder, type ShopRow,
} from "@/lib/business-access";
import { isValidImage } from "@/lib/images";
import { BILL_ALERT_ROLES, canDo, DEFAULT_ACCENT, GUEST_ALERTS, READY_ALERT_ROLES, itemsTotal, MAX_TABLES, ORDER_STATUSES, SALES_RANGES, type SalesRange, STAFF_ROLES, uid, type Features, type MenuItem, type Order, type Settings, type Table } from "@/lib/model";
import { computeBill, sanitizeTaxes, taxConfigOf } from "@/lib/billing";
import { pushGuests, pushStaff } from "@/lib/push";

export const dynamic = "force-dynamic";

class UserError extends Error {}
const fail = (message: string): never => { throw new UserError(message); };
const FRESH_AFTER = 3 * 60 * 60 * 1000; // a phone that paid this long ago starts a new visit
const ABANDONED_AFTER = 12 * 60 * 60 * 1000; // an unpaid visit this old is left for staff; the phone starts over
const UNAVAILABLE = "This restaurant is currently unavailable. Please contact RestroView.";

/** Rejects actions for features the Super Admin has turned off for this restaurant. */
const need = (on: boolean, feature: string) => { if (!on) fail(`${feature} is not enabled for this restaurant.`); };
const rupees = (n: number) => "₹" + Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const guestUrl = (token: string) => "/?t=" + encodeURIComponent(token);
const short = (id: string) => id.slice(0, 5).toUpperCase(); // same order number the dashboard shows

/* ---------- customer (public, via table QR token) ---------- */

/**
 * Resolves a table QR token. Customers can only use approved restaurants; the owner of a
 * pending restaurant may open its menu as a preview while setting it up.
 */
async function lookup(token: string) {
  const link = await db().prepare("SELECT shop FROM table_links WHERE token = ?").bind(token.slice(0, 40)).first<{ shop: string }>();
  if (!link) fail("This table link is invalid.");
  const row = (await getShop(link!.shop)) ?? fail("Restaurant not found.");
  let preview = false;
  if (!isActive(row)) {
    const user = stateOf(row) === "Pending" ? await getUser() : null;
    if (!user || user.id !== row.owner_id) ensureActive(row);
    preview = true;
  }
  const settings = parseSettings(row.settings);
  const table = settings.tables.find((t) => t.token === token) ?? fail("This table is no longer available.");
  return { row, settings, table, preview };
}

/**
 * Each phone has its own visit (and bill), so a new guest never sees someone else's order.
 * A visit is shown only while it is going on: once it is paid and rated, the next scan
 * (`fresh`) starts a clean visit, so nobody sees an old bill, not even the same guest.
 */
async function resolveSession(shop: string, table: Table, session: string, fresh = false) {
  const v = await db().prepare(
    `SELECT b.status, b.paid_at, r.stars, (SELECT MAX(created_at) FROM orders WHERE shop = ?1 AND table_id = ?2 AND session = ?3) AS last_order
     FROM (SELECT 1) LEFT JOIN bills b ON b.shop = ?1 AND b.table_id = ?2 AND b.session = ?3 LEFT JOIN ratings r ON r.bill = b.id`,
  ).bind(shop, table.id, session).first<{ status: string | null; paid_at: number | null; stars: number | null; last_order: number | null }>();
  const now = Date.now();
  const done = v?.status === "Paid" && ((fresh && !!v.stars) || (v.paid_at ?? 0) < now - FRESH_AFTER);
  const abandoned = v?.status !== "Paid" && !!v?.last_order && v.last_order < now - ABANDONED_AFTER;
  return done || abandoned ? uid() + uid().slice(0, 12) : session;
}

async function visit(shop: string, table: Table, session: string) {
  const [orders, bills] = await db().batch([
    db().prepare("SELECT * FROM orders WHERE shop = ? AND table_id = ? AND session = ? ORDER BY created_at").bind(shop, table.id, session),
    db().prepare("SELECT b.*, r.stars AS rating FROM bills b LEFT JOIN ratings r ON r.bill = b.id WHERE b.shop = ? AND b.table_id = ? AND b.session = ?").bind(shop, table.id, session),
  ]);
  return { orders: (orders.results as Parameters<typeof toOrder>[0][]).map(toOrder), bills: (bills.results as Parameters<typeof toBill>[0][]).map(toBill) };
}

/** Issues the visit's bill (once). Invoice numbers run 1, 2, 3… per restaurant; MAX()+1 in one statement keeps them unique. */
async function createBill(row: ShopRow, settings: Settings, table: Table, session: string, orders: Order[], now: number) {
  const taxes = taxConfigOf(settings);
  const breakdown = computeBill(taxes, itemsTotal(orders));
  const id = uid();
  const made = await db().prepare(
    `INSERT INTO bills (id, shop, table_id, session, amount, breakdown, invoice_no, invoice, created_at)
     SELECT ?1, ?2, ?3, ?4, ?5, ?6, COALESCE(MAX(invoice_no), 0) + 1, ?7 || printf('%04d', COALESCE(MAX(invoice_no), 0) + 1), ?8
     FROM bills WHERE shop = ?2
     ON CONFLICT DO NOTHING`,
  ).bind(id, row.id, table.id, session, breakdown.total, JSON.stringify(breakdown), taxes.invoicePrefix || "INV-", now).run();
  return { id, total: breakdown.total, made: made.meta.changes > 0 };
}

async function publicView(row: ShopRow, s: Settings, table: Table, session: string, preview: boolean) {
  const f = featuresOf(row);
  return {
    session, id: row.id, name: s.name, logo: f.branding ? logoUrl(row) : "", accent: f.branding ? s.accent : DEFAULT_ACCENT,
    address: s.address, phone: s.phone, taxes: taxConfigOf(s),
    // Guests pay at the counter. With the UPI & QR payments add-on they may also pay the restaurant's UPI directly.
    upi: f.upi ? s.upi : "", payQr: f.upi ? payQrUrl(row) : "",
    rewardVisits: s.rewardVisits, rewardDiscount: s.rewardDiscount, menu: s.menu.filter((m) => m.available),
    features: { ordering: f.ordering, billing: f.billing, loyalty: f.loyalty, upi: f.upi && !!(s.upi || row.has_pay_qr) }, preview,
    table: { id: table.id, name: table.name, seats: table.seats, token: table.token }, ...(await visit(row.id, table, session)),
  };
}

const mobile = (v: unknown) => {
  const digits = String(v ?? "").replace(/\D/g, "").slice(-10);
  return /^[6-9]\d{9}$/.test(digits) ? digits : fail("Enter a valid 10-digit mobile number.");
};

async function customerAction(p: Record<string, unknown>) {
  const { row, settings, table, preview } = await lookup(clean(p.token, 40));
  const session = await resolveSession(row.id, table, clean(p.session, 80));
  if (session.length < 16) fail("Invalid session. Please rescan the QR code.");
  const { orders, bills } = await visit(row.id, table, session);
  const bill = bills[0];
  const now = Date.now();
  const f = featuresOf(row);
  if (p.action === "order") need(f.ordering, "Ordering");
  else if (p.action === "bill" || p.action === "rate") need(f.billing, "Billing");
  else if (p.action === "payment") need(f.upi, "UPI & QR payments");
  else if (p.action === "stamp" || p.action === "loyalty") need(f.loyalty, "Visit rewards");

  switch (p.action) {
    case "order": {
      if (bill) fail("The bill for this visit has already been requested.");
      const items = Array.isArray(p.items) ? p.items : [];
      if (!items.length || items.length > 50) fail("Please choose items from the menu.");
      const lines = items.map((i: { id?: unknown; qty?: unknown }) => {
        const m = settings.menu.find((x) => x.id === i.id && x.available);
        const qty = Number(i.qty);
        if (!m || !Number.isInteger(qty) || qty < 1 || qty > 30) fail("One of the items is no longer available.");
        return { id: m!.id, name: m!.name, qty, price: m!.price };
      });
      const orderId = uid();
      await db().prepare("INSERT INTO orders (id, shop, table_id, session, items, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .bind(orderId, row.id, table.id, session, JSON.stringify(lines), clean(p.note, 300), now).run();
      if (!preview) pushStaff(row.id, ["Owner", ...STAFF_ROLES], { title: "New order · " + table.name, body: lines.map((l) => `${l.qty}× ${l.name}`).join(", "), tag: "order-" + orderId, url: "/dashboard" });
      break;
    }
    case "bill":
      if (!bill) {
        if (!orders.length) fail("Place an order before requesting the bill.");
        const made = await createBill(row, settings, table, session, orders, now);
        if (made.made && !preview) pushStaff(row.id, BILL_ALERT_ROLES, { title: "Bill generated · " + table.name, body: rupees(made.total) + " · collect at the counter", tag: "bill-" + made.id, url: "/dashboard" });
      }
      break;
    case "payment": {
      // UPI & QR payments add-on: the guest paid the restaurant's UPI and says so. The owner or a
      // manager checks their UPI app and confirms; until then the bill waits in Verification.
      if (bill?.status === "Paid") fail("This bill is already paid.");
      if (!orders.length) fail("Place an order first.");
      if (orders.some((o) => o.status !== "Served")) fail("Please pay once all your food is served.");
      let id = bill?.id ?? "", amount = bill?.amount ?? 0;
      if (!bill) { const made = await createBill(row, settings, table, session, orders, now); id = made.id; amount = made.total; }
      const claimed = await db().prepare("UPDATE bills SET status = 'Verification', method = 'UPI' WHERE shop = ? AND table_id = ? AND session = ? AND status = 'Requested' RETURNING id, amount")
        .bind(row.id, table.id, session).first<{ id: string; amount: number }>();
      if (claimed) { id = claimed.id; amount = claimed.amount; }
      if (claimed && !preview) pushStaff(row.id, BILL_ALERT_ROLES, { title: "UPI payment to check · " + table.name, body: `${rupees(amount)} · confirm it in your UPI app, then mark paid.`, tag: "bill-" + id, url: "/dashboard" });
      break;
    }
    case "rate": {
      // Every paid bill gets one rating; the guest must give it before collecting a stamp.
      if (!bill || bill.status !== "Paid") fail("You can rate your visit once the bill is paid.");
      const stars = Number(p.stars);
      if (!Number.isInteger(stars) || stars < 1 || stars > 5) fail("Choose 1 to 5 stars.");
      await db().prepare("INSERT INTO ratings (bill, shop, table_id, stars, comment, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (bill) DO NOTHING")
        .bind(bill!.id, row.id, table.id, stars, clean(p.comment, 300), now).run();
      break;
    }
    case "stamp": {
      const customer = mobile(p.customer);
      if (!bill?.rating) fail("Please rate your visit first.");
      const claim = await db().prepare("UPDATE bills SET claimed = 1 WHERE id = ? AND status = 'Paid' AND claimed = 0").bind(bill?.id ?? "").run();
      if (!claim.meta.changes) fail("A visit stamp can be claimed once, after payment is confirmed.");
      const res = await db()
        .prepare("INSERT INTO loyalty (shop, customer, stamps) VALUES (?, ?, 1) ON CONFLICT (shop, customer) DO UPDATE SET stamps = stamps + 1 RETURNING stamps")
        .bind(row.id, customer).first<{ stamps: number }>();
      return { shop: await publicView(row, settings, table, session, preview), stamps: res?.stamps ?? 1 };
    }
    case "loyalty": {
      const res = await db().prepare("SELECT stamps FROM loyalty WHERE shop = ? AND customer = ?").bind(row.id, mobile(p.customer)).first<{ stamps: number }>();
      return { stamps: res?.stamps ?? 0 };
    }
    default:
      fail("Unknown action.");
  }
  return publicView(row, settings, table, session, preview);
}

/* ---------- staff and owner ---------- */

async function roleIn(row: ShopRow, user: User) {
  if (row.owner_id === user.id) return "Owner";
  const m = await db().prepare("SELECT role FROM members WHERE shop = ? AND user_id = ?").bind(row.id, user.id).first<{ role: string }>();
  return m?.role ?? fail("You do not have access to this restaurant.");
}

type Change = { logo?: string; after?: D1PreparedStatement[]; result?: Record<string, unknown> };

/** Applies an edit to the shop settings with optimistic locking, retrying on concurrent edits. */
async function editSettings(id: string, edit: (s: Settings) => Change | Promise<Change>) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const row = (await getShop(id)) ?? fail("Restaurant not found.");
    if (!canSetUp(row)) fail(UNAVAILABLE);
    const settings = parseSettings(row.settings);
    const change = await edit(settings);
    const update = change.logo === undefined
      ? db().prepare("UPDATE shops SET settings = ?, version = version + 1 WHERE id = ? AND version = ?").bind(JSON.stringify(settings), id, row.version)
      : db().prepare("UPDATE shops SET settings = ?, logo = ?, version = version + 1 WHERE id = ? AND version = ?").bind(JSON.stringify(settings), change.logo, id, row.version);
    const res = await update.run();
    if (res.meta.changes) {
      if (change.after?.length) await db().batch(change.after);
      return change.result;
    }
  }
  fail("Someone else is editing this restaurant. Please try again.");
}

const num = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
};

async function staffAction(p: Record<string, unknown>, user: User) {
  const row = (await getShop(clean(p.shop, 40))) ?? fail("Restaurant not found.");
  const role = await roleIn(row, user);
  if (!canOpen(row, role)) fail(role !== "Owner" && isActive(row) ? "Staff access is turned off for this restaurant." : UNAVAILABLE);
  const features = featuresOf(row);
  const id = clean(p.id, 40);
  let extra: Record<string, unknown> | undefined;

  if (p.action === "status") {
    need(features.ordering, "Ordering");
    if (!ORDER_STATUSES.includes(p.status as never)) fail("Invalid order status.");
    const changed = await db().prepare("UPDATE orders SET status = ? WHERE id = ? AND shop = ? AND status <> ? RETURNING table_id, session")
      .bind(p.status, id, row.id, p.status).first<{ table_id: string; session: string }>();
    if (changed) {
      const s = parseSettings(row.settings), t = s.tables.find((x) => x.id === changed.table_id), msg = GUEST_ALERTS[String(p.status)];
      if (msg && t) pushGuests(row.id, changed.session, { title: msg[0] + " · " + s.name, body: msg[1].replace("#", "#" + short(id)), tag: "order-" + id, url: guestUrl(t.token) });
      if (p.status === "Ready") pushStaff(row.id, READY_ALERT_ROLES, { title: "Ready to serve · " + (t?.name ?? "Table"), body: `Order #${short(id)} is ready.`, tag: "order-" + id, url: "/dashboard" }, user.id);
    }
  } else if (p.action === "collect") {
    // Payment taken at the counter for a visit: issues its bill if the guest has not, then marks it paid.
    need(features.billing, "Billing");
    if (!canDo(role, "confirm")) fail("Only the owner or a manager can mark a bill paid.");
    const settings = parseSettings(row.settings);
    const table = settings.tables.find((t) => t.id === clean(p.table, 40)) ?? fail("This table no longer exists.");
    const session = clean(p.session, 80);
    const { orders, bills } = await visit(row.id, table, session);
    if (!orders.length) fail("Nothing to collect for this visit.");
    if (bills[0]?.status === "Paid") fail("This bill is already paid.");
    if (!bills[0]) await createBill(row, settings, table, session, orders, Date.now());
    const paid = await db().prepare("UPDATE bills SET status = 'Paid', method = CASE WHEN status = 'Verification' AND method <> '' THEN method ELSE 'Counter' END, paid_at = ? WHERE shop = ? AND table_id = ? AND session = ? AND status <> 'Paid' RETURNING id, amount, method")
      .bind(Date.now(), row.id, table.id, session).first<{ id: string; amount: number; method: string }>();
    if (paid) {
      pushGuests(row.id, session, { title: "Payment received · " + settings.name, body: "Thank you for dining with us.", tag: "bill-" + paid.id, url: guestUrl(table.token) });
      pushStaff(row.id, BILL_ALERT_ROLES, { title: "Bill paid · " + table.name, body: `${rupees(paid.amount)} ${paid.method === "UPI" ? "by UPI" : "at the counter"}.`, tag: "bill-" + paid.id, url: "/dashboard" }, user.id);
    }
    extra = { notice: paid ? `${table.name} · ${rupees(paid.amount)} received` : "Already paid" };
  } else if (p.action === "confirm") {
    need(features.billing, "Billing");
    // Guests pay at the counter; the owner or a manager marks the bill paid here.
    if (!canDo(role, "confirm")) fail("Only the owner or a manager can mark a bill paid.");
    const paid = await db().prepare("UPDATE bills SET status = 'Paid', paid_at = ?, method = CASE WHEN method = '' THEN 'Counter' ELSE method END WHERE id = ? AND shop = ? AND status <> 'Paid' RETURNING table_id, session, amount, method")
      .bind(Date.now(), id, row.id).first<{ table_id: string; session: string; amount: number; method: string }>();
    if (paid) {
      const s = parseSettings(row.settings), t = s.tables.find((x) => x.id === paid.table_id);
      if (t) pushGuests(row.id, paid.session, { title: "Payment confirmed · " + s.name, body: "Thank you for dining with us.", tag: "bill-" + id, url: guestUrl(t.token) });
      pushStaff(row.id, BILL_ALERT_ROLES, { title: "Bill paid · " + (t?.name ?? "Table"), body: `${rupees(paid.amount)} via ${paid.method || "Cash"}.`, tag: "bill-" + id, url: "/dashboard" }, user.id);
    }
  } else {
    // Owners can do everything; staff only what their role allows (see ROLE_ACTIONS).
    if (!canDo(role, String(p.action))) fail("Only the restaurant owner can change this.");
    extra = await ownerAction(p, row, user, id, features);
  }
  const fresh = (await getShop(row.id))!;
  return { ...(await loadWorkspace(fresh, role)), ...extra };
}

/** Restaurant management actions. Staff reach only the ones their role allows. */
async function ownerAction(p: Record<string, unknown>, row: ShopRow, owner: User, id: string, features: Features) {
  if (["addStaff", "editStaff", "removeStaff", "resetStaffPassword"].includes(String(p.action))) need(features.staff, "Staff accounts");
  if (p.action === "redeem") need(features.loyalty, "Visit rewards");
  switch (p.action) {
    case "branding":
      return editSettings(row.id, (s) => {
        s.name = clean(p.name) || s.name;
        s.ownerName = clean(p.ownerName);
        s.address = clean(p.address, 200);
        s.phone = clean(p.phone, 20);
        if (features.upi) {
          const upi = clean(p.upi, 100);
          if (upi && !/^[\w.\-]{2,}@[a-z][\w.\-]*$/i.test(upi)) fail("Enter a valid UPI ID, like yourshop@okaxis.");
          s.upi = upi;
        }
        if (features.loyalty) {
          s.rewardVisits = Math.floor(num(p.rewardVisits, 1, 50, 10));
          s.rewardDiscount = num(p.rewardDiscount, 0, 100, 20);
        }
        if (!features.branding) return {};
        if (isValidAccent(p.accent)) s.accent = String(p.accent);
        const logo = typeof p.logo === "string" ? p.logo : undefined;
        if (logo === "") return { logo: "" };
        if (logo?.startsWith("data:")) {
          if (!isValidImage(logo)) fail("Logo must be a PNG, JPG or WebP under 180 KB.");
          return { logo };
        }
        return {};
      });

    case "paymentQr": {
      // The restaurant's own UPI scanner (UPI & QR payments add-on). Guests pay the restaurant directly; RestroView never handles it.
      need(features.upi, "UPI & QR payments");
      if (!canSetUp(row)) fail(UNAVAILABLE);
      const qr = typeof p.qr === "string" ? p.qr : "";
      if (qr && !isValidImage(qr)) fail("Scanner must be a PNG, JPG or WebP under 180 KB.");
      await db().prepare("UPDATE shops SET pay_qr = ?, version = version + 1 WHERE id = ?").bind(qr, row.id).run();
      return {};
    }

    case "taxes":
      need(features.billing, "Billing");
      return editSettings(row.id, (s) => {
        const cfg = sanitizeTaxes(p.taxes);
        if (typeof cfg === "string") fail(cfg);
        s.taxes = cfg as Exclude<typeof cfg, string>;
        return {};
      });

    case "addTable":
      // One named table, or many at once ("Table 03" … "Table 102"), each with its own QR code.
      return editSettings(row.id, (s) => {
        const count = Math.floor(num(p.count, 1, MAX_TABLES, 1));
        const room = MAX_TABLES - s.tables.length;
        if (room <= 0) fail(`You can have up to ${MAX_TABLES} tables.`);
        if (count > room) fail(`You can add ${room} more table${room === 1 ? "" : "s"} (limit ${MAX_TABLES}).`);
        const taken = new Set(s.tables.map((t) => t.name.toLowerCase()));
        const names: string[] = [];
        const named = count === 1 ? clean(p.name, 40) : "";
        if (named) {
          if (taken.has(named.toLowerCase())) fail("A table with this name already exists.");
          names.push(named);
        } else {
          for (let n = 1; names.length < count; n++) {
            const name = "Table " + String(n).padStart(2, "0");
            if (!taken.has(name.toLowerCase())) names.push(name);
          }
        }
        const tables = names.map((name) => ({ id: uid(), name, seats: 0, token: uid() }));
        s.tables.push(...tables);
        return {
          // One statement for any number of tables (D1 limits queries per request).
          after: [db().prepare("INSERT INTO table_links (token, shop) SELECT value, ? FROM json_each(?)").bind(row.id, JSON.stringify(tables.map((t) => t.token)))],
          result: { notice: tables.length === 1 ? `${tables[0].name} and its QR code are ready` : `${tables.length} tables and QR codes created` },
        };
      });

    case "removeTable":
      return editSettings(row.id, (s) => {
        const table = s.tables.find((t) => t.id === id) ?? fail("Table not found.");
        s.tables = s.tables.filter((t) => t.id !== id);
        return { after: [db().prepare("DELETE FROM table_links WHERE token = ? AND shop = ?").bind(table.token, row.id)] };
      });

    case "menu": {
      const price = Number(p.price), name = clean(p.name);
      if (!name || !Number.isFinite(price) || price < 0 || price > 100000) fail("Enter a valid item name and price.");
      // photo: undefined keeps the current one, "" removes it, a data URL replaces it.
      const photo = typeof p.photo === "string" ? p.photo : undefined;
      if (photo && !isValidImage(photo)) fail("Food photo must be a PNG, JPG or WebP under 180 KB.");
      return editSettings(row.id, (s) => {
        const i = s.menu.findIndex((x) => x.id === id);
        const before = i >= 0 ? s.menu[i] : undefined;
        const item: MenuItem = {
          id: before?.id ?? uid(), name, category: clean(p.category, 40) || "Other", price: Math.round(price * 100) / 100,
          description: clean(p.description, 200), available: before ? before.available : p.available !== false,
          photo: photo === undefined ? before?.photo ?? "" : photo ? uid().slice(0, 10) : "",
        };
        if (before) s.menu[i] = item;
        else if (s.menu.length >= 500) fail("You can add up to 500 menu items.");
        else s.menu.push(item);
        if (photo === undefined) return {};
        return {
          after: [photo
            ? db().prepare("INSERT INTO menu_images (shop, item, image) VALUES (?, ?, ?) ON CONFLICT (shop, item) DO UPDATE SET image = excluded.image").bind(row.id, item.id, photo)
            : db().prepare("DELETE FROM menu_images WHERE shop = ? AND item = ?").bind(row.id, item.id)],
        };
      });
    }

    case "toggleMenu":
      return editSettings(row.id, (s) => {
        const m = s.menu.find((x) => x.id === id);
        if (m) m.available = !m.available;
        return {};
      });

    case "deleteMenu":
      return editSettings(row.id, (s) => {
        s.menu = s.menu.filter((x) => x.id !== id);
        return { after: [db().prepare("DELETE FROM menu_images WHERE shop = ? AND item = ?").bind(row.id, id)] };
      });

    case "addStaff": {
      const email = normalizeEmail(p.email), name = clean(p.name), role = String(p.role);
      if (!name || !validEmail(email) || !STAFF_ROLES.includes(role as never)) fail("Enter the staff member's name, a valid email and a role.");
      if (email === owner.email) fail("You are already the owner of this restaurant.");
      const existing = await db().prepare("SELECT id FROM users WHERE email = ?").bind(email).first<{ id: string }>();
      let userId = existing?.id, password: string | undefined;
      const statements: D1PreparedStatement[] = [];
      if (!userId) {
        password = String(p.password ?? "") || temporaryPassword();
        if (!validPassword(password)) fail("Staff password must be at least 8 characters.");
        userId = uid();
        statements.push(
          db().prepare("INSERT INTO users (id, email, name, password_hash, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)")
            .bind(userId, email, name, await hashPassword(password), owner.id, Date.now()),
        );
      }
      statements.push(db().prepare("INSERT INTO members (id, shop, user_id, role) VALUES (?, ?, ?, ?) ON CONFLICT (shop, user_id) DO UPDATE SET role = excluded.role").bind(uid(), row.id, userId, role));
      await db().batch(statements);
      return password ? { credentials: { email, password } } : { notice: "Existing account added. They can sign in with their own password." };
    }

    case "editStaff": {
      // Role can always change. Name and email only for logins the owner created; people with
      // their own RestroView account manage those themselves.
      const role = String(p.role);
      if (!STAFF_ROLES.includes(role as never)) fail("Choose a role.");
      const member = await db()
        .prepare("SELECT u.id AS user_id, u.email, u.created_by, u.is_admin FROM members m JOIN users u ON u.id = m.user_id WHERE m.id = ? AND m.shop = ?")
        .bind(id, row.id).first<{ user_id: string; email: string; created_by: string; is_admin: number }>();
      if (!member) fail("Staff member not found.");
      const statements = [db().prepare("UPDATE members SET role = ? WHERE id = ? AND shop = ?").bind(role, id, row.id)];
      const own = member!.created_by === owner.id && !member!.is_admin;
      if (own) {
        const name = clean(p.name), email = normalizeEmail(p.email);
        if (!name || !validEmail(email)) fail("Enter the staff member's name and a valid email.");
        if (email === owner.email) fail("This is your own email. Use a different one for staff.");
        if (email !== member!.email && (await db().prepare("SELECT id FROM users WHERE email = ? AND id <> ?").bind(email, member!.user_id).first())) {
          fail("This email is already used by another RestroView account.");
        }
        statements.push(db().prepare("UPDATE users SET name = ?, email = ? WHERE id = ?").bind(name, email, member!.user_id));
      }
      await db().batch(statements);
      return { notice: own ? "Staff details saved" : "Role updated. This person manages their own name and email." };
    }

    case "clearOrder":
    case "clearServed": {
      // Takes served orders off the live board. They stay in the sales history.
      need(features.ordering, "Ordering");
      const res = p.action === "clearOrder"
        ? await db().prepare("UPDATE orders SET cleared = 1 WHERE id = ? AND shop = ? AND status = 'Served'").bind(id, row.id).run()
        : await db().prepare("UPDATE orders SET cleared = 1 WHERE shop = ? AND status = 'Served' AND cleared = 0").bind(row.id).run();
      if (p.action === "clearOrder" && !res.meta.changes) fail("Only served orders can be removed.");
      return { notice: p.action === "clearOrder" ? "Order removed from the board" : `${res.meta.changes} served order${res.meta.changes === 1 ? "" : "s"} cleared` };
    }

    case "removeStaff":
      await db().prepare("DELETE FROM members WHERE id = ? AND shop = ?").bind(id, row.id).run();
      return;

    case "resetStaffPassword": {
      // Owners may only reset accounts they created themselves, never independent accounts.
      const member = await db()
        .prepare("SELECT u.id, u.email FROM members m JOIN users u ON u.id = m.user_id WHERE m.id = ? AND m.shop = ? AND u.created_by = ? AND u.is_admin = 0")
        .bind(id, row.id, owner.id).first<{ id: string; email: string }>();
      if (!member) fail("This staff member manages their own account and must change the password themselves.");
      const password = temporaryPassword();
      await db().batch([
        db().prepare("UPDATE users SET password_hash = ? WHERE id = ?").bind(await hashPassword(password), member!.id),
        db().prepare("DELETE FROM reset_requests WHERE user_id = ?").bind(member!.id),
      ]);
      await destroyAllSessions(member!.id);
      return { credentials: { email: member!.email, password } };
    }

    case "dismissReset": {
      await db().prepare("DELETE FROM reset_requests WHERE user_id IN (SELECT user_id FROM members WHERE id = ? AND shop = ?)").bind(id, row.id).run();
      return { notice: "Request dismissed" };
    }

    case "redeem": {
      const s = parseSettings(row.settings);
      const res = await db().prepare("UPDATE loyalty SET stamps = stamps - ? WHERE shop = ? AND customer = ? AND stamps >= ?")
        .bind(s.rewardVisits, row.id, clean(p.customer, 20), s.rewardVisits).run();
      if (!res.meta.changes) fail("This customer does not have enough stamps yet.");
      return;
    }

    default:
      fail("Unknown action.");
  }
}

/* ---------- handlers ---------- */

const errorResponse = (e: unknown) =>
  e instanceof UserError || (e instanceof Error && e.message.includes("currently unavailable"))
    ? json({ error: (e as Error).message }, 400)
    : (console.error(e), json({ error: "Something went wrong. Please try again." }, 500));

export async function GET(req: Request) {
  try {
    const url = new URL(req.url), token = url.searchParams.get("table");
    if (token) {
      const { row, settings, table, preview } = await lookup(token);
      const fresh = url.searchParams.get("fresh") === "1"; // the first load after a scan
      return json(await publicView(row, settings, table, await resolveSession(row.id, table, clean(url.searchParams.get("session"), 80), fresh), preview));
    }
    const user = await getUser();
    if (!user) return json({ error: "Please sign in to open your workspace." }, 401);
    const salesShop = url.searchParams.get("sales");
    if (salesShop) {
      const row = (await getShop(salesShop.slice(0, 40))) ?? fail("Restaurant not found.");
      const role = await roleIn(row, user);
      if (!canOpen(row, role) || !canDo(role, "sales")) fail("Only the owner or a manager can see sales.");
      const range = String(url.searchParams.get("range")) as SalesRange;
      return json(await loadSales(row, range in SALES_RANGES ? range : "today"));
    }
    const shops = (await myShops(user)).filter((r) => canOpen(r, r.role));
    return json({ user: { name: user.name, email: user.email }, shops: await Promise.all(shops.map((r) => loadWorkspace(r, r.role))) });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "Invalid request origin." }, 403);
  try {
    const p = (await req.json()) as Record<string, unknown>;
    if (p.token) return json(await customerAction(p));
    const user = await getUser();
    if (!user) return json({ error: "Please sign in again." }, 401);
    return json(await staffAction(p, user));
  } catch (e) {
    return errorResponse(e);
  }
}
