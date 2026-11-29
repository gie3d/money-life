-- A row of "Where it goes" can send income to a spending plan (a car, a trip) instead of an asset.
ALTER TABLE plan_allocations ALTER COLUMN account_id DROP NOT NULL;
ALTER TABLE plan_allocations ADD COLUMN target_plan_id BIGINT REFERENCES plans(id) ON DELETE CASCADE;
ALTER TABLE plan_allocations ADD CONSTRAINT plan_allocations_one_target CHECK (num_nonnulls(account_id, target_plan_id) = 1);
