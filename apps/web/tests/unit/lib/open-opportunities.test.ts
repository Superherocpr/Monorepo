/**
 * Unit tests for lib/open-opportunities.ts: which open (cancelled, unassigned)
 * classes a staff member sees on their dashboard and session page. A class must
 * have students AND the viewer must be qualified for its class type.
 */
import { describe, test, expect, vi } from "vitest";
import { filterClaimableOpportunities, viewerIsQualified } from "@/lib/open-opportunities";
import type { AnySupabaseClient } from "@/lib/team-bookings";

interface QueryResult {
  data: unknown;
  error: { message: string } | null;
}

/** Fake admin client returning a fixed result per table. */
function fakeAdmin(tables: Record<string, QueryResult>) {
  const from = vi.fn((table: string) => {
    const result = tables[table] ?? { data: [], error: null };
    const c: Record<string, unknown> = {};
    for (const m of ["select", "in", "eq", "gt"]) c[m] = vi.fn(() => c);
    c.then = (resolve: (v: QueryResult) => unknown) => Promise.resolve(result).then(resolve);
    return c;
  });
  return { admin: { from } as unknown as AnySupabaseClient, from };
}

const BLS_CLASS = { id: "s-bls", class_types: { required_tag: "bls" } };
const ACLS_CLASS = { id: "s-acls", class_types: { required_tag: "acls" } };
const EMPTY_CLASS = { id: "s-empty", class_types: { required_tag: "bls" } };
const NO_JOIN_CLASS = { id: "s-nojoin", class_types: null };
const ALL = [BLS_CLASS, ACLS_CLASS, EMPTY_CLASS, NO_JOIN_CLASS];

const BOOKED = {
  bookings: {
    data: [{ session_id: "s-bls" }, { session_id: "s-acls" }, { session_id: "s-nojoin" }],
    error: null,
  },
};

describe("filterClaimableOpportunities", () => {
  test("empty classes never appear, for anyone", async () => {
    const { admin } = fakeAdmin(BOOKED);
    const result = await filterClaimableOpportunities(admin, ALL, {
      userId: "boss",
      role: "super_admin",
    });
    expect(result.map((s) => s.id)).not.toContain("s-empty");
  });

  test("a BLS-only instructor sees BLS classes but not ACLS ones", async () => {
    const { admin } = fakeAdmin(BOOKED);
    const result = await filterClaimableOpportunities(admin, ALL, {
      userId: "u1",
      role: "instructor",
    });
    expect(result.map((s) => s.id)).toEqual(["s-bls", "s-nojoin"]);
  });

  test("an ACLS instructor sees both", async () => {
    const { admin } = fakeAdmin({
      ...BOOKED,
      instructor_teaching_tags: { data: [{ profile_id: "u1", tag: "acls" }], error: null },
    });
    const result = await filterClaimableOpportunities(admin, ALL, {
      userId: "u1",
      role: "instructor",
    });
    expect(result.map((s) => s.id)).toEqual(["s-bls", "s-acls", "s-nojoin"]);
  });

  test("a manager is filtered by tags like an instructor", async () => {
    const { admin } = fakeAdmin(BOOKED);
    const result = await filterClaimableOpportunities(admin, ALL, {
      userId: "mgr",
      role: "manager",
    });
    expect(result.map((s) => s.id)).not.toContain("s-acls");
  });

  test("a super admin sees every class that has students, with no tag lookup", async () => {
    const { admin, from } = fakeAdmin(BOOKED);
    const result = await filterClaimableOpportunities(admin, ALL, {
      userId: "boss",
      role: "super_admin",
    });
    expect(result.map((s) => s.id)).toEqual(["s-bls", "s-acls", "s-nojoin"]);
    expect(from).not.toHaveBeenCalledWith("instructor_teaching_tags");
  });

  test("a class held only by an unpaid group invoice counts as having students", async () => {
    const { admin } = fakeAdmin({
      invoices: { data: [{ class_session_id: "s-empty" }], error: null },
    });
    const result = await filterClaimableOpportunities(admin, [EMPTY_CLASS], {
      userId: "u1",
      role: "instructor",
    });
    expect(result.map((s) => s.id)).toEqual(["s-empty"]);
  });

  test("does not query anything for an empty list", async () => {
    const { admin, from } = fakeAdmin({});
    expect(
      await filterClaimableOpportunities(admin, [], { userId: "u1", role: "instructor" })
    ).toEqual([]);
    expect(from).not.toHaveBeenCalled();
  });

  test("if the students lookup fails it keeps real opportunities visible, still applying tags", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { admin } = fakeAdmin({ bookings: { data: null, error: { message: "boom" } } });
    const result = await filterClaimableOpportunities(admin, ALL, {
      userId: "u1",
      role: "instructor",
    });
    // Students check is skipped (everything counts), but a BLS-only instructor
    // still does not see the ACLS class.
    expect(result.map((s) => s.id)).toEqual(["s-bls", "s-empty", "s-nojoin"]);
    errorSpy.mockRestore();
  });
});

describe("viewerIsQualified", () => {
  test("uses the class type's required tag", async () => {
    const { admin } = fakeAdmin({});
    expect(
      await viewerIsQualified(admin, { userId: "u1", role: "instructor" }, { required_tag: "acls" })
    ).toBe(false);
    expect(
      await viewerIsQualified(admin, { userId: "u1", role: "instructor" }, { required_tag: "bls" })
    ).toBe(true);
    expect(await viewerIsQualified(admin, { userId: "u1", role: "instructor" }, null)).toBe(true);
  });
});
