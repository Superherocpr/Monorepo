/**
 * POST /api/admin/team-bookings/dismiss
 * Called by: DismissTeamInvoiceButton (/admin/invoices band) and the team
 *            booking card on /admin/sessions/[id] (undo)
 * Auth: manager or super_admin session
 * Body: { team_booking_id: string, action: "dismiss", reason: string }
 *     | { team_booking_id: string, action: "restore" }
 *
 * Marks a company team booking as paid outside the system (check, cash), which
 * removes it from the "awaiting an invoice" alert and stops every path that
 * would raise an invoice for it. "restore" undoes that.
 */

import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { requireApiRole } from "@/lib/auth/effective-role";
import {
  dismissTeamBookingBilling,
  restoreTeamBookingBilling,
  normalizeDismissReason,
  type DismissResult,
} from "@/lib/team-booking-dismiss";

/** Same gate as raising the invoice: this is a money decision. */
const ALLOWED_ROLES = ["manager", "super_admin"] as const;

/**
 * Maps a dismiss/restore outcome to an HTTP response.
 * @param result - What the helper reported.
 */
function respond(result: DismissResult): Response {
  switch (result.status) {
    case "ok":
      return NextResponse.json({ success: true });
    case "not_found":
      return NextResponse.json({ success: false, error: "Team booking not found." }, { status: 404 });
    case "has_invoice":
      return NextResponse.json(
        { success: false, error: "This booking already has an invoice, so it cannot be dismissed." },
        { status: 409 }
      );
    case "not_company_billed":
      return NextResponse.json(
        { success: false, error: "Employees pay individually on this booking, so there is nothing to dismiss." },
        { status: 400 }
      );
    case "failed":
      return NextResponse.json({ success: false, error: result.error }, { status: 500 });
  }
}

/**
 * Handles a dismiss or restore request for one team booking.
 * Side effects: UPDATE on team_bookings billing_dismissed_* columns.
 * @param request - JSON body described above.
 */
export async function POST(request: Request): Promise<Response> {
  const authResult = await requireApiRole([...ALLOWED_ROLES]);
  if ("error" in authResult) return authResult.error;
  const { actor } = authResult;

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    body = typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const teamBookingId = typeof body.team_booking_id === "string" ? body.team_booking_id.trim() : "";
  if (!teamBookingId) {
    return NextResponse.json({ error: "team_booking_id is required." }, { status: 400 });
  }

  const adminClient = await createAdminClient();

  if (body.action === "restore") {
    return respond(await restoreTeamBookingBilling(adminClient, teamBookingId));
  }

  if (body.action === "dismiss") {
    const reason = normalizeDismissReason(body.reason);
    if (!reason) {
      return NextResponse.json(
        { error: "A reason is required (200 characters at most)." },
        { status: 400 }
      );
    }
    return respond(
      await dismissTeamBookingBilling(adminClient, {
        teamBookingId,
        actorId: actor.user.id,
        reason,
      })
    );
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
