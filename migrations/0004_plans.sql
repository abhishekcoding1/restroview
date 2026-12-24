-- Subscription plans: owners request a plan and pay RestroView manually; the Super Admin activates it.
ALTER TABLE shops ADD COLUMN plan TEXT NOT NULL DEFAULT '';
CREATE TABLE plan_requests (
  id          TEXT PRIMARY KEY,
  shop        TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  plan_id     TEXT NOT NULL,
  plan_name   TEXT NOT NULL,
  cycle       TEXT NOT NULL DEFAULT 'monthly',   -- monthly | yearly
  amount      INTEGER NOT NULL,                  -- paise
  features    TEXT NOT NULL,                     -- JSON list of feature keys in the plan
  status      TEXT NOT NULL DEFAULT 'pending',   -- pending | activated | declined | cancelled
  reference   TEXT NOT NULL DEFAULT '',          -- owner's payment reference
  note        TEXT NOT NULL DEFAULT '',          -- admin message
  created_at  INTEGER NOT NULL,
  resolved_at INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX plan_requests_shop ON plan_requests(shop, created_at);
CREATE INDEX plan_requests_status ON plan_requests(status, created_at);
