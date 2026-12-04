-- Migration 0084: dismiss a team booking's "awaiting an invoice" alert
--
-- Some companies pay outside the system (a check, cash). Their team booking has
-- no invoice and never will, so it sat in the "team bookings awaiting an invoice"
-- band on /admin/invoices forever, and the nightly retry sweep would have billed
-- them a second time. A manager can now dismiss the booking with a reason.
--
-- WHAT THIS CHANGES
--   1. team_bookings.billing_dismissed_at / _by / _reason record the dismissal.
--      The reason is required (a CHECK keeps the pair together) because it is the
--      only record of why nothing was invoiced. Un-dismissing clears all three.
--   2. Health check #8 (team_booking_company_no_invoice) skips dismissed
--      bookings, otherwise every one would page as critical forever.
--
-- The app side honours the flag in ensureTeamInvoice (the single choke point for
-- raising a team invoice, so the button, the retry sweep and the post-class
-- sweep all stop), the retry sweep's own query, and the Invoices page band.
--
-- ORDER: the function below is migration 0083's, verbatim except for check #8.
-- Apply 0083 first, or 0083 would overwrite this and re-flag dismissed bookings.
-- `create or replace` needs the whole body.
--
-- No backfill: every existing row stays undismissed.

alter table public.team_bookings
  add column if not exists billing_dismissed_at     timestamptz,
  add column if not exists billing_dismissed_by     uuid,
  add column if not exists billing_dismissed_reason text;

alter table public.team_bookings
  drop constraint if exists team_bookings_billing_dismissed_check;
alter table public.team_bookings
  add constraint team_bookings_billing_dismissed_check check (
    (billing_dismissed_at is null and billing_dismissed_reason is null)
    or
    (billing_dismissed_at is not null and coalesce(btrim(billing_dismissed_reason), '') <> '')
  );

comment on column public.team_bookings.billing_dismissed_at is
  'Set when staff dismissed the awaiting-an-invoice alert because the company paid outside the system. Stops every invoice path for this booking. NULL = normal.';
comment on column public.team_bookings.billing_dismissed_reason is
  'Why the booking was dismissed (for example "Paid by check"). Required whenever billing_dismissed_at is set.';

create or replace function public.health_invariants()
returns table (
  check_name    text,
  severity      text,
  breach_count  bigint,
  detail        text
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$

  -- 1. Sessions holding more confirmed bookings than they have seats.
  select
    'session_over_capacity',
    'critical',
    count(*),
    'Sessions with more non-cancelled bookings than max_capacity'
  from (
    select s.id
    from class_sessions s
    join bookings b on b.session_id = s.id and b.cancelled = false
    where s.status <> 'cancelled'
    group by s.id, s.max_capacity
    having count(b.id) > s.max_capacity
  ) over_capacity

  union all

  -- 2. Online bookings with no completed payment of any kind.
  select
    'booking_missing_payment',
    'critical',
    count(*),
    'Online bookings >1h old with no completed payment row'
  from bookings b
  where b.cancelled = false
    and b.booking_source = 'online'
    and b.invoice_id is null
    and b.team_booking_id is null
    and b.created_at < now() - interval '1 hour'
    and not exists (
      select 1 from payments p
      where p.booking_id = b.id and p.status = 'completed'
    )

  union all

  -- 3. Completed online payments not attached to a booking.
  select
    'payment_orphan_no_booking',
    'critical',
    count(*),
    'Completed online payments with no booking_id'
  from payments p
  where p.status = 'completed'
    and p.payment_type = 'online'
    and p.booking_id is null
    and p.created_at < now() - interval '1 hour'

  union all

  -- 4. Certifications with no expiry.
  select
    'cert_missing_expiry',
    'critical',
    count(*),
    'Certifications with a null expires_at'
  from certifications
  where expires_at is null

  union all

  -- 5. Payout batch header total disagreeing with the sum of its items.
  select
    'payout_batch_total_mismatch',
    'critical',
    count(*),
    'Batches where total_amount <> sum(item amounts)'
  from (
    select b.id
    from instructor_payout_batches b
    join instructor_payout_items i on i.payout_batch_id = b.id
    group by b.id, b.total_amount
    having coalesce(b.total_amount, 0) <> coalesce(sum(i.amount), 0)
  ) mismatched

  union all

  -- 6. Batch-level PayPal fee disagreeing with the sum of per-item fees.
  select
    'payout_fee_total_mismatch',
    'warning',
    count(*),
    'Completed batches where paypal_fee_total <> sum(item fees)'
  from (
    select b.id
    from instructor_payout_batches b
    join instructor_payout_items i on i.payout_batch_id = b.id
    where b.paypal_fee_total is not null
      and b.status = 'completed'
    group by b.id, b.paypal_fee_total
    having count(*) filter (where i.paypal_fee_amount is null) = 0
       and b.paypal_fee_total <> coalesce(sum(i.paypal_fee_amount), 0)
  ) fee_mismatched

  union all

  -- 7. Earnings pointing at a payout batch that no longer exists.
  select
    'earnings_orphan_batch',
    'critical',
    count(*),
    'instructor_earnings referencing a missing payout batch'
  from instructor_earnings e
  where e.payout_batch_id is not null
    and not exists (
      select 1 from instructor_payout_batches b where b.id = e.payout_batch_id
    )

  union all

  -- 8. Company-paid team booking carrying no invoice. A booking staff dismissed
  --    as paid outside the system (billing_dismissed_at, migration 0084) is settled.
  select
    'team_booking_company_no_invoice',
    'critical',
    count(*),
    'Company-paid team bookings >1h old with no linked invoice'
  from team_bookings t
  where t.payment_mode = 'company'
    and t.invoice_id is null
    and t.billing_dismissed_at is null
    and t.created_at < now() - interval '1 hour'

  union all

  -- 9. Invoice status and paid_at disagreeing in either direction.
  select
    'invoice_paid_state_mismatch',
    'critical',
    count(*),
    'Invoices where status=paid XOR paid_at is set'
  from invoices
  where (status = 'paid' and paid_at is null)
     or (status <> 'paid' and paid_at is not null)

  union all

  -- 10. Cancelled invoices with no cancellation timestamp.
  select
    'invoice_cancelled_no_timestamp',
    'warning',
    count(*),
    'Invoices with status=cancelled and no cancelled_at'
  from invoices
  where status = 'cancelled' and cancelled_at is null

  union all

  -- 11. Bookings attached to a session that no longer exists.
  select
    'booking_orphan_session',
    'critical',
    count(*),
    'Non-cancelled bookings referencing a missing session'
  from bookings b
  where b.cancelled = false
    and not exists (select 1 from class_sessions s where s.id = b.session_id)

  union all

  -- 12. PayPal payouts webhook gone silent.
  select
    'payout_webhook_silent',
    'warning',
    count(*),
    'Batches submitted >6h ago with no webhook event received since'
  from instructor_payout_batches b
  where b.submitted_at is not null
    and b.submitted_at > now() - interval '7 days'
    and b.submitted_at < now() - interval '6 hours'
    and not exists (
      select 1 from processed_webhook_events w
      where w.received_at >= b.submitted_at
        and w.event_type like 'PAYMENT.PAYOUTS%'
    )

  union all

  -- 13. Instructor-added students with no completed payment.
  --     Bookings stamped instructor_free_add are deliberate (a super admin
  --     turned the Settings toggle on) and are covered by check 18 instead.
  select
    'instructor_booking_missing_payment',
    'critical',
    count(*),
    'Instructor-created bookings >1h old (since 2026-08-22) with no completed payment row'
  from bookings b
  join profiles p on p.id = b.created_by
  where b.cancelled = false
    and p.role = 'instructor'
    and b.invoice_id is null
    and b.instructor_free_add = false
    and b.created_at >= date '2026-08-22'
    and b.created_at < now() - interval '1 hour'
    and not exists (
      select 1 from payments pay
      where pay.booking_id = b.id and pay.status = 'completed'
    )

  union all

  -- 14. Contact email and login email out of sync for the same account.
  --     Written by two routes (profile/self-update, staff/[id]/update); both
  --     roll back on partial failure, and this is what proves that held.
  --     Case-insensitive because auth stores addresses lowercased.
  select
    'profile_auth_email_mismatch',
    'critical',
    count(*),
    'Accounts where profiles.email disagrees with auth.users.email'
  from profiles p
  join auth.users u on u.id = p.id
  where lower(coalesce(p.email, '')) is distinct from lower(coalesce(u.email, ''))

  union all

  -- 15. Earnings recorded as paid against a payout item that was not paid.
  --     The only legitimate item statuses behind a `paid` earning are
  --     completed (PayPal confirmed) and manually_paid (settled by hand).
  select
    'paid_earning_item_not_paid',
    'critical',
    count(*),
    'Earnings with status=paid whose payout item is neither completed nor manually_paid'
  from instructor_earnings e
  join instructor_payout_items i on i.id = e.payout_item_id
  where e.status = 'paid'
    and i.status not in ('completed', 'manually_paid')

  union all

  -- 16. Manually settled items whose paid earnings do not add up to the item.
  select
    'manual_payout_amount_mismatch',
    'critical',
    count(*),
    'manually_paid payout items where paid earnings <> item amount'
  from (
    select i.id
    from instructor_payout_items i
    left join instructor_earnings e
      on e.payout_item_id = i.id and e.status = 'paid'
    where i.status = 'manually_paid'
    group by i.id, i.amount
    having coalesce(sum(e.instructor_amount), 0) <> i.amount
  ) manual_mismatched

  union all

  -- 17. Open read policies on personal-data tables.
  --     A SELECT (or ALL) policy reachable by the public API key or any signed-in
  --     customer whose condition is simply `true` exposes every row, and RLS
  --     cannot limit columns. Intentionally public content tables are allowlisted;
  --     profiles and roster_records must have no anon/public-readable policy at
  --     all. Reads pg_policies (a catalog view), so it sees policies the moment
  --     they are created, in either database.
  select
    'public_read_policy_on_pii_table',
    'critical',
    count(*),
    'RLS policies letting anon/customers read every row of a personal-data table'
  from pg_policies
  where schemaname = 'public'
    and cmd in ('SELECT', 'ALL')
    and roles && array['anon', 'authenticated', 'public']::name[]
    and (
      (
        coalesce(qual, 'true') = 'true'
        and tablename not in (
          'blog_slug_redirects',
          'blog_tags',
          'locations',
          'product_variants',
          'social_feed_cache'
        )
      )
      or (
        tablename in ('profiles', 'roster_records')
        and roles && array['anon', 'public']::name[]
      )
    )

  union all

  -- 18. Instructor free adds with no reason on record.
  --     Free adds are allowed only while a super admin has the setting on, and
  --     the typed reason is the sole audit trail for why a student sat in class
  --     without paying. The API refuses a blank reason, so a row here means that
  --     guarantee was bypassed.
  select
    'instructor_free_add_no_reason',
    'warning',
    count(*),
    'Instructor free-add bookings with no manual_booking_reason'
  from bookings b
  where b.instructor_free_add = true
    and coalesce(btrim(b.manual_booking_reason), '') = ''

$$;

comment on function public.health_invariants() is
  'Data-consistency canary. Returns every check with its breach count (0 = healthy) '
  'so the caller can distinguish "all clear" from "canary did not run". '
  'Consumed by /api/admin/daily-summary.';

revoke all on function public.health_invariants() from public;
revoke all on function public.health_invariants() from anon;
revoke all on function public.health_invariants() from authenticated;
grant execute on function public.health_invariants() to service_role;
