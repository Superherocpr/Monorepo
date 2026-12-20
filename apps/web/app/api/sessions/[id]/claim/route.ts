/**
 * POST /api/sessions/[id]/claim
 * Called by: session detail page "Claim This Class" button (open-opportunity banner)
 * Auth: super_admin, plus any role that can hold teaching tags (instructor, manager,
 *   inspector); the tags then decide (see below)
 *
 * Atomically assigns the calling staff member as instructor on a cancelled,
 * unclaimed session (first-come-first-serve), and sets the location they'll
 * teach from. Session status returns to 'scheduled' immediately — no
 * re-approval step.
 *
 * Uses a conditional UPDATE (WHERE instructor_id IS NULL) to avoid races.
 * If another instructor already claimed the session, returns 409.
 *
 * Two guards run before the claim, enforced here (not just hidden in the UI) so
 * a stale tab or a direct API call cannot get around them:
 *   - The class must have students (lib/session-students.ts). An empty cancelled
 *     class is just cancelled, not an opportunity: 400, same as "not open".
 *   - The claimer must be qualified for the class type (lib/teaching-tags.ts).
 *     Tags decide, not the role: 403 for anyone whose tags do not cover it (a
 *     BLS-only instructor on an ACLS class, an untagged inspector on anything);
 *     an inspector with the right tags is allowed. super_admins always qualify.
 *
 * On success, emails (best-effort):
 *   1. Every student with a non-cancelled booking on this session — new
 *      instructor name/contact + new location
 *   2. All admin/manager profiles
 *
 * Never triggers a refund — refunds are always a separate, manual,
 * super_admin-only action.
 *
 * Returns { data: { ok: true } } on success, 409 on race-condition conflict.
 */

import { NextResponse } from "next/server";
import { sendEmail, sendEmails, isEmailConfigured } from "@/lib/send-email";
import { createAdminClient } from "@/lib/supabase/server";
import { requireApiRole } from "@/lib/auth/effective-role";
import { sessionClaimedStudentEmail, sessionClaimedAdminEmail } from "@/lib/emails";
import { sessionHasStudents } from "@/lib/session-students";
import { actorCanTeach, OFFER_ROLES, requiredTagOf, TEACHING_TAG_LABELS } from "@/lib/teaching-tags";

/** Route handler params from the dynamic [id] segment. */
interface Params {
  params: Promise<{ id: string }>;
}

export async function POST(request: Request, { params }: Params): Promise<Response> {
  const auth = await requireApiRole(OFFER_ROLES);
  if ("error" in auth) return auth.error;

  const { id: sessionId } = await params;
  const actor = auth.actor;

  let locationId: string;
  try {
    const body = await request.json();
    locationId = typeof body?.location_id === "string" ? body.location_id.trim() : "";
  } catch {
    return NextResponse.json({ data: null, error: "Invalid request body" }, { status: 400 });
  }

  if (!locationId) {
    return NextResponse.json(
      { data: null, error: "A location must be selected to claim this class." },
      { status: 400 }
    );
  }

  const admin = await createAdminClient();

  const { data: location } = await admin
    .from("locations")
    .select("id, name, city, state")
    .eq("id", locationId)
    .single();

  if (!location) {
    return NextResponse.json({ data: null, error: "Location not found" }, { status: 400 });
  }

  const { data: session } = await admin
    .from("class_sessions")
    .select(
      `
      id, instructor_id, status, starts_at,
      class_types ( name, required_tag )
    `
    )
    .eq("id", sessionId)
    .single();

  if (!session) {
    return NextResponse.json({ data: null, error: "Session not found" }, { status: 404 });
  }

  if (session.status !== "cancelled") {
    return NextResponse.json(
      { data: null, error: "This class is not open for claiming." },
      { status: 400 }
    );
  }

  if (session.instructor_id !== null) {
    return NextResponse.json(
      { data: null, error: "This class was just claimed by another instructor" },
      { status: 409 }
    );
  }

  // A cancelled class with nobody booked is plain cancelled, not an opportunity.
  // Fail closed on a lookup error: unlike the notification paths, letting a claim
  // through on a guess would hand someone a class that may not exist.
  let hasStudents: boolean;
  try {
    hasStudents = await sessionHasStudents(admin, sessionId);
  } catch (err) {
    console.error("[sessions/claim] Could not check for students:", err);
    return NextResponse.json(
      { data: null, error: "Could not claim this class. Please try again." },
      { status: 500 }
    );
  }
  if (!hasStudents) {
    return NextResponse.json(
      { data: null, error: "This class is not open for claiming." },
      { status: 400 }
    );
  }

  const requiredTag = requiredTagOf(
    (session.class_types as unknown as { required_tag: string | null } | null)?.required_tag
  );
  const qualified = await actorCanTeach(
    admin,
    { userId: actor.user.id, role: actor.effectiveRole },
    requiredTag
  );
  if (!qualified) {
    return NextResponse.json(
      {
        data: null,
        error: `This class requires ${TEACHING_TAG_LABELS[requiredTag]} and your profile is not set up to teach it. A manager can update your teaching tags.`,
      },
      { status: 403 }
    );
  }

  // ── Atomic conditional update — only succeeds if instructor_id IS NULL ─────
  const { data: updatedSession, error: updateError } = await admin
    .from("class_sessions")
    .update({
      instructor_id: actor.user.id,
      location_id: locationId,
      status: "scheduled",
    })
    .eq("id", sessionId)
    .is("instructor_id", null) // the atomic guard: only touch un-claimed rows
    .select("id, instructor_id")
    .single();

  if (updateError || !updatedSession || updatedSession.instructor_id !== actor.user.id) {
    console.warn(
      "[sessions/claim] Concurrent claim detected or update failed for session:",
      sessionId,
      updateError
    );
    return NextResponse.json(
      { data: null, error: "This class was just claimed by another instructor" },
      { status: 409 }
    );
  }

  // The claim is already committed; skip the recipient lookups when no mail
  // could go out anyway.
  if (!isEmailConfigured()) {
    console.warn("[sessions/claim] Resend not configured — skipping emails");
    return NextResponse.json({ data: { ok: true } });
  }

  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL ?? "https://superherocpr.com";
  const classType = session.class_types as unknown as { name: string } | null;

  const { data: claimingProfile } = await admin
    .from("profiles")
    .select("phone")
    .eq("id", actor.user.id)
    .single();

  const instructorFullName = `${actor.profile.first_name} ${actor.profile.last_name}`;
  const instructorPhone = claimingProfile?.phone ?? null;

  if (classType) {
    const [{ data: bookings }, { data: adminProfiles }] = await Promise.all([
      admin
        .from("bookings")
        .select("profiles!bookings_customer_id_fkey ( first_name, email )")
        .eq("session_id", sessionId)
        .eq("cancelled", false),
      admin
        .from("profiles")
        .select("email")
        .in("role", ["super_admin", "manager"])
        .eq("deactivated", false),
    ]);

    const students = (bookings ?? [])
      .map((b) => b.profiles as unknown as { first_name: string; email: string } | null)
      .filter((p): p is { first_name: string; email: string } => !!p?.email);

    // One message per student rather than a single multi-recipient send, so one
    // bad address cannot cost the whole class its notification.
    await sendEmails(
      students.map((student) => {
        const studentEmail = sessionClaimedStudentEmail({
          firstName: student.first_name,
          className: classType.name,
          sessionDate: session.starts_at,
          newInstructorName: instructorFullName,
          newInstructorPhone: instructorPhone,
          newVenueName: location.name,
          newVenueCity: location.city,
          newVenueState: location.state,
        });
        return {
          context: "sessions/claim:student",
          to: student.email,
          subject: studentEmail.subject,
          html: studentEmail.html,
        };
      })
    );

    const adminEmails = (adminProfiles ?? []).map((p) => p.email).filter(Boolean);
    if (adminEmails.length > 0) {
      const adminEmail = sessionClaimedAdminEmail({
        className: classType.name,
        sessionDate: session.starts_at,
        newInstructorName: instructorFullName,
        sessionId,
        baseUrl,
      });
      await sendEmail({
        context: "sessions/claim:admin",
        to: adminEmails,
        subject: adminEmail.subject,
        html: adminEmail.html,
      });
    }
  }

  return NextResponse.json({ data: { ok: true } });
}
