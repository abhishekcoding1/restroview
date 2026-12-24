-- Per-restaurant feature access, controlled by the Super Admin.
-- `features` holds explicit on/off choices as JSON; a missing key means the feature is on.
ALTER TABLE shops ADD COLUMN features TEXT NOT NULL DEFAULT '{}';

-- Platform-wide settings, e.g. the default features for newly registered restaurants.
CREATE TABLE platform_settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
