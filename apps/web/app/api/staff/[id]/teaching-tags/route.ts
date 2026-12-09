/**
 * PUT /api/staff/[id]/teaching-tags
 * Called by: Admin Teaching Tags page (/admin/teaching-tags)
 * Auth: manager, super_admin only (checked server-side; instructors can never
 *   change their own tags, and the tags table is closed to the browser entirely)
 *
 * Sets the complete list of teaching tags for one staff member, replacing what
 * was stored. Tags decide which open classes (a cancelled class reopened for
 * claiming, or a customer-class-request offer) the person is offered and may
 * claim: see lib/teaching-tags.ts for the tags and what each covers. For an
 * instructor or manager at least one tag is required: tags are explicit (there is
 * no automatic BLS), so an empty list would silently mean "the default", which is
 * not what anyone ticked. An inspector (who may also teach) has no default, so an
 * empty list is allowed for them and means they teach nothing.
 *
 * Super admins are rejected: they can teach every class, so a tag on them would
 * mean nothing and only confuse. Customers are rejected too.
 *
 * Side effects: deletes and inserts rows in instructor_teaching_tags
 * (granted_by records who handed out each tag).
 *
 * Body: { tags: string[] }   Returns { data: { tags }, error: null }.
 */

import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { requireApiRole } from "@/lib/auth/effective-role";
import {
  isTaggableRole,
  isTeachingTag,
  requiresAtLeastOneTag,
  type TeachingTag,
} from "@/lib/teaching-tags";

/** Route handler params from the dynamic [id] segment. */
interface Params {
  params: Promise<{ id: string }>;
}

/**
 * Replaces a staff member's teaching tags with the submitted list.
 * @param request - PUT body: { tags: string[] }
 * @param params - Route params containing the target staff member's profile ID.
 */
export async function PUT(request: Request, { params }: Params): Promise<Response> {
  const auth = await requireApiRole(["manager", "super_admin"]);
  if ("error" in auth) return auth.error;

  const { id: targetId } = await params;

  let rawTags: unknown;
  try {
    rawTags = (await request.json())?.tags;
  } catch {
    return NextResponse.json({ data: null, error: "Invalid request body" }, { status: 400 });
  }

  if (!Array.isArray(rawTags) || !rawTags.every(isTeachingTag)) {
    return NextResponse.json(
      { data: null, error: "tags must be a list of known teaching tags." },
      { status: 400 }
    );
  }
  const desired: TeachingTag[] = [...new Set(rawTags)];

  const admin = await createAdminClient();

  const { data: target } = await admin
    .from("profiles")
    .select("id, role")
    .eq("id", targetId)
    .single();

  if (!target) {
    return NextResponse.json({ data: null, error: "Staff member not found." }, { status: 404 });
  }
  if (target.role === "super_admin") {
    return NextResponse.json(
      { data: null, error: "Super admins can teach every class, so they do not need tags." },
      { status: 400 }
    );
  }
  if (!isTaggableRole(target.role)) {
    return NextResponse.json(
      { data: null, error: "Only instructors, managers and inspectors have teaching tags." },
      { status: 400 }
    );
  }
  if (desired.length === 0 && requiresAtLeastOneTag(target.role)) {
    return NextResponse.json(
      { data: null, error: "Choose at least one teaching tag." },
      { status: 400 }
    );
  }

  const { data: existingRows, error: readError } = await admin
    .from("instructor_teaching_tags")
    .select("tag")
    .eq("profile_id", targetId);

  if (readError) {
    console.error("[staff/teaching-tags] Could not read existing tags:", readError);
    return NextResponse.json(
      { data: null, error: "Could not update teaching tags. Please try again." },
      { status: 500 }
    );
  }

  const existing = ((existingRows ?? []) as { tag: string }[]).map((r) => r.tag);
  const toRemove = existing.filter((tag) => !(desired as string[]).includes(tag));
  const toAdd = desired.filter((tag) => !existing.includes(tag));

  if (toRemove.length > 0) {
    const { error } = await admin
      .from("instructor_teaching_tags")
      .delete()
      .eq("profile_id", targetId)
      .in("tag", toRemove);
    if (error) {
      console.error("[staff/teaching-tags] Could not remove tags:", error);
      return NextResponse.json(
        { data: null, error: "Could not update teaching tags. Please try again." },
        { status: 500 }
      );
    }
  }

  if (toAdd.length > 0) {
    const { error } = await admin.from("instructor_teaching_tags").insert(
      toAdd.map((tag) => ({ profile_id: targetId, tag, granted_by: auth.actor.user.id }))
    );
    if (error) {
      console.error("[staff/teaching-tags] Could not add tags:", error);
      return NextResponse.json(
        { data: null, error: "Could not update teaching tags. Please try again." },
        { status: 500 }
      );
    }
  }

  return NextResponse.json({ data: { tags: desired }, error: null });
}
