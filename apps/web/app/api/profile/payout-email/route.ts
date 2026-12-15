/**
 * PATCH /api/profile/payout-email
 * Called by: /admin/profile/payment payout settings form
 * Auth: any teaching role (instructor, manager, super_admin); own profile only
 * Saves the PayPal email address where instructor payouts should be sent.
 */

import { createAdminClient } from "@/lib/supabase/server";
import { requireApiRole } from "@/lib/auth/effective-role";
import { TEACHING_ROLES } from "@/lib/auth/view-as-constants";

/** Type guard — ensures a value is a non-null object. */
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Returns true when a value is a valid email address for PayPal payouts. */
function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/**
 * Saves the current instructor's PayPal payout email.
 * Side effects: updates profiles.paypal_payout_email for the authenticated user.
 * @param request - PATCH request with JSON body { paypalPayoutEmail }.
 */
export async function PATCH(request: Request) {
  const body = await request.json().catch(() => null);

  if (!isObject(body) || typeof body.paypalPayoutEmail !== "string") {
    return Response.json({ success: false, error: "Invalid request body" }, { status: 400 });
  }

  const paypalPayoutEmail = body.paypalPayoutEmail.trim().toLowerCase();
  if (!paypalPayoutEmail || !isValidEmail(paypalPayoutEmail)) {
    return Response.json({ success: false, error: "Enter a valid PayPal email address." }, { status: 400 });
  }

  // Honors view-as; archived/deactivated checks happen inside requireApiRole.
  const authResult = await requireApiRole(TEACHING_ROLES);
  if ("error" in authResult) return authResult.error;
  const { actor } = authResult;

  // Service-role write scoped to the verified caller's own id (browser sessions
  // hold no write access to profiles, THREAT-071).
  const admin = await createAdminClient();
  const { error } = await admin
    .from("profiles")
    .update({ paypal_payout_email: paypalPayoutEmail })
    .eq("id", actor.user.id);

  if (error) {
    console.error("[profile/payout-email] Update failed:", error);
    return Response.json({ success: false, error: "Failed to save payout email." }, { status: 500 });
  }

  return Response.json({ success: true, paypalPayoutEmail });
}
