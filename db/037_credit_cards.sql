-- Credit cards, kept as a reference list: no full card number, only the last 4 digits (optional) and a name.
-- `statement_day` and `due_day` are days of the month (a day past a month's end means its last day).
-- `fee_date` is one day the yearly fee is (or was) charged; it comes back every year from it.
-- `expires` is the first day of the month printed on the card.
CREATE TABLE credit_cards (
  id            BIGSERIAL PRIMARY KEY,
  user_id       BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  bank          TEXT NOT NULL,
  name          TEXT NOT NULL,
  last4         TEXT CHECK (last4 ~ '^[0-9]{4}$'),
  statement_day INT CHECK (statement_day BETWEEN 1 AND 31),
  due_day       INT CHECK (due_day BETWEEN 1 AND 31),
  last_paid     DATE,
  credit_limit  NUMERIC(18,2) CHECK (credit_limit >= 0),
  fee_amount    NUMERIC(18,2) CHECK (fee_amount >= 0),
  fee_date      DATE,
  fee_waiver    TEXT,
  autopay       TEXT NOT NULL DEFAULT 'manual' CHECK (autopay IN ('manual', 'full', 'minimum')),
  account_id    BIGINT REFERENCES accounts(id) ON DELETE SET NULL,
  expires       DATE,
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancel', 'closed')),
  note          TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX credit_cards_user_idx ON credit_cards(user_id);
