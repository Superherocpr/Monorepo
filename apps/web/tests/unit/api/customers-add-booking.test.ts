/**
 * Unit tests for POST /api/customers/[id]/add-booking
 * (app/api/customers/[id]/add-booking/route.ts)
 *
 * Properties under test:
 *   - a manager can add a student to a class that has already started (status
 *     "in_progress" after Start Class), and still cannot add one to a class that
 *     is cancelled, completed, or past its end time;
 *   - an instructor can add a student without payment ONLY while the super-admin
 *     setting is on, ONLY to their own class, and ONLY with a reason, and the
 *     booking is then stamped instructor_free_add so the health check knows it
 *     was deliberate;
 *   - the same student cannot be seated twice.
 *
 * External dependencies are mocked:
 *   @/lib/supabase/server       — admin client with a canned session + insert spy
 *   @/lib/auth/effective-role   — role resolution (role is set per test)
 *   @/lib/instructor-free-add   — the super-admin setting (set per test)
 *   @/lib/send-email            — emails disabled, so the route stops after the insert
 */
import { describe, test, expect, vi, beforeEach } from "vitest";
import { POST } from "@/app/api/customers/[id]/add-booking/route";

const SESSION_ID = "33333333-3333-3333-3333-333333333333";
const CUSTOMER_ID = "44444444-4444-4444-4444-444444444444";

const insertSpy = vi.fn();
let sessionRow: Record<string, unknown> | null = null;
/** Who is calling: effective role and user id. */
let caller: { role: string; id: string } = { role: "manager", id: "manager-1" };
/** The instructor_free_add_enabled setting. */
let freeAddEnabled = false;

vi.mock("@/lib/supabase/server", () => ({
  createAdminClient: vi.fn(async () => ({
    from: (table: string) => {
      if (table === "class_sessions") {
        return {
          select: () => ({
            eq: () => ({ single: async () => ({ data: sessionRow }) }),
          }),
        };
      }
      return { insert: insertSpy };
    },
  })),
}));

vi.mock("@/lib/auth/effective-role", () => ({
  requireApiRole: vi.fn(async () => ({
    actor: { user: { id: caller.id }, effectiveRole: caller.role },
  })),
}));

vi.mock("@/lib/instructor-free-add", () => ({
  isInstructorFreeAddEnabled: vi.fn(async () => freeAddEnabled),
}));

vi.mock("@/lib/send-email", () => ({
  sendEmail: vi.fn(),
  isEmailConfigured: vi.fn(() => false),
}));

/** Floating wall-clock timestamps far from "now", so no test depends on the clock. */
const FUTURE = { starts_at: "2999-01-01T09:00:00", ends_at: "2999-01-01T17:00:00" };
const PAST = { starts_at: "2000-01-01T09:00:00", ends_at: "2000-01-01T17:00:00" };
/** Started long ago, ends far in the future: a class that is in progress. */
const UNDER_WAY = { starts_at: "2000-01-01T09:00:00", ends_at: "2999-01-01T17:00:00" };

/**
 * Builds a session row as the route's select would return it.
 * @param overrides - fields to replace on the default approved, scheduled, empty session
 */
function makeSession(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: SESSION_ID,
    max_capacity: 9,
    approval_status: "approved",
    status: "scheduled",
    ...FUTURE,
    instructor_id: "instr-1",
    bookings: [],
    ...overrides,
  };
}

/**
 * Calls the route as the current `caller`, adding CUSTOMER_ID to SESSION_ID.
 * @param reason - the reason in the request body
 */
async function addBooking(reason = "Walk-in"): Promise<Response> {
  const request = new Request("http://test/api/customers/x/add-booking", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionId: SESSION_ID, reason }),
  });
  return POST(request, { params: Promise.resolve({ id: CUSTOMER_ID }) });
}

describe("POST /api/customers/[id]/add-booking", () => {
  beforeEach(() => {
    insertSpy.mockReset();
    insertSpy.mockResolvedValue({ error: null });
    sessionRow = makeSession();
    caller = { role: "manager", id: "manager-1" };
    freeAddEnabled = false;
  });

  test("books a scheduled class that has not started", async () => {
    const res = await addBooking();
    expect(res.status).toBe(200);
    expect(insertSpy).toHaveBeenCalledTimes(1);
  });

  test("books a class that is already in progress", async () => {
    sessionRow = makeSession({ status: "in_progress", ...UNDER_WAY });
    const res = await addBooking();
    expect(res.status).toBe(200);
    expect(insertSpy).toHaveBeenCalledTimes(1);
  });

  test("books a still-scheduled class whose start time has passed", async () => {
    sessionRow = makeSession(UNDER_WAY);
    const res = await addBooking();
    expect(res.status).toBe(200);
    expect(insertSpy).toHaveBeenCalledTimes(1);
  });

  test("refuses a class that has ended", async () => {
    sessionRow = makeSession({ status: "in_progress", ...PAST });
    const res = await addBooking();
    expect(res.status).toBe(400);
    expect(insertSpy).not.toHaveBeenCalled();
  });

  test.each(["cancelled", "completed"])("refuses a %s class", async (status) => {
    sessionRow = makeSession({ status, ...UNDER_WAY });
    const res = await addBooking();
    expect(res.status).toBe(400);
    expect(insertSpy).not.toHaveBeenCalled();
  });

  test("refuses a full class even when it is in progress", async () => {
    sessionRow = makeSession({
      status: "in_progress",
      ...UNDER_WAY,
      max_capacity: 1,
      bookings: [{ id: "b1", cancelled: false }],
    });
    const res = await addBooking();
    expect(res.status).toBe(409);
    expect(insertSpy).not.toHaveBeenCalled();
  });

  test("refuses a student who is already booked into the class", async () => {
    sessionRow = makeSession({
      bookings: [{ id: "b1", customer_id: CUSTOMER_ID, cancelled: false }],
    });
    const res = await addBooking();
    expect(res.status).toBe(409);
    expect(insertSpy).not.toHaveBeenCalled();
  });

  test("a cancelled booking does not block adding the student again", async () => {
    sessionRow = makeSession({
      bookings: [{ id: "b1", customer_id: CUSTOMER_ID, cancelled: true }],
    });
    const res = await addBooking();
    expect(res.status).toBe(200);
    expect(insertSpy).toHaveBeenCalledTimes(1);
  });

  test("a manager's booking is not stamped as an instructor free add", async () => {
    await addBooking();
    expect(insertSpy.mock.calls[0][0]).toMatchObject({
      created_by: "manager-1",
      instructor_free_add: false,
    });
  });

  describe("as an instructor", () => {
    beforeEach(() => {
      caller = { role: "instructor", id: "instr-1" };
      sessionRow = makeSession({ instructor_id: "instr-1" });
    });

    test("is refused while the setting is off", async () => {
      freeAddEnabled = false;
      const res = await addBooking();
      expect(res.status).toBe(403);
      expect(insertSpy).not.toHaveBeenCalled();
    });

    test("can add to their own class while the setting is on, stamped as a free add", async () => {
      freeAddEnabled = true;
      const res = await addBooking("Paid cash at the door");
      expect(res.status).toBe(200);
      expect(insertSpy.mock.calls[0][0]).toMatchObject({
        created_by: "instr-1",
        booking_source: "manual",
        manual_booking_reason: "Paid cash at the door",
        instructor_free_add: true,
      });
    });

    test("cannot add to another instructor's class even with the setting on", async () => {
      freeAddEnabled = true;
      sessionRow = makeSession({ instructor_id: "someone-else" });
      const res = await addBooking();
      expect(res.status).toBe(403);
      expect(insertSpy).not.toHaveBeenCalled();
    });

    test("needs a real reason, not a blank or one-character one", async () => {
      freeAddEnabled = true;
      expect((await addBooking("   ")).status).toBe(400);
      expect((await addBooking("x")).status).toBe(400);
      expect(insertSpy).not.toHaveBeenCalled();
    });

    test("still cannot add to a class that has ended", async () => {
      freeAddEnabled = true;
      sessionRow = makeSession({ instructor_id: "instr-1", status: "in_progress", ...PAST });
      const res = await addBooking();
      expect(res.status).toBe(400);
      expect(insertSpy).not.toHaveBeenCalled();
    });

    test("a super admin viewing as an instructor is held to the instructor rules", async () => {
      caller = { role: "instructor", id: "super-1" };
      freeAddEnabled = false;
      sessionRow = makeSession({ instructor_id: "someone-else" });
      const res = await addBooking();
      expect(res.status).toBe(403);
      expect(insertSpy).not.toHaveBeenCalled();
    });
  });
});
