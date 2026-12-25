-- Owners can buy a single add-on module (e.g. UPI & QR payments) or an extra service
-- (e.g. website development) as well as a plan. For an add-on, plan_id is the module key;
-- for a service, the service id.
ALTER TABLE plan_requests ADD COLUMN kind TEXT NOT NULL DEFAULT 'plan'; -- plan | addon | service
