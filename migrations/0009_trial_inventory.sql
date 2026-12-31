-- Ingredients in stock, per restaurant. Recipes live on menu items (shops.settings).
CREATE TABLE IF NOT EXISTS inventory (
  id TEXT PRIMARY KEY,
  shop TEXT NOT NULL,
  name TEXT NOT NULL,
  unit TEXT NOT NULL,
  stock REAL NOT NULL DEFAULT 0,
  low_at REAL NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS inventory_shop ON inventory (shop);

-- Set once an order's ingredients have been taken off stock (when the kitchen accepts it).
ALTER TABLE orders ADD COLUMN stock_used INTEGER NOT NULL DEFAULT 0;

-- Inventory & recipes joins the Premium plan.
UPDATE shops SET features = json_set(features, '$.inventory', json('true')) WHERE plan = 'premium' AND json_valid(features);
