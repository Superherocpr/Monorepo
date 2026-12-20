/**
 * Unit tests for POST /api/sessions/[id]/cancel (app/api/sessions/[id]/cancel/route.ts)
 *
 * Tests the 48-hour instructor cancellation window, ownership checks, the
 * manager/super_admin bypass of that window, the already-cancelled guard, the
 * empty-class rule (no emails at all when nobody has booked), who gets the
 * opportunity email (filtered by teaching tag, never the person who cancelled),
 * and that unpaid group invoices count as booked.
 *
 * External dependencies are mocked:
 *   @/lib/supabase/server     — prevents Next.js cookies() runtime requirement
 *   @/lib/auth/effective-role — session auth resolution
 *   resend                    — prevents real email sends
 */
import { describe, test, expect, vi, beforeEach, afterEach } from "vitest";
import { POST } from "@/app/api/sessions/[id]/cancel/route";

// ── Mocks ─────────────────────────────────────────────────────────────────────

vi.mock("@/lib/supabase/server", () => ({
  createAdminClient: vi.fn(),
}));

vi.mock("@/lib/auth/effective-role", () => ({
  requireApiRole: vi.fn(),
}));

/**
 * One shared send mock rather than a per-construction one: lib/send-email.ts
 * caches its Resend client, so the number of clients built is an implementation
 * detail. What matters is how many messages were sent.
 */
const sendMock = vi.fn().mockResolvedValue({ data: { id: "email-id" }, error: null });

vi.mock("resend", () => ({
  Resend: vi.fn().mockImplementation(function Resend() {
    return { emails: { send: sendMock } };
  }),
}));

import { createAdminClient } from "@/lib/supabase/server";
import { requireApiRole } from "@/lib/auth/effective-role";
import { floatingNow, addFloatingMinutes } from "@/lib/business-time";

const INSTRUCTOR_ID = "11111111-1111-1111-1111-111111111111";
const OTHER_INSTRUCTOR_ID = "22222222-2222-2222-2222-222222222222";
const SESSION_ID = "33333333-3333-3333-3333-333333333333";

/** A minimal chainable Supabase query builder mock resolving to `result`. */
function chain(result: { data: unknown; error: unknown; count?: number | null }) {
  const c: Record<string, unknown> = {};
  const self = () => c;
  c.select = vi.fn(self);
  c.update = vi.fn(self);
  c.eq = vi.fn(self);
  c.in = vi.fn(self);
  c.single = vi.fn(() => Promise.resolve(result));
  c.then = (resolve: (v: typeof result) => unknown) => Promise.resolve(result).then(resolve);
  return c;
}

function makeRequest(reason = "The instructor is unavailable that day."): Request {
  return new Request(`https://superherocpr.com/api/sessions/${SESSION_ID}/cancel`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reason }),
  });
}

function params() {
  return { params: Promise.resolve({ id: SESSION_ID }) };
}

function mockActor(role: "instructor" | "manager" | "inspector" | "super_admin", userId = INSTRUCTOR_ID) {
  (requireApiRole as ReturnType<typeof vi.fn>).mockResolvedValue({
    actor: {
      user: { id: userId },
      profile: { first_name: "Alex", last_name: "Instructor" },
      effectiveRole: role,
    },
  });
}

/** Sets up admin.from to hand back the given chains in call order. */
function mockFromSequence(chains: ReturnType<typeof chain>[]) {
  const mockFrom = vi.fn();
  chains.forEach((c) => mockFrom.mockReturnValueOnce(c));
  // Any calls beyond the provided sequence (e.g. notification queries) resolve empty.
  mockFrom.mockReturnValue(chain({ data: [], error: null }));
  (createAdminClient as ReturnType<typeof vi.fn>).mockResolvedValue({ from: mockFrom });
  return mockFrom;
}

// starts_at is a floating wall-clock value, so these fixtures are built from
// floatingNow() — the same clock the 48-hour gate measures against. Using a raw
// Date.now() would make these offsets wrong by the UTC offset of whatever
// timezone the test process happens to run in.
const FUTURE_SESSION = {
  id: SESSION_ID,
  instructor_id: INSTRUCTOR_ID,
  status: "scheduled",
  starts_at: addFloatingMinutes(floatingNow(), 72 * 60), // 72h out
  class_types: { name: "BLS Provider" },
  locations: { name: "HQ", city: "Tampa", state: "FL" },
};

const NEAR_SESSION = {
  ...FUTURE_SESSION,
  starts_at: addFloatingMinutes(floatingNow(), 10 * 60), // 10h out
};

describe("POST /api/sessions/[id]/cancel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("instructor can cancel their own session more than 48 hours out", async () => {
    mockActor("instructor");
    mockFromSequence([
      chain({ data: FUTURE_SESSION, error: null }), // fetch session
      chain({ data: null, error: null }), // update
    ]);

    const res = await POST(makeRequest(), params());
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.ok).toBe(true);
  });

  test("instructor is blocked from cancelling their own session within 48 hours", async () => {
    mockActor("instructor");
    mockFromSequence([chain({ data: NEAR_SESSION, error: null })]);

    const res = await POST(makeRequest(), params());
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.error).toMatch(/call daniel/i);
  });

  test("manager can cancel a session within 48 hours (not restricted by the window)", async () => {
    mockActor("manager");
    mockFromSequence([
      chain({ data: NEAR_SESSION, error: null }),
      chain({ data: null, error: null }),
    ]);

    const res = await POST(makeRequest(), params());
    expect(res.status).toBe(200);
  });

  test("an inspector who teaches can cancel their own session more than 48 hours out, like an instructor", async () => {
    mockActor("inspector");
    mockFromSequence([
      chain({ data: FUTURE_SESSION, error: null }),
      chain({ data: null, error: null }),
    ]);

    expect((await POST(makeRequest(), params())).status).toBe(200);
  });

  test("an inspector is blocked within 48 hours, NOT treated like a manager", async () => {
    mockActor("inspector");
    mockFromSequence([chain({ data: NEAR_SESSION, error: null })]);

    const res = await POST(makeRequest(), params());
    expect(res.status).toBe(403);
    expect((await res.json()).error).toMatch(/call daniel/i);
  });

  test("an inspector cannot cancel a session they don't own", async () => {
    mockActor("inspector", OTHER_INSTRUCTOR_ID);
    mockFromSequence([chain({ data: FUTURE_SESSION, error: null })]);

    const res = await POST(makeRequest(), params());
    expect(res.status).toBe(403);
    expect((await res.json()).error).toMatch(/only cancel your own/i);
  });

  test("instructor cannot cancel a session they don't own", async () => {
    mockActor("instructor", OTHER_INSTRUCTOR_ID);
    mockFromSequence([chain({ data: FUTURE_SESSION, error: null })]);

    const res = await POST(makeRequest(), params());
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.error).toMatch(/only cancel your own/i);
  });

  test("returns 409 when the session is already cancelled", async () => {
    mockActor("manager");
    mockFromSequence([
      chain({ data: { ...FUTURE_SESSION, status: "cancelled" }, error: null }),
    ]);

    const res = await POST(makeRequest(), params());
    expect(res.status).toBe(409);
  });

  test("returns 400 when the cancellation reason is too short", async () => {
    mockActor("manager");
    const res = await POST(makeRequest("too short"), params());
    expect(res.status).toBe(400);
  });

  test("returns 404 when the session doesn't exist", async () => {
    mockActor("manager");
    mockFromSequence([chain({ data: null, error: null })]);

    const res = await POST(makeRequest(), params());
    expect(res.status).toBe(404);
  });

  describe("who is notified", () => {
    const ACTOR_ID = INSTRUCTOR_ID;
    const BOSS_ID = "44444444-4444-4444-4444-444444444444";
    const MANAGER_ID = "55555555-5555-5555-5555-555555555555";
    const ACLS_PERSON_ID = "66666666-6666-6666-6666-666666666666";
    const ACLS_INSPECTOR_ID = "77777777-7777-7777-7777-777777777777";
    const PLAIN_INSPECTOR_ID = "88888888-8888-8888-8888-888888888888";

    /** Active staff. The actor is a BLS-only instructor unless a test says otherwise. */
    const STAFF = [
      { id: BOSS_ID, email: "boss@superherocpr.com", role: "super_admin" },
      { id: MANAGER_ID, email: "manager@superherocpr.com", role: "manager" },
      { id: ACTOR_ID, email: "actor@superherocpr.com", role: "instructor" },
      { id: OTHER_INSTRUCTOR_ID, email: "bls@superherocpr.com", role: "instructor" },
      { id: ACLS_PERSON_ID, email: "acls@superherocpr.com", role: "instructor" },
      { id: ACLS_INSPECTOR_ID, email: "acls-inspector@superherocpr.com", role: "inspector" },
      { id: PLAIN_INSPECTOR_ID, email: "plain-inspector@superherocpr.com", role: "inspector" },
    ];
    const ACLS_TAGS = [
      { profile_id: ACLS_PERSON_ID, tag: "acls" },
      { profile_id: ACLS_INSPECTOR_ID, tag: "acls" },
    ];
    const BOOKED = [{ session_id: SESSION_ID }];
    const ACLS_SESSION = {
      ...FUTURE_SESSION,
      class_types: { name: "ACLS Renewals", required_tag: "acls" },
    };
    const BLS_SESSION = {
      ...FUTURE_SESSION,
      class_types: { name: "BLS Provider", required_tag: "bls" },
    };

    type Rows = unknown[] | null;

    /**
     * Table-aware fake. Unlike a call-order sequence it keeps working if the
     * route reorders its queries, and it applies `.in` / `.eq` to the rows so
     * the role filters in the route and helpers are exercised for real.
     */
    function mockTables(tables: {
      session: Record<string, unknown>;
      bookings?: Rows;
      bookingsError?: boolean;
      invoices?: Rows;
      profiles?: Rows;
      tags?: Rows;
    }) {
      const rowsFor = (table: string): { data: unknown; error: unknown } => {
        switch (table) {
          case "class_sessions":
            return { data: tables.session, error: null };
          case "bookings":
            return tables.bookingsError
              ? { data: null, error: { message: "boom" } }
              : { data: tables.bookings ?? [], error: null };
          case "invoices":
            return { data: tables.invoices ?? [], error: null };
          case "profiles":
            return { data: tables.profiles ?? STAFF, error: null };
          case "instructor_teaching_tags":
            return { data: tables.tags ?? [], error: null };
          default:
            return { data: [], error: null };
        }
      };

      const from = vi.fn((table: string) => {
        const base = rowsFor(table);
        let rows = base.data;
        const c: Record<string, unknown> = {};
        const self = () => c;
        c.select = vi.fn(self);
        c.update = vi.fn(self);
        c.gt = vi.fn(self);
        c.eq = vi.fn((col: string, val: unknown) => {
          if (Array.isArray(rows)) {
            rows = rows.filter((r) => !(col in r) || (r as Record<string, unknown>)[col] === val);
          }
          return c;
        });
        c.in = vi.fn((col: string, vals: unknown[]) => {
          if (Array.isArray(rows)) {
            rows = rows.filter(
              (r) => !(col in r) || vals.includes((r as Record<string, unknown>)[col])
            );
          }
          return c;
        });
        c.single = vi.fn(() => Promise.resolve({ data: rows, error: base.error }));
        c.then = (resolve: (v: unknown) => unknown) =>
          Promise.resolve({ data: rows, error: base.error }).then(resolve);
        return c;
      });
      (createAdminClient as ReturnType<typeof vi.fn>).mockResolvedValue({ from });
    }

    /** The recipients of each email sent, keyed by which email it was. */
    function sentRecipients(): { cancelled: string[] | null; opportunity: string[] | null } {
      const out: { cancelled: string[] | null; opportunity: string[] | null } = {
        cancelled: null,
        opportunity: null,
      };
      for (const [msg] of sendMock.mock.calls as [{ to: string | string[]; subject: string }][]) {
        const to = ([] as string[]).concat(msg.to).sort();
        if (/^Class cancelled/.test(msg.subject)) out.cancelled = to;
        if (/^Open Class Opportunity/.test(msg.subject)) out.opportunity = to;
      }
      return out;
    }

    beforeEach(() => {
      process.env.RESEND_API_KEY = "test-key";
      process.env.RESEND_FROM_EMAIL = "noreply@superherocpr.com";
      sendMock.mockClear();
      mockActor("instructor", ACTOR_ID);
    });

    afterEach(() => {
      delete process.env.RESEND_API_KEY;
      delete process.env.RESEND_FROM_EMAIL;
    });

    test("an empty class is just cancelled: nobody is emailed", async () => {
      mockTables({ session: BLS_SESSION, bookings: [], invoices: [] });

      const res = await POST(makeRequest(), params());
      expect(res.status).toBe(200);
      expect(sendMock).not.toHaveBeenCalled();
    });

    test("a booked class notifies admins and managers", async () => {
      mockTables({ session: BLS_SESSION, bookings: BOOKED });

      await POST(makeRequest(), params());
      expect(sentRecipients().cancelled).toEqual([
        "boss@superherocpr.com",
        "manager@superherocpr.com",
      ]);
    });

    test("a class held only by an unpaid group invoice counts as booked", async () => {
      mockTables({
        session: BLS_SESSION,
        bookings: [],
        invoices: [{ class_session_id: SESSION_ID }],
      });

      await POST(makeRequest(), params());
      const sent = sentRecipients();
      expect(sent.cancelled).not.toBeNull();
      expect(sent.opportunity).not.toBeNull();
    });

    test("a BLS class is offered to every qualified staff member except whoever cancelled", async () => {
      mockTables({ session: BLS_SESSION, bookings: BOOKED, tags: ACLS_TAGS });

      await POST(makeRequest(), params());
      expect(sentRecipients().opportunity).toEqual([
        "acls-inspector@superherocpr.com",
        "acls@superherocpr.com",
        "bls@superherocpr.com",
        "boss@superherocpr.com",
        "manager@superherocpr.com",
      ]);
    });

    test("an ACLS class is NOT offered to BLS-only instructors or untagged managers", async () => {
      mockTables({ session: ACLS_SESSION, bookings: BOOKED, tags: ACLS_TAGS });

      await POST(makeRequest(), params());
      const opportunity = sentRecipients().opportunity;
      expect(opportunity).toEqual([
        "acls-inspector@superherocpr.com",
        "acls@superherocpr.com",
        "boss@superherocpr.com",
      ]);
      expect(opportunity).not.toContain("bls@superherocpr.com");
      expect(opportunity).not.toContain("manager@superherocpr.com");
    });

    test("tags decide, not the role: a tagged inspector is offered the class, an untagged one is not", async () => {
      mockTables({ session: BLS_SESSION, bookings: BOOKED, tags: ACLS_TAGS });

      await POST(makeRequest(), params());
      const opportunity = sentRecipients().opportunity;
      expect(opportunity).toContain("acls-inspector@superherocpr.com");
      expect(opportunity).not.toContain("plain-inspector@superherocpr.com");
    });

    test("the cancelling instructor is left off their own opportunity email", async () => {
      mockTables({ session: BLS_SESSION, bookings: BOOKED });

      await POST(makeRequest(), params());
      expect(sentRecipients().opportunity).not.toContain("actor@superherocpr.com");
    });

    test("a cancelling manager is also left off the opportunity email", async () => {
      mockActor("manager", MANAGER_ID);
      mockTables({ session: BLS_SESSION, bookings: BOOKED });

      await POST(makeRequest(), params());
      expect(sentRecipients().opportunity).not.toContain("manager@superherocpr.com");
    });

    test("if the only ACLS instructor cancels, only super admins and managers hear about it", async () => {
      mockActor("instructor", ACLS_PERSON_ID);
      mockTables({
        session: { ...ACLS_SESSION, instructor_id: ACLS_PERSON_ID },
        bookings: BOOKED,
        tags: ACLS_TAGS,
      });

      await POST(makeRequest(), params());
      const sent = sentRecipients();
      // The cancellation notice still reaches the admins and managers...
      expect(sent.cancelled).toEqual(["boss@superherocpr.com", "manager@superherocpr.com"]);
      // ...and the only qualified people left for the offer are the tagged inspector and the super admin.
      expect(sent.opportunity).toEqual(["acls-inspector@superherocpr.com", "boss@superherocpr.com"]);
    });

    test("still notifies when the students check fails, rather than staying silent", async () => {
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      mockTables({ session: BLS_SESSION, bookingsError: true });

      const res = await POST(makeRequest(), params());
      expect(res.status).toBe(200);
      expect(sentRecipients().cancelled).not.toBeNull();
      errorSpy.mockRestore();
    });
  });
});
