/**
 * POST /api/rollcall/refresh-my-code
 * Called by: RollcallCodeWidget "Refresh Code" button, checkin QR display "Get new code"
 * Auth: Supabase session required — instructor, manager, or super_admin role only
 * Generates a new 6-digit daily access code for the authenticated instructor.
 * Used for manual refresh (e.g., instructor displayed the code on a projector
 * and wants a new one, or testing during development).
 */

import { createAdminClient } from "@/lib/supabase/server";
import { requireApiRole } from "@/lib/auth/effective-role";
import { assignFreshAccessCode } from "@/lib/access-code";
import { TEACHING_ROLES } from "@/lib/auth/view-as-constants";

/**
 * Regenerates the calling instructor's daily_access_code and returns the new value.
 * Writes with the service-role client, scoped to the verified caller's own id:
 * browser sessions hold no write access to profiles (THREAT-071).
 * @param _request - No body required
 */
export async function POST(_request: Request) {
  // ── Verify the caller is an authenticated instructor, manager, or super_admin ────────
  // managers and super_admins are also instructors and may need to refresh their code.
  // Honors view-as (deactivated check happens inside requireApiRole).
  const authResult = await requireApiRole(TEACHING_ROLES);
  if ("error" in authResult) return authResult.error;
  const user = authResult.actor.user;

  const admin = await createAdminClient();

  // ── Generate and persist the new code ────────────────────────────────────
  // Shared helper: crypto-random code, retries on unique-index collision.
  // Updates only the caller's own profile row; the id comes from the verified session.
  const { data, error } = await assignFreshAccessCode(admin, user.id);

  if (data === null) {
    console.error("[refresh-my-code] Update failed:", error);
    return Response.json({ error: "Failed to refresh code." }, { status: 500 });
  }

  return Response.json({ code: data.code });
}
