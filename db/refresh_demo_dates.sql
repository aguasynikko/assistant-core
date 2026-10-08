-- Moves the SYNTHETIC account data's dates forward so the latest transaction falls on today
-- (in the tenant's time zone). Run before each rehearsal and the demo, so "this month", "last
-- month" and loan due dates stay meaningful. Shifts every transaction date, the balance and loan
-- "as of" times, and loan due dates by the same number of days; re-running on the same day
-- changes nothing.
--
--   docker compose run --rm refresh-demo-dates
--   docker compose run --rm -e DATABASE_URL=<neon url> refresh-demo-dates
--
-- psql variables: tenant (default demo-bank), tz (default Asia/Manila).

\if :{?tenant} \else \set tenant demo-bank \endif
\if :{?tz} \else \set tz Asia/Manila \endif

BEGIN;

SELECT (now() AT TIME ZONE :'tz')::date
       - max((t.posted_at AT TIME ZONE :'tz')::date) AS shift_days
FROM accounts.transactions t
WHERE t.tenant_id = :'tenant' \gset

\echo shifting demo dates by :shift_days days

UPDATE accounts.transactions SET posted_at = posted_at + make_interval(days => :shift_days)
WHERE tenant_id = :'tenant';
UPDATE accounts.deposit_accounts SET updated_at = updated_at + make_interval(days => :shift_days)
WHERE tenant_id = :'tenant';
UPDATE accounts.loans SET updated_at = updated_at + make_interval(days => :shift_days),
                          next_due_date = next_due_date + :shift_days
WHERE tenant_id = :'tenant';

COMMIT;
