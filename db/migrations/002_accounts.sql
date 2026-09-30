-- Mock core-banking data for account-service (CLAUDE.md Section 7.2). SYNTHETIC DATA ONLY:
-- fictional customers, made-up account numbers and amounts. Read-only for the assistant.
-- Every row carries tenant_id; account-service filters by tenant and by the customer_id taken
-- from the validated access token, never from the request.

CREATE SCHEMA IF NOT EXISTS accounts;

CREATE TABLE accounts.customers (
  id            text PRIMARY KEY,            -- matches the Keycloak user attribute customer_id
  tenant_id     text NOT NULL,
  display_name  text NOT NULL
);

CREATE TABLE accounts.deposit_accounts (
  id                 text PRIMARY KEY,
  tenant_id          text NOT NULL,
  customer_id        text NOT NULL REFERENCES accounts.customers(id),
  type               text NOT NULL CHECK (type IN ('savings', 'checking', 'time_deposit')),
  product_name       text NOT NULL,
  number             text NOT NULL,          -- full number stays here; the API only returns the last 4
  current_balance    numeric(14,2) NOT NULL,
  available_balance  numeric(14,2) NOT NULL,
  currency           text NOT NULL DEFAULT 'PHP',
  updated_at         timestamptz NOT NULL
);

CREATE TABLE accounts.transactions (
  id             bigserial PRIMARY KEY,
  tenant_id      text NOT NULL,
  account_id     text NOT NULL REFERENCES accounts.deposit_accounts(id),
  posted_at      timestamptz NOT NULL,
  description    text NOT NULL,
  amount         numeric(14,2) NOT NULL,     -- negative = debit
  balance_after  numeric(14,2) NOT NULL
);

CREATE TABLE accounts.loans (
  id                   text PRIMARY KEY,
  tenant_id            text NOT NULL,
  customer_id          text NOT NULL REFERENCES accounts.customers(id),
  type                 text NOT NULL CHECK (type IN ('housing', 'salary', 'auto', 'sme')),
  number               text NOT NULL,
  principal            numeric(14,2) NOT NULL,
  outstanding_balance  numeric(14,2) NOT NULL,
  next_due_date        date,
  next_due_amount      numeric(14,2),
  status               text NOT NULL CHECK (status IN ('current', 'past_due', 'paid')),
  updated_at           timestamptz NOT NULL
);

CREATE INDEX ON accounts.deposit_accounts (tenant_id, customer_id);
CREATE INDEX ON accounts.transactions (account_id, posted_at DESC);
CREATE INDEX ON accounts.loans (tenant_id, customer_id);

-- ---------------------------------------------------------------- seed (tenant demo-bank)

INSERT INTO accounts.customers (id, tenant_id, display_name) VALUES
  ('cust-001', 'demo-bank', 'Maria Santos'),
  ('cust-002', 'demo-bank', 'Jose Reyes'),
  ('cust-003', 'demo-bank', 'Ana Cruz'),
  ('cust-004', 'demo-bank', 'Carlo Mendoza');

INSERT INTO accounts.deposit_accounts
  (id, tenant_id, customer_id, type, product_name, number, current_balance, available_balance, updated_at) VALUES
  ('acc-001-sav', 'demo-bank', 'cust-001', 'savings',      'Regular Savings', '1001-2345-6781',  48340.75,  48340.75, '2026-09-30 08:00+08'),
  ('acc-001-chk', 'demo-bank', 'cust-001', 'checking',     'Checking Account', '2001-3456-7812', 126400.00, 121400.00, '2026-09-30 08:00+08'),
  ('acc-002-sav', 'demo-bank', 'cust-002', 'savings',      'Plus Savings',    '1002-4567-8923', 312980.40, 312980.40, '2026-09-30 08:00+08'),
  ('acc-002-td',  'demo-bank', 'cust-002', 'time_deposit', 'Time Deposit',    '3002-5678-9034', 500000.00,      0.00, '2026-09-30 08:00+08'),
  ('acc-003-sav', 'demo-bank', 'cust-003', 'savings',      'Regular Savings', '1003-6789-0145',   9875.20,   9875.20, '2026-09-30 08:00+08'),
  ('acc-004-chk', 'demo-bank', 'cust-004', 'checking',     'Checking Account', '2004-7890-1256', 684120.55, 664120.55, '2026-09-30 08:00+08');

INSERT INTO accounts.transactions (tenant_id, account_id, posted_at, description, amount, balance_after) VALUES
  ('demo-bank', 'acc-001-sav', '2026-09-15 09:12+08', 'Salary credit',                        35000.00, 61750.75),
  ('demo-bank', 'acc-001-sav', '2026-09-16 18:40+08', 'ATM withdrawal',                       -5000.00, 56750.75),
  ('demo-bank', 'acc-001-sav', '2026-09-20 12:05+08', 'Bills payment - electricity',          -3420.00, 53330.75),
  ('demo-bank', 'acc-001-sav', '2026-09-24 20:31+08', 'Online transfer to own checking',      -5000.00, 48330.75),
  ('demo-bank', 'acc-001-sav', '2026-09-30 00:05+08', 'Interest credit',                          12.50, 48343.25),
  ('demo-bank', 'acc-001-sav', '2026-09-30 00:06+08', 'Withholding tax on interest',              -2.50, 48340.75),
  ('demo-bank', 'acc-001-chk', '2026-09-10 10:00+08', 'Check deposit',                        50000.00, 136400.00),
  ('demo-bank', 'acc-001-chk', '2026-09-18 14:22+08', 'Check no. 000123 encashed',           -15000.00, 121400.00),
  ('demo-bank', 'acc-001-chk', '2026-09-24 20:31+08', 'Online transfer from own savings',      5000.00, 126400.00),
  ('demo-bank', 'acc-002-sav', '2026-09-15 09:30+08', 'Salary credit',                        68000.00, 330480.40),
  ('demo-bank', 'acc-002-sav', '2026-09-19 16:10+08', 'Salary loan amortization',            -9500.00, 320980.40),
  ('demo-bank', 'acc-002-sav', '2026-09-26 11:45+08', 'Debit card purchase - grocery',        -8000.00, 312980.40),
  ('demo-bank', 'acc-003-sav', '2026-09-12 08:55+08', 'Cash deposit',                          5000.00,  14875.20),
  ('demo-bank', 'acc-003-sav', '2026-09-22 19:02+08', 'Auto loan amortization',               -5000.00,   9875.20),
  ('demo-bank', 'acc-004-chk', '2026-09-08 09:00+08', 'Check deposit - customer payment',    250000.00, 734120.55),
  ('demo-bank', 'acc-004-chk', '2026-09-15 15:30+08', 'Payroll transfer',                   -120000.00, 614120.55),
  ('demo-bank', 'acc-004-chk', '2026-09-21 10:10+08', 'SME loan amortization',               -45000.00, 569120.55),
  ('demo-bank', 'acc-004-chk', '2026-09-28 13:25+08', 'Online transfer received',            115000.00, 684120.55);

INSERT INTO accounts.loans
  (id, tenant_id, customer_id, type, number, principal, outstanding_balance, next_due_date, next_due_amount, status, updated_at) VALUES
  ('loan-001-hl',  'demo-bank', 'cust-001', 'housing', '7001-1122-3341', 3500000.00, 3128450.60, '2026-10-15', 28750.00, 'current',  '2026-09-30 08:00+08'),
  ('loan-002-sl',  'demo-bank', 'cust-002', 'salary',  '7002-2233-4452',  150000.00,   66500.00, '2026-10-19',  9500.00, 'current',  '2026-09-30 08:00+08'),
  ('loan-003-al',  'demo-bank', 'cust-003', 'auto',    '7003-3344-5563',  900000.00,  712300.00, '2026-09-22', 13900.00, 'past_due', '2026-09-30 08:00+08'),
  ('loan-004-sme', 'demo-bank', 'cust-004', 'sme',     '7004-4455-6674', 2000000.00, 1540000.00, '2026-10-21', 45000.00, 'current',  '2026-09-30 08:00+08');
