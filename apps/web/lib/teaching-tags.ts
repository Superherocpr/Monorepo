/**
 * teaching-tags.ts — which class types a staff member may teach.
 *
 * Each class type names the tag it requires (class_types.required_tag) and each
 * staff member can hold tags (instructor_teaching_tags, migration 0085). Open
 * classes (a cancelled class reopened for claiming, or a customer-class-request
 * offer) are only offered to, and only claimable by, staff who are qualified.
 *
 * The rules, all in this file so they cannot drift:
 *   - Every teaching role can teach BLS-level classes. 'bls' is the baseline
 *     and is never stored, so a new instructor is not locked out of everything.
 *   - 'acls' implies 'bls' (an ACLS instructor can teach BLS; not the reverse).
 *   - instructors and managers are filtered by their tags.
 *   - super_admins bypass the check entirely: they are qualified for everything.
 *   - Anyone outside TEACHING_ROLES is never qualified.
 *
 * Tags live in their own service-role-only table, NOT on `profiles`, so a user
 * cannot grant themselves a tag by editing their own profile row (THREAT-071).
 *
 * No Request/Response knowledge here — route files own auth and HTTP mapping.
 */

import type { AnySupabaseClient } from "@/lib/team-bookings";
import { TEACHING_ROLES } from "@/lib/auth/view-as-constants";

/** Every tag a staff member can hold and a class type can require. */
export const TEACHING_TAGS = ["bls", "acls"] as const;

/** A teaching qualification. */
export type TeachingTag = (typeof TEACHING_TAGS)[number];

/** Human labels for the admin UI. */
export const TEACHING_TAG_LABELS: Record<TeachingTag, string> = {
  bls: "BLS",
  acls: "ACLS",
};

/** What each tag also covers. ACLS instructors can teach BLS classes. */
const IMPLIES: Record<TeachingTag, readonly TeachingTag[]> = {
  bls: [],
  acls: ["bls"],
};

/** The tag every teaching role holds without it being stored. */
const BASELINE_TAG: TeachingTag = "bls";

/**
 * Type guard for a tag value coming from the database or a request body.
 * @param value - Anything.
 * @returns True when `value` is a known TeachingTag.
 */
export function isTeachingTag(value: unknown): value is TeachingTag {
  return typeof value === "string" && (TEACHING_TAGS as readonly string[]).includes(value);
}

/**
 * Reads a class type's required tag defensively. A missing join or an unknown
 * value falls back to the baseline so a data glitch never hides a class from
 * everyone.
 * @param value - `class_types.required_tag`, or null/undefined when the join is missing.
 * @returns The required tag, defaulting to 'bls'.
 */
export function requiredTagOf(value: unknown): TeachingTag {
  return isTeachingTag(value) ? value : BASELINE_TAG;
}

/**
 * Expands stored tags into everything the person can teach: the baseline, what
 * they hold, and whatever those imply. Unknown strings are ignored.
 * @param stored - Tags stored for the person (may be empty).
 * @returns The full set of tags they qualify under.
 */
export function effectiveTags(stored: readonly string[]): Set<TeachingTag> {
  const result = new Set<TeachingTag>([BASELINE_TAG]);
  for (const tag of stored) {
    if (!isTeachingTag(tag)) continue;
    result.add(tag);
    for (const implied of IMPLIES[tag]) result.add(implied);
  }
  return result;
}

/**
 * Whether a person may teach a class that requires `required`.
 * @param role - The person's role (use the effective role for the signed-in user).
 * @param storedTags - Tags stored for them (ignored for super_admin).
 * @param required - The tag the class type requires.
 * @returns True for super_admins, and for other teaching roles holding the tag or an implying one.
 */
export function canTeachTag(
  role: string,
  storedTags: readonly string[],
  required: TeachingTag
): boolean {
  if (!(TEACHING_ROLES as readonly string[]).includes(role)) return false;
  if (role === "super_admin") return true;
  return effectiveTags(storedTags).has(required);
}

/**
 * Loads the stored tags for a set of staff.
 *
 * Read-only. On a database error this logs and returns an empty map, so every
 * person falls back to the BLS baseline: BLS-level classes keep working and
 * ACLS-level offers narrow to super_admins, which is the safe direction.
 *
 * @param admin - Service-role Supabase client.
 * @param profileIds - Staff to load tags for.
 * @returns Map of profile id to stored tags (people with none are absent).
 */
export async function loadTeachingTags(
  admin: AnySupabaseClient,
  profileIds: readonly string[]
): Promise<Map<string, TeachingTag[]>> {
  const tagsByProfile = new Map<string, TeachingTag[]>();
  if (profileIds.length === 0) return tagsByProfile;

  const { data, error } = await admin
    .from("instructor_teaching_tags")
    .select("profile_id, tag")
    .in("profile_id", [...profileIds]);

  if (error) {
    console.error("[teaching-tags] Could not load tags, falling back to baseline:", error);
    return tagsByProfile;
  }

  for (const row of (data ?? []) as { profile_id: string; tag: string }[]) {
    if (!isTeachingTag(row.tag)) continue;
    const existing = tagsByProfile.get(row.profile_id) ?? [];
    existing.push(row.tag);
    tagsByProfile.set(row.profile_id, existing);
  }
  return tagsByProfile;
}

/**
 * Whether one signed-in staff member may teach / claim a class.
 *
 * Read-only. Skips the tag lookup entirely for super_admins and non-teaching roles.
 *
 * @param admin - Service-role Supabase client.
 * @param actor - The person and the role they are acting as.
 * @param required - The tag the class type requires.
 * @returns True when they are qualified.
 */
export async function actorCanTeach(
  admin: AnySupabaseClient,
  actor: { userId: string; role: string },
  required: TeachingTag
): Promise<boolean> {
  if (actor.role === "super_admin") return canTeachTag(actor.role, [], required);
  if (!(TEACHING_ROLES as readonly string[]).includes(actor.role)) return false;
  const tags = await loadTeachingTags(admin, [actor.userId]);
  return canTeachTag(actor.role, tags.get(actor.userId) ?? [], required);
}

/** An active staff member who can be emailed an open-class offer. */
export interface QualifiedTeacher {
  id: string;
  email: string;
}

/**
 * Lists the active staff who are qualified for a class type. This is the one
 * recipient list for every "open class" email (cancel opportunity and
 * customer-class-request offers).
 *
 * Read-only. Deactivated profiles and blank emails are dropped.
 *
 * @param admin - Service-role Supabase client.
 * @param required - The tag the class type requires.
 * @param options.excludeProfileId - A profile to leave out (e.g. whoever just cancelled).
 * @returns Qualified, active staff with an email address.
 */
export async function getQualifiedTeachers(
  admin: AnySupabaseClient,
  required: TeachingTag,
  options: { excludeProfileId?: string } = {}
): Promise<QualifiedTeacher[]> {
  const { data: profiles } = await admin
    .from("profiles")
    .select("id, email, role")
    .in("role", [...TEACHING_ROLES])
    .eq("deactivated", false);

  const staff = ((profiles ?? []) as { id: string; email: string | null; role: string }[]).filter(
    (p) => p.email && p.id !== options.excludeProfileId
  );

  const tags = await loadTeachingTags(
    admin,
    staff.filter((p) => p.role !== "super_admin").map((p) => p.id)
  );

  return staff
    .filter((p) => canTeachTag(p.role, tags.get(p.id) ?? [], required))
    .map((p) => ({ id: p.id, email: p.email as string }));
}
