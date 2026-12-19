-- TableTap initial schema (Cloudflare D1 / SQLite)

CREATE TABLE users (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  phone         TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  is_admin      INTEGER NOT NULL DEFAULT 0,
  created_by    TEXT NOT NULL DEFAULT '',    -- owner who created this (staff) account
  created_at    INTEGER NOT NULL
);

CREATE TABLE sessions (
  id         TEXT PRIMARY KEY,           -- SHA-256 of the cookie token
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);

CREATE TABLE login_attempts (
  email      TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX login_attempts_email ON login_attempts(email, created_at);

-- A restaurant. Small, rarely edited settings (menu, tables, branding) live in `settings` JSON.
CREATE TABLE shops (
  id            TEXT PRIMARY KEY,
  owner_id      TEXT NOT NULL REFERENCES users(id),
  settings      TEXT NOT NULL,
  logo          TEXT NOT NULL DEFAULT '',
  version       INTEGER NOT NULL DEFAULT 0,
  access_status TEXT NOT NULL DEFAULT 'pending', -- pending | active | suspended | rejected | removed
  expiry_at     INTEGER NOT NULL DEFAULT 0,
  monthly_fee   INTEGER NOT NULL DEFAULT 0,      -- paise
  review_note   TEXT NOT NULL DEFAULT '',
  created_at    INTEGER NOT NULL
);
CREATE INDEX shops_owner ON shops(owner_id);

CREATE TABLE members (
  id      TEXT PRIMARY KEY,
  shop    TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role    TEXT NOT NULL,                  -- Manager | Kitchen | Waiter | Cashier
  UNIQUE (shop, user_id)
);
CREATE INDEX members_user ON members(user_id);

CREATE TABLE table_links (
  token TEXT PRIMARY KEY,
  shop  TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE
);

CREATE TABLE orders (
  id         TEXT PRIMARY KEY,
  shop       TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  table_id   TEXT NOT NULL,
  session    TEXT NOT NULL,
  items      TEXT NOT NULL,               -- JSON: [{id,name,qty,price}]
  status     TEXT NOT NULL DEFAULT 'New', -- New | Preparing | Ready | Served
  note       TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX orders_shop_created ON orders(shop, created_at);
CREATE INDEX orders_visit ON orders(shop, table_id, session);

CREATE TABLE bills (
  id         TEXT PRIMARY KEY,
  shop       TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  table_id   TEXT NOT NULL,
  session    TEXT NOT NULL,
  amount     REAL NOT NULL,
  status     TEXT NOT NULL DEFAULT 'Requested', -- Requested | Verification | Paid
  method     TEXT NOT NULL DEFAULT '',
  claimed    INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  paid_at    INTEGER NOT NULL DEFAULT 0,
  UNIQUE (shop, table_id, session)
);
CREATE INDEX bills_shop_created ON bills(shop, created_at);

CREATE TABLE loyalty (
  shop     TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  customer TEXT NOT NULL,                 -- customer mobile number
  stamps   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (shop, customer)
);

CREATE TABLE subscription_payments (
  id          TEXT PRIMARY KEY,
  shop        TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  amount      INTEGER NOT NULL,           -- paise
  recorded_at INTEGER NOT NULL,
  expires_at  INTEGER NOT NULL,
  reference   TEXT NOT NULL DEFAULT '',
  recorded_by TEXT NOT NULL
);

CREATE TABLE access_events (
  id          TEXT PRIMARY KEY,
  shop        TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  action      TEXT NOT NULL,
  recorded_at INTEGER NOT NULL,
  note        TEXT NOT NULL DEFAULT '',
  actor       TEXT NOT NULL
);
