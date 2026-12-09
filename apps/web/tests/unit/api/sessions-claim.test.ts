/**
 * Unit tests for POST /api/sessions/[id]/claim (app/api/sessions/[id]/claim/route.ts)
 *
 * Tests the atomic first-come-first-serve claim, including the race-condition
 * path where a second concurrent request loses, plus the two server-side guards:
 * the class must have students (an empty cancelled class is not an opportunity)
 * and the claimer must be qualified for the class type (ACLS classes need an
 * ACLS tag; super admins always qualify).
 *
 * External dependencies are mocked:
 *   @/lib/supabase/server     — prevents Next.js cookies() runtime requirement
 *   @/lib/auth/effective-role — session auth resolution
 *   @/lib/send-email          — prevents real email sends
 */
import { describe, test, expect, vi, beforeEach } from "vitest";
import { POST } from "@/app/api/sessions/[id]/claim/route";

vi.mock("@/lib/supabase/server", () => ({
  createAdminClient: vi.fn(),
}));

vi.mock("@/lib/auth/effective-role", () => ({
  requireApiRole: vi.fn(),
}));

/**
 * Mocked at the wrapper so the tests can assert that a claimed class actually
 * notifies the enrolled students and the admins.
 */
const sendEmailMock = vi.fn().mockResolvedValue({ sent: true, id: "email-1" });
const sendEmailsMock = vi.fn().mockResolvedValue({ sent: 0, failed: 0, results: [] });
vi.mock("@/lib/send-email", () => ({
  sendEmail: (...args: unknown[]) => sendEmailMock(...args),
  sendEmails: (...args: unknown[]) => sendEmailsMock(...args),
  isEmailConfigured: () => true,
}));

import { createAdminClient } from "@/lib/supabase/server";
import { requireApiRole } from "@/lib/auth/effective-role";

const CLAIMING_INSTRUCTOR_ID = "44444444-4444-4444-4444-444444444444";
const SESSION_ID = "33333333-3333-3333-3333-333333333333";
const LOCATION_ID = "55555555-5555-5555-5555-555555555555";

interface Result {
  data: unknown;
  error: unknown;
}

/** What a table returns: `single` for .single() reads, `list` for plain reads, `afterUpdate` once .update() was called. */
interface TableConfig {
  single?: Result;
  list?: Result;
  afterUpdate?: Result;
}

/**
 * Table-aware fake admin client. Keyed by table rather than call order so the
 * route can reorder its queries without breaking the tests. `update` is tracked
 * so a test can prove a rejected claim never touched the session.
 */
function mockTables(tables: Record<string, TableConfig>) {
  const updateSpy = vi.fn();
  const from = vi.fn((table: string) => {
    const cfg = tables[table] ?? {};
    let updated = false;
    const c: Record<string, unknown> = {};
    const self = () => c;
    c.select = vi.fn(self);
    c.eq = vi.fn(self);
    c.is = vi.fn(self);
    c.in = vi.fn(self);
    c.gt = vi.fn(self);
    c.update = vi.fn((...args: unknown[]) => {
      updated = true;
      updateSpy(table, ...args);
      return c;
    });
    c.single = vi.fn(() =>
      Promise.resolve(
        updated && cfg.afterUpdate ? cfg.afterUpdate : (cfg.single ?? { data: null, error: null })
      )
    );
    c.then = (resolve: (v: Result) => unknown) =>
      Promise.resolve(cfg.list ?? { data: [], error: null }).then(resolve);
    return c;
  });
  (createAdminClient as ReturnType<typeof vi.fn>).mockResolvedValue({ from });
  return { from, updateSpy };
}

/** Builds the claim request. Pass `null` to omit location_id entirely (undefined would hit the default). */
function makeRequest(locationId: string | null = LOCATION_ID): Request {
  return new Request(`https://superherocpr.com/api/sessions/${SESSION_ID}/claim`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(locationId === null ? {} : { location_id: locationId }),
  });
}

function params() {
  return { params: Promise.resolve({ id: SESSION_ID }) };
}

function mockActor(role: "instructor" | "manager" | "inspector" | "super_admin" = "instructor") {
  (requireApiRole as ReturnType<typeof vi.fn>).mockResolvedValue({
    actor: {
      user: { id: CLAIMING_INSTRUCTOR_ID },
      profile: { first_name: "Jamie", last_name: "Claimer" },
      effectiveRole: role,
    },
  });
}

const LOCATION = { id: LOCATION_ID, name: "Downtown", city: "Tampa", state: "FL" };
const OPEN_SESSION = {
  id: SESSION_ID,
  instructor_id: null,
  status: "cancelled",
  starts_at: new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString(),
  class_types: { name: "BLS Provider", required_tag: "bls" },
};
const OPEN_ACLS_SESSION = {
  ...OPEN_SESSION,
  class_types: { name: "ACLS Renewals", required_tag: "acls" },
};

/** One enrolled student; the row doubles as the "has students" booking row. */
const ENROLLED = [
  {
    session_id: SESSION_ID,
    profiles: { first_name: "Dana", email: "dana@example.com" },
  },
];

const CLAIMED_OK: Result = {
  data: { id: SESSION_ID, instructor_id: CLAIMING_INSTRUCTOR_ID },
  error: null,
};

/** The happy-path table set, overridable per test. */
function openClassTables(overrides: Record<string, TableConfig> = {}): Record<string, TableConfig> {
  return {
    locations: { single: { data: LOCATION, error: null } },
    class_sessions: { single: { data: OPEN_SESSION, error: null }, afterUpdate: CLAIMED_OK },
    bookings: { list: { data: ENROLLED, error: null } },
    profiles: {
      single: { data: { phone: "555-1234" }, error: null },
      list: { data: [{ email: "admin@example.com" }], error: null },
    },
    ...overrides,
  };
}

describe("POST /api/sessions/[id]/claim", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockActor();
  });

  test("successfully claims an open session", async () => {
    mockTables(openClassTables());

    const res = await POST(makeRequest(), params());
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.ok).toBe(true);
  });

  test("notifies every enrolled student and the admins when a class is claimed", async () => {
    mockTables(
      openClassTables({
        bookings: {
          list: {
            data: [
              { session_id: SESSION_ID, profiles: { first_name: "Dana", email: "dana@example.com" } },
              { session_id: SESSION_ID, profiles: { first_name: "Fox", email: "fox@example.com" } },
            ],
            error: null,
          },
        },
      })
    );

    await POST(makeRequest(), params());

    // One message per student, not one multi-recipient send — a single bad
    // address must not cost the whole class its notification.
    expect(sendEmailsMock).toHaveBeenCalledTimes(1);
    const studentBatch = sendEmailsMock.mock.calls[0][0] as Array<Record<string, string>>;
    expect(studentBatch).toHaveLength(2);
    expect(studentBatch.map((e) => e.to)).toEqual(["dana@example.com", "fox@example.com"]);
    expect(new Set(studentBatch.map((e) => e.context))).toEqual(
      new Set(["sessions/claim:student"])
    );
    // The new instructor's name is the whole point of the notification.
    expect(studentBatch[0].html).toContain("Jamie Claimer");

    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    const adminCall = sendEmailMock.mock.calls[0][0] as { context: string; to: string[] };
    expect(adminCall.context).toBe("sessions/claim:admin");
    expect(adminCall.to).toEqual(["admin@example.com"]);
  });

  test("sends nothing when the claim loses the race", async () => {
    mockTables(
      openClassTables({
        class_sessions: {
          single: { data: OPEN_SESSION, error: null },
          afterUpdate: { data: null, error: null }, // atomic update matched no row
        },
      })
    );

    await POST(makeRequest(), params());

    expect(sendEmailsMock).not.toHaveBeenCalled();
    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  test("returns 409 when a concurrent request already claimed the session", async () => {
    mockTables(
      openClassTables({
        class_sessions: {
          single: { data: OPEN_SESSION, error: null },
          // Atomic update's WHERE instructor_id IS NULL matched nothing — .single() errors
          afterUpdate: { data: null, error: { message: "no rows" } },
        },
      })
    );

    const res = await POST(makeRequest(), params());
    expect(res.status).toBe(409);
    const json = await res.json();
    expect(json.error).toMatch(/just claimed/i);
  });

  test("returns 400 when location_id is missing", async () => {
    const res = await POST(makeRequest(null), params());
    expect(res.status).toBe(400);
  });

  test("returns 400 when the location doesn't exist", async () => {
    mockTables(openClassTables({ locations: { single: { data: null, error: null } } }));
    const res = await POST(makeRequest(), params());
    expect(res.status).toBe(400);
  });

  test("returns 404 when the session doesn't exist", async () => {
    mockTables(openClassTables({ class_sessions: { single: { data: null, error: null } } }));
    const res = await POST(makeRequest(), params());
    expect(res.status).toBe(404);
  });

  test("returns 400 when the session isn't cancelled", async () => {
    mockTables(
      openClassTables({
        class_sessions: {
          single: { data: { ...OPEN_SESSION, status: "scheduled" }, error: null },
        },
      })
    );
    const res = await POST(makeRequest(), params());
    expect(res.status).toBe(400);
  });

  test("returns 409 when the pre-check finds the session already claimed", async () => {
    mockTables(
      openClassTables({
        class_sessions: {
          single: { data: { ...OPEN_SESSION, instructor_id: "someone-else" }, error: null },
        },
      })
    );
    const res = await POST(makeRequest(), params());
    expect(res.status).toBe(409);
  });

  describe("only classes with students can be claimed", () => {
    test("an empty cancelled class is rejected and never touched", async () => {
      const { updateSpy } = mockTables(
        openClassTables({ bookings: { list: { data: [], error: null } } })
      );

      const res = await POST(makeRequest(), params());
      expect(res.status).toBe(400);
      expect((await res.json()).error).toMatch(/not open for claiming/i);
      expect(updateSpy).not.toHaveBeenCalled();
    });

    test("a class held only by an unpaid group invoice can be claimed", async () => {
      mockTables(
        openClassTables({
          bookings: { list: { data: [], error: null } },
          invoices: { list: { data: [{ class_session_id: SESSION_ID }], error: null } },
        })
      );

      const res = await POST(makeRequest(), params());
      expect(res.status).toBe(200);
    });

    test("a failed students check blocks the claim instead of guessing", async () => {
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      const { updateSpy } = mockTables(
        openClassTables({ bookings: { list: { data: null, error: { message: "boom" } } } })
      );

      const res = await POST(makeRequest(), params());
      expect(res.status).toBe(500);
      expect(updateSpy).not.toHaveBeenCalled();
      errorSpy.mockRestore();
    });
  });

  describe("only qualified staff can claim", () => {
    const aclsTables = (tags: unknown[] = []) =>
      openClassTables({
        class_sessions: {
          single: { data: OPEN_ACLS_SESSION, error: null },
          afterUpdate: CLAIMED_OK,
        },
        instructor_teaching_tags: { list: { data: tags, error: null } },
      });

    test("a BLS-only instructor cannot claim an ACLS class", async () => {
      const { updateSpy } = mockTables(aclsTables());

      const res = await POST(makeRequest(), params());
      expect(res.status).toBe(403);
      expect((await res.json()).error).toMatch(/requires ACLS/);
      expect(updateSpy).not.toHaveBeenCalled();
    });

    test("an ACLS instructor can claim an ACLS class", async () => {
      mockTables(aclsTables([{ profile_id: CLAIMING_INSTRUCTOR_ID, tag: "acls" }]));
      expect((await POST(makeRequest(), params())).status).toBe(200);
    });

    test("a BLS-only instructor can claim a BLS class", async () => {
      mockTables(openClassTables());
      expect((await POST(makeRequest(), params())).status).toBe(200);
    });

    test("an ACLS instructor can also claim a BLS class", async () => {
      mockTables(
        openClassTables({
          instructor_teaching_tags: {
            list: { data: [{ profile_id: CLAIMING_INSTRUCTOR_ID, tag: "acls" }], error: null },
          },
        })
      );
      expect((await POST(makeRequest(), params())).status).toBe(200);
    });

    test("a manager without the ACLS tag cannot claim an ACLS class", async () => {
      mockActor("manager");
      const { updateSpy } = mockTables(aclsTables());

      const res = await POST(makeRequest(), params());
      expect(res.status).toBe(403);
      expect(updateSpy).not.toHaveBeenCalled();
    });

    test("tags decide, not the role: the role gate lets an inspector reach the tag check", async () => {
      mockActor("inspector");
      mockTables(aclsTables());
      await POST(makeRequest(), params());
      const allowed = (requireApiRole as ReturnType<typeof vi.fn>).mock.calls[0][0] as string[];
      expect(allowed).toEqual(expect.arrayContaining(["inspector", "instructor", "manager", "super_admin"]));
    });

    test("an inspector holding the ACLS tag can claim an ACLS class", async () => {
      mockActor("inspector");
      mockTables(aclsTables([{ profile_id: CLAIMING_INSTRUCTOR_ID, tag: "acls" }]));
      expect((await POST(makeRequest(), params())).status).toBe(200);
    });

    test("an inspector with no tags cannot claim anything, not even a BLS class", async () => {
      mockActor("inspector");
      const { updateSpy } = mockTables(openClassTables());

      const res = await POST(makeRequest(), params());
      expect(res.status).toBe(403);
      expect(updateSpy).not.toHaveBeenCalled();
    });

    test("a super admin can claim an ACLS class with no tags at all", async () => {
      mockActor("super_admin");
      mockTables(aclsTables());
      expect((await POST(makeRequest(), params())).status).toBe(200);
    });
  });
});
