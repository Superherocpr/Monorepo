/**
 * open-opportunities.ts — which open classes a given staff member should see.
 *
 * An "open class" is a cancelled session with no instructor, reopened for
 * claiming. It is only a real opportunity when it has students
 * (lib/session-students.ts) AND the viewer is qualified for its class type
 * (lib/teaching-tags.ts). The dashboard widget and the session detail page both
 * ask this one question here; the claim route enforces the same two rules
 * itself so they cannot be bypassed from the browser.
 *
 * No Request/Response knowledge here — callers own auth and rendering.
 */

import type { AnySupabaseClient } from "@/lib/team-bookings";
import { sessionIdsWithStudents } from "@/lib/session-students";
import { actorCanTeach, canTeachTag, loadTeachingTags, requiredTagOf } from "@/lib/teaching-tags";

/** Who is looking: their id and the role they are acting as (honors view-as). */
export interface OpportunityViewer {
  userId: string;
  role: string;
}

/** The minimum a session needs for the eligibility check. */
export interface OpportunityCandidate {
  id: string;
  class_types: { required_tag?: string | null } | null;
}

/**
 * Whether the viewer can teach this class type. Super admins and non-teaching
 * roles are decided without a tag lookup.
 *
 * Read-only.
 *
 * @param admin - Service-role Supabase client.
 * @param viewer - The signed-in staff member.
 * @param classType - The session's joined class type (or null if the join is missing).
 * @returns True when the viewer is qualified.
 */
export async function viewerIsQualified(
  admin: AnySupabaseClient,
  viewer: OpportunityViewer,
  classType: { required_tag?: string | null } | null
): Promise<boolean> {
  return actorCanTeach(admin, viewer, requiredTagOf(classType?.required_tag));
}

/**
 * Keeps only the open classes this viewer could actually claim: the class has
 * students and the viewer is qualified for its class type. Order is preserved.
 *
 * Read-only. If the students lookup fails it logs and keeps every
 * session the viewer is qualified for: a real opportunity must not vanish from
 * a dashboard because of a transient error (the claim route re-checks anyway).
 *
 * @param admin - Service-role Supabase client.
 * @param sessions - Cancelled, unassigned sessions, each with its class type joined.
 * @param viewer - The signed-in staff member.
 * @returns The claimable subset of `sessions`.
 */
export async function filterClaimableOpportunities<T extends OpportunityCandidate>(
  admin: AnySupabaseClient,
  sessions: readonly T[],
  viewer: OpportunityViewer
): Promise<T[]> {
  if (sessions.length === 0) return [];

  const ids = sessions.map((s) => s.id);
  let withStudents: Set<string>;
  try {
    withStudents = await sessionIdsWithStudents(admin, ids);
  } catch (err) {
    console.error("[open-opportunities] Students lookup failed, not filtering by students:", err);
    withStudents = new Set(ids);
  }

  // One tag lookup for the viewer, reused for every row (not one per session).
  const storedTags =
    viewer.role === "super_admin"
      ? []
      : ((await loadTeachingTags(admin, [viewer.userId])).get(viewer.userId) ?? []);

  return sessions.filter(
    (s) =>
      withStudents.has(s.id) &&
      canTeachTag(viewer.role, storedTags, requiredTagOf(s.class_types?.required_tag))
  );
}
