-- Debts: a fourth kind of category, for what is owed (credit card balances, loans, a mortgage). A debt is tracked as a
-- balance, like cash, but its entries hold what it adds to net worth: what is owed, as a negative value. Paying some
-- off is money put in (a positive contribution), so it reads as saving rather than as a gain.
ALTER TABLE categories DROP CONSTRAINT categories_type_check;
ALTER TABLE categories ADD CONSTRAINT categories_type_check CHECK (type IN ('cash', 'saving', 'investment', 'debt'));

-- Every user gets a "Debts" category to put them in, unless they already have one (or one by that name).
INSERT INTO categories (user_id, name, type, color)
SELECT u.id, 'Debts', 'debt', '#be123c' FROM users u
WHERE NOT EXISTS (SELECT 1 FROM categories c WHERE c.user_id = u.id AND c.type = 'debt')
ON CONFLICT DO NOTHING;
