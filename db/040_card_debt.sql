-- A card can point at the debt that holds its balance (an asset in a debt category), so what's owed on it is known:
-- Home's "Next 30 days" shows the payment with that amount. Separate from account_id, the asset it's paid from.
ALTER TABLE credit_cards ADD COLUMN debt_account_id BIGINT REFERENCES accounts(id) ON DELETE SET NULL;
