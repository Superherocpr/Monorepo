/**
 * Admin sessions list page: /admin/sessions
 * Shows all class sessions grouped by month.
 * Instructors see only their own sessions. Managers and super admins see all;
 * `?mine=1` (the sidebar's "My Class Sessions" link) pre-filters their view to
 * the classes they teach themselves.
 * Data is fetched server-side; filtering is handled by SessionsClient.
 * Used by: admin sidebar nav for all staff roles.
 */

import { isInstructorLevel } from "@/lib/auth/view-as-constants";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/server";
import { getAdminActor } from "@/lib/auth/effective-role";
import SessionsClient from "../../_components/SessionsClient";
import type { SessionApprovalStatus, SessionStatus } from "@/types/schedule";

/** A session row as returned by the Supabase query with joined relations. */
export interface SessionWithMeta {
  id: string;
  starts_at: string;
  ends_at: string;
  status: SessionStatus;
  approval_status: SessionApprovalStatus;
  rejection_reason: string | null;
  max_capacity: number;
  created_at: string;
  spotsRemaining: number;
  class_types: { id: string; name: string } | null;
  locations: { name: string } | null;
  /** Instructor profile: populated for manager/super admin views. */
  instructor: { id: string; first_name: string; last_name: string } | null;
}

/** An instructor entry for the filter dropdown (manager/super admin only). */
export interface InstructorOption {
  id: string;
  first_name: string;
  last_name: string;
}

interface SessionsPageProps {
  searchParams: Promise<{ mine?: string }>;
}

/** Fetches data and renders the sessions list via SessionsClient. */
export default async function SessionsPage({ searchParams }: SessionsPageProps) {
  const { mine } = await searchParams;
  // Auth guard: honors view-as: a downgraded super admin gets instructor
  // scoping ("their own" sessions, i.e. sessions assigned to them).
  const actor = await getAdminActor();
  if (!actor) redirect("/signin?redirect=/admin/sessions");

  const user = actor.user;
  const role = actor.effectiveRole;
  const isInstructor = isInstructorLevel(role);

  const admin = await createAdminClient();

  // Build the sessions query: instructors only see their own sessions
  let query = admin
    .from("class_sessions")
    .select(
      `id, starts_at, ends_at, status, approval_status,
       rejection_reason, max_capacity, created_at,
       class_types ( id, name ),
       profiles!class_sessions_instructor_id_fkey ( id, first_name, last_name ),
       locations ( name ),
       bookings ( id, cancelled )`
    )
    .order("starts_at", { ascending: true });

  if (isInstructor) {
    query = query.eq("instructor_id", user.id);
  }

  const { data: rawSessions } = await query;

  // Compute spots remaining per session from non-cancelled bookings
  const sessions: SessionWithMeta[] = (rawSessions ?? []).map((s) => {
    const bookings = s.bookings as Array<{ id: string; cancelled: boolean }>;
    const enrolled = bookings.filter((b) => !b.cancelled).length;
    const instructor = s.profiles as unknown as {
      id: string;
      first_name: string;
      last_name: string;
    } | null;

    return {
      id: s.id,
      starts_at: s.starts_at,
      ends_at: s.ends_at,
      status: s.status as SessionStatus,
      approval_status: s.approval_status as SessionApprovalStatus,
      rejection_reason: s.rejection_reason ?? null,
      max_capacity: s.max_capacity,
      created_at: s.created_at,
      spotsRemaining: s.max_capacity - enrolled,
      class_types: s.class_types as unknown as { id: string; name: string } | null,
      locations: s.locations as unknown as { name: string } | null,
      instructor,
    };
  });

  // Fetch instructor list for filter dropdown: manager/super admin only
  let instructors: InstructorOption[] = [];
  if (!isInstructor) {
    const { data: rawInstructors } = await admin
      .from("profiles")
      .select("id, first_name, last_name")
      .neq("role", "customer")
      .eq("deactivated", false)
      .order("first_name");
    instructors = (rawInstructors ?? []) as InstructorOption[];
  }

  // Instructors are already scoped server-side, so ?mine=1 only matters for
  // managers and super admins viewing the full list.
  const mineOnly = mine === "1" && !isInstructor;

  return (
    <SessionsClient
      // Remount on toggle so the seeded filter applies when navigating between
      // /admin/sessions and /admin/sessions?mine=1 on the same route.
      key={mineOnly ? "mine" : "all"}
      sessions={sessions}
      instructors={instructors}
      userRole={role}
      userId={user.id}
      initialInstructorFilter={mineOnly ? user.id : ""}
    />
  );
}
