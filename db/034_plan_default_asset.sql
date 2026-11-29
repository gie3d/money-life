-- The asset an income plan's money goes to when no row of "Where it goes" takes it: what's left lands here.
ALTER TABLE plans ADD COLUMN default_account_id BIGINT REFERENCES accounts(id) ON DELETE SET NULL;
