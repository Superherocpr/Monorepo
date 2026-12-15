/**
 * Unit tests for the qualification guard on POST /api/sessions/[id]/accept-teach
 * (app/api/sessions/[id]/accept-teach/route.ts).
 *
 * Accepting a customer-class-request is first come, first serve, but only for
 * staff qualified for the class type (lib/teaching-tags.ts): a BLS-only
 * instructor or manager cannot take an ACLS class, super admins always can. The
 * guard must run server-side, before the session is touched, so a hidden banner
 * is not the only protection.
 *
 * The success path (customer email + automatic invoice) is covered elsewhere;
 * here a qualified caller is stopped at the atomic update with a 409, which
 * proves they got past the guard without faking invoicing.
 */
import { describe, test, expect, vi, beforeEach } from "vitest";
import { POST } from "@/app/api/sessions/[id]/accept-teach/route";

vi.mock("@/lib/supabase/server", () => ({ createAdminClient: vi.fn() }));
vi.mock("@/lib/auth/effective-role", () => ({ requireApiRole: vi.fn() }));
vi.mock("@/lib/send-email", () => ({
  sendEmail: vi.fn().mockResolvedValue({ sent: true, id: "email-1" }),
  sendEmails: vi.fn().mockResolvedValue({ sent: 0, failed: 0, results: [] }),
  isEmailConfigured: () => false,
}));

import { createAdminClient } from "@/lib/supabase/server";
import { requireApiRole } from "@/lib/auth/effective-role";

const USER_ID = "44444444-4444-4444-4444-444444444444";
const SESSION_ID = "33333333-3333-3333-3333-333333333333";

interface Result {
  data: unknown;
  error: unknown;
}

/** Table-aware fake; `update` is tracked so a rejected caller can be proven not to have touched the session. */
function mockTables(tables: Record<string, { single?: Result; afterUpdate?: Result; list?: Result }>) {
  const updateSpy = vi.fn();
  const from = vi.fn((table: string) => {
    const cfg = tables[table] ?? {};
    let updated = false;
    const c: Record<string, unknown> = {};
    const self = () => c;
    for (const m of ["select", "eq", "is", "in"]) c[m] = vi.fn(self);
    c.update = vi.fn((...args: unknown[]) => {
      updated = true;
      updateSpy(table, ...args);
      return c;
    });
    c.single = vi.fn(() =>
      Promise.resolve(updated && cfg.afterUpdate ? cfg.afterUpdate : (cfg.single ?? { data: null, error: null }))
    );
    c.then = (resolve: (v: Result) => unknown) =>
      Promise.resolve(cfg.list ?? { data: [], error: null }).then(resolve);
    return c;
  });
  (createAdminClient as ReturnType<typeof vi.fn>).mockResolvedValue({ from });
  return { updateSpy };
}

function mockActor(role: "instructor" | "manager" | "inspector" | "super_admin") {
  (requireApiRole as ReturnType<typeof vi.fn>).mockResolvedValue({
    actor: {
      user: { id: USER_ID },
      profile: { first_name: "Jamie", last_name: "Taker" },
      effectiveRole: role,
    },
  });
}

const sessionFor = (tag: string) => ({
  id: SESSION_ID,
  instructor_id: null,
  class_request_id: "req-1",
  starts_at: "2026-12-20T12:00:00",
  class_types: { name: tag === "acls" ? "ACLS Renewals" : "BLS Provider", price: 75, required_tag: tag },
  locations: { name: "HQ", city: "Tampa", state: "FL" },
});

/** Atomic update lost the race: the route answers 409 right after the guard. */
const LOST_RACE: Result = { data: null, error: { message: "no rows" } };

function tablesFor(tag: string, tags: unknown[] = []) {
  return {
    class_sessions: { single: { data: sessionFor(tag), error: null }, afterUpdate: LOST_RACE },
    instructor_teaching_tags: { list: { data: tags, error: null } },
  };
}

function call(): Promise<Response> {
  return POST(new Request("https://superherocpr.com/x", { method: "POST" }), {
    params: Promise.resolve({ id: SESSION_ID }),
  });
}

describe("POST /api/sessions/[id]/accept-teach: qualification", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  test("a BLS-only instructor cannot accept an ACLS class and the session is never touched", async () => {
    mockActor("instructor");
    const { updateSpy } = mockTables(tablesFor("acls"));

    const res = await call();
    expect(res.status).toBe(403);
    expect((await res.json()).error).toMatch(/requires ACLS/);
    expect(updateSpy).not.toHaveBeenCalled();
  });

  test("a manager without the ACLS tag cannot accept an ACLS class", async () => {
    mockActor("manager");
    const { updateSpy } = mockTables(tablesFor("acls"));

    expect((await call()).status).toBe(403);
    expect(updateSpy).not.toHaveBeenCalled();
  });

  test("an ACLS-tagged instructor gets past the guard on an ACLS class", async () => {
    mockActor("instructor");
    const { updateSpy } = mockTables(tablesFor("acls", [{ profile_id: USER_ID, tag: "acls" }]));

    expect((await call()).status).toBe(409); // reached the atomic update
    expect(updateSpy).toHaveBeenCalled();
  });

  test("tags decide, not the role: an inspector holding ACLS gets past the guard", async () => {
    mockActor("inspector");
    mockTables(tablesFor("acls", [{ profile_id: USER_ID, tag: "acls" }]));

    expect((await call()).status).toBe(409);
    const allowed = (requireApiRole as ReturnType<typeof vi.fn>).mock.calls[0][0] as string[];
    expect(allowed).toContain("inspector");
  });

  test("an inspector with no tags is rejected, even for a BLS class", async () => {
    mockActor("inspector");
    const { updateSpy } = mockTables(tablesFor("bls"));

    expect((await call()).status).toBe(403);
    expect(updateSpy).not.toHaveBeenCalled();
  });

  test("a super admin with no tags gets past the guard on an ACLS class", async () => {
    mockActor("super_admin");
    mockTables(tablesFor("acls"));

    expect((await call()).status).toBe(409);
  });

  test("a BLS-only instructor gets past the guard on a BLS class", async () => {
    mockActor("instructor");
    mockTables(tablesFor("bls"));

    expect((await call()).status).toBe(409);
  });
});
