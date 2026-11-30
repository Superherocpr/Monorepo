/**
 * Rollcall QR display page: /admin/sessions/[id]/checkin
 * Server component: designed to be projected or shown to students in the
 * classroom. Shows a large QR code + the class instructor's daily rollcall
 * code, plus a live-updating list of students who have verified for THIS
 * session. Open to the session's own instructor (any teaching role) and to
 * super admins on any session.
 *
 * The code shown is always the CLASS INSTRUCTOR's, never the viewer's:
 * verify-code maps a code to its owner's classes, so any other code would
 * send students to the wrong class list. For the same reason only the
 * instructor gets the "Get new code" button (that route renews the caller's
 * own code); a stale code is renewed here on load instead.
 * Auth guard is provided by app/(admin)/layout.tsx.
 */

import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/server";
import { getAdminActor } from "@/lib/auth/effective-role";
import { canUseInstructorToolsOn, isTeachingRole } from "@/lib/auth/view-as-constants";
import { ensureCurrentAccessCode } from "@/lib/access-code";
import type { UserRole } from "@/types/users";
import CheckinDisplayClient, {
  type VerifiedStudent,
} from "./_components/CheckinDisplayClient";

/** Props passed to Next.js dynamic route pages. */
interface PageProps {
  params: Promise<{ id: string }>;
}

/** Roster record subset used to build the verified list. */
interface RosterRow {
  first_name: string;
  last_name: string;
  confirmed: boolean;
}

/** Fetches session, code, and verified students, then renders the display. */
export default async function CheckinDisplayPage({ params }: PageProps) {
  const { id } = await params;

  // Auth guard: honors view-as, same as the session detail page.
  const actor = await getAdminActor();
  if (!actor) redirect(`/signin?redirect=/admin/sessions/${id}/checkin`);

  const admin = await createAdminClient();

  const { data: session } = await admin
    .from("class_sessions")
    .select(
      `
      id, starts_at, status, approval_status, instructor_id,
      class_types ( name ),
      locations ( name ),
      roster_records ( first_name, last_name, confirmed )
    `
    )
    .eq("id", id)
    .single();

  if (!session) redirect("/admin/sessions");

  // An unassigned class has no code to show. Otherwise the same rule as every
  // other instructor tool: a teaching role on their own class, super admin on
  // any. Effective role, so a super admin viewing as an instructor is limited
  // to their own classes like a real instructor.
  const instructorId: string | null = session.instructor_id;
  if (
    !instructorId ||
    !canUseInstructorToolsOn(actor.effectiveRole, actor.user.id, instructorId)
  ) {
    redirect(`/admin/sessions/${id}`);
  }
  const viewerIsInstructor = instructorId === actor.user.id;

  const { data: instructor } = await admin
    .from("profiles")
    .select("first_name, last_name, role, deactivated, daily_access_code, access_code_generated_at")
    .eq("id", instructorId)
    .single();

  // verify-code only accepts codes owned by an active teaching-role profile.
  // Anyone else's code would never work, so don't create or show one.
  const codeUsable =
    !!instructor &&
    !instructor.deactivated &&
    isTeachingRole(instructor.role as UserRole);

  // Renew a missing or stale code (safe: verify-code already rejects it), so
  // the page always opens with a working QR. A current code is never touched,
  // because the instructor may already be showing it on another screen.
  const current = codeUsable
    ? await ensureCurrentAccessCode(admin, instructorId, {
        code: instructor.daily_access_code ?? null,
        generatedAt: instructor.access_code_generated_at ?? null,
      })
    : null;

  // Students who actively confirmed their info via rollcall for this session.
  const verified: VerifiedStudent[] = (
    (session.roster_records as RosterRow[] | null) ?? []
  )
    .filter((r) => r.confirmed)
    .map((r) => ({ firstName: r.first_name, lastName: r.last_name }));

  // Nested to-one relations are typed as arrays by Supabase typegen but are
  // single objects at runtime. Cast through unknown to bridge.
  const classType = session.class_types as unknown as { name: string } | null;
  const location = session.locations as unknown as { name: string } | null;

  return (
    <CheckinDisplayClient
      sessionId={session.id}
      classTypeName={classType?.name ?? "Class"}
      locationName={location?.name ?? ""}
      startsAt={session.starts_at}
      initialCode={current?.isCurrent ? current.code : null}
      initialVerified={verified}
      canRefreshCode={viewerIsInstructor && codeUsable}
      instructorName={
        viewerIsInstructor || !instructor
          ? null
          : `${instructor.first_name} ${instructor.last_name}`
      }
      codeUnavailableReason={
        codeUsable
          ? null
          : "This class's instructor account is deactivated or can't run rollcall, so there is no working code. Assign an active instructor to this class first."
      }
    />
  );
}
