/**
 * Unit tests for POST /api/admin/team-bookings/dismiss.
 * Gate: managers and super admins only. A dismissal without a reason is refused,
 * because the reason is the only record of why nothing was invoiced.
 */
import { describe, test, expect, vi, beforeEach } from "vitest";
import { NextResponse } from "next/server";
import { POST } from "@/app/api/admin/team-bookings/dismiss/route";

const dismissSpy = vi.fn();
const restoreSpy = vi.fn();
let allowed = true;

vi.mock("@/lib/auth/effective-role", () => ({
  requireApiRole: vi.fn(async (roles: readonly string[]) => {
    if (!allowed || !roles.includes("manager")) {
      return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
    }
    return { actor: { user: { id: "staff-1" } } };
  }),
}));
vi.mock("@/lib/supabase/server", () => ({ createAdminClient: vi.fn(async () => ({})) }));
vi.mock("@/lib/team-booking-dismiss", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/team-booking-dismiss")>()),
  dismissTeamBookingBilling: (...a: unknown[]) => dismissSpy(...a),
  restoreTeamBookingBilling: (...a: unknown[]) => restoreSpy(...a),
}));

/** Sends a JSON body to the route. */
function post(body: unknown): Promise<Response> {
  return POST(
    new Request("http://test/api/admin/team-bookings/dismiss", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
  );
}

beforeEach(() => {
  allowed = true;
  dismissSpy.mockReset().mockResolvedValue({ status: "ok" });
  restoreSpy.mockReset().mockResolvedValue({ status: "ok" });
});

describe("POST /api/admin/team-bookings/dismiss", () => {
  test("rejects non-manager roles", async () => {
    allowed = false;
    expect((await post({ team_booking_id: "t", action: "dismiss", reason: "x" })).status).toBe(403);
    expect(dismissSpy).not.toHaveBeenCalled();
  });

  test("dismisses with a trimmed reason, attributed to the caller", async () => {
    const res = await post({ team_booking_id: "t", action: "dismiss", reason: " Paid by check " });
    expect(res.status).toBe(200);
    expect(dismissSpy).toHaveBeenCalledWith(expect.anything(), {
      teamBookingId: "t",
      actorId: "staff-1",
      reason: "Paid by check",
    });
  });

  test("refuses a dismissal with no reason", async () => {
    expect((await post({ team_booking_id: "t", action: "dismiss", reason: "  " })).status).toBe(400);
    expect(dismissSpy).not.toHaveBeenCalled();
  });

  test("restores", async () => {
    expect((await post({ team_booking_id: "t", action: "restore" })).status).toBe(200);
    expect(restoreSpy).toHaveBeenCalledWith(expect.anything(), "t");
  });

  test("maps a booking that already has an invoice to 409", async () => {
    dismissSpy.mockResolvedValue({ status: "has_invoice" });
    expect((await post({ team_booking_id: "t", action: "dismiss", reason: "x" })).status).toBe(409);
  });

  test("requires a booking id and a known action", async () => {
    expect((await post({ action: "dismiss", reason: "x" })).status).toBe(400);
    expect((await post({ team_booking_id: "t", action: "nope" })).status).toBe(400);
  });
});
