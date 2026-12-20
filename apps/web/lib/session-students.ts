/**
 * session-students.ts — the single definition of "this class has students".
 *
 * A cancelled class only matters to anyone (instructors, admins, the dashboard,
 * the escalation cron, the claim route) when customers are actually booked into
 * it. An empty cancelled class is just a plain cancelled class and triggers
 * nothing. Every place that asks that question goes through this file so the
 * answer cannot drift between call sites.
 *
 * A session has students when EITHER:
 *   (a) it has at least one active booking (bookings.cancelled = false). This
 *       covers online bookings, team-link signups (a real booking row is created
 *       the moment an employee signs up, even while the company invoice is
 *       unpaid), and paid group invoices (mark_invoice_paid inserts one
 *       placeholder booking per student); OR
 *   (b) it has an unpaid ('sent') invoice with student_count > 0. A classic
 *       group invoice creates NO booking rows until it is paid, yet the seats
 *       are already held (book_spot counts unpaid invoices against capacity),
 *       so without this branch an unpaid group class would look empty. Team
 *       invoices are written with student_count = 0, so this never double
 *       counts a team class. Cancelled invoices do not count.
 *
 * No Request/Response knowledge here — same split as lib/team-bookings.ts.
 */

import type { AnySupabaseClient } from "@/lib/team-bookings";

/**
 * Finds which of the given sessions have students (see the file header for the
 * exact rule). One query per source regardless of how many sessions are passed,
 * so list views and crons do not issue a query per row.
 *
 * Read-only. Throws on a database error rather than returning an empty set:
 * "could not check" must never be mistaken for "no students", because callers
 * use the answer to suppress notifications.
 *
 * @param admin - Service-role Supabase client.
 * @param sessionIds - Sessions to check. Duplicates are fine; empty returns an empty set.
 * @returns The subset of `sessionIds` that have students.
 */
export async function sessionIdsWithStudents(
  admin: AnySupabaseClient,
  sessionIds: readonly string[]
): Promise<Set<string>> {
  const ids = [...new Set(sessionIds)];
  if (ids.length === 0) return new Set();

  const [bookings, invoices] = await Promise.all([
    admin.from("bookings").select("session_id").in("session_id", ids).eq("cancelled", false),
    admin
      .from("invoices")
      .select("class_session_id")
      .in("class_session_id", ids)
      .eq("status", "sent")
      .gt("student_count", 0),
  ]);

  if (bookings.error) throw new Error(`bookings lookup failed: ${bookings.error.message}`);
  if (invoices.error) throw new Error(`invoices lookup failed: ${invoices.error.message}`);

  const withStudents = new Set<string>();
  for (const row of (bookings.data ?? []) as { session_id: string }[]) {
    withStudents.add(row.session_id);
  }
  for (const row of (invoices.data ?? []) as { class_session_id: string | null }[]) {
    if (row.class_session_id) withStudents.add(row.class_session_id);
  }
  return withStudents;
}

/**
 * Whether a single session has students. Convenience wrapper over
 * sessionIdsWithStudents for the routes that act on one session.
 *
 * Read-only. Throws on a database error (see sessionIdsWithStudents).
 *
 * @param admin - Service-role Supabase client.
 * @param sessionId - The session to check.
 * @returns True when the session has at least one student booked.
 */
export async function sessionHasStudents(
  admin: AnySupabaseClient,
  sessionId: string
): Promise<boolean> {
  return (await sessionIdsWithStudents(admin, [sessionId])).has(sessionId);
}
