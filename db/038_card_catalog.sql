-- A card can point at a product in the card catalog (lib/card-catalog), which knows its fee-waiver rule, how it earns
-- points and what they're worth. Null for a card the catalog doesn't have: it works as before.
ALTER TABLE credit_cards ADD COLUMN product_id TEXT;
ALTER TABLE credit_cards ADD COLUMN points_balance BIGINT CHECK (points_balance >= 0);

-- An optional log of what went on a card, kept only to follow progress toward waiving its yearly fee. It is not
-- everyday spending (that is a monthly total per category) and never counts toward it. One entry can stand for many
-- purchases ("total so far"): `transactions` says how many. `merchant_group` is a catalog merchant group, if any.
CREATE TABLE card_spend (
  id             BIGSERIAL PRIMARY KEY,
  card_id        BIGINT NOT NULL REFERENCES credit_cards(id) ON DELETE CASCADE,
  spent_on       DATE NOT NULL,
  amount         NUMERIC(18,2) NOT NULL CHECK (amount > 0),
  transactions   INT NOT NULL DEFAULT 1 CHECK (transactions >= 1),
  merchant_group TEXT,
  note           TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX card_spend_card_date ON card_spend (card_id, spent_on DESC);

-- Settings for the card advisor and the market comparison: point values, which everyday category is which kind of
-- spend, and spend that isn't in an everyday category. Checked by lib/card-prefs.ts when read.
ALTER TABLE users ADD COLUMN card_prefs JSONB NOT NULL DEFAULT '{}';
