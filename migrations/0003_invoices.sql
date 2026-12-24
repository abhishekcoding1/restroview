-- Bills keep a frozen copy of their tax breakdown and a per-restaurant invoice number.
ALTER TABLE bills ADD COLUMN breakdown TEXT NOT NULL DEFAULT '';
ALTER TABLE bills ADD COLUMN invoice_no INTEGER NOT NULL DEFAULT 0;
ALTER TABLE bills ADD COLUMN invoice TEXT NOT NULL DEFAULT '';
