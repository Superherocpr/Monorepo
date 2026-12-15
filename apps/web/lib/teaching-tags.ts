/**
 * teaching-tags.ts — which class types a staff member may teach.
 *
 * Each class type names the tag it requires (class_types.required_tag) and each
 * staff member can hold tags (instructor_teaching_tags, migration 0085). Open
 * classes (a cancelled class reopened for claiming, or a customer-class-request
 * offer) are only offered to, and only claimable by, staff who are qualified.
 *
 * The tags and what each one covers (adding a tag means editing this file, the
 * CHECK constraints in a new migration, and nothing else: the Staff page, class
 * type form and Directory all read TEACHING_TAGS):
 *   bls    - BLS classes.                      Also covers: super
 *   acls   - ACLS classes.                     Also covers: bls, super
 *   pals   - PALS classes.                     Also covers: bls, super
 *   super  - Super Hero CPR brand classes ONLY. Covers nothing else, not even BLS.
 * Every tag covers Super Hero CPR brand classes, so anyone with any tag can
 * teach them; a person holding only `super` can teach nothing but those.
 *
 * Rules, all in this file so they cannot drift:
 *   - Tags are explicit: what is ticked, plus what those tags cover, is exactly
 *     what a person can teach. There is no automatic BLS, because a Super-only
 *     instructor must NOT be able to teach BLS.
 *   - One safety default: an instructor or manager with NO tags saved is treated
 *     as `bls`, so a newly added instructor is never locked out and behavior from
 *     before tags existed is unchanged. Saving tags for them requires at least one.
 *   - Inspectors may also teach, so they can hold tags too, but they have no
 *     default: an inspector with none ticked teaches nothing (displayTagsFor).
 *   - TAGS decide who is offered and may claim a class, not the role. An
 *     instructor, manager or inspector is qualified exactly when their tags
 *     cover the class type, whatever their role.
 *   - super_admins bypass the check entirely: they are qualified for everything.
 *   - Anyone who cannot hold tags (customers) is never qualified.
 *
 * Tags live in their own service-role-only table, NOT on `profiles`, so a user
 * cannot grant themselves a tag by editing their own profile row (THREAT-071).
 *
 * No Request/Response knowledge here — route files own auth and HTTP mapping.
 */

import type { AnySupabaseClient } from "@/lib/team-bookings";

/** Every tag a staff member can hold and a class type can require. Display order. */
export const TEACHING_TAGS = ["bls", "acls", "pals", "super"] as const;

/** A teaching qualification. */
export type TeachingTag = (typeof TEACHING_TAGS)[number];

/** Human labels for the admin UI. */
export const TEACHING_TAG_LABELS: Record<TeachingTag, string> = {
  bls: "BLS",
  acls: "ACLS",
  pals: "PALS",
  super: "Super Hero CPR",
};

/** One line saying what each tag lets someone teach, for the staff form and class type form. */
export const TEACHING_TAG_DESCRIPTIONS: Record<TeachingTag, string> = {
  bls: "BLS classes",
  acls: "ACLS classes (also covers BLS)",
  pals: "PALS classes (also covers BLS)",
  super: "Super Hero CPR brand classes only",
};

/**
 * What each tag also covers. Every tag covers `super`, because every instructor
 * can teach the Super Hero CPR brand classes; `super` itself covers nothing else.
 */
const COVERS: Record<TeachingTag, readonly TeachingTag[]> = {
  bls: ["super"],
  acls: ["bls", "super"],
  pals: ["bls", "super"],
  super: [],
};

/** What a person with no tags saved can teach, so nobody is locked out. */
const DEFAULT_TAGS: readonly TeachingTag[] = ["bls"];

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
 * value falls back to BLS so a data glitch never hides a class from
 * everyone.
 * @param value - `class_types.required_tag`, or null/undefined when the join is missing.
 * @returns The required tag, defaulting to 'bls'.
 */
export function requiredTagOf(value: unknown): TeachingTag {
  return isTeachingTag(value) ? value : "bls";
}

/** Roles that can hold teaching tags. Inspectors may also teach, so they are included. */
export const TAGGABLE_ROLES = ["instructor", "manager", "inspector"] as const;

/**
 * Whether a role can hold teaching tags (super admins teach everything and
 * customers never teach, so neither is taggable).
 * @param role - A profile role.
 * @returns True for instructor, manager and inspector.
 */
export function isTaggableRole(role: string): boolean {
  return (TAGGABLE_ROLES as readonly string[]).includes(role);
}

/**
 * Roles that can be offered, and can claim, an open class: super admins (always)
 * and every role that can hold tags (the tags then decide). This is the gate for
 * the claim and accept routes and the offer-email recipient list. It is kept
 * separate from TEACHING_ROLES (today the same set) because the two answer
 * different questions: TEACHING_ROLES says who gets instructor tools, while tags,
 * not the role, decide who is offered a particular class.
 */
export const OFFER_ROLES = ["super_admin", ...TAGGABLE_ROLES] as const;

/**
 * Whether saving a person's tags must include at least one. Instructors and
 * managers always teach, so they need one (an empty list would silently mean the
 * BLS default). An inspector may be saved with none, meaning they do not teach.
 * @param role - The person's role.
 * @returns True for instructor and manager.
 */
export function requiresAtLeastOneTag(role: string): boolean {
  return (["instructor", "manager"] as readonly string[]).includes(role);
}

/**
 * The tags a person shows as holding in the admin UI. Instructors and managers
 * with none saved show the BLS default; inspectors have no default, so with none
 * saved they show nothing and teach nothing.
 * @param role - The person's role.
 * @param stored - Tags stored for them (may be empty).
 * @returns The explicit tags in display order (empty only for an untagged inspector).
 */
export function displayTagsFor(role: string, stored: readonly string[]): TeachingTag[] {
  if (role === "inspector") return TEACHING_TAGS.filter((tag) => stored.includes(tag));
  return tagsOrDefault(stored);
}

/**
 * The tags to treat a person as holding: what is saved, or the default (BLS)
 * when nothing valid is saved. This is what the staff form shows as ticked.
 * @param stored - Tags stored for the person (may be empty).
 * @returns The explicit tags in display order.
 */
export function tagsOrDefault(stored: readonly string[]): TeachingTag[] {
  const valid = TEACHING_TAGS.filter((tag) => stored.includes(tag));
  return valid.length > 0 ? valid : [...DEFAULT_TAGS];
}

/**
 * Expands a person's tags into everything they can teach: their tags (the BLS
 * default for an instructor or manager with none saved; nothing for an untagged
 * inspector) plus whatever those tags cover. Unknown strings are ignored.
 * @param role - The person's role (decides the no-tags default).
 * @param stored - Tags stored for the person (may be empty).
 * @returns The full set of tags they qualify under.
 */
export function effectiveTags(role: string, stored: readonly string[]): Set<TeachingTag> {
  const result = new Set<TeachingTag>();
  for (const tag of displayTagsFor(role, stored)) {
    result.add(tag);
    for (const covered of COVERS[tag]) result.add(covered);
  }
  return result;
}

/**
 * The tags that qualify someone for a class requiring `required`: the tag itself
 * plus every tag that covers it. Used by the class type form to show who a
 * requirement reaches (BLS reaches BLS, ACLS and PALS; Super Hero CPR reaches
 * everyone with any tag).
 * @param required - The tag a class type requires.
 * @returns Qualifying tags in display order.
 */
export function tagsThatCover(required: TeachingTag): TeachingTag[] {
  return TEACHING_TAGS.filter((tag) => tag === required || COVERS[tag].includes(required));
}

/**
 * Everything a person can teach, in display order, for the Directory.
 * @param role - The person's role (decides the no-tags default).
 * @param stored - Tags stored for the person (may be empty).
 * @returns The effective tags ordered as in TEACHING_TAGS.
 */
export function teachableTags(role: string, stored: readonly string[]): TeachingTag[] {
  const effective = effectiveTags(role, stored);
  return TEACHING_TAGS.filter((tag) => effective.has(tag));
}

/**
 * Whether a person may teach a class that requires `required`. Tags decide, not
 * the role: any role that can hold tags (instructor, manager, inspector) is
 * qualified when their tags cover the class type.
 * @param role - The person's role (use the effective role for the signed-in user).
 * @param storedTags - Tags stored for them (ignored for super_admin).
 * @param required - The tag the class type requires.
 * @returns True for super_admins, and for tag-holding roles whose tags cover `required`.
 */
export function canTeachTag(
  role: string,
  storedTags: readonly string[],
  required: TeachingTag
): boolean {
  if (role === "super_admin") return true;
  if (!isTaggableRole(role)) return false;
  return effectiveTags(role, storedTags).has(required);
}

/**
 * Loads the stored tags for a set of staff.
 *
 * Read-only. On a database error this logs and returns an empty map, so every
 * person falls back to the default (BLS): BLS classes keep working and offers
 * for ACLS, PALS and Super Hero CPR classes narrow to super_admins, which is the
 * safe direction.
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
    console.error("[teaching-tags] Could not load tags, falling back to the default tag:", error);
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
 * Read-only. Skips the tag lookup entirely for super_admins and for roles that cannot hold tags.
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
  if (!isTaggableRole(actor.role)) return false;
  const tags = await loadTeachingTags(admin, [actor.userId]);
  return canTeachTag(actor.role, tags.get(actor.userId) ?? [], required);
}

/**
 * Keeps an instructor picker (or the public team page) to people who actually
 * teach. Instructors, managers and super admins are always kept; an inspector is
 * kept only when at least one teaching tag has been ticked for them, because an
 * inspector with none teaches nothing and should not clutter the list.
 *
 * Read-only. One tag lookup for all the inspectors in the list; none when there
 * are no inspectors. If the lookup fails, untagged-looking inspectors are
 * dropped (loadTeachingTags logs it), which is the safe direction for a picker.
 *
 * @param admin - Service-role Supabase client.
 * @param rows - Staff rows from a picker query; each needs `id` and `role`.
 * @returns The rows to show, original order preserved.
 */
export async function withoutUntaggedInspectors<T extends { id: string; role: string }>(
  admin: AnySupabaseClient,
  rows: readonly T[]
): Promise<T[]> {
  const inspectorIds = rows.filter((r) => r.role === "inspector").map((r) => r.id);
  if (inspectorIds.length === 0) return [...rows];
  const tagged = await loadTeachingTags(admin, inspectorIds);
  return rows.filter((r) => r.role !== "inspector" || (tagged.get(r.id)?.length ?? 0) > 0);
}

/** An active staff member who can be emailed an open-class offer. */
export interface QualifiedTeacher {
  id: string;
  email: string;
}

/**
 * Lists the active staff who are qualified for a class type. This is the one
 * recipient list for every "open class" email (cancel opportunity and
 * customer-class-request offers). Tags decide, not the role: an inspector with
 * the right tags is included, an instructor without them is not; super admins
 * are always included.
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
    .in("role", [...OFFER_ROLES])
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
