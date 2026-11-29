-- Where an income plan's money is meant to go: one row per target asset, as a fixed amount or a share of the
-- plan's total income. Whatever isn't given a target is what's left. Only a plan; nothing is moved.
CREATE TABLE plan_allocations (
  id         BIGSERIAL PRIMARY KEY,
  plan_id    BIGINT NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  account_id BIGINT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  -- 'amount': `value` is money; 'percent': `value` is a percentage of the plan's total income.
  mode       TEXT NOT NULL CHECK (mode IN ('amount', 'percent')),
  value      NUMERIC(18,2) NOT NULL CHECK (value > 0),
  position   INT NOT NULL DEFAULT 0
);
CREATE INDEX plan_allocations_plan_idx ON plan_allocations(plan_id);
