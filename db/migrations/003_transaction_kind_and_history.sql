-- Phase 5b (ADR 0001): what the assistant needs to compute facts about a customer's records.
-- SYNTHETIC DATA ONLY.
--
-- 1. transactions.kind: 'own_transfer' marks a movement between two accounts of the same customer,
--    which is left out of the customer's combined money in / money out (GLOSSARY.md). A real core
--    banking adapter maps its transaction codes to this.
-- 2. A second month of history (August 2026) before the September rows of 002, so "this month vs
--    last month" has data. Each account's running balance_after continues into its first
--    September row. scripts/refresh_demo_dates.sql moves all dates up to today before a demo.

ALTER TABLE accounts.transactions
  ADD COLUMN kind text NOT NULL DEFAULT 'regular' CHECK (kind IN ('regular', 'own_transfer'));

UPDATE accounts.transactions SET kind = 'own_transfer'
WHERE tenant_id = 'demo-bank' AND account_id IN ('acc-001-sav', 'acc-001-chk')
  AND description IN ('Online transfer to own checking', 'Online transfer from own savings');

INSERT INTO accounts.transactions (tenant_id, account_id, posted_at, description, amount, balance_after, kind) VALUES
  -- Maria, Regular Savings (ends at 26,750.75, the balance before the Sep 15 salary credit)
  ('demo-bank', 'acc-001-sav', '2026-08-15 09:10+08', 'Salary credit',                    35000.00, 39541.31, 'regular'),
  ('demo-bank', 'acc-001-sav', '2026-08-17 19:05+08', 'ATM withdrawal',                   -4000.00, 35541.31, 'regular'),
  ('demo-bank', 'acc-001-sav', '2026-08-21 12:40+08', 'Bills payment - electricity',      -3150.00, 32391.31, 'regular'),
  ('demo-bank', 'acc-001-sav', '2026-08-25 20:15+08', 'Online transfer to own checking',  -5000.00, 27391.31, 'own_transfer'),
  ('demo-bank', 'acc-001-sav', '2026-08-28 08:30+08', 'Bills payment - water',             -650.00, 26741.31, 'regular'),
  ('demo-bank', 'acc-001-sav', '2026-08-31 00:05+08', 'Interest credit',                     11.80, 26753.11, 'regular'),
  ('demo-bank', 'acc-001-sav', '2026-08-31 00:06+08', 'Withholding tax on interest',         -2.36, 26750.75, 'regular'),
  -- Maria, Checking Account (ends at 86,400.00, before the Sep 10 check deposit)
  ('demo-bank', 'acc-001-chk', '2026-08-12 11:20+08', 'Check no. 000119 encashed',       -12000.00, 61400.00, 'regular'),
  ('demo-bank', 'acc-001-chk', '2026-08-25 20:15+08', 'Online transfer from own savings',  5000.00, 66400.00, 'own_transfer'),
  ('demo-bank', 'acc-001-chk', '2026-08-27 10:45+08', 'Check deposit',                    20000.00, 86400.00, 'regular'),
  -- Jose, Plus Savings (ends at 262,480.40, before the Sep 15 salary credit)
  ('demo-bank', 'acc-002-sav', '2026-08-15 09:30+08', 'Salary credit',                    68000.00, 280379.40, 'regular'),
  ('demo-bank', 'acc-002-sav', '2026-08-19 16:05+08', 'Salary loan amortization',         -9500.00, 270879.40, 'regular'),
  ('demo-bank', 'acc-002-sav', '2026-08-23 13:20+08', 'Debit card purchase - grocery',    -6500.00, 264379.40, 'regular'),
  ('demo-bank', 'acc-002-sav', '2026-08-29 21:10+08', 'Bills payment - internet',         -1899.00, 262480.40, 'regular'),
  -- Ana, Regular Savings (ends at 9,875.20, before the Sep 12 cash deposit)
  ('demo-bank', 'acc-003-sav', '2026-08-12 08:50+08', 'Cash deposit',                      6000.00, 24975.20, 'regular'),
  ('demo-bank', 'acc-003-sav', '2026-08-22 18:55+08', 'Auto loan amortization',          -13900.00, 11075.20, 'regular'),
  ('demo-bank', 'acc-003-sav', '2026-08-26 07:45+08', 'Bills payment - electricity',      -1200.00,  9875.20, 'regular'),
  -- Carlo, Checking Account (ends at 484,120.55, before the Sep 8 check deposit)
  ('demo-bank', 'acc-004-chk', '2026-08-07 09:00+08', 'Check deposit - customer payment', 180000.00, 554120.55, 'regular'),
  ('demo-bank', 'acc-004-chk', '2026-08-15 15:30+08', 'Payroll transfer',               -120000.00, 434120.55, 'regular'),
  ('demo-bank', 'acc-004-chk', '2026-08-21 10:10+08', 'SME loan amortization',            -45000.00, 389120.55, 'regular'),
  ('demo-bank', 'acc-004-chk', '2026-08-27 14:40+08', 'Online transfer received',          95000.00, 484120.55, 'regular');
