-- Core schema. Kept to features that both PostgreSQL and the pg-mem emulator support.

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  monthly_income NUMERIC(12, 2),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS categories (
  id   SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS transactions (
  id            SERIAL PRIMARY KEY,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  occurred_on   DATE NOT NULL,
  merchant      TEXT NOT NULL,
  description   TEXT,
  amount        NUMERIC(12, 2) NOT NULL,          -- positive = money spent
  category      TEXT,                              -- final category (user or model)
  predicted_category TEXT,                         -- what the ML classifier suggested
  category_confidence NUMERIC(4, 3),
  is_anomaly    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transactions_user_date ON transactions (user_id, occurred_on);

CREATE TABLE IF NOT EXISTS budgets (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category   TEXT NOT NULL,
  monthly_limit NUMERIC(12, 2) NOT NULL,
  UNIQUE (user_id, category)
);

INSERT INTO categories (name) VALUES
  ('Groceries'), ('Dining'), ('Transport'), ('Housing'), ('Utilities'),
  ('Entertainment'), ('Shopping'), ('Health'), ('Travel'), ('Subscriptions'), ('Transfers')
ON CONFLICT (name) DO NOTHING;
