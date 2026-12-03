/**
 * Dismissing and restoring a team booking's "awaiting an invoice" alert.
 *
 * Some companies pay outside the system (a check, cash). Dismissing records
 * that on the team_bookings row (migration 0084) so the booking leaves the
 * Invoices page alert, the retry sweep and the health check, and
 * ensureTeamInvoice refuses to bill it. Restoring clears the three columns.
 * Used by: app/api/admin/team-bookings/dismiss/route.ts
 */

import type { AnySupabaseClient } from "@/lib/team-bookings";

/** One-tap reasons offered in the dismiss panel; "Paid by check" is the most common. */
export const DISMISS_REASON_PRESETS = ["Paid by check", "Paid in cash"] as const;

/** Longest reason stored, so a pasted essay cannot bloat the row. */
export const DISMISS_REASON_MAX = 200;

/**
 * Cleans a typed or selected dismissal reason.
 * @param raw - Whatever the client sent.
 * @returns The trimmed reason, or null when it is missing, blank, or too long.
 */
export function normalizeDismissReason(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const reason = raw.trim();
  if (!reason || reason.length > DISMISS_REASON_MAX) return null;
  return reason;
}

/** What happened when a dismissal or restore was attempted. */
export type DismissResult =
  | { status: "ok" }
  | { status: "not_found" }
  | { status: "has_invoice" }
  | { status: "not_company_billed" }
  | { status: "failed"; error: string };

/**
 * Marks a team booking as paid outside the system.
 * Refuses a booking that already has an invoice (dismissing would hide a real
 * debt) and a per-seat booking (employees pay individually, so there is no
 * company alert to dismiss).
 * @param adminClient - Service-role client.
 * @param args - Booking id, the staff member, and the already-normalized reason.
 */
export async function dismissTeamBookingBilling(
  adminClient: AnySupabaseClient,
  args: { teamBookingId: string; actorId: string; reason: string }
): Promise<DismissResult> {
  const { data: row, error: loadError } = await adminClient
    .from("team_bookings")
    .select("id, payment_mode, invoice_id")
    .eq("id", args.teamBookingId)
    .maybeSingle();
  if (loadError) {
    console.error("[team-booking-dismiss] lookup failed:", loadError);
    return { status: "failed", error: "Could not load the team booking." };
  }
  if (!row) return { status: "not_found" };
  const booking = row as { payment_mode: string; invoice_id: string | null };
  if (booking.invoice_id) return { status: "has_invoice" };
  if (booking.payment_mode !== "company" && booking.payment_mode !== "company_per_signup") {
    return { status: "not_company_billed" };
  }

  // The invoice_id guard makes the write a claim: an invoice raised between the
  // read above and here cannot be silently hidden.
  const { data, error } = await adminClient
    .from("team_bookings")
    .update({
      billing_dismissed_at: new Date().toISOString(),
      billing_dismissed_by: args.actorId,
      billing_dismissed_reason: args.reason,
    })
    .eq("id", args.teamBookingId)
    .is("invoice_id", null)
    .select("id");
  if (error) {
    console.error("[team-booking-dismiss] update failed:", error);
    return { status: "failed", error: "Could not save the dismissal." };
  }
  if (!data || data.length === 0) return { status: "has_invoice" };
  return { status: "ok" };
}

/**
 * Undoes a dismissal so the booking is billable and alerting again.
 * @param adminClient - Service-role client.
 * @param teamBookingId - The booking to restore.
 */
export async function restoreTeamBookingBilling(
  adminClient: AnySupabaseClient,
  teamBookingId: string
): Promise<DismissResult> {
  const { data, error } = await adminClient
    .from("team_bookings")
    .update({
      billing_dismissed_at: null,
      billing_dismissed_by: null,
      billing_dismissed_reason: null,
    })
    .eq("id", teamBookingId)
    .select("id");
  if (error) {
    console.error("[team-booking-dismiss] restore failed:", error);
    return { status: "failed", error: "Could not undo the dismissal." };
  }
  if (!data || data.length === 0) return { status: "not_found" };
  return { status: "ok" };
}
