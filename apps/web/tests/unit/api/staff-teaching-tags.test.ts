/**
 * Unit tests for PUT /api/staff/[id]/teaching-tags
 * (app/api/staff/[id]/teaching-tags/route.ts)
 *
 * Tags decide who is offered, and may claim, open classes, so the route must be
 * closed to everyone below manager, reject anything that is not a known tag,
 * refuse to tag super admins, and apply only the difference (adds and removes)
 * with the granting staff member recorded.
 *
 * External dependencies are mocked:
 *   @/lib/supabase/server     — prevents Next.js cookies() runtime requirement
 *   @/lib/auth/effective-role — session auth resolution
 */
import { describe, test, expect, vi, beforeEach } from "vitest";
import { PUT } from "@/app/api/staff/[id]/teaching-tags/route";

vi.mock("@/lib/supabase/server", () => ({
  createAdminClient: vi.fn(),
}));

vi.mock("@/lib/auth/effective-role", () => ({
  requireApiRole: vi.fn(),
}));

import { createAdminClient } from "@/lib/supabase/server";
import { requireApiRole } from "@/lib/auth/effective-role";

const ACTOR_ID = "11111111-1111-1111-1111-111111111111";
const TARGET_ID = "22222222-2222-2222-2222-222222222222";

function makeRequest(body: unknown): Request {
  return new Request(`https://superherocpr.com/api/staff/${TARGET_ID}/teaching-tags`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function params() {
  return { params: Promise.resolve({ id: TARGET_ID }) };
}

function allowManager() {
  (requireApiRole as ReturnType<typeof vi.fn>).mockResolvedValue({
    actor: { user: { id: ACTOR_ID }, effectiveRole: "manager" },
  });
}

/**
 * Fake admin client. `existingTags` is what the table holds for the target;
 * delete/insert calls are captured so the test can assert exactly what changed.
 */
function mockDb(opts: {
  target: { id: string; role: string } | null;
  existingTags?: string[];
}) {
  const deleted: { filters: unknown[][] }[] = [];
  const inserted: unknown[] = [];

  const from = vi.fn((table: string) => {
    const c: Record<string, unknown> = {};
    const filters: unknown[][] = [];
    let mode: "select" | "delete" = "select";
    c.select = vi.fn(() => c);
    c.eq = vi.fn((...args: unknown[]) => {
      filters.push(["eq", ...args]);
      return c;
    });
    c.in = vi.fn((...args: unknown[]) => {
      filters.push(["in", ...args]);
      return c;
    });
    c.delete = vi.fn(() => {
      mode = "delete";
      return c;
    });
    c.insert = vi.fn((rows: unknown) => {
      inserted.push(rows);
      return Promise.resolve({ error: null });
    });
    c.single = vi.fn(() => Promise.resolve({ data: opts.target, error: null }));
    c.then = (resolve: (v: unknown) => unknown) => {
      if (mode === "delete") deleted.push({ filters });
      const data =
        table === "instructor_teaching_tags" && mode === "select"
          ? (opts.existingTags ?? []).map((tag) => ({ tag }))
          : null;
      return Promise.resolve({ data, error: null }).then(resolve);
    };
    return c;
  });
  (createAdminClient as ReturnType<typeof vi.fn>).mockResolvedValue({ from });
  return { deleted, inserted };
}

describe("PUT /api/staff/[id]/teaching-tags", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    allowManager();
  });

  test("is closed to anyone below manager", async () => {
    (requireApiRole as ReturnType<typeof vi.fn>).mockResolvedValue({
      error: new Response("Forbidden", { status: 403 }),
    });
    const res = await PUT(makeRequest({ tags: ["acls"] }), params());
    expect(res.status).toBe(403);
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  test("only managers and super admins are allowed through the role check", async () => {
    mockDb({ target: { id: TARGET_ID, role: "instructor" } });
    await PUT(makeRequest({ tags: ["bls"] }), params());
    expect(requireApiRole).toHaveBeenCalledWith(["manager", "super_admin"]);
  });

  test("rejects an unknown tag", async () => {
    mockDb({ target: { id: TARGET_ID, role: "instructor" } });
    const res = await PUT(makeRequest({ tags: ["acls", "wizard"] }), params());
    expect(res.status).toBe(400);
  });

  test("rejects a body that is not a tag list", async () => {
    mockDb({ target: { id: TARGET_ID, role: "instructor" } });
    expect((await PUT(makeRequest({ tags: "acls" }), params())).status).toBe(400);
    expect((await PUT(makeRequest("not json"), params())).status).toBe(400);
  });

  test("returns 404 for a staff member that does not exist", async () => {
    mockDb({ target: null });
    const res = await PUT(makeRequest({ tags: ["acls"] }), params());
    expect(res.status).toBe(404);
  });

  test("refuses to tag a super admin", async () => {
    const { inserted } = mockDb({ target: { id: TARGET_ID, role: "super_admin" } });
    const res = await PUT(makeRequest({ tags: ["acls"] }), params());
    expect(res.status).toBe(400);
    expect(inserted).toHaveLength(0);
  });

  test("refuses to tag a customer", async () => {
    const { inserted } = mockDb({ target: { id: TARGET_ID, role: "customer" } });
    const res = await PUT(makeRequest({ tags: ["acls"] }), params());
    expect(res.status).toBe(400);
    expect(inserted).toHaveLength(0);
  });

  test("grants ACLS to an instructor and records who granted it", async () => {
    const { inserted, deleted } = mockDb({
      target: { id: TARGET_ID, role: "instructor" },
      existingTags: [],
    });

    const res = await PUT(makeRequest({ tags: ["acls"] }), params());
    expect(res.status).toBe(200);
    expect((await res.json()).data.tags).toEqual(["acls"]);
    expect(inserted).toEqual([[{ profile_id: TARGET_ID, tag: "acls", granted_by: ACTOR_ID }]]);
    expect(deleted).toHaveLength(0);
  });

  test("removes a tag that is no longer ticked and adds the new one in the same save", async () => {
    const { inserted, deleted } = mockDb({
      target: { id: TARGET_ID, role: "instructor" },
      existingTags: ["acls"],
    });

    const res = await PUT(makeRequest({ tags: ["bls", "pals"] }), params());
    expect(res.status).toBe(200);
    expect(inserted).toEqual([
      [
        { profile_id: TARGET_ID, tag: "bls", granted_by: ACTOR_ID },
        { profile_id: TARGET_ID, tag: "pals", granted_by: ACTOR_ID },
      ],
    ]);
    expect(deleted).toHaveLength(1);
    expect(deleted[0].filters).toContainEqual(["eq", "profile_id", TARGET_ID]);
    expect(deleted[0].filters).toContainEqual(["in", "tag", ["acls"]]);
  });

  test("requires at least one tag, because an empty list would silently mean the default", async () => {
    const { inserted, deleted } = mockDb({
      target: { id: TARGET_ID, role: "instructor" },
      existingTags: ["acls"],
    });

    const res = await PUT(makeRequest({ tags: [] }), params());
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/at least one/i);
    expect(inserted).toHaveLength(0);
    expect(deleted).toHaveLength(0);
  });

  test("tags an inspector, who may also teach", async () => {
    const { inserted } = mockDb({
      target: { id: TARGET_ID, role: "inspector" },
      existingTags: [],
    });

    const res = await PUT(makeRequest({ tags: ["acls"] }), params());
    expect(res.status).toBe(200);
    expect(inserted).toEqual([[{ profile_id: TARGET_ID, tag: "acls", granted_by: ACTOR_ID }]]);
  });

  test("an inspector may be saved with no tags, which means they do not teach", async () => {
    const { inserted, deleted } = mockDb({
      target: { id: TARGET_ID, role: "inspector" },
      existingTags: ["acls"],
    });

    const res = await PUT(makeRequest({ tags: [] }), params());
    expect(res.status).toBe(200);
    expect(inserted).toHaveLength(0);
    expect(deleted).toHaveLength(1);
    expect(deleted[0].filters).toContainEqual(["in", "tag", ["acls"]]);
  });

  test("a manager still cannot be saved with no tags", async () => {
    const { deleted } = mockDb({
      target: { id: TARGET_ID, role: "manager" },
      existingTags: ["acls"],
    });

    expect((await PUT(makeRequest({ tags: [] }), params())).status).toBe(400);
    expect(deleted).toHaveLength(0);
  });

  test("accepts the Super Hero CPR tag on its own", async () => {
    const { inserted } = mockDb({
      target: { id: TARGET_ID, role: "instructor" },
      existingTags: ["bls"],
    });

    const res = await PUT(makeRequest({ tags: ["super"] }), params());
    expect(res.status).toBe(200);
    expect(inserted).toEqual([[{ profile_id: TARGET_ID, tag: "super", granted_by: ACTOR_ID }]]);
  });

  test("leaves tags that are unchanged alone", async () => {
    const { inserted, deleted } = mockDb({
      target: { id: TARGET_ID, role: "manager" },
      existingTags: ["acls"],
    });

    const res = await PUT(makeRequest({ tags: ["acls"] }), params());
    expect(res.status).toBe(200);
    expect(inserted).toHaveLength(0);
    expect(deleted).toHaveLength(0);
  });
});
