-- Food photos for menu items, kept out of shops.settings so the menu JSON stays small.
CREATE TABLE menu_images (
  shop  TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  item  TEXT NOT NULL,
  image TEXT NOT NULL,
  PRIMARY KEY (shop, item)
);

-- One guest rating per paid bill.
CREATE TABLE ratings (
  bill       TEXT PRIMARY KEY REFERENCES bills(id) ON DELETE CASCADE,
  shop       TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  table_id   TEXT NOT NULL,
  stars      INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment    TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX ratings_shop_created ON ratings(shop, created_at);

-- Modules the Super Admin gives a restaurant on top of its plan: JSON array of feature keys.
ALTER TABLE shops ADD COLUMN addons TEXT NOT NULL DEFAULT '[]';

-- Served orders the owner or a manager removed from the live board (they stay in sales history).
ALTER TABLE orders ADD COLUMN cleared INTEGER NOT NULL DEFAULT 0;
