/**
 * POST /api/settings/instructor-free-add
 * Called by: Admin Settings > General, "Instructor Permissions" toggle
 *            (InstructorFreeAddToggle.tsx)
 * Auth: super_admin only
 *
 * Turns on or off the permission for instructors to add students to their own
 * classes without payment, and records who changed it. Takes effect immediately:
 * /api/customers/[id]/add-booking reads the setting on every request.
 * Body: { enabled: boolean }
 * Returns: { success: true, enabled, changedBy, changedAt } or { success: false, error }.
 */

import { requireApiRole } from "@/lib/auth/effective-role";
import { setInstructorFreeAddEnabled } from "@/lib/instructor-free-add";

/**
 * Sets the instructor_free_add_enabled system setting.
 * @param request - JSON body `{ enabled: boolean }`.
 */
export async function POST(request: Request): Promise<Response> {
  const authResult = await requireApiRole(["super_admin"]);
  if ("error" in authResult) return authResult.error;
  const { actor } = authResult;

  const body: unknown = await request.json().catch(() => null);
  const enabled = (body as { enabled?: unknown } | null)?.enabled;
  if (typeof enabled !== "boolean") {
    return Response.json(
      { success: false, error: "Missing or invalid `enabled` boolean." },
      { status: 400 }
    );
  }

  const changedBy =
    `${actor.profile.first_name} ${actor.profile.last_name}`.trim() || "A super admin";
  const { error } = await setInstructorFreeAddEnabled(enabled, changedBy);
  if (error) {
    console.error("[/api/settings/instructor-free-add] save failed:", error);
    return Response.json(
      { success: false, error: "Could not save the setting. Please try again." },
      { status: 500 }
    );
  }

  return Response.json({
    success: true,
    enabled,
    changedBy,
    changedAt: new Date().toISOString(),
  });
}
