/**
 * Unit tests for who is offered a customer-class-request on approval
 * (POST /api/class-requests/[id]/approve, app/api/class-requests/[id]/approve/route.ts).
 *
 * Approving creates an instructor-less session and emails it to staff as a
 * first-come-first-serve offer. That offer now goes only to staff qualified for
 * the class type (lib/teaching-tags.ts): a BLS-only instructor is not offered an
 * ACLS class, super admins always are.
 */
import { describe, test, expect, vi, beforeEach } from "vitest";

const sendEmailsMock = vi.fn().mockResolvedValue({ sent: 2, failed: 0, results: [] });
vi.mock("@/lib/send-email", () => ({
  sendEmail: vi.fn().mockResolvedValue({ sent: true, id: "email-1" }),
  sendEmails: (...args: unknown[]) => sendEmailsMock(...args),
  isEmailConfigured: () => true,
}));

vi.mock("@/lib/supabase/server", () => ({
  createAdminClient: vi.fn(),
}));

vi.mock("@/lib/auth/effective-role", () => ({ requireApiRole: vi.fn() }));

import { POST } from "@/app/api/class-requests/[id]/approve/route";
import { createAdminClient } from "@/lib/supabase/server";
import { requireApiRole } from "@/lib/auth/effective-role";

const REQUEST_ID = "22222222-2222-2222-2222-222222222222";
const SESSION_ID = "33333333-3333-3333-3333-333333333333";
const ACLS_ID = "66666666-6666-6666-6666-666666666666";

interface Result {
  data: unknown;
  error: unknown;
}

/** Table-aware fake: `single` for .single()/.maybeSingle() reads, `list` for plain reads. */
function mockTables(tables: Record<string, { single?: Result; list?: Result }>) {
  const from = vi.fn((table: string) => {
    const cfg = tables[table] ?? {};
    let rows = cfg.list?.data;
    const c: Record<string, unknown> = {};
    const self = () => c;
    for (const m of ["select", "insert", "update", "delete", "gt"]) c[m] = vi.fn(self);
    c.eq = vi.fn((col: string, val: unknown) => {
      if (Array.isArray(rows)) {
        rows = rows.filter((r) => !(col in r) || (r as Record<string, unknown>)[col] === val);
      }
      return c;
    });
    c.in = vi.fn((col: string, vals: unknown[]) => {
      if (Array.isArray(rows)) {
        rows = rows.filter((r) => !(col in r) || vals.includes((r as Record<string, unknown>)[col]));
      }
      return c;
    });
    const one = () => Promise.resolve(cfg.single ?? { data: null, error: null });
    c.single = vi.fn(one);
    c.maybeSingle = vi.fn(one);
    c.then = (resolve: (v: Result) => unknown) =>
      Promise.resolve(cfg.list ? { data: rows, error: cfg.list.error } : { data: null, error: null }).then(resolve);
    return c;
  });
  (createAdminClient as ReturnType<typeof vi.fn>).mockResolvedValue({ from });
}

const STAFF = {
  data: [
    { id: "boss", email: "boss@x.com", role: "super_admin" },
    { id: "mgr", email: "mgr@x.com", role: "manager" },
    { id: "bls", email: "bls@x.com", role: "instructor" },
    { id: ACLS_ID, email: "acls@x.com", role: "instructor" },
    { id: "acls-insp", email: "acls-insp@x.com", role: "inspector" },
    { id: "plain-insp", email: "plain-insp@x.com", role: "inspector" },
  ],
  error: null,
};
const TAGS = {
  data: [
    { profile_id: ACLS_ID, tag: "acls" },
    { profile_id: "acls-insp", tag: "acls" },
  ],
  error: null,
};

/** A pending home-base customer-class-request for a class type needing `tag`. */
function requestFor(tag: string, className: string) {
  return {
    data: {
      id: REQUEST_ID,
      status: "pending",
      preferred_date: "2026-12-20",
      preferred_time_of_day: "morning",
      group_size: 6,
      venue_mode: "home_base",
      venue_location_id: "loc-1",
      venue_name: null,
      venue_address: null,
      venue_city: "Tampa",
      venue_state: "FL",
      venue_zip: "33601",
      travel_fee: 65,
      customer_id: "cust-1",
      class_type_id: "ct-1",
      class_types: {
        id: "ct-1",
        name: className,
        duration_minutes: 240,
        max_capacity: 12,
        price: 75,
        required_tag: tag,
      },
      profiles: { id: "cust-1", first_name: "Pat", last_name: "Customer", email: "pat@example.com" },
    },
    error: null,
  };
}

function tablesFor(tag: string, className: string) {
  return {
    class_requests: { single: requestFor(tag, className) },
    locations: { single: { data: { id: "loc-1", name: "HQ" }, error: null } },
    class_sessions: { single: { data: { id: SESSION_ID }, error: null } },
    profiles: { list: STAFF },
    instructor_teaching_tags: { list: TAGS },
  };
}

/** Recipients of the instructor-opportunity message, or null if none was sent. */
function opportunityRecipients(): string[] | null {
  for (const [batch] of sendEmailsMock.mock.calls as [Array<{ context: string; to: string | string[] }>][]) {
    const msg = batch.find((m) => m.context === "class-requests/approve:instructor-opportunity");
    if (msg) return ([] as string[]).concat(msg.to).sort();
  }
  return null;
}

async function approve(): Promise<Response> {
  return POST(new Request("https://superherocpr.com/api/class-requests/x/approve", { method: "POST" }), {
    params: Promise.resolve({ id: REQUEST_ID }),
  });
}

describe("POST /api/class-requests/[id]/approve: who is offered the class", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (requireApiRole as ReturnType<typeof vi.fn>).mockResolvedValue({
      actor: { user: { id: "approver" }, effectiveRole: "manager" },
    });
  });

  test("a BLS class is offered to every active teaching-role staff member", async () => {
    mockTables(tablesFor("bls", "BLS Provider"));
    const res = await approve();
    expect(res.status).toBe(200);
    expect(opportunityRecipients()).toEqual([
      "acls-insp@x.com",
      "acls@x.com",
      "bls@x.com",
      "boss@x.com",
      "mgr@x.com",
    ]);
  });

  test("an ACLS class is offered only to ACLS-tagged staff and super admins", async () => {
    mockTables(tablesFor("acls", "ACLS Renewals"));
    const res = await approve();
    expect(res.status).toBe(200);
    const recipients = opportunityRecipients();
    expect(recipients).toEqual(["acls-insp@x.com", "acls@x.com", "boss@x.com"]);
    expect(recipients).not.toContain("bls@x.com");
    expect(recipients).not.toContain("mgr@x.com");
  });

  test("tags decide, not the role: a tagged inspector is offered the class, an untagged one is not", async () => {
    mockTables(tablesFor("bls", "BLS Provider"));
    await approve();
    const recipients = opportunityRecipients();
    expect(recipients).toContain("acls-insp@x.com");
    expect(recipients).not.toContain("plain-insp@x.com");
  });

  test("the customer is still told it was approved even if nobody qualified can be offered the class", async () => {
    mockTables({
      ...tablesFor("acls", "ACLS Renewals"),
      profiles: { list: { data: [{ id: "bls", email: "bls@x.com", role: "instructor" }], error: null } },
      instructor_teaching_tags: { list: { data: [], error: null } },
    });
    const res = await approve();
    expect(res.status).toBe(200);
    expect(opportunityRecipients()).toBeNull();
    const batch = sendEmailsMock.mock.calls[0][0] as Array<{ context: string }>;
    expect(batch.map((m) => m.context)).toEqual(["class-requests/approve:customer"]);
  });
});
