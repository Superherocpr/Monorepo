/**
 * Unit tests for lib/team-booking-dismiss.ts.
 * The properties under test: a reason is mandatory, a booking that already has
 * an invoice (a real debt) can never be hidden, per-seat bookings have nothing
 * to dismiss, and the write is guarded against an invoice raised mid-request.
 */
import { describe, test, expect, vi } from "vitest";
import {
  normalizeDismissReason,
  dismissTeamBookingBilling,
  restoreTeamBookingBilling,
  DISMISS_REASON_MAX,
} from "@/lib/team-booking-dismiss";

describe("normalizeDismissReason", () => {
  test("trims and returns a real reason", () => {
    expect(normalizeDismissReason("  Paid by check ")).toBe("Paid by check");
  });
  test.each([undefined, null, 5, "", "   "])("rejects %p", (value) => {
    expect(normalizeDismissReason(value)).toBeNull();
  });
  test("rejects an over-long reason", () => {
    expect(normalizeDismissReason("x".repeat(DISMISS_REASON_MAX + 1))).toBeNull();
    expect(normalizeDismissReason("x".repeat(DISMISS_REASON_MAX))).not.toBeNull();
  });
});

/**
 * Fake client: a select returns `row`, and an update records its payload and
 * filters then resolves to `updated` rows.
 */
function fakeClient(opts: { row: unknown; updated?: unknown[]; updateError?: unknown }) {
  const updatePayloads: unknown[] = [];
  const isCalls: unknown[][] = [];
  const client = {
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({ maybeSingle: vi.fn(async () => ({ data: opts.row, error: null })) })),
      })),
      update: vi.fn((payload: unknown) => {
        updatePayloads.push(payload);
        const chain = {
          eq: vi.fn(() => chain),
          is: vi.fn((...args: unknown[]) => {
            isCalls.push(args);
            return chain;
          }),
          select: vi.fn(async () => ({ data: opts.updated ?? [{ id: "t" }], error: opts.updateError ?? null })),
        };
        return chain;
      }),
    })),
  };
  return { client: client as never, updatePayloads, isCalls };
}

const args = { teamBookingId: "t", actorId: "u", reason: "Paid by check" };

describe("dismissTeamBookingBilling", () => {
  test("records the dismissal on a company booking with no invoice", async () => {
    const { client, updatePayloads, isCalls } = fakeClient({ row: { payment_mode: "company", invoice_id: null } });
    expect(await dismissTeamBookingBilling(client, args)).toEqual({ status: "ok" });
    expect(updatePayloads[0]).toMatchObject({ billing_dismissed_by: "u", billing_dismissed_reason: "Paid by check" });
    expect(isCalls).toContainEqual(["invoice_id", null]);
  });

  test("works for per-signup bookings", async () => {
    const { client } = fakeClient({ row: { payment_mode: "company_per_signup", invoice_id: null } });
    expect(await dismissTeamBookingBilling(client, args)).toEqual({ status: "ok" });
  });

  test("refuses a booking that already has an invoice", async () => {
    const { client, updatePayloads } = fakeClient({ row: { payment_mode: "company", invoice_id: "inv" } });
    expect(await dismissTeamBookingBilling(client, args)).toEqual({ status: "has_invoice" });
    expect(updatePayloads).toHaveLength(0);
  });

  test("reports has_invoice when one lands between the read and the write", async () => {
    const { client } = fakeClient({ row: { payment_mode: "company", invoice_id: null }, updated: [] });
    expect(await dismissTeamBookingBilling(client, args)).toEqual({ status: "has_invoice" });
  });

  test("refuses a per-seat booking", async () => {
    const { client } = fakeClient({ row: { payment_mode: "per_seat", invoice_id: null } });
    expect(await dismissTeamBookingBilling(client, args)).toEqual({ status: "not_company_billed" });
  });

  test("reports a missing booking", async () => {
    const { client } = fakeClient({ row: null });
    expect(await dismissTeamBookingBilling(client, args)).toEqual({ status: "not_found" });
  });
});

describe("restoreTeamBookingBilling", () => {
  test("clears all three columns", async () => {
    const { client, updatePayloads } = fakeClient({ row: null });
    expect(await restoreTeamBookingBilling(client, "t")).toEqual({ status: "ok" });
    expect(updatePayloads[0]).toEqual({
      billing_dismissed_at: null,
      billing_dismissed_by: null,
      billing_dismissed_reason: null,
    });
  });

  test("reports a missing booking", async () => {
    const { client } = fakeClient({ row: null, updated: [] });
    expect(await restoreTeamBookingBilling(client, "t")).toEqual({ status: "not_found" });
  });
});
