-- Payment scanners and online plan checkout.
-- Guests always pay the restaurant directly: the owner can upload their own UPI scanner (data URL).
ALTER TABLE shops ADD COLUMN pay_qr TEXT NOT NULL DEFAULT '';

-- Plan purchases are paid to RestroView, by manual UPI (Super Admin verifies) or Razorpay (activates automatically).
-- A Razorpay checkout starts with status 'checkout' and becomes 'activated' once the payment is verified.
ALTER TABLE plan_requests ADD COLUMN method TEXT NOT NULL DEFAULT 'upi';        -- upi | razorpay
ALTER TABLE plan_requests ADD COLUMN gateway_order TEXT NOT NULL DEFAULT '';    -- Razorpay order id
ALTER TABLE plan_requests ADD COLUMN gateway_payment TEXT NOT NULL DEFAULT '';  -- Razorpay payment id
CREATE UNIQUE INDEX plan_requests_gateway_order ON plan_requests(gateway_order) WHERE gateway_order <> '';
