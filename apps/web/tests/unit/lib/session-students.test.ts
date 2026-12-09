/**
 * Unit tests for lib/session-students.ts: the single definition of "this class
 * has students". Covers the three ways a class counts (active booking, unpaid
 * group invoice, both), the ways it must NOT count, and failure behavior.
 *
 * The Supabase client is faked per table. Row filtering happens in the database,
 * so alongside the returned rows these tests assert the exact filters each query
 * applies (cancelled = false, status = 'sent', student_count > 0); those filters
 * are what make cancelled bookings, paid/cancelled invoices and team invoices
 * (student_count = 0) drop out.
 */
import { describe, test, expect, vi } from "vitest";
import { sessionIdsWithStudents, sessionHasStudents } from "@/lib/session-students";
import type { AnySupabaseClient } from "@/lib/team-bookings";

const S1 = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const S2 = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const S3 = "cccccccc-cccc-cccc-cccc-cccccccccccc";

interface QueryResult {
  data: unknown;
  error: { message: string } | null;
}

/** A chainable query builder that records every filter call and resolves to `result`. */
function recordingChain(result: QueryResult) {
  const calls: Record<string, unknown[][]> = {};
  const c: Record<string, unknown> = {};
  for (const method of ["select", "in", "eq", "gt"]) {
    c[method] = vi.fn((...args: unknown[]) => {
      (calls[method] ??= []).push(args);
      return c;
    });
  }
  c.then = (resolve: (v: QueryResult) => unknown) => Promise.resolve(result).then(resolve);
  return { chain: c, calls };
}

/** Fake admin client handing back a recording chain per table. */
function fakeAdmin(tables: Record<string, QueryResult>) {
  const recorded: Record<string, Record<string, unknown[][]>> = {};
  const from = vi.fn((table: string) => {
    const { chain, calls } = recordingChain(tables[table] ?? { data: [], error: null });
    recorded[table] = calls;
    return chain;
  });
  return { admin: { from } as unknown as AnySupabaseClient, from, recorded };
}

describe("sessionIdsWithStudents", () => {
  test("returns an empty set without touching the database when given no ids", async () => {
    const { admin, from } = fakeAdmin({});
    expect((await sessionIdsWithStudents(admin, [])).size).toBe(0);
    expect(from).not.toHaveBeenCalled();
  });

  test("a session with an active booking has students", async () => {
    const { admin } = fakeAdmin({
      bookings: { data: [{ session_id: S1 }], error: null },
      invoices: { data: [], error: null },
    });
    const result = await sessionIdsWithStudents(admin, [S1, S2]);
    expect(result.has(S1)).toBe(true);
    expect(result.has(S2)).toBe(false);
  });

  test("an unpaid group invoice with students counts even with no booking rows", async () => {
    const { admin } = fakeAdmin({
      bookings: { data: [], error: null },
      invoices: { data: [{ class_session_id: S2 }], error: null },
    });
    const result = await sessionIdsWithStudents(admin, [S1, S2]);
    expect(result.has(S2)).toBe(true);
    expect(result.has(S1)).toBe(false);
  });

  test("a session found by both sources is reported once, and an empty one is absent", async () => {
    const { admin } = fakeAdmin({
      bookings: { data: [{ session_id: S1 }, { session_id: S1 }], error: null },
      invoices: { data: [{ class_session_id: S1 }, { class_session_id: null }], error: null },
    });
    const result = await sessionIdsWithStudents(admin, [S1, S2, S3]);
    expect([...result]).toEqual([S1]);
  });

  test("queries only active bookings and only unpaid invoices that hold seats", async () => {
    const { admin, recorded } = fakeAdmin({});
    await sessionIdsWithStudents(admin, [S1, S1, S2]);

    // Cancelled bookings must not count.
    expect(recorded.bookings.eq).toContainEqual(["cancelled", false]);
    // Only unpaid invoices: paid ones already created booking rows, cancelled ones hold no seats.
    expect(recorded.invoices.eq).toContainEqual(["status", "sent"]);
    // Team invoices are stored with student_count = 0 and must not count.
    expect(recorded.invoices.gt).toContainEqual(["student_count", 0]);
    // Duplicate ids collapse into one lookup list.
    expect(recorded.bookings.in).toContainEqual(["session_id", [S1, S2]]);
    expect(recorded.invoices.in).toContainEqual(["class_session_id", [S1, S2]]);
  });

  test("throws on a booking lookup error instead of reporting 'no students'", async () => {
    const { admin } = fakeAdmin({
      bookings: { data: null, error: { message: "boom" } },
      invoices: { data: [], error: null },
    });
    await expect(sessionIdsWithStudents(admin, [S1])).rejects.toThrow(/bookings lookup failed/);
  });

  test("throws on an invoice lookup error instead of reporting 'no students'", async () => {
    const { admin } = fakeAdmin({
      bookings: { data: [], error: null },
      invoices: { data: null, error: { message: "boom" } },
    });
    await expect(sessionIdsWithStudents(admin, [S1])).rejects.toThrow(/invoices lookup failed/);
  });
});

describe("sessionHasStudents", () => {
  test("is true when the session has a booking", async () => {
    const { admin } = fakeAdmin({
      bookings: { data: [{ session_id: S1 }], error: null },
    });
    expect(await sessionHasStudents(admin, S1)).toBe(true);
  });

  test("is false for an empty session", async () => {
    const { admin } = fakeAdmin({});
    expect(await sessionHasStudents(admin, S1)).toBe(false);
  });
});
