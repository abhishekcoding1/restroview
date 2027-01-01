-- RestroView on MySQL / MariaDB (Hostinger). The same tables as the Cloudflare D1 migrations
-- 0001 to 0009, in one file. Ids, tokens and hashes compare exactly (utf8mb4_bin); names and
-- text use the normal case-insensitive collation. Times are epoch milliseconds (BIGINT).

CREATE TABLE users (
  id            VARCHAR(64) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,
  email         VARCHAR(254) NOT NULL UNIQUE,
  name          VARCHAR(200) NOT NULL,
  phone         VARCHAR(40) NOT NULL DEFAULT '',
  password_hash VARCHAR(255) COLLATE utf8mb4_bin NOT NULL,
  is_admin      TINYINT NOT NULL DEFAULT 0,
  created_by    VARCHAR(64) COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  created_at    BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE sessions (
  id         VARCHAR(64) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,
  user_id    VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  expires_at BIGINT NOT NULL,
  created_at BIGINT NOT NULL,
  KEY sessions_user (user_id),
  CONSTRAINT sessions_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE login_attempts (
  id         BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  email      VARCHAR(254) NOT NULL,
  created_at BIGINT NOT NULL,
  KEY login_attempts_email (email, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE shops (
  id            VARCHAR(64) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,
  owner_id      VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  settings      MEDIUMTEXT NOT NULL,
  logo          MEDIUMTEXT NOT NULL DEFAULT (''),
  version       INT NOT NULL DEFAULT 0,
  access_status VARCHAR(20) NOT NULL DEFAULT 'pending',
  expiry_at     BIGINT NOT NULL DEFAULT 0,
  monthly_fee   BIGINT NOT NULL DEFAULT 0,
  review_note   TEXT NOT NULL DEFAULT (''),
  created_at    BIGINT NOT NULL,
  features      TEXT NOT NULL DEFAULT ('{}'),
  plan          VARCHAR(64) NOT NULL DEFAULT '',
  pay_qr        MEDIUMTEXT NOT NULL DEFAULT (''),
  addons        TEXT NOT NULL DEFAULT ('[]'),
  KEY shops_owner (owner_id),
  KEY shops_plan (plan),
  CONSTRAINT shops_owner_fk FOREIGN KEY (owner_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE members (
  id      VARCHAR(64) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,
  shop    VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  user_id VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  role    VARCHAR(20) NOT NULL,
  UNIQUE KEY members_shop_user (shop, user_id),
  KEY members_user (user_id),
  CONSTRAINT members_shop_fk FOREIGN KEY (shop) REFERENCES shops(id) ON DELETE CASCADE,
  CONSTRAINT members_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE table_links (
  token VARCHAR(64) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,
  shop  VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  KEY table_links_shop (shop),
  CONSTRAINT table_links_shop_fk FOREIGN KEY (shop) REFERENCES shops(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE orders (
  id         VARCHAR(64) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,
  shop       VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  table_id   VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  session    VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  items      MEDIUMTEXT NOT NULL,
  status     VARCHAR(20) NOT NULL DEFAULT 'New',
  note       TEXT NOT NULL DEFAULT (''),
  created_at BIGINT NOT NULL,
  cleared    TINYINT NOT NULL DEFAULT 0,
  stock_used TINYINT NOT NULL DEFAULT 0,
  KEY orders_shop_created (shop, created_at),
  KEY orders_visit (shop, table_id, session),
  CONSTRAINT orders_shop_fk FOREIGN KEY (shop) REFERENCES shops(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE bills (
  id         VARCHAR(64) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,
  shop       VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  table_id   VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  session    VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  amount     DOUBLE NOT NULL,
  status     VARCHAR(20) NOT NULL DEFAULT 'Requested',
  method     VARCHAR(40) NOT NULL DEFAULT '',
  claimed    TINYINT NOT NULL DEFAULT 0,
  created_at BIGINT NOT NULL,
  paid_at    BIGINT NOT NULL DEFAULT 0,
  breakdown  TEXT NOT NULL DEFAULT (''),
  invoice_no INT NOT NULL DEFAULT 0,
  invoice    VARCHAR(40) NOT NULL DEFAULT '',
  UNIQUE KEY bills_visit (shop, table_id, session),
  KEY bills_shop_created (shop, created_at),
  KEY bills_shop_paid (shop, status, paid_at),
  CONSTRAINT bills_shop_fk FOREIGN KEY (shop) REFERENCES shops(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE loyalty (
  shop     VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  customer VARCHAR(40) COLLATE utf8mb4_bin NOT NULL,
  stamps   INT NOT NULL DEFAULT 0,
  PRIMARY KEY (shop, customer),
  CONSTRAINT loyalty_shop_fk FOREIGN KEY (shop) REFERENCES shops(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE subscription_payments (
  id          VARCHAR(64) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,
  shop        VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  amount      BIGINT NOT NULL,
  recorded_at BIGINT NOT NULL,
  expires_at  BIGINT NOT NULL,
  reference   VARCHAR(255) NOT NULL DEFAULT '',
  recorded_by VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  KEY subscription_payments_shop (shop),
  CONSTRAINT subscription_payments_shop_fk FOREIGN KEY (shop) REFERENCES shops(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE access_events (
  id          VARCHAR(64) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,
  shop        VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  action      VARCHAR(100) NOT NULL,
  recorded_at BIGINT NOT NULL,
  note        TEXT NOT NULL DEFAULT (''),
  actor       VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  KEY access_events_shop (shop),
  KEY access_events_recorded (recorded_at),
  CONSTRAINT access_events_shop_fk FOREIGN KEY (shop) REFERENCES shops(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- `key` is a reserved word in MySQL: always write it as `key`.
CREATE TABLE platform_settings (
  `key` VARCHAR(100) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,
  value MEDIUMTEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE plan_requests (
  id              VARCHAR(64) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,
  shop            VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  plan_id         VARCHAR(64) NOT NULL,
  plan_name       VARCHAR(200) NOT NULL,
  cycle           VARCHAR(20) NOT NULL DEFAULT 'monthly',
  amount          BIGINT NOT NULL,
  features        TEXT NOT NULL,
  status          VARCHAR(20) NOT NULL DEFAULT 'pending',
  reference       VARCHAR(255) NOT NULL DEFAULT '',
  note            TEXT NOT NULL DEFAULT (''),
  created_at      BIGINT NOT NULL,
  resolved_at     BIGINT NOT NULL DEFAULT 0,
  method          VARCHAR(20) NOT NULL DEFAULT 'upi',
  gateway_order   VARCHAR(100) COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  gateway_payment VARCHAR(100) COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  kind            VARCHAR(20) NOT NULL DEFAULT 'plan',
  -- D1 had a partial unique index (WHERE gateway_order <> ''); MySQL ignores NULLs in UNIQUE instead.
  gateway_key     VARCHAR(100) COLLATE utf8mb4_bin GENERATED ALWAYS AS (NULLIF(gateway_order, '')) STORED INVISIBLE,
  UNIQUE KEY plan_requests_gateway_order (gateway_key),
  KEY plan_requests_shop (shop, created_at),
  KEY plan_requests_status (status, created_at),
  CONSTRAINT plan_requests_shop_fk FOREIGN KEY (shop) REFERENCES shops(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE menu_images (
  shop  VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  item  VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  image MEDIUMTEXT NOT NULL,
  PRIMARY KEY (shop, item),
  CONSTRAINT menu_images_shop_fk FOREIGN KEY (shop) REFERENCES shops(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE ratings (
  bill       VARCHAR(64) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,
  shop       VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  table_id   VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  stars      INT NOT NULL,
  comment    TEXT NOT NULL DEFAULT (''),
  created_at BIGINT NOT NULL,
  KEY ratings_shop_created (shop, created_at),
  CONSTRAINT ratings_stars CHECK (stars BETWEEN 1 AND 5),
  CONSTRAINT ratings_bill_fk FOREIGN KEY (bill) REFERENCES bills(id) ON DELETE CASCADE,
  CONSTRAINT ratings_shop_fk FOREIGN KEY (shop) REFERENCES shops(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE reset_requests (
  user_id      VARCHAR(64) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,
  requested_at BIGINT NOT NULL,
  CONSTRAINT reset_requests_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE reset_tokens (
  id         VARCHAR(64) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,
  user_id    VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  expires_at BIGINT NOT NULL,
  created_by VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  created_at BIGINT NOT NULL,
  KEY reset_tokens_user (user_id),
  CONSTRAINT reset_tokens_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE push_subs (
  endpoint   VARCHAR(1000) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  p256dh     VARCHAR(200) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  auth       VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  user_id    VARCHAR(64) COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  login      VARCHAR(64) COLLATE utf8mb4_bin NULL,
  shop       VARCHAR(64) COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  session    VARCHAR(64) COLLATE utf8mb4_bin NOT NULL DEFAULT '',
  created_at BIGINT NOT NULL,
  KEY push_subs_user (user_id),
  KEY push_subs_guest (shop, session),
  CONSTRAINT push_subs_login_fk FOREIGN KEY (login) REFERENCES sessions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE inventory (
  id         VARCHAR(64) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,
  shop       VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  name       VARCHAR(200) NOT NULL,
  unit       VARCHAR(20) NOT NULL,
  stock      DOUBLE NOT NULL DEFAULT 0,
  low_at     DOUBLE NOT NULL DEFAULT 0,
  updated_at BIGINT NOT NULL,
  KEY inventory_shop (shop)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
