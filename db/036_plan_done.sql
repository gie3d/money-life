-- Ticked off on an income plan: an income that has been received, a "Where it goes" row whose money has been sent.
ALTER TABLE plan_items ADD COLUMN done BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE plan_allocations ADD COLUMN done BOOLEAN NOT NULL DEFAULT false;
