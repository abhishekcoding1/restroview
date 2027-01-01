-- Each restaurant's own web address: <slug>.<your domain>, made from its name when it is created.
-- Empty until assigned; restaurants that came from the Cloudflare version get one on the first visit.
ALTER TABLE shops ADD COLUMN slug VARCHAR(63) COLLATE utf8mb4_bin NULL;
CREATE UNIQUE INDEX shops_slug ON shops (slug);
