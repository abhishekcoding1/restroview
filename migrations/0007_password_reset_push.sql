-- Forgotten passwords: a request goes to whoever manages the account (the restaurant owner for
-- staff, the Super Admin for owners), who answers with a one-time reset link.
CREATE TABLE reset_requests (
  user_id      TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  requested_at INTEGER NOT NULL
);

CREATE TABLE reset_tokens (
  id         TEXT PRIMARY KEY,           -- SHA-256 of the token in the link
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX reset_tokens_user ON reset_tokens(user_id);

-- Web Push subscriptions. Staff devices belong to a login and go away when it signs out;
-- guest devices belong to one table visit.
CREATE TABLE push_subs (
  endpoint   TEXT PRIMARY KEY,
  p256dh     TEXT NOT NULL,
  auth       TEXT NOT NULL,
  user_id    TEXT NOT NULL DEFAULT '',
  login      TEXT REFERENCES sessions(id) ON DELETE CASCADE,
  shop       TEXT NOT NULL DEFAULT '',
  session    TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX push_subs_user ON push_subs(user_id);
CREATE INDEX push_subs_guest ON push_subs(shop, session);
