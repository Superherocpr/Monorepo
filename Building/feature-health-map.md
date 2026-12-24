# Feature → Health Signal Coverage Map

Every feature, and what signal would tell you it broke. Built 2026-08-19.
Companion to [`maintenance-overhaul.md`](maintenance-overhaul.md).

## Signal legend

| Code | Signal | What it proves |
|---|---|---|
| **U** | Unit test | Logic is correct in isolation |
| **E**° | e2e — smoke | The page renders (proves almost nothing about behaviour) |
| **E**● | e2e — outcome | A real action completes and the result is asserted |
| **C** | Cron / automated alert | Something machine-checks it on a schedule |
| **A** | Admin surface | A human *could* notice, if they happen to look |
| **I** | SQL invariant | Data corruption would be caught (16 checks live; 17 once migration 0080 is applied — migrations 0056, 0061, 0065, 0075, 0080) |
| **M** | Manual Todoist task | A human is scheduled to look |

**A is not a signal.** It's the possibility of a signal. Counting it as coverage is
how features go dark for weeks. It's tracked here to show what's *only* watched
that way.

---

## The rule

> **Every feature ships with a health signal.** A feature nobody can tell is
> broken is a feature that will break silently. Before a feature is done, it must
> have at least one signal that would **fail loudly** if it stopped working.
>
> An admin page where someone *could* notice is **not** a health signal. Neither
> is a test that only asserts a page loads. The signal must assert an outcome.
>
> Pick at least one: an **SQL invariant** in the nightly canary (the feature
> writes data that must stay internally consistent) · an **outcome e2e test**
> (it's a user flow that can be driven end to end) · a **cron/alert** (it's
> scheduled, or its failure mode is silence) · a **unit test** (pure logic —
> necessary, never sufficient on its own).
>
> Model outcome e2e tests on `apps/web/tests/e2e/rollcall.spec.ts`. Do not add
> tests in the style of `admin.spec.ts`.
>
> **When you add or materially change a feature, update this file in the same
> task:** add the row, fill in the signals, state the verdict honestly. Shipping
> without a signal is acceptable if you say so here and leave a `// TODO:`. An
> acknowledged gap is fine; an invisible one is not.
>
> Inbound integrations (webhooks, third-party callbacks) need extra care —
> nothing in the app initiates them, so failure produces silence that looks
> exactly like a quiet day. They always need a heartbeat or an invariant, never
> just a log line.

This is the canonical, version-controlled copy. `apps/web/CLAUDE.md` §6 carries
the same rule for agent sessions, but that file is gitignored
(`apps/web/.gitignore`, under `# Claude`) and therefore does not survive a fresh
clone — so this file is the one that travels with the repo.

---

## Money

| Feature | U | E | C | A | I | M | Verdict |
|---|---|---|---|---|---|---|---|
| Booking + PayPal checkout | ✅✅ | ○ smoke | — | ✅ | ✅ | — | **No e2e test completes a payment** (blocked by blank `NEXT_PUBLIC_PAYPAL_CLIENT_ID`). The card form itself now has 6 unit tests (`PayPalCardPaymentSection.test.tsx`) covering the submit gate, the invalid-field block, and latest-`onApprove` delivery — the SDK is mocked, so this proves the component's logic, not the PayPal round trip |
| Payment-failure log | ✅ | — | — | ✅ | ✅ | — | Shipped last commit; only signal is someone opening `/admin/payments` |
| Invoices | ✅ | — | — | ✅ | ✅ | — | No outcome test on create/send/mark-paid |
| Edit sent invoice (2026-11-17) | ✅✅ | — | — | ✅ (activity log) | — | — | Branch InvoiceEdit. Create Invoice also gained a travel fee and past-class invoicing (no spot cap once a class has ended; route unit tested incl. full upcoming still refused). Covers flat team invoices too (price and travel fee; PayPal line names preserved; new price synced to team_bookings.total_price). Pure rules (travel fee recovered from the total, totals, validation) and the PayPal update call (full-replace PUT, refuses PAID, no read-only fields) are unit tested with fetch mocked. Signal: PayPal is updated first and the DB only on success, and every edit writes an `edited` activity-log row naming each change. **Gaps:** never run against live PayPal (staging uses live creds), so whether PayPal accepts an edit of an already-sent invoice, including a recipient email change, is unverified; no outcome e2e test; `// TODO` verify on a real invoice before relying on it |
| **PayPal invoice webhook** | — | — | — | ~ | — | — | Never fired in prod — but `invoices` is empty, so **untested, not proven broken** |
| **PayPal payouts webhook** | — | — | — | — | ✅ | — | ✅ **Confirmed live** — received events 2026-08-17. Now covered by `payout_webhook_silent` |
| Payouts | ✅✅✅✅ | ○ smoke | ✅✅✅ | ✅ | ✅✅✅ | ✅✅ | **Best-covered feature.** The model for everything else |
| Invoice payment method and fees (0077) | ✅✅ | — | — | ✅ | ✅ (hourly sync) | — | Added 2026-10-15. Pure fee rules, PayPal response parsing and the sync are unit tested (check = known $0, PayPal = unknown until read, impossible fee = unknown). Signal: the hourly payout sync logs and returns `invoiceFees.unavailable` when PayPal's Transaction Search is not permitted. **Gaps:** never run against live PayPal (the PayPal MCP was unauthenticated, so Transaction Search access is unverified); no nightly invariant for "paid PayPal invoice still has no fee after 30 days"; `// TODO` add it to `health_invariants()` |
| Selective payouts (0078) | ✅✅✅ | — | — | ✅ | — | — | Added 2026-10-15. The reservation function was run against a real Postgres engine (PGlite) in 17 scenarios: all-eligible still works with the old one-argument call, a subset reserves only the chosen earnings, an **empty list reserves nothing (never everything)**, an already-reserved or no-email earning in a selection is skipped, non super_admin refused, grants service_role only, one overload remains. Route tests cover validation (empty, malformed, oversized lists rejected), cron callers cannot narrow a batch, and the requested vs reserved counts. Selection logic is unit tested. **Gaps:** the PGlite run used a stub schema, not the real tables; no browser e2e of the checkbox UI or confirm step (`// TODO`); the SQL test is not in CI |
| Payout manual settlement | ✅✅✅✅ | — | — | ✅ | ✅✅ | — | Added 2026-10-06 (migration 0075). Settle/void RPCs tested against a real Postgres engine (22 scenarios incl. double-settle, moved-on earnings, in-flight refusal, grants); route tests cover auth, typed confirmation, live-PayPal refusal and email; reconcile guard is mutation-checked. Signals: health invariants `paid_earning_item_not_paid` and `manual_payout_amount_mismatch` (nightly canary). **Gap:** no browser e2e of the dialog, and nothing alerts if an admin *forgets* to record a manual payment (the denied batch keeps appearing in the daily stuck-batch digest, which is the nudge) |
| Promo codes | ✅ | — | — | ✅ | — | ✅ | Quarterly abuse audit only. No `max_uses` column exists, so there is no redemption cap to check |
| Add-ons | ✅ | — | — | ✅ | — | — | No e2e; revenue-affecting |
| Merch & orders | ✅ | ○ cart UI | — | ✅ | — | — | No order ever completes in a test |
| **Team bookings** (0055, 0067, 0068) | ✅✅ | — | ✅ | ✅ | ✅ | — | ✅ Closed 2026-09-05 — surfaced on the session and invoices pages, retry cron + email alert, root-cause PayPal bug fixed. 2026-09-06: third payment mode (bill the company per signup), the signup link auto-emails the contact, and the class can be edited (date/time/location/certification) at any time with attendees notified instead of a re-approval gate — see below |
| **Instructor free add** (0083) | ✅✅✅ | — | — | ✅ | ✅✅ | — | Added 2026-12-03. Unit tests assert what did NOT happen: refused while the setting is off, refused on another instructor's class, refused without a reason, refused after the class ends, refused for a duplicate; the setting reader fails closed. Check #13 now excludes the stamped rows and new check #18 asserts every free add carries a reason. Migration 0083 is written but NOT applied to any environment. No e2e |
| **Instructor charge-and-book** (0061) | ✅ | — | — | ✅ | ✅ | — | Shipped 2026-08-22. 35 unit tests (20 real-capture + 5 staging mock-mode, plus 10 for lib/mock-payments.ts's three-condition guard) on `/api/sessions/[id]/charge-and-book`, each asserting what did NOT happen on a failure (no booking on decline, refund when `book_spot` rejects). Backed by the `instructor_booking_missing_payment` invariant — see below. No e2e: same blank `NEXT_PUBLIC_PAYPAL_CLIENT_ID` blocker as the public checkout | 2026-10-07: managers can now use this same route from the modal ("Charge and add to class", their default; "Charge only" keeps the old independent capture). The route's existing manager tests cover it; invariant #13 still watches instructor-created bookings only, since a manager's free Add is legitimately unpaid

### Staging mock payments — a narrower fix for a bigger discovery

While verifying whether this feature was safe to test on staging, found that
**staging runs every payment surface against the live PayPal merchant account**
(`PAYPAL_API_BASE` and `NEXT_PUBLIC_PAYPAL_ENV` are Amplify APP-level, not
branch-level, so `staging` inherits the same live credentials as `main`). See
THREAT-065 in threats.md for the full writeup.

Shipped 2026-08-23, scoped to exactly what was asked: `lib/mock-payments.ts`
bypasses PayPal for the Add Student modal only (charge-and-book,
capture-manual-charge, create-manual-charge-order), gated on three independent
conditions so a single misconfigured env var can't fabricate a charge. It
deliberately never creates an `instructor_earnings` row — staging's payout
cron runs on a schedule regardless of trigger mode, and a mock earning would
eventually pay real money to a real PayPal account. Every other payment
surface (booking checkout, merch, team signups, invoices) is untouched and
still charges real cards on staging. Widening this is tracked in the Todoist
maintenance backlog as a deliberately deferred follow-up, not an oversight.

### Instructor charge-and-book — the guarantee is invisible, so it has an invariant

Shipped 2026-08-22. Instructors can add a student to their own class from the
session page, but only by charging a card: `/api/sessions/[id]/charge-and-book`
creates the booking inside the same request as the PayPal capture, and refunds
the capture if the booking step then fails. Managers keep the older pair of
independent actions (`add-booking` + `capture-manual-charge`), which deliberately
allow adding a student without payment.

That asymmetry is the entire feature, and it is invisible on every admin screen:
a booking created without payment looks exactly like one created with it. A
regression — a widened role allowlist, a reordered branch, a swallowed insert
error — would produce free classes that nobody notices.

Migration 0061 adds check #13, `instructor_booking_missing_payment`: active
bookings created on or after 2026-08-22, older than 1h, whose `created_by` is an
instructor and which have no completed payment row.

The date floor was not in the first cut, and it showed. Applied to staging on
2026-08-22 the check immediately reported **20 breaches** — every one a July seed
row ("Mock class for testing — added by staff script") created long before
instructor charge-and-book existed. Production reported 0. Rows that predate the
guarantee cannot be evidence against it, and a critical check sitting permanently
red is the same trap check #6 was scoped to avoid. Floored, staging reports 0. Existing check #2 does not cover this — it is scoped to
`booking_source = 'online'`, while these write `'manual'`, the same source
managers use for legitimate comp bookings. Keying on the creator's ROLE is what
separates "must have been paid" from "may legitimately be free".

Gap worth naming: the invariant catches an unpaid booking, not an *underpriced*
one. Instructors type in their own charge amount, so a $10 charge on a $75 class
is valid data by design. The mitigation is an audit trail, not a check — the
booking's `manual_booking_reason` records the charged amount alongside the
session's list price whenever the two differ.

#### 2026-12-03: instructor free add (migration 0083)

A super admin can switch on "Let instructors add students without payment"
(Settings > General; `system_settings.instructor_free_add_enabled`, off by
default). `/api/customers/[id]/add-booking` then accepts an instructor for their
OWN class with a typed reason. That route, not the hidden button, is the
enforcement point: it re-reads the setting on every request and fails closed.

This deliberately breaks the guarantee above for those bookings, so the invariant
had to learn the difference. Free adds are stamped `bookings.instructor_free_add`
and excluded from check #13; everything else an instructor creates still must
carry a completed payment, so a charge-and-book that skips payment is still
caught. New check #18 (`instructor_free_add_no_reason`, warning) asserts the
audit trail: every free add carries its reason.

Known gap, same shape as the underpricing gap above: the invariant cannot tell
whether a free add happened while the setting was on, because the setting keeps
no history, only who changed it last and when. The mitigation is the stamped
reason on each booking plus the setting's "last changed by" line.

### Team bookings — was invisible, now covered

Shipped 2026-08-17. It takes money via shareable group links and CSV upload.
Through 2026-09-04 it had 3 API routes, 1 public page (`/team/[share_token]`),
1 unit test, and **no admin page anywhere**.

Its one signal, `team_booking_company_no_invoice` in the nightly canary, earned
its place immediately: on its first run it found a $1,200 "Acme Hospital"
company-mode booking on staging with **no invoice ever raised**. But detection
without an alert is not a signal anyone is served by, and that was proven the
hard way on **2026-09-04**, when the same thing happened in **production** —
Bradenton Bay High School, $1,020, class four days out, confirmation email sent,
invoice email never sent. It surfaced only because someone ran the SQL invariant
by hand during daily maintenance.

**The root cause, found 2026-09-05.** Not a team-bookings bug at all.
`createBusinessPayPalInvoice()` read `body.id` off PayPal's
`POST /v2/invoicing/invoices` response. PayPal only returns a top-level `id`
when the request sends `Prefer: return=representation`; its default answer is
the minimal `{ rel, href, method }` shape, where the id is the last segment of
`href`. The header was never sent. So every real invoice creation drew a 201,
found no id, returned "we couldn't create the invoice in PayPal", and left an
**unsent draft on the live merchant account**.

The proof is stark: at the time of the fix the production `invoices` table held
**zero rows**. Not one invoice had ever been successfully created in production,
by any code path — team bookings, accept-teach auto-invoicing, or the admin
Create Invoice form. Team bookings were simply the first path anybody drove hard
enough to notice, and the swallowed-failure design is what kept it quiet.

There was no signal that would have caught this, because every existing signal
watched *data consistency*, and consistently-absent data looks the same as an
idle feature.

**What now exists:**

| Signal | What it does |
|---|---|
| `tests/unit/lib/paypal-invoice-create.test.ts` | 7 tests pinning the PayPal contract: asserts the `Prefer` header is sent, and that **both** response shapes still yield an id, so a merchant account that ignores the header cannot resurrect this |
| `tests/unit/lib/team-bookings.test.ts` (+6) | `ensureTeamInvoice()` short-circuits — an already-linked booking, a per-seat booking, and a booking with no total must never reach PayPal |
| `tests/unit/lib/team-bookings.test.ts` + `team-travel-fee.test.ts` (2026-10-17, +30) | Travel & setup fee on company-paid team classes: it is stored on the session ($65 default, staff-editable, 0 waives it, never stored when employees pay), and the invoice adds it as its own line on top of the flat total or of signups x rate. Verified to fail against the pre-fix code. **Gap:** nothing watches production for a company-paid team class whose session has no fee, so a future code path that skips `createTeamBooking` would drop it silently again. // TODO: add a canary invariant (needs a migration; existing uninvoiced bookings predate the fee and need a backfill first). |
| `tests/unit/lib/session-pricing.test.ts` + `team-bookings.test.ts` (2026-10-06) | Per-seat team price: the class discount is taken off the negotiated rate, and the public link's displayed price comes from the same `applyDiscountPercent()` that checkout charges. Found because two live per-seat bookings had a class discount that neither the link nor checkout honoured, so employees saw and paid the undiscounted rate. Company-paid modes deliberately ignore the discount. **Gap:** no e2e driving link price against the PayPal order amount |
| Cron `retry-team-booking-invoices` (0067) | Daily 13:00 UTC. Retries every breaching booking, so the common case self-heals. **⚠️ Written and applied but NOT YET SCHEDULED in either environment** — see below |
| Email alert | Fires **immediately** at booking time on failure, and daily from the sweep for anything still outstanding. This is the part that was missing |
| Admin surfaces | The signup link and company details now sit on the class's own page (`/admin/sessions/[id]`), with a Copy button and, for company bookings, a Raise invoice action. `/admin/invoices` lists any uninvoiced company bookings above the table with the same retry, and tags raised team invoices so they are distinguishable from ordinary group ones |

**Two deliberate constraints on the automatic retry**, both about not making the
cure worse than the disease:

- `ensureTeamInvoice()` re-reads the booking and stops if `invoice_id` is set, so
  the admin button, the cron, and a double-click cannot bill a company twice.
- The sweep only auto-bills classes that have not already run (7-day grace).
  Billing a company automatically for a class that happened weeks ago is a
  judgement call — it may have been settled off-platform or written off. Older
  bookings stay in the daily digest for a human to action. This also stops stale
  test data reaching PayPal, which matters because **staging runs against the
  live merchant account** (THREAT-065).

A failure that raises the invoice but cannot link it is reported as its own
outcome (`created_unlinked`) and is never retried automatically — that is the
THREAT-059 double-count case, and it needs a person.

**Honest status of the cron, 2026-09-05.** It is written, tested, and its
migration is applied to both environments, but the schedule itself is **off in
both**, so today the live signal is the immediate booking-time alert and the
admin page — not the sweep.

- **Staging: off permanently.** Staging uses the LIVE PayPal merchant account
  (THREAT-065), so a test company booking would have the sweep raise a real
  invoice. Not acceptable while the account is under review for Payouts
  verification.
- **Production: off until two things are true.** The app code has to ship first
  (until then the route 404s, writes no heartbeat, and would show as an overdue
  job in the daily digest); and the Bradenton Bay booking has to be reconciled,
  because **its invoice already exists in PayPal as an unsent draft** — created
  by the very failure this work fixes. Enabling the sweep first would raise a
  second invoice for the same class. Section 3 of migration 0067 is the enable
  step.

### Team bookings — third payment mode and automatic contact link (2026-09-06)

Two changes on top of the invoice work above, both driven by how the feature is
actually sold.

**1. `company_per_signup`, a third payment mode (migration 0068).** The two
original modes forced a bad choice for the common corporate arrangement of "bill
us for however many of our people come": `company` means quoting a flat total on
the phone and eating the difference, and `per_seat` bills the employees rather
than the company. The new mode bills the company `price_per_seat x signups`.

The billable number is **signups, not attendance** (agreed explicitly), counted
as live `bookings` rows carrying the `team_booking_id`, and there is no minimum.
The amount is therefore not knowable until people have signed up, which is why
this mode is invoiced late rather than at creation:

| Trigger | When |
|---|---|
| Nightly sweep (`retry-team-booking-invoices`) | Once the class has **ended**. Skipped silently before that: an uninvoiced per-signup booking is correct, not a breach |
| Raise invoice button | Any time, on the class page or the invoices page. Bills whoever has signed up at that moment |
| Dismiss (2026-12-03, migration 0084) | Manager+ marks a company booking "paid outside the system" with a required reason (Paid by check / Paid in cash / typed). `team_bookings.billing_dismissed_at` then removes it from the invoices band, the retry sweep and canary #8, and `ensureTeamInvoice` refuses it, so the button and both sweeps stop. Undo is on the class page. **Unapplied** to any environment; apply after 0083, which owns the same function |

Two things this mode needed that the flat one did not:

- **A zero-signup outcome that is not a fault.** A class nobody joined owes
  nothing, and a $0 PayPal invoice is invalid anyway. That returns
  `nothing_to_bill`, a distinct status from `not_applicable`, precisely so the
  sweep does not email super_admins about the same empty class every day
  forever. The button treats it the same way: neutral, and it stays clickable.
- **The uninvoiced band had to learn the difference.** `/admin/invoices` only
  lists per-signup bookings once their class is over, and shows their *rate*
  rather than a total, since the total does not exist yet. The band's dollar
  headline deliberately sums flat totals only: adding a rate into that figure
  would state an amount the business is not owed.

Also fixed while in here: `/api/team-bookings/[share_token]/signup` branched on
`payment_mode === "company"` to decide whether an employee pays. Left alone, a
per-signup employee would have fallen through to the paid path and been charged
for a seat their employer is also invoiced for. Both company modes now route
through one `isCompanyBilled()` helper.

**2. The signup link is emailed to the company contact automatically.** It was
previously mailed only to the staff creator, who had to forward it by hand — a
step that can simply be forgotten, with no trace when it is. It now goes to the
contact directly.

The one real constraint is that an instructor-created class is not approved yet,
and an unapproved link **actively refuses signups**. Mailing it on creation would
send contacts to a page that turns their people away, so the send is held and
fires from `approveSession` / `bulkApproveSession` instead. Exactly-once is
enforced by claiming `team_bookings.contact_link_sent_at` with a conditional
UPDATE *before* sending, not by Resend's idempotency key: approve → edit (which
resets the class to `pending_approval`) → re-approve days later would otherwise
mail the same contact twice, and a duplicate to a customer is worse than a missed
one that staff can resend from the class page. A send that demonstrably failed
releases the claim so a later approval can retry.

**Health signals for both:** 12 new unit tests in
`tests/unit/lib/team-bookings.test.ts` (43 total) covering the per-signup
arithmetic including cent rounding, the zero-signup guard, the missing-rate
guard, the still-enforced double-invoice refusal, and the new phone precedence;
plus the two email registries (`emails-render`, `email-send-sites`), which both
failed until the new template and send site were registered — working as
intended.

**Gap, stated honestly:** there is no signal that would catch the contact link
silently never being sent. `contact_link_sent_at` makes it *visible* (the class
page says whether and when it went out), but nothing asserts it. A booking whose
class is approved and imminent with `contact_link_sent_at` still null is a clean
SQL invariant and is the obvious next addition. `// TODO:` noted here rather than
in code, since it belongs to the canary, not to a function.

**Still open:** the `invoices` table having been empty means no invoice has ever
been marked paid in production either, so the PayPal paid-invoice webhook is
still completely unexercised against real data. That is gap #3 below and is
unchanged by this work.

**Also still open:** production `team_bookings` row
`67abad1b-8aba-4d8b-92ee-8e926b95e7d9` (Bradenton Bay, $1,020) still has
`invoice_id = null`. The company was invoiced outside the system, so the money is
not at risk, but the SQL invariant will keep reporting it until the row is
reconciled. That is a data task, not a code one.

### Team bookings — unrestricted editing, with a notification in place of re-approval (2026-09-06)

Editing an ordinary class after it's approved resets it to `pending_approval`
and pulls it off the public schedule until a manager re-reviews it — the
review step exists because the public sees the listing. Team-booking classes
are never on the public schedule, but `updateSession()` applied the same reset
to them anyway, and enforced the stricter instructor rule on top of it
("approved sessions can only be edited by a manager"). In practice that meant
an instructor managing their own company relationship could not correct a
typo'd date or swap the certification without a manager stepping in, and doing
so would have silently closed the live signup link.

Both are now conditional on whether the session carries a team booking.
`updateSession()` looks up `team_bookings` for the session in the same query
that already fetches `approval_status`, and when one exists: the instructor
"not yet approved" gate is skipped (own-session and no-self-reassignment still
apply), and the approval-reset-on-edit step is skipped entirely, so the link
never goes dark. The client-side warning modal that used to say "this will
reset approval and pull it off the schedule" is suppressed for the same reason:
it would otherwise tell the editor something false.

**The tradeoff, and what replaces it.** Removing the re-approval checkpoint
removes the one thing that would have caught someone signed up for a class that
just quietly became a different class. `notifyTeamClassUpdated()` is the
replacement: whenever a save changes the class type, start time, end time, or
location on a team-booking session, every currently active attendee (their
`bookings` row, not cancelled) gets emailed the corrected details immediately.
Capacity, discount, and notes don't trigger it — those don't change what
someone signed up for.

Deliberately best-effort and per-attendee, not a single batch email: one
attendee's send failing does not abort the rest of the loop, and the edit
itself is never rolled back or reported as failed if a notification does not
go out — the class_sessions write already succeeded by that point.

**2026-09-07 — closed the silent-failure gap.** The first cut of this feature
shipped with a known hole: a missing address or a rejected Resend send was only
`console.error`'d, which CLAUDE.md §6 explicitly disqualifies as a health
signal ("an admin page where someone *could* notice is not a health signal").
Nothing would have told anyone that an attendee never learned their class
changed.

`notifyTeamClassUpdated()` now tracks every attendee it could not reach — no
email on file, or `sendEmail()` came back `{ sent: false }` — and if that list
is non-empty, immediately emails every active super_admin
(`notifyTeamClassUpdateFailed()`, `teamClassUpdateFailedAdminEmail`) naming
who was missed and why. There is deliberately no retry: a second automated
attempt at the same address that just failed is unlikely to succeed, and the
actual fix is a human calling or texting the person directly, which the alert
is written to prompt.

**Health signal:** `tests/unit/lib/team-bookings.test.ts` (50 total) covers
both the happy path and the failure path for `notifyTeamClassUpdated` — no-op
when Resend isn't configured, no-op with zero active attendees, one email per
attendee carrying the NEW class details, a missing-email attendee now
triggers the admin alert (not just a skip), a Resend rejection triggers the
same alert naming the right person and reason while leaving successful sends
out of it, the alert itself no-ops cleanly when there are no super_admins to
reach, and a lookup failure resolves without throwing. `emails-render` and
`email-send-sites` both caught the new template and send site as intended
(failed until registered).

**Gap, stated honestly:** the alert email to super_admins is itself sent
through the same best-effort `sendEmail()` and is not independently retried or
invariant-checked — if Resend is down for everyone, both the attendee
notification and the alert about it can fail together. This is the same
stopping point every other admin-alert path in this file accepts (e.g.
`notifyTeamInvoiceMissing`), rather than building a self-referential alert on
the alert. A full fix would be an infrastructure-level Resend health check
shared across every feature that alerts, not something scoped to team
bookings.

---

## Operations

| Feature | U | E | C | A | I | M | Verdict |
|---|---|---|---|---|---|---|---|
| Sessions & scheduling | ✅✅ | ○ smoke | ✅ | ✅ | ✅✅ | — | Cron covers unclaimed escalation only. 2026-09-15: escalation digest now skips cancelled sessions with zero active bookings (was emailing super_admins about empty classes with no one to teach); unmarked rather than filtered so a later booking still triggers escalation |
| **Class time correctness** | ✅✅ | — | — | ✅ | — | — | ⚠️ Unit-only; call-site gap fired 2026-08-23 — see note below |
| **Open-class offers (cancel / customer-class-request)** | ✅✅ | — | ✅ | ✅ | ✅ | — | 2026-12-09 (branch CancelEmptyClassFix, migration 0085). Only classes with students are an opportunity (`lib/session-students.ts`: an active booking OR an unpaid group invoice with students, one definition shared by the cancel route, escalation cron, dashboard widget, session page and claim route), and offers only reach staff qualified for the class type (`lib/teaching-tags.ts`: tags bls, acls, pals, super; acls and pals cover bls, every tag covers super, super covers only brand classes; no tags saved means bls; tags live in a service-role-only table, not on `profiles`, because of THREAT-071; set from Change Role on the Staff page, shown on the Directory). Outcome-level unit tests assert who is emailed (empty class: nobody; ACLS class: not BLS-only staff, never the canceller; unpaid group invoice counts) and that `/claim` and `/accept-teach` reject the unqualified before touching the session. New health check #19 (`class_type_qualification_mismatch`, warning) catches an ACLS or PALS class type left requiring a lower tag. **Gaps:** no browser e2e of the widget/banner; migration 0085 must be applied BEFORE the code deploys (the code selects `class_types.required_tag`; the session detail query fails outright without it, the same way a missing column took session pages down on 2026-09-08); admins can still assign any instructor to any class from the session edit form (tags gate offers and claims only); which class types are Super Hero CPR brand classes is set by hand in Settings (none are set by the migration); adding a tag needs a developer (new migration loosening two CHECK constraints plus one edit to `lib/teaching-tags.ts`); tag changes keep no history beyond `granted_by`/`granted_at` on current rows; tags, not the role, decide offers and claims (`OFFER_ROLES` in `lib/teaching-tags.ts`); inspectors are now in `TEACHING_ROLES` so they get the instructor tools, and every check that limits "an instructor" to their own records goes through `isInstructorLevel()` (instructor + inspector), enforced by a source scan in `role-groups.test.ts`; inspectors show in instructor pickers and the public team page only once tagged (`withoutUntaggedInspectors`); not exercised: the instructor dashboard and My Class Sessions pages as an inspector in a browser, and a real claim then grade/payout by an inspector; a customer-class-request session that an instructor cancelled after accepting shows both banners (pre-existing, not changed) |
| Class requests | — | — | — | ✅ | — | — | No test of any kind |
| **Class finder walkthrough** | ✅✅ | **● outcome** | — | ✅ | — | — | ✅ Shipped 2026-09-08. Every branch asserted to its terminal destination; the course name only renders when a mapped slug resolved against the live catalog, so slug drift fails the suite. See note below |
| **Home-base venue requests** | ✅ | **● outcome** | — | ✅ | ✅ | — | ✅ Shipped 2026-09-08 (migration 0069, staging only). A DB CHECK constraint makes the wrong shape unrepresentable; an outcome e2e drives the real submit-then-approve flow. See note below |
| **Rollcall / check-in** | ✅✅ | **● outcome** | ✅ | ✅ | — | — | ✅ **The one feature tested properly** — asserts `roster_record` confirmed and realtime broadcast. 2026-09-04: wired the branded welcome email (`rollcallWelcomeEmail`, previously dead code — dropped in a 2026-07-15 refactor) into `checkin-by-profile`, fired only on first confirmation, not the idempotent re-check-in path; covered by `tests/unit/api/rollcall-checkin-by-profile.test.ts`. 2026-12-24: an email corrected at check-in now updates the login email too (it only changed the profile before); covered by the same unit file, and the nightly `profile_auth_email_mismatch` invariant catches drift. 2026-11-14: removed the 30s/45s `router.refresh()` timer polls from the check-in display and SessionDetailClient (one browser made ~2,600 requests in a 2h class on 2026-11-11). Live updates now come from the broadcast alone, with catch-up refreshes on reconnect and tab return, a Live/Not live indicator, and a Refresh button that resubscribes and re-reads the roster; `tests/unit/lib/use-rollcall-live.test.tsx` asserts no timer refresh, debounced coalescing, catch-up, and reconnect. Gap: nothing detects a healthy socket where the server-side `httpSend` failed (the button is the recovery), and the browser reconnect path is unit-tested with a fake channel only, not e2e. 2026-11-30: super admins can open the check-in QR display on any class with an instructor; the page always shows the CLASS INSTRUCTOR's code, renews it on load when stale (`ensureCurrentAccessCode`), and hides Get new code from anyone but that instructor. Outcome e2e `tests/e2e/rollcall-display.spec.ts` (admin project): super admin clicks Show QR Page on a seeded class with yesterday's code, asserts the instructor's DB code was renewed to exactly the displayed code, the super admin's own code is unchanged, and verify-code maps the displayed code to that class; `tests/unit/lib/access-code.test.ts` covers the renew/leave-alone/failure paths. Written but not yet run (Nate is running it) |
| Roster upload / submit | ✅ | ○ lookup | — | ✅ | — | — | Parse tested; submission path not |
| Enrollware integration | ✅✅ | ○ smoke | — | ✅ | — | ✅ | Import auto-click + cert-issued-on + price-vs-UpdatePanel guard + auto-submit on Mark-as-submitted, all 2026-08-24; unit coverage for all four |
| **Student documents / photos** | — | — | ✅ | ✅ | — | — | Bookmarklet injects merged PDFs into Enrollware via AjaxUpload1; cron purges DB rows at 30 days; S3 lifecycle rule handles file expiry |
| Certifications | ✅ | ○ smoke | ✅ | ✅ | ✅ | — | Cron sends reminders; issuance untested |
| Grading / CCF | ✅ | — | — | ✅ | — | — | 2026-10-06: grade route has unit tests for the ownership rule (own class allowed, other's class 403 with no write); CCF route and grade values untested |

### Class finder walkthrough (added 2026-09-08)

`/find-a-class` walks a visitor to the course they need and hands off to either
`/book?class=<slug>` or `/request-class`. The decision table is
`apps/web/lib/class-recommendations.ts`; the page guide is
[`PageGuides/find-a-class-page.md`](PageGuides/find-a-class-page.md).

**The failure mode worth watching is a wrong answer, not a crash.** Recommending
Heartsaver to someone whose employer requires BLS produces a card their hospital
will reject, and neither they nor we find out until they are turned away. The
unit tests therefore assert the clinical branches specifically, not just that
something is returned.

**The second failure mode is silent orphaning.** Courses are matched by slug
derived from `class_types.name`, which staff edit in the admin. A rename would
point a mapping at nothing. Mitigations, in order:

1. Each course lists known name variants and resolves to the first that exists.
2. If none match, the result panel degrades to the request path rather than
   rendering a broken card.
3. `tests/e2e/find-a-class.spec.ts` asserts the course *name* renders, which is
   only true when a slug matched a live, active class type.

That third signal is real: on its first run it caught production and staging
having genuinely different course names (`Basic Life Support (BLS) Renewals`
versus `Basic Life Support (BLS)`), which is what motivated the variant lists.

Not covered: nothing measures whether the walkthrough actually reduces phone
calls. That is the point of the feature and it is currently invisible. If call
volume matters, instrument which recommendation each visitor lands on.

### Home-base venue requests (added 2026-09-08)

`/request-class` now offers two venue shapes (`class_requests.venue_mode`,
migration 0069): a customer's own address (unchanged), or one of our own
`is_home_base` locations — picked from a city dropdown, no $65 travel fee,
street address never sent to the browser. `locations.is_home_base` was also
widened from "exactly one" to "any number", since instructors who teach from
home each mark their own address.

**The failure mode that matters is silent data corruption, not a crash**, and
the primary defence is a DB constraint rather than a test:
`class_requests_venue_shape_check` makes the two shapes mutually exclusive at
the row level — a `home_base` row physically cannot carry a `venue_name`, and
a `customer_venue` row cannot omit one. A bug that tried to write the wrong
shape fails the insert loudly instead of leaving a row that later code
mis-renders.

The second risk is the approve route creating a duplicate location instead of
reusing the customer's chosen home base — silently multiplying near-identical
"Tampa" locations over time. Covered by an outcome e2e
(`tests/e2e/request-class-venue.spec.ts`) that submits a real home-base
request as an authenticated customer and asserts `travel_fee = 0` and
`venue_mode = 'home_base'` on the resulting row via a direct DB read, the same
pattern as `rollcall.spec.ts`. The admin-side reuse-not-duplicate behavior
(approve route) is exercised by inline logic review rather than its own e2e —
an honest gap, not a covered one: driving Approve end-to-end needs an
authenticated manager session this suite doesn't currently have.

Applied to staging only (migration 0069). Production is also missing 0068
(team booking per-signup, unrelated, pre-existing) — both are pending
promotion, not part of this change.

### Class time correctness (added 2026-08-22)

Class times are stored as **floating wall-clock values**: the time the instructor
typed is stored literally and read back verbatim everywhere, with no timezone
conversion. The contract lives in `apps/web/lib/business-time.ts`; migration
`0060_floating_session_times.sql` converted the existing rows.

This exists because a customer reported a booking-confirmation email showing
1:00 PM for a 9:00 AM class. `/book` rendered in the student's browser (Eastern)
while the email rendered on a UTC server — same formatting code, four-hour
disagreement.

**Signal:** `tests/unit/lib/business-time.test.ts` (22 tests). They assert exact
wall-clock strings ("9:00 AM"), which only hold while the helpers pin UTC — so a
regression that reintroduced a timezone conversion fails them.

`pnpm test:unit:tz` re-runs that file under five process timezones (UTC, Eastern,
Pacific, Tokyo, Sydney) and is the sharpest version of the check: the original bug
was precisely that the same code gave different answers in the browser and on the
UTC email server. Verified passing in all five on 2026-08-22. **This is not wired
into CI** — it is a command someone must run.

**The gap was not theoretical — it fired (2026-08-23).** The floating-time
migration fixed the two class pickers in `lib/enrollware-bookmarklet.ts` and
missed `fillClassForm`, the function that writes the date and time *into
Enrollware*. It still used `getHours()`, so an Eastern instructor submitting a
9:00 AM class filled Enrollware with 5:00 AM, and an evening class could land on
the wrong calendar date. Every unit test passed the whole time. Fixed by moving
that block to the `getUTC*` getters.

**Signal added for it:** `tests/unit/lib/enrollware-bookmarklet.test.ts` now runs
the generated script against a fake Enrollware class-edit DOM and asserts the
values that land in the form fields — an outcome assertion, not a string match.
It is in `pnpm test:unit:tz`, so it runs under all five timezones; it fails
against the pre-fix code (`expected '05:00' to be '09:00'`).

**Honest gap:** still unit-only, and now covers exactly one call site. The unit
tests prove the helpers are correct and that the Enrollware fill uses them;
nothing asserts the *other* call sites do. Another one that hand-rolls
`toLocaleTimeString` without `timeZone: "UTC"` would be wrong and silent in the
same way. Two things that would close it:

- `// TODO:` An outcome e2e test that books a session and asserts the time shown
  on `/book`, on the confirmation page, and in the captured email body all match
  the time the session was seeded with.
- `// TODO:` A lint rule banning bare `toLocaleTimeString`/`toLocaleDateString`
  on a `starts_at`/`ends_at` value outside `lib/business-time.ts`.

Neither is built. Until one is, the coverage here is "the helpers are right, and
the Enrollware fill uses them", not "the app uses them everywhere". The lint rule
is the higher-value of the two — it is the only option that scales to call sites
nobody thought to test.

**A second one fired in the same file (2026-08-24): the price field.**
`mainContent_price` lives inside `mainContent_UpdatePanel2`, Enrollware's only
UpdatePanel. Every async postback that panel serves — Course change, Location
change, the assistant BsmSelect widget, the student Import button — re-renders it
and **replaces the price input node** with one carrying Enrollware's own catalog
price, `$0.00` for courses priced only in SuperheroCPR. A single write is
therefore always temporary.

That made the bug expensive rather than cosmetic. `fillClassForm` wrote the
price, then dispatched a `change` event on the assistant widget a few lines
later — so the bookmarklet wiped its own price, and whatever was on screen when
the instructor clicked "Update Class" is what got saved. Instructors were saving
$75 classes at $0. It also burned three failed fix attempts, two of which
targeted code paths that cannot run: "Update Class" is a native `<input
type="submit">` with `clientSubmit: false`, so it fully navigates and destroys
any MutationObserver watching for the result.

**Fixed in two halves, because there are two different failure modes.** Partial
postbacks are handled by a single writer (`applyPrice`) re-invoked via the
PageRequestManager's `endRequest` event, which fires once the replacement node is
in the DOM. Verified against the live site: price reverted `75 → $0.00` on a
postback, and held with the guard installed.

That was not sufficient. "Update Class" and Enrollware's student Import are
native form submits — the page navigates and the script is discarded, so *no*
in-page handler can restore anything. The price is therefore also persisted to
sessionStorage and re-applied at startup, ahead of the class-list fetch, so every
tap of the bookmark restores it on whichever page the instructor landed on. The
stored value is cleared for `$0` class types so a previous selection cannot leak
into a free class.

It is written as `"$75.00"`, matching what Enrollware renders into the field.
Submitting an untouched form posts their own `$0.00` back successfully, so
currency format is guaranteed to survive their parser. `Number().toFixed(2)` also
normalises the numeric-as-string price Supabase returns (`"75.00"`).

**Signal added for it:** five tests in
`tests/unit/lib/enrollware-bookmarklet.test.ts`. Two stub `PageRequestManager`,
replace the price node the way ASP.NET does, and assert the value survives —
repeatedly, since four controls can each fire a postback. Three more rebuild the
DOM and re-evaluate the script the way a navigation does, asserting the price is
restored from sessionStorage. All were confirmed to fail against the pre-fix code
rather than passing vacuously. Further tests assert a `$0` class type does *not*
clobber the value Enrollware rendered.

**Honest gap:** unit-only, against a hand-built stub of Enrollware's UpdatePanel.
If Enrollware changes which controls trigger a refresh, or moves the price field
out of the panel, these tests keep passing while the real page breaks. Nothing
here observes the live site.

- `// TODO:` No signal exists for whether a class actually *lands* in Enrollware
  at the right price. That is the outcome that matters and it is entirely
  unmonitored — the integration is a browser-side form fill against a third party
  with no API, so failure is silent until an instructor notices a $0 class.

**Third change to the same file (2026-08-24): "Mark class as submitted" now
auto-submits the roster.** Previously this button only called
`/api/enrollware/mark-submitted` (SuperheroCPR bookkeeping) — the instructor
still had to separately click Enrollware's own "Import Students" button to
actually import the file. That is now automatic: `__SCPR_MARK_DONE` clicks
`mainContent_impUploadBtn` itself once our own API call succeeds.

Verified live before writing it: `mainContent_impUploadBtn` is in
`PageRequestManager._postBackControlIDs`, not the async list — it is a full-page
form submit, same as "Update Class". That ordering constraint is why the
sequence is markSubmitted() first, then the click: the click navigates the
browser away, which can abort an in-flight fetch to our own API.

The auto-click is conditional on `injected` (whether the xlsx file was
successfully attached earlier in the flow). If injection failed, the instructor
already sees a manual-download fallback; auto-submitting an empty or missing
file in that case would silently create a class with zero students instead of
failing loudly, so the guard leaves it to the instructor and shows a warning
instead.

**Signal added for it:** two tests in
`tests/unit/lib/enrollware-bookmarklet.test.ts` (`Mark class as submitted —
auto-clicks Import Students`) — one asserts the button is clicked and the
session is cleared when injection succeeded, the other asserts it is *not*
clicked when injection failed. Confirmed the first fails against the pre-fix
code (`1 failed | 23 passed`) rather than passing vacuously.

**Honest gap:** same limitation as the price guard above — this proves the
*click* happens, not that Enrollware's server accepts the import. If Enrollware
ever renames `mainContent_impUploadBtn` or adds a confirmation step before the
real submit, this fires a click that does nothing and the instructor would see
no import happen with no error surfaced. Covered by the same open TODO above:
nothing observes whether the class lands in Enrollware correctly.

---

### Student documents / photos (migration 0062 + 0063)

Instructors/managers upload photos (certification cards, etc.) per student on
`/admin/sessions/[id]`, stored in S3 under `student-documents/`. The Enrollware
bookmarklet fetches a per-student merged PDF from `/api/enrollware/session-documents`
and uploads them into Enrollware's Documents widget, then injects the student XLSX.
HEIC is converted to JPEG at upload time; WebP is converted at merge time. Both
fetches run in parallel, so no extra wall-clock time is added.

**Ordering is load-bearing, and cost three failed attempts to get right.** Measured
on the live site with the widget instrumented:

```
uploadStart        pending 2→1   ← 'pendingState' means QUEUED, clears as each file starts
uploadComplete ×2
PRM beginRequest   t=9911ms      ← the widget's own postback opens
uploadCompleteAll  t=9912ms      ← fires INSIDE that postback
PRM endRequest     t=10157ms     ← postback closes, UpdatePanel re-renders
(16s later)        QueueContainer still holds all items — it is never emptied
```

Two consequences, each of which shipped as a bug first:

1. Writing the XLSX on `uploadCompleteAll` loses it — the re-render ~250ms later
   discards it. This was the "student import is being cleared" report.
2. Waiting on the queue DOM never completes. `pendingState` is already 0 before the
   batch finishes, and `QueueContainer` is never emptied (`clearFileListAfterUpload`
   is false), so a DOM wait hangs to its timeout. This was the "documents are not
   being uploaded" report.

The working approach drives `Sys.Extended.UI.AjaxFileUpload.Control` through its own
API — `startUpload()` plus `add_uploadCompleteAll` — and then waits for
`PageRequestManager.get_isInAsyncPostBack()` to go quiet before touching the DOM.
Verified end to end against live Enrollware: 2 documents uploaded, XLSX injected,
still present 4s later.

**Signals added:** `tests/unit/lib/enrollware-bookmarklet.test.ts` gains a fake
AjaxFileUpload control replaying that exact timeline and asserting the XLSX is never
written while a postback is open — confirmed to fail when `settleThen` is removed.
Plus a `new Function(SOURCE)` parse test: the script is built from one large template
literal, and a stray `\'` once emitted a bare apostrophe that killed the whole IIFE
with a SyntaxError, taking the bookmarklet down entirely with no visible clue.

**Storage lifecycle:** 30-day S3 lifecycle rules are set on both
`superherocpr-assets-prod` and `superherocpr-assets-staging` (prefix
`student-documents/`) — objects expire automatically at day 30 with no code
involved. Migration 0063 adds a matching daily cron (`purge-expired-student-documents`,
02:00 UTC) that deletes DB rows older than 30 days, reporting to `cron_run_log`
so it appears in `cron_health()`.

**Why no invariant is needed, not just missing:** `student_documents` requires
exactly one of `booking_id` / `roster_record_id` via a CHECK constraint, both
`ON DELETE CASCADE`. An orphaned or dual-owned row is not possible to write, not
just unlikely.

**Honest gap:** Upload/delete errors surface directly in the modal to the actor.
No automated test of the S3 round-trip exists, matching precedent in this file
(`removeBookingFromSession`, `updateSession`, `setSessionAddons` — none tested
today). The cron provides a health signal for the cleanup path but not for upload.

- `// TODO:` If this feature gets used heavily, an outcome e2e test (upload a
  fixture file, assert the S3 object exists and the modal shows it) would be the
  right signal — same shape as `rollcall.spec.ts`.

---

## Communications

| Feature | U | E | C | A | I | M | Verdict |
|---|---|---|---|---|---|---|---|
| **Transactional email (Resend)** | ✅✅ (173) | — | ✅✅ | — | — | ✅✅ | Reworked 2026-09-02; test coverage built out 2026-09-04. All 52 send sites go through `lib/send-email.ts`. Three layers now: (1) `send-email.test.ts` — 22 tests on the wrapper's guards, retry policy and resolved-error handling; (2) `emails-render.test.ts` — all 36 templates rendered full **and** with every optional field null, asserting no `null`/`undefined` leakage, no entities or newlines in subjects; (3) `email-send-sites.test.ts` — an inventory of all 52 send contexts that **fails if one is deleted or moved**, which is the exact failure that lost the rollcall welcome email for seven weeks. On top of that, 34 of the 52 sites have runtime tests proving the send fires under the right conditions and stays silent under the wrong ones. The weekly credential probe still verifies the API key and sending-domain status — **plus** two cron jobs that fail loudly when mail is broken (see below) |
| Contact form / Zoho | ✅✅ | ○ validation | ✅ | ✅ | — | — | Was "token can be revoked with no signal". The probe now exchanges the refresh token weekly and alerts if Zoho refuses it |
| Daily summary email | — | — | ✅✅ | ~ | — | — | Its arrival was the only signal. Since 2026-09-02 the route returns **500 when the digest reaches zero recipients**, so a broken mailer registers as a failed heartbeat and surfaces as an overdue job — no longer dependent on someone noticing an absence |
| Social feed | ✅ | ○ presence | ✅✅ | ✅ | — | — | Dead FB token → 200 + empty cache. Refresh cron, **plus** weekly `debug_token` liveness check |
| **Third-party credentials** | ✅ (22) | — | ✅ | — | — | — | New 2026-08-20. Weekly probe of 5 credentials; 502 on failure escalates through `cron_health()` into the digest |

### Transactional email — one delivery path, and a failure that escalates without email (2026-09-02)

Email had a credential probe but no signal that *sends* were working, and the
send sites themselves were inconsistent in a way that hid failures. Three
concrete defects were live in production:

- **Two sites had no error handling at all.** `POST /api/customers/create` and
  `POST /api/emails/welcome` awaited `resend.emails.send(...)` bare — no
  `.catch()`, no result check, no log. An admin created a customer, the setup
  email failed, and nobody — admin, customer, or CloudWatch — learned anything.
- **`.catch()` does not catch a Resend failure.** The SDK **resolves** with
  `{ data: null, error }` on API rejections. Roughly a dozen sites attached only
  `.catch()`, which sees network throws alone, so every bad address, quota
  breach, and rejected key was swallowed silently.
- **`RESEND_FROM_EMAIL` was asserted, not checked.** `process.env.RESEND_FROM_EMAIL!`
  appeared at nearly every call site and was guarded at two. Dropping that one
  Amplify variable would have failed every email in the system at once.

All ~35 call sites now route through **`lib/send-email.ts`**, which guards both
variables, inspects `result.error`, retries transient failures (429/5xx/network)
under a stable idempotency key so a retry cannot double-send, and **never
throws** — so a mail failure still cannot abort a committed booking or payment.

The design rule, and why the probe alone was not enough: **a broken mailer must
not be reported by email.** That is circular — the alert travels the exact path
that is down. So two cron routes now fail loudly instead:

- `POST /api/admin/daily-summary` returns **500** when the digest reaches zero of
  its recipients.
- `POST /api/certifications/send-reminders` returns **500** when Resend is
  unconfigured, instead of the old `{ count: 0 }` — which was indistinguishable
  from "no certifications were due."

Both are wrapped by `withCronHeartbeat`, so a failure writes `ok=false` and
`cron_health()` reports the job overdue in the digest's existing cron banner.
The escalation path is the database, not the inbox.

One data-loss bug fell out of the same review: `send-reminders` stamped
`last_reminder_sent_days` **before** checking whether the send succeeded. Because
the SDK resolves on error, a failed send still marked the milestone as reminded,
and the next run skipped that customer — permanently suppressing their 90/60/30/7-day
notice. The stamp now happens only after a confirmed send.

---

## Platform

| Feature | U | E | C | A | I | M | Verdict |
|---|---|---|---|---|---|---|---|
| Auth / roles / RLS | ✅✅ | ● redirects | — | ✅ | — | ✅ | Redirect assertions are real; quarterly RLS review |
| **Staff self-service account** | ✅✅ | — | — | ✅ | ✅ | — | Invariant #14 catches profiles/auth email drift — see note below |
| Blog / SEO | — | — | — | ✅ | — | ✅ | No test; quarterly Lighthouse |
| Analytics | — | ○ smoke | — | ✅ | — | — | — |
| File uploads / S3 | — | — | — | ~ | — | ✅ | Weekly bucket-size check only. Turbopack breaks all S3 routes — a known live footgun |
| **Instructor walkthroughs (How-To Guides tab)** | ✅✅ | — | — | ✅ | — | — | Three tours shipped (create-session, team-booking, add-student); TourButton logic unit-tested; no outcome e2e yet, see note below |
| **Staff Directory** | ✅✅✅✅✅✅✅✅✅✅✅✅✅ | — | — | ✅ | — | — | Added 2026-09-22 (migrations 0070/0071, staging only). Read-only internal contact page: classes-taught list, plus a per-person email override for hiding a real address; see note below |
| **Admin dark theme** | ✅✅✅ | ● leak guard | — | ✅ | — | — | Added 2026-10-10. Opt-in, admin-only. Source-scan unit tests fail if a dark class reaches `<html>`/`<body>`, if the root layout regains a theme script, if a CSS rule escapes the `.admin-theme` wrapper, or if a colored text class has no dark rule. The e2e leak guard asserts customer pages render light with every storage key set and with OS dark on. See note below |
| **Manager / instructor parity** | ✅✅ | — | — | ✅ | — | — | Added 2026-10-06. Managers get every instructor capability. A source scan fails the suite if any role gate admits instructors but not managers; route tests drive grading and rollcall code verification as a manager. No outcome e2e: there is still no staff-role Playwright fixture. See note below |
| **Staff What's New (changelog)** | ✅✅✅ | — | — | ✅ | — | — | Added 2026-10-15 (migration 0079, applied to staging and production 2026-10-15). Unit tests pin the logic and, more importantly, the content: the suite fails if package.json reaches a new x.y.0 with no changelog entry, if entries are out of order, malformed, or name a role that does not exist. Route and component tests assert what is written and when. No outcome e2e: there is still no staff-role Playwright fixture. See note below |

### Admin dark theme (added 2026-10-10)

Dark mode used to be one global switch: a script in the root layout put a `dark`
class on `<html>`, so a staff member turning it on also darkened the public site on
that device, including the customer `/rollcall` page (dark canvas, light-designed
content). It is now confined to the `.admin-theme` wrapper that
`app/(admin)/layout.tsx` renders, driven by `app/(admin)/admin-theme.css`, which
re-declares Tailwind's palette variables inside that wrapper. The preference key is
`admin-theme` (`light` | `dark` | `system`), deliberately not the old `theme` key, so
nobody is switched on by a stale value.

**Signal:** the failure mode is silent leakage onto customer pages, so the guards
target that. `tests/unit/lib/admin-theme-css.test.ts` is a static scan (no dark
classes on the document, no theme script in the root layout, the theme attribute is
only set by `AdminThemeScope`, every CSS rule is wrapper-scoped, the light island
restores every overridden variable, every `text-<hue>-500..900` class in the admin
has a dark rule). `tests/e2e/admin-theme.spec.ts` is the outcome check: it plants the
old and new storage keys and asserts `/`, `/rollcall`, `/find-a-class` and `/signin`
still compute a white body, no theme wrapper, `color-scheme: normal`, also with the
OS set to dark. `tests/unit/lib/admin-theme.test.ts` executes the inline
flash-prevention script against the parse/resolve helpers.

**Gap:** nothing asserts how the admin looks in dark. Contrast and layout were checked
by eye on a preview page, not per real admin page, and there is no staff-role
Playwright session to automate it. Parts that stay light on purpose: the check-in
projector screen, the cert card previews, and the PayPal card fields.

### Manager / instructor parity (added 2026-10-06)

Managers teach classes, so they must have everything an instructor has plus
their own manager permissions. Before this change every instructor feature was
gated on a hand-written `["instructor", "super_admin"]` list, and managers were
silently left out of each one: grading, CCF, student verification, customer
info, additional hours, session invoices, Payout Settings, the payout banner,
the Rollcall sidebar link, and the instructor dashboard and settings tabs. Worst
of all, `POST /api/rollcall/verify-code` filtered out manager codes, so students
in a manager-taught class were told their code was wrong. Payouts themselves
were never role-filtered: production's manager already had earnings accruing.

Instructor gates now use `TEACHING_ROLES` / `isTeachingRole()` /
`canUseInstructorToolsOn()` from `lib/auth/view-as-constants.ts`. Instructor-only
tools that managers never had (grading, CCF, invoices...) are scoped to the
manager's **own** classes, exactly like an instructor; only super admins act on
anyone's class.

| Signal | What it does |
|---|---|
| `tests/unit/lib/role-groups.test.ts` | Scans `app/`, `lib/`, `components/` and fails on any line naming `"instructor"` and `"super_admin"` without `"manager"`, or any role list admitting instructors but not managers. Run against the pre-change code it flags all 19 original gaps. Plus the ownership matrix for `canUseInstructorToolsOn` |
| `tests/unit/api/manager-teaching-parity.test.ts` | Drives `PATCH /api/sessions/[id]/grade` as a manager (own class: grade written; other's class: 403, nothing written) and `POST /api/rollcall/verify-code` with a manager's code (accepted) |

**Resolved 2026-11-30:** the nightly `regenerate_instructor_access_codes()` cron
(migrations 0006/0057) is removed by migration 0082. It ran at 00:00 UTC, i.e.
7 pm Eastern (8 pm in summer), and silently killed every code on screen during
evening classes, while its own code was already stale by morning. Codes are now
created only on demand through `ensureCurrentAccessCode()` (dashboard and
check-in display load) and `refresh-my-code`, which treat every teaching role
alike, so the manager gap it had is gone with it.

**Sidebar grouping (2026-10-10).** Section headers used to hang off one item each
(Blog carried "Engagement", Analytics carried "Management"), so managers, who cannot
see those items, lost the headers and saw Contact, Directory and Settings listed under
"Financial". Headers are now derived per role in `lib/admin-nav.ts`, and
`tests/unit/lib/admin-nav.test.ts` pins the exact menu for every role plus the
hidden-first-item case that caused the bug.

### Staff What's New (added 2026-10-15)

Staff had no way to learn that something changed. `/admin/whats-new` lists
plain-English entries from `content/changelog.ts`, grouped by the app version in
`package.json`, filtered to the viewer's effective role. The sidebar shows an
unread count. Opening the page calls `POST /api/profile/whats-new-seen`, which
sets `profiles.whats_new_seen_version` (migration 0079) to the newest version in the
server's own changelog. The version never comes from the request.

Entries live in the repo, not the database, so an entry ships in the same merge as
its feature and cannot appear on production before the feature does. The cost is
that fixing a typo needs a deploy.

**Signal:** the failure mode of a changelog is going stale, so the guard is on the
content, not the page. `tests/unit/lib/changelog.test.ts` fails the suite if the
version in `package.json` is a minor or major release (`x.y.0`) with no entry, if any
entry is dated for a version the app has not reached, or if the list is unsorted,
malformed, or uses a role that does not exist. Patch releases may have no entry on
purpose. CLAUDE.md rule 14 is what makes writing the entry part of every task.

**Failure containment:** `loadWhatsNewState` swallows its own DB errors and reports
"nothing unread", because it runs inside the auth-guarded admin layout. So a deploy
without migration 0079 (now applied to both environments) could not break the admin area;
the badge would just stay hidden and the save would return a 500 that the page ignores. A person who has never
opened the page (null column) sees only entries released after their account was
created as unread, not the whole history.

**Gaps:** the page has not yet been checked in a browser. Backfilled entries (1.0.0 to 1.7.0) were reconstructed
from git history and each filed under the first version bump at or after the work
landed, so a few dates are approximate.

### Staff self-service account (added 2026-08-28)

The Account tab on `/admin/settings` lets staff change their own name, phone,
login email, and password via `PATCH /api/profile/self-update`. It joins the
existing super-admin-only `PATCH /api/staff/[id]/update` as the **second** route
that writes an email address to two tables at once — `public.profiles.email` and
`auth.users.email` — because the site treats the contact address and the login
address as a single value.

**Why that needed a signal.** Both routes roll the profiles write back if the
auth write fails, but that rollback is ordinary code that can regress, and the
resulting split is completely silent: the person keeps signing in with the old
address while `/book` and every confirmation email show the new one, because
those read `profiles`. No screen in the app compares the two. A support ticket
months later ("I can't log in with my new email") would be the first symptom.

**Signals added:**

- **I — invariant #14** `profile_auth_email_mismatch` (migration 0065). Joins
  `profiles` to `auth.users` and counts case-insensitive disagreements. Runs in
  the nightly canary with the other thirteen. Verified on apply: production 14
  checks / 0 breaches; staging 14 / 1.
- **U** — `tests/unit/lib/verify-password.test.ts` covers the shared
  `verifyPassword` gate that stands in front of every email and password change:
  wrong password, credentials resolving to a *different* account (the check that
  stops one user authorizing a change to someone else's row), and the
  privileged-anon-key refusal.

**Known non-zero on staging.** Check #14 reports 1 breach on staging: a test
customer row whose profile address and auth address were deliberately pointed at
different mailboxes during earlier manual testing (`nate.hedgeman@gmail.com` vs
`nate.hedgeman2@gmail.com`, created 2026-04-26). It is a real inconsistency and
the check is right to report it — it is simply pre-existing rather than caused by
this feature. Production is clean. Left in place rather than silently rewritten
because aligning it either changes a real login address or a real contact
address, which is the account owner's call, not a migration's.

**Not covered.** There is no outcome e2e test driving the form itself, so a
front-end regression (a field that silently stops submitting) would not be
caught by anything here — the invariant only proves the two tables agree, not
that a save did what the user asked. `// TODO:` an outcome e2e test for the
Account tab, modelled on `tests/e2e/rollcall.spec.ts`, is the honest fill.

---

### Instructor walkthroughs / How-To Guides tab (added 2026-09-17)

`components/tours/TourButton.tsx` wraps Driver.js so any admin page can offer a
step-by-step walkthrough of a real task. `lib/tours/registry.ts` is the
discovery manifest, and `components/tours/WalkthroughsPanel.tsx` renders it as
a "How-To Guides" tab on `/admin/settings` for all three roles. Filtering
matches the Admin Feature Reference's access model exactly (`canAccessTour`
mirrors `canAccess` in `ReferenceContent.tsx`): super_admin sees every
walkthrough regardless of its tagged roles, everyone else sees only the ones
tagged for their own role. (Updated 2026-09-17 from an earlier "manager and
super_admin see everything, grouped by role" design to match the reference
page's model instead, per direct request.)

**Signals added:**

- **U** — `tests/unit/lib/tours-registry.test.ts` covers `canAccessTour` and
  `toursForRole`: role-tagged filtering, and that super_admin sees every
  walkthrough regardless of tag while every other role only sees its own.
- **U** — `tests/unit/components/TourButton.test.tsx` covers `TourButton`'s
  own logic, the part this codebase actually wrote (Driver.js itself is a
  tested third-party library): clicking starts a tour with the given steps; a
  matching `?tour=<id>` URL param auto-starts once and strips itself from the
  URL; a non-matching or absent param does not auto-start; unmounting
  destroys an in-progress tour but not one that never started.

**Not covered.** No outcome e2e test drives any of the three walkthroughs
end to end (open How-To Guides → click Start → confirm the Driver.js
overlay highlights the right element). `// TODO:` this repo has no seeded
instructor-role Playwright auth fixture yet (only `tests/auth/customer.setup.ts`
and `tests/auth/admin.setup.ts` exist), so this needs a `tests/auth/instructor.setup.ts`
fixture before an outcome test modelled on `tests/e2e/rollcall.spec.ts` can be
written. Until then, the component test above is the only automated signal
that any tour's copy or `data-tour` targets haven't drifted from the real
fields they target across `CreateSessionClient.tsx` and
`SessionDetailClient.tsx`.

#### First real tour: "Submit a Class Session for Approval" (added 2026-09-17)

`TOURS` in the registry now has its first entry (`id: "create-session"`,
`roles: ["instructor", "manager", "super_admin"]` as of a same-day correction
— originally shipped instructor-only, see below), pointing at
`/admin/sessions/new?tour=create-session`. `data-tour="..."` attributes were
added to `CreateSessionClient.tsx`'s required-field wrappers, its Discount
and Add-ons sections, and its submit button (steps defined in the sibling
`tourSteps.ts`); Notes and team-booking mode are the only things
intentionally skipped, to keep the walkthrough focused on what's needed to
get a session pending approval. The Add-ons step uses `skipMissingElement:
true` since that section only renders once a class type with eligible
add-ons is picked. `TourButton` also gained the `?tour=` auto-launch
behavior described above, specifically so this entry's "Start" link in
How-To Guides launches immediately rather than requiring a second click on
the target page.

**Correction (same day):** shipped instructor-only at first even though
nothing about the underlying task is instructor-specific. Widening it to
all staff surfaced a real gap: the Instructor field has two different UIs
(a read-only display for instructors, a required `<select>` for
managers/super_admins), and the tour only had a step for the first one. Added
`INSTRUCTOR_SELECT_STEP` (`data-tour="session-instructor-select"`, also
`skipMissingElement: true`) so exactly one of the two highlights for any
given viewer. Applied the identical fix to `teamBookingTourSteps.ts`, which
had the same latent gap since it already claimed to serve all three roles.
Verified live as super_admin: the tour correctly skips the instructor-only
step and lands on the real `<select>` with accurate copy.

#### Second tour: "Create a Team or Corporate Booking" (added 2026-09-17)

`TOURS` gained a second entry (`id: "team-booking"`, `roles: ["instructor",
"manager", "super_admin"]`), pointing at
`/admin/sessions/new?team=1&tour=team-booking`. `tourSteps.ts` was refactored
to export each step as an individually-named constant so this tour could
reuse the fields that behave identically in team mode (Class Type,
Instructor, Location, Date, Start Time, Duration, Max Capacity, Discount)
instead of forking their copy; the shared Instructor step gained
`skipMissingElement: true` since its target only exists for the instructor
role, and this tour (unlike the first) is available to all three. Eight new
`data-tour` attributes cover the company-details block, the payment-mode
picker, the price field, and the real confirmation modal's "Yes, create it"
button. 17 steps total.

The tour deliberately ends at that confirmation button, not the post-submit
success screen: clicking it fires a real `POST /api/team-bookings` that can
send a real email and raise a real invoice, and reaching the screen that
follows would need Driver.js's `waitForElement` to bridge that network gap
for no real benefit, since the first tour also stops at its own Submit
button rather than following through to what happens after. Verified by
hand up to that exact point (real submit click → real modal → tour
correctly spotlights the real confirm button) without ever clicking it, so
no test data was actually submitted during verification.

#### Third tour: "Add a Student to a Class" (added 2026-09-17)

`TOURS` gained a third entry (`id: "add-student"`, `roles: ["instructor",
"manager", "super_admin"]`), pointing at `/admin/sessions` — a deliberate
departure from the first two tours. "Add Student" only exists on a specific
session's detail page (`/admin/sessions/[id]`), and there's no single
"right" session to deep-link into from a static registry entry, so this
tour uses a two-hop entry instead of the `?tour=` auto-launch pattern: the
How-To Guides card sends the user to the sessions list with copy telling
them to click into any session, where a `TourButton` (gated by the same
`canAddStudents` check as the "Add Student" button itself) is waiting to be
clicked manually. New file `addStudentTourSteps.ts` exports
`getAddStudentSteps(canAddWithoutCharging: boolean)`, a function rather
than a static array, since three of its seven steps carry genuinely
different copy for managers/super_admins (who also get a free "Add"
shortcut per search result) versus instructors (whose only path is the
charge panel) — simpler and more robust than trying to target the free
"Add" button via `skipMissingElement`, since it's a per-row element with no
single stable target. The steps array is memoized with `useMemo` in
`SessionDetailClient.tsx`, unlike the first two tours' module-level
constants, specifically so `TourButton`'s auto-launch effect (keyed on the
steps reference) doesn't re-fire on every render of this frequently-updating
component.

This is the highest-stakes tour yet: submitting the charge panel captures a
real PayPal card charge immediately, with no second confirmation step
anywhere in the flow. The final step highlights the card fields and Charge
button together (one combined `data-tour="add-student-payment"` wrapper
around wherever `CardPaymentSection`/`MockCardPaymentSection` renders,
added only in `SessionDetailClient.tsx` — nothing inside those shared
payment components was touched) with warning copy and is never clicked
during the walkthrough itself, by design. Verified live as super_admin
through all 7 steps, including confirming this specific environment is
**not** running mock payments (real Visa/Mastercard/Amex/Discover fields,
no amber "Mock payments active" banner) — closed the modal at the final
step without ever touching the real Charge button, so no card was actually
charged during verification.

### Staff Directory (added 2026-09-22)

`/admin/directory` is a new read-only internal page (all staff roles, migration
0070): a card per active staff member with name, an optional Directory Title,
click-to-call phone, and click-to-mail email, grouped by role. It reuses the
existing `profiles` table rather than a new one; `directory_title` is the one
new column, distinct from `bio_description` (public /about copy — wrong
audience/tone for an internal list). Editing happens on the existing
super_admin-only `/admin/staff` page: `BioEditPanel`'s Edit Info button is now
shown for every role (previously instructor/super_admin only, since it also
edits the public bio for those two), with the About-page-only fields hidden
for managers/inspectors.

**Signal:** three pieces of real logic, all in `lib/staff-directory.ts` and all
unit-tested (13 tests total in `tests/unit/lib/staff-directory.test.ts`):
grouping/ordering staff by role and sorting by last name (`groupStaffByRole`
— fixed role order, empty roles omitted rather than rendering an empty
heading, last-name sorting, input array not mutated); deduping each
instructor's completed class types into a sorted list (`buildClassesTaughtMap`
— dedup, per-instructor separation, alphabetical sort, null rows skipped); and
resolving which email a card shows (`resolveDirectoryEmail` — override wins
when set, falls back to the real email otherwise).

**Classes-taught addition (same day).** Each staff card now lists the distinct
class types that person has completed as lead instructor, queried from
`class_sessions` filtered to `instructor_id = X AND status = 'completed'` —
deliberately matching the exact filter already used by the Analytics
"most-active-instructors" chart and the instructor dashboard's pending-grades
widget (`analyticsData.ts`, `admin/page.tsx`), rather than inventing a new
definition of "taught". Since `session_status` is a single enum where
`completed`/`cancelled` are mutually exclusive, that one filter already
excludes cancelled sessions with no separate check needed. Assistant-taught
sessions (`assistant_instructor_id`) are **not** counted — no existing code
aggregates by that column, so scope was kept to the lead-instructor precedent
rather than making a new product call unprompted.

**Directory email override (same day, migration 0071).** A second new
column, `directory_email`, lets a super admin show a different email on the
directory than a staff member's real (and login) address — requested for
privacy on one account. Deliberately a separate column rather than repurposing
`email`: `profiles.email` is also the sign-in address (see the Staff
self-service account note below and invariant #14), so overwriting it to hide
it from the directory would have broken that person's login. `directory_email`
is display-only, validated with the same email-shape regex already used by
three other routes (`/api/staff/[id]/bio`, `/api/profile/payout-email`, etc.)
client- and server-side, and never read by auth or any email-sending code.

**Production fixes (2026-09-29, migrations 0072/0073).** Three problems reported
on the live directory. Two cards showed no phone because `profiles.phone` is `''`
for the lead instructor and the owner (migration 0064 backfilled missing phones
to empty string to satisfy NOT NULL, and the card hides a blank phone). The
first recommendation, Staff Management > Edit Contact, was wrong: owner accounts
are protected there (`isOwner` hides Edit Contact), so neither profile could be
edited from the site. The real fix is `directory_phone` (0073), an optional
override editable in the Edit Info panel next to Directory Title and Directory
Email; `resolveDirectoryPhone()` prefers it, falls back to the real phone, and
treats blank strings as unset. This also covers the general case of a person
wanting a different number on the staff list than the one customers see. The
third problem, a test account in the directory, is handled by a
`hide_from_directory` flag (0072, default false) toggled in the same panel.
**Ship-order hazard:** the directory page destructures `data` and only logs
`error`, so if this code reaches an environment before 0072 and 0073 the query
fails on the unknown columns and the page silently renders "No staff members to
show". Migrations and code must go out together (the same trap as 0068).
`// TODO:` a canary/invariant that flags active non-test staff whose resolved
directory phone is empty would have caught the missing phones; not built.

**Honest gap:** no e2e test and no invariant. This is a low-stakes display
page — it writes nothing (beyond the two admin-edited override fields, which
are validated but not otherwise gated) — so per the signal table, unit tests
on its logic are judged sufficient for now. If it grows further editable
fields beyond the super_admin-only panel it already has, that changes.

---

### Public data exposure (added 2026-10-28, migration 0080)

`profiles` and `roster_records` hold every customer's and staff member's contact
details. Until this change, three RLS policies let anyone with the site's public
API key read every row and column of both (see THREAT-070). The failure was
silent by nature: nothing in the app breaks when a table is too readable, so no
admin screen, cron or e2e test could ever have noticed it.

| Signal | What it proves |
|---|---|
| Health check #17 `public_read_policy_on_pii_table` (nightly canary, via migration 0080) | No SELECT/ALL policy lets `anon`, signed-in customers or `public` read every row of a table outside a short allowlist of public-content tables, and none lets `anon`/`public` read `profiles` or `roster_records` at all. Reads `pg_policies`, so it sees a new policy the moment it exists. Verified 3 breaches on both databases before the migration; 0 after on a local Postgres. Adding a table to the allowlist means editing the function on purpose |
| `tests/unit/lib/no-public-pii-reads.test.ts` | Fails the build if browser code filters profiles by email/phone or touches `roster_records`, or a migration after 0080 creates an anon/public policy on either table. Mutation-checked: putting the old pattern back makes it fail |
| `tests/unit/api/bookings-check-existing-customer.test.ts` | The replacement route answers only yes/no, never a profile; keeps the old match rules; rejects bad input before the database; reports a database failure as an error instead of a false "no account"; rate limits |
| `tests/unit/lib/lead-instructor.test.ts`, `rate-limit.test.ts` | The name helper selects only two columns; the limiter allows exactly `max` per window |

**Gaps:** no browser e2e of the booking details step or the roster correction page
against a real database (do a manual pass on staging before production). Nothing
yet narrows `anon`'s table-level write privileges, which RLS alone blocks.
// TODO: tighten anon/authenticated table privileges as a second layer.

### Profiles write lockdown (added 2026-12-14, migration 0086, THREAT-071)

`profiles.role` is the app's only source of authority, and `anon` and
`authenticated` held INSERT and UPDATE on every column of it, with two RLS
policies that only checked row ownership. Any signed-in visitor could make
themselves a super admin from the browser. Migration 0086 revokes every write
grant on `profiles` from `anon`, `authenticated` and `public`, and drops the two
write policies. All legitimate writes now go through service-role API routes:
signups through `/api/auth/register` (now IP-rate-limited), the customer
Settings save through `PATCH /api/account/profile` (seven allowlisted columns),
and the five self-service routes that used to write with the caller's session
(profile/bio, profile/payout-email, profile/whats-new-seen, account/archive,
rollcall/refresh-my-code) now use the admin client scoped to the verified id.

| Signal | What it proves |
|---|---|
| Health check #20 `profiles_client_writable` (nightly canary, via migration 0086) | No table or column privilege INSERT/UPDATE/DELETE/TRUNCATE on `profiles` for anon, authenticated or PUBLIC, and no write policy for them. Reads the ACLs and `pg_policies` directly. Verified 10 breaches on BOTH databases before the migration (8 grants + 2 policies) |
| `tests/unit/lib/no-client-profile-writes.test.ts` | Fails the build if browser code writes `profiles`, if server code writes it with a `createClient()` session client, or if a migration after 0086 re-grants write access or adds a write policy for browser roles. Mutation-checked: putting the session client back in the bio route fails the scan |
| `tests/unit/api/account-profile.test.ts` | The new route refuses anonymous callers, writes only its seven columns however the body is padded (never `role`, `email`, `id`), only the caller's own row, never blanks phone, refuses archived/deactivated accounts |
| `tests/unit/api/account-emails.test.ts` | `/api/auth/register` answers 429 to a flood from one IP and sends no email |

**Gaps:** deploy order is code first, migration second; applied early, signups,
Settings saves, bio/payout-email saves and code refresh fail with "permission
denied". Migration 0085 must be applied before 0086 (0086 restates the whole
health function). The post-migration denial test (a throwaway customer trying
`PATCH role` and an insert with `role: "super_admin"` over the REST API) is run
by hand, not automated. Staging: code deployed and 0086 applied 2026-12-15; the
denial test passed (all writes refused with 42501, own-row read still works),
the Settings save and account deletion still worked afterwards, and health
check #20 reads 0. Also run in a browser on staging as a test instructor after
the migration: code refresh, payout email, bio save and the what's-new mark-as-read
all succeed and persist, and a test inspector's PATCH of its own role is refused
(403) and it is bounced from /admin/staff and /admin/payouts. All four roles sign
in and see their expected menus. Not exercised in a browser: the team signup page
(needs a share link). Staging's profiles table lacks bio_slug and bio_published
(31 columns vs production's 33), a difference that predates this work.
Production: not yet applied. The in-process rate limiter is per serverless
instance. Other tables still carry `anon`/`authenticated` write grants blocked
only by RLS (0080 follow-up); `profiles` was the one where that meant privilege
escalation. Nothing records role changes, so past abuse of the hole cannot be
ruled out from data alone (production had 3 super admins and 6 instructors on
2026-12-14; Nate confirmed all of them are expected, so no sign of past abuse).

---

### Public /book without an instructor (added 2026-11-03)

A scheduled, approved, public class with no instructor took `/book` down with a
500 on staging: the session list reads the instructor's name on every row. Such a
class also cannot be booked safely, because the payment is captured and then the
instructor's earning cannot be recorded. The query now excludes classes with no
instructor, `/find-a-class` counts dates by the same rule, and the page drops any
row that still arrives without an instructor profile instead of throwing.

| Signal | What it proves |
|---|---|
| `tests/unit/lib/book-page-no-instructor.test.ts` | The query asks for `instructor_id is not null`; a row with a null or empty instructor join is dropped rather than crashing; normal classes are unaffected. Mutation-checked: removing either layer fails 3 of 4 tests |

**Gap:** nothing watches the data itself, so a class left with no instructor is
now silently hidden from customers rather than loudly broken.
// TODO: add a `scheduled_class_without_instructor` health invariant (needs a migration).

## What the map exposes

**1. The test suite has the same disease as the monitoring.**
Of 41 test files, the e2e layer is overwhelmingly existence-checking:

- `admin.spec.ts` — **19 tests, all "page loads"**. Zero admin *features* are tested.
- `public-pages.spec.ts` — 17 tests, near-all page loads
- `booking-flow.spec.ts` — 4 tests, none reach payment
- `merch.spec.ts` — 6 tests, cart UI only, no order completes

`rollcall.spec.ts` is the exception and the template: it checks a student in and
asserts the database row. **Rollcall is the only feature where a passing suite
means the feature works.**

**2. Webhooks are the darkest corner.** Both PayPal webhooks have no unit test,
no e2e, no cron, no invariant. They're inbound — nothing in the app initiates
them — so a broken one produces *silence*, which is indistinguishable from a
quiet day.

**3. Coverage is inversely correlated with recency.** Payouts (Jul 30) is
well-covered because it was built after a real incident. Team bookings (Aug 17)
and payment-failure logging (Aug 18) have almost nothing. Without a rule tying
shipping to health signals, every new feature starts dark.

**4. Six features have no test of any kind:** class requests, grading/CCF,
transactional email, blog, both PayPal webhooks.

---

## Ranked by blast radius

| # | Gap | Why it ranks here |
|---|---|---|
| 1 | ~~**Team bookings fully invisible**~~ | ✅ Closed 2026-09-05 — surfaced on the session + invoices pages, retry cron, email alert, and the root-cause PayPal `Prefer` bug fixed |
| 2 | **PayPal payouts webhook** | May be inert entirely; real money already went DENIED once |
| 3 | **PayPal invoice webhook** | Silent failure = invoices never mark paid = revenue leak |
| 4 | **No booking completes in any test** | The primary revenue path |
| 5 | **Transactional email unmonitored** | ~20 send sites; silent non-delivery |
| 6 | **Admin suite is 19 page loads** | Gives false confidence that admin is covered |
| 7 | **Cron false-green** | Confirmed live failure today (see checklist §0) |
| 8 | **Class requests / grading untested** | Operational, not financial |

---

## Proposed fills

Cheapest-first, since several of these collapse multiple gaps at once.

**SQL invariants** (fills the entire `I` column, one nightly job)
Catches #1, #3, #4 partially — corrupt or missing data shows up regardless of
which code path failed. Bolts onto the daily summary email, which already runs
and already queries revenue, bookings, and invoices.

**Webhook heartbeat** (#2, #3)
Log every inbound webhook receipt. "No PayPal webhook in N days" is then a
detectable condition. Same pattern as the cron heartbeat.

**Promote e2e from smoke to outcome** (#4, #6)
Not more tests — better ones. Use `rollcall.spec.ts` as the template. Requires
clearing the two blockers in `qa-todo.md` first: staging admin credentials and
the blank PayPal client ID. Sandbox PayPal makes a real booking assertable.

**Team bookings admin surface** (#1) — ✅ shipped 2026-09-05
Deliberately **not** a page of its own. A team booking is a property of a class,
so the signup link and company details live on that class's detail page, and the
money side lives on Invoices — where anyone chasing an unbilled company already
looks. Both carry the same retry action. Backed by a real alert, not just a page.

**CLAUDE.md rule** (prevents recurrence)
Shipping a feature includes declaring its health signal. This is the fix for the
root cause; everything above is remediation.

---

## Shipped 2026-08-19

**CLAUDE.md §6 — "Every feature ships with a health signal."** Codifies that an
admin page is not a signal and a page-load test is not a signal, points at
`rollcall.spec.ts` as the template, and adds item 6 to the pre-code checklist.
Sections 6–9 renumbered to 7–10.

**Migration 0056 — `public.health_invariants()`.** Twelve cross-table consistency
checks in one SECURITY DEFINER function. Applied to **staging**; production
pending.

Design points worth remembering:

- It returns **every** check with its breach count, not only the failures. A
  canary that goes quiet when healthy is indistinguishable from a canary that
  died, so `checksRun: 0` is rendered as "checks did not run" — explicitly *not*
  an all-clear.
- Grace windows (1h, 6h, 24h) on anything with an async follow-up step, so a row
  observed mid-write is not reported as corruption.
- `REVOKE ... FROM PUBLIC` first — revoking from `anon`/`authenticated` alone is a
  silent no-op. Verified post-apply: only `service_role` and `postgres` hold EXECUTE.
- `search_path` pinned, per migration 0047.

**`lib/health-invariants.ts`** + 11 unit tests. The pure `summarizeInvariants()`
holds the reporting logic so it is testable without a database. Full suite: 375
tests passing, typecheck and lint clean.

**Daily summary email** carries a health banner in three states — all-clear,
breached, or did-not-run. Critical breaches also `console.error` so they are
greppable without opening an inbox.

**Moved to the bottom 2026-08-20.** It originally rendered above revenue, on the
reasoning that a breach should be above the fold. The owner's call reversed that:
the digest goes to every super_admin and manager, most of whom do not know what
these checks mean, so leading with them buried the business numbers people
actually open the email for. Both banners now sit last under a "System checks"
heading, with a line saying most admins need take no action.

The tradeoff is accepted rather than overlooked — a breach is now below the fold.
It is still not silent: the banner renders red, criticals still `console.error`,
and credential or cron failures escalate independently through the probe alert
email and `cron_health()`. This email is the summary; it is not the alarm.

Also corrected: the route docstring claimed the cron fires at 12:00 UTC; migration
0053 and `cron.job` both say 11:00 UTC.

**Migration 0057 — cron heartbeat.** Applied to **both** environments.

- `cron_run_log` + `cron_health()` + a `cron_job_expectations` table holding each
  job's allowed gap. All 7 HTTP routes now write a completion row through
  `withCronHeartbeat()`; the digest carries a second banner for overdue jobs.
- **`timeout_milliseconds := 30000` on all 7 jobs.** pg_net's signature confirms
  the default is `5000` — which is what caused the 2026-08-19 failure. None of
  the original migrations set it.
- The wrapper deliberately **does not** log manual admin triggers. Counting one
  would mask a dead schedule: someone clicks the button, the job looks healthy,
  and nobody notices the cron stopped firing.
- The one pure-SQL job is wrapped in `regenerate_access_codes_logged()` so it
  reports in alongside the rest instead of being a special case.
- The `daily-ops-summary` block is guarded by an existence check, so running 0057
  on staging cannot create the production-only job there. Verified.

This also changed one existing test's premise: the unclaimed-opportunities route
now writes a heartbeat even when it self-gates off-schedule. That's intended —
"ran and did nothing" must be distinguishable from "never ran" — so the test was
sharpened to assert no *opportunity* queries rather than no DB calls at all.

## Shipped 2026-08-20

**Weekly credential probe** (`probe-credentials`, migration 0058 — written, not
yet applied). Closes §5's "nothing watches any of them" for five third-party
credentials: Google Places, Facebook page token, Resend key + sending domain,
Turnstile secret, Zoho refresh token.

It exists because a manual audit that day found **`GOOGLE_PLACES_API_KEY` dead in
production** — Google refusing every call because billing was disabled on the GCP
project. Address autocomplete had been broken on three surfaces for an unknown
length of time. Nothing alerted, because the route degrades politely to "enter the
address manually" and logs to a console nobody reads. Three curl commands found
it; this is those three curl commands on a schedule.

The design rule, and the reason the probe is not just an uptime check: **assert on
the provider's semantic verdict, never on HTTP status.** Google answered **HTTP
200** with `"status": "REQUEST_DENIED"` in the body. A monitor checking `res.ok`
would have reported healthy throughout — worse than no monitor, because it
manufactures confidence. A test asserts exactly this, and was verified by
temporarily reintroducing the mistake.

Two properties carried over from the invariants canary, for the same reason:
`probesRun: 0` reports **unhealthy** (a silent canary is not a well one), and an
unreachable provider reports `probe_failed` rather than passing — unknown is never
a pass. Conversely `unconfigured` is deliberately *not* actionable, since staging
legitimately lacks some keys and a banner that cries wolf daily stops being read.

Failure escalates without depending on anyone reading email: the route returns
**502**, the heartbeat records `ok=false`, and because `cron_health()` measures the
gap since the last *successful* run, a credential left broken surfaces the job as
overdue in the digest's existing cron banner.

### What the invariants do not yet cover

Merch orders, add-ons, blog, class requests, grading/CCF, and contact/Zoho have no
invariant — several have no natural one, and need an outcome test or a heartbeat
instead.

Transactional email came off this list on 2026-09-02: it has no natural SQL
invariant either, but it now has the heartbeat escalation described under
Communications, so a broken mailer surfaces as an overdue cron job rather than
as silence.
