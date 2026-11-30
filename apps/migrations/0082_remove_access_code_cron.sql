-- Migration: 0082_remove_access_code_cron
--
-- Removes the nightly rollcall access-code regeneration job completely: the
-- pg_cron schedule, its heartbeat expectation, and both functions.
--
-- WHY: the job (migration 0006, wrapped for logging in 0057) ran at 00:00 UTC,
-- which is 7 pm Eastern in winter and 8 pm in summer. It replaced every active
-- instructor's and super admin's code mid-evening, silently killing any QR
-- code or dashboard code on screen during an evening class (7 of 78 approved
-- production classes ended after 7 pm when this was checked, 2026-11-30). It
-- did nothing useful in exchange: its code was stamped on the previous Eastern
-- day, so by morning the app treated it as stale and renewed it anyway.
--
-- Codes are now created only on demand by the app (lib/access-code.ts):
--   - the admin dashboard renews a stale code on load
--   - the check-in QR display renews the class instructor's stale code on load
--   - /api/rollcall/refresh-my-code renews on the instructor's request
-- A code still dies at midnight Eastern, because verify-code only accepts a
-- code generated on the current business day. That check is unchanged.
--
-- cron_health() derives its job list from cron.job, so unscheduling alone
-- stops the job being reported. The expectations row is deleted too so no
-- config is left pointing at a job that doesn't exist. Past cron_run_log rows
-- are kept as history; prune_cron_run_log() ages them out after 180 days.
--
-- Safe to re-run.

select cron.unschedule('regenerate-instructor-access-codes')
where exists (
  select 1 from cron.job where jobname = 'regenerate-instructor-access-codes'
);

delete from public.cron_job_expectations
where job_name = 'regenerate-instructor-access-codes';

-- The logged wrapper calls the inner function, so drop it first.
drop function if exists public.regenerate_access_codes_logged();
drop function if exists public.regenerate_instructor_access_codes();
