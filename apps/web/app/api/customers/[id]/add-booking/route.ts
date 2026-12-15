/**
 * POST /api/customers/[id]/add-booking
 * Called by: CustomerDetailClient — "Add Booking" slide-in panel, and the
 *            "Add Student to Class" modal on /admin/sessions/[id]
 * Auth: Manager and super_admin for any class. An instructor only for their OWN
 *       class, and only while a super admin has switched on "Let instructors add
 *       students without payment" (Settings > General). That setting is read on
 *       every request here, so this route is the enforcement point: hiding the
 *       button in the UI is a convenience, not the control.
 * Creates a manual (unpaid) booking for the customer in an approved class that
 * has not ended. Requires a reason explaining why the booking is being added.
 * Refuses a customer who already holds a booking in the class.
 * Sends a booking confirmation email to the customer if email settings are configured.
 */

import { createAdminClient } from "@/lib/supabase/server";
import { requireApiRole } from "@/lib/auth/effective-role";
import { sendEmail, isEmailConfigured } from "@/lib/send-email";
import { bookingConfirmationEmail, instructorBookingNotificationEmail } from "@/lib/emails";
import { hasClassEnded } from "@/lib/business-time";
import { TEACHING_ROLES, isInstructorLevel } from "@/lib/auth/view-as-constants";
import { isInstructorFreeAddEnabled } from "@/lib/instructor-free-add";

/** Session statuses that can still take a manual booking (see the check below). */
const BOOKABLE_STATUSES: readonly string[] = ["scheduled", "in_progress"];

/** Shortest reason an instructor may give: it is the only record of why no one paid. */
const MIN_INSTRUCTOR_REASON_LENGTH = 3;

/**
 * Adds a manual booking for the specified customer.
 * Side effects: inserts a bookings row (stamped instructor_free_add when an
 * instructor made it), emails the customer and the class instructor.
 * @param request - POST request with JSON body: { sessionId: string; reason: string }
 * @param params - Route params containing the customer ID.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: customerId } = await params;
  // Use admin client so we can insert bookings regardless of RLS policies.
  const supabase = await createAdminClient();

  // ── Auth & role check ──────────────────────────────────────────────────────
  const authResult = await requireApiRole(TEACHING_ROLES);
  if ("error" in authResult) return authResult.error;
  const { actor } = authResult;
  const user = actor.user;
  // Judged on the effective role, so a super admin viewing as an instructor is
  // held to exactly what an instructor can do.
  const isInstructor = isInstructorLevel(actor.effectiveRole);

  if (isInstructor && !(await isInstructorFreeAddEnabled())) {
    return Response.json(
      {
        success: false,
        error: "Adding students without payment is turned off. Charge their card to add them.",
      },
      { status: 403 }
    );
  }

  // ── Parse body ─────────────────────────────────────────────────────────────
  let body: { sessionId?: unknown; reason?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ success: false, error: "Invalid request body." }, { status: 400 });
  }

  const { sessionId, reason } = body;

  if (typeof sessionId !== "string" || !sessionId) {
    return Response.json({ success: false, error: "Session is required." }, { status: 400 });
  }

  if (typeof reason !== "string" || reason.trim().length === 0) {
    return Response.json({ success: false, error: "A reason is required for manual bookings." }, { status: 400 });
  }

  if (isInstructor && reason.trim().length < MIN_INSTRUCTOR_REASON_LENGTH) {
    return Response.json(
      { success: false, error: "Enter a reason for adding this student without payment." },
      { status: 400 }
    );
  }

  // ── Verify session is approved and has spots ───────────────────────────────
  const { data: session } = await supabase
    .from("class_sessions")
    .select(
      `id, max_capacity, approval_status, status, starts_at, ends_at, instructor_id,
      class_types ( name ),
      locations ( name, address, city, state, zip ),
      profiles!instructor_id ( first_name, last_name, email, phone ),
      bookings!session_id ( id, customer_id, cancelled )`
    )
    .eq("id", sessionId)
    .single();

  // "in_progress" is what the session becomes once the instructor presses Start
  // Class, and walk-ins and late arrivals are exactly who gets added then, so
  // it must stay bookable. Only cancelled/completed sessions are closed.
  if (
    !session ||
    session.approval_status !== "approved" ||
    !BOOKABLE_STATUSES.includes(session.status)
  ) {
    return Response.json(
      { success: false, error: "Session is not available for booking." },
      { status: 400 }
    );
  }

  // Instructors add to their own class only. Managers and super admins may add to any.
  if (isInstructor && session.instructor_id !== user.id) {
    return Response.json(
      { success: false, error: "You can only add students to your own classes." },
      { status: 403 }
    );
  }

  // A class in progress can still take a student; only a finished one cannot.
  if (hasClassEnded(session.starts_at, session.ends_at)) {
    return Response.json(
      { success: false, error: "Cannot book a session that has already ended." },
      { status: 400 }
    );
  }

  const activeBookings = (session.bookings ?? []).filter(
    (b: { cancelled: boolean }) => !b.cancelled
  );

  // book_spot's duplicate guard covers only online bookings, so a manual add
  // would happily seat the same student twice (and use up a second seat).
  if (activeBookings.some((b: { customer_id: string }) => b.customer_id === customerId)) {
    return Response.json(
      { success: false, error: "This student is already booked into this class." },
      { status: 409 }
    );
  }

  const confirmedCount = activeBookings.length;

  if (confirmedCount >= session.max_capacity) {
    return Response.json(
      { success: false, error: "This session is full." },
      { status: 409 }
    );
  }

  // ── Create the booking ─────────────────────────────────────────────────────
  const { error } = await supabase.from("bookings").insert({
    session_id: sessionId,
    customer_id: customerId,
    booking_source: "manual",
    created_by: user.id,
    manual_booking_reason: reason.trim(),
    // Marks a deliberate instructor free add so the health check that watches
    // instructor bookings for missing payments does not flag it.
    instructor_free_add: isInstructor,
    cancelled: false,
  });

  if (error) {
    return Response.json({ success: false, error: "Failed to create booking." }, { status: 500 });
  }

  if (isEmailConfigured()) {
    const { data: customerProfile } = await supabase
      .from("profiles")
      .select("first_name, last_name, email")
      .eq("id", customerId)
      .maybeSingle();

    const resolvedEmail = customerProfile?.email ?? null;
    const customerFirstName = customerProfile?.first_name ?? null;
    const instructorProfile = Array.isArray(session.profiles)
      ? session.profiles[0]
      : session.profiles;
    const className = (() => {
      // PostgREST returns an embedded relation as either an object or a
      // one-element array depending on cardinality, so both shapes are handled.
      const ct = session.class_types as unknown;
      const named = Array.isArray(ct) ? ct[0] : ct;
      if (typeof named !== "object" || named === null) return "CPR Class";
      const name = (named as { name?: unknown }).name;
      return typeof name === "string" && name ? name : "CPR Class";
    })();
    const location = Array.isArray(session.locations)
      ? session.locations[0] ?? null
      : session.locations ?? null;

    if (!resolvedEmail) {
      console.error("[customers/[id]/add-booking] Confirmation email not sent: no customer email on file", {
        customerId,
        sessionId,
      });
    } else {
      try {
        const { subject, html } = bookingConfirmationEmail({
          firstName: customerFirstName,
          className,
          startsAt: session.starts_at,
          locationName: location?.name ?? "",
          locationAddress: location?.address ?? "",
          locationCity: location?.city ?? "",
          locationState: location?.state ?? "",
          locationZip: location?.zip ?? "",
          amount: 0,
          paymentProcessor: "Manual booking",
          transactionId: null,
          instructorName: instructorProfile
            ? `${instructorProfile.first_name} ${instructorProfile.last_name}`
            : null,
          instructorEmail: instructorProfile?.email ?? null,
          instructorPhone: instructorProfile?.phone ?? null,
        });

        await sendEmail({
          context: "customers/add-booking:customer",
          to: resolvedEmail,
          subject,
          html,
        });
      } catch (emailErr) {
        // Guards the template build above — sendEmail never throws.
        console.error("[customers/[id]/add-booking] Confirmation email could not be prepared:", emailErr);
      }

      // Notify the instructor of the new booking (best-effort — non-fatal).
      if (instructorProfile?.email) {
        try {
          const customerFullName = [
            customerFirstName ?? "",
            customerProfile?.last_name ?? "",
          ]
            .join(" ")
            .trim() || "Unknown";

          const { subject: iSubject, html: iHtml } = instructorBookingNotificationEmail({
            instructorFirstName: instructorProfile.first_name,
            customerName: customerFullName,
            className,
            startsAt: session.starts_at,
            locationName: location?.name ?? "",
            source: "manual",
          });

          await sendEmail({
            context: "customers/add-booking:instructor",
            to: instructorProfile.email,
            subject: iSubject,
            html: iHtml,
          });
        } catch (iEmailErr) {
          // Guards the template build above — sendEmail never throws.
          console.error("[customers/[id]/add-booking] Instructor notification could not be prepared:", iEmailErr);
        }
      }
    }
  }

  return Response.json({ success: true });
}
