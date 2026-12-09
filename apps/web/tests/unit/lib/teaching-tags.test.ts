/**
 * Unit tests for lib/teaching-tags.ts: who is qualified to teach which class.
 *
 * Rules under test: BLS is the baseline for every teaching role, ACLS implies
 * BLS (not the reverse), instructors and managers are filtered by tags,
 * super_admins bypass the check, non-teaching roles never qualify, and a failed
 * tag lookup degrades toward the baseline rather than throwing.
 */
import { describe, test, expect, vi } from "vitest";
import {
  TEACHING_TAGS,
  isTeachingTag,
  requiredTagOf,
  effectiveTags,
  canTeachTag,
  loadTeachingTags,
  actorCanTeach,
  getQualifiedTeachers,
} from "@/lib/teaching-tags";
import type { AnySupabaseClient } from "@/lib/team-bookings";

interface QueryResult {
  data: unknown;
  error: { message: string } | null;
}

/** Fake admin client handing back a fixed result per table, recording `.in` filters. */
function fakeAdmin(tables: Record<string, QueryResult>) {
  const inCalls: Record<string, unknown[][]> = {};
  const from = vi.fn((table: string) => {
    const result = tables[table] ?? { data: [], error: null };
    const c: Record<string, unknown> = {};
    c.select = vi.fn(() => c);
    c.eq = vi.fn(() => c);
    c.in = vi.fn((...args: unknown[]) => {
      (inCalls[table] ??= []).push(args);
      return c;
    });
    c.then = (resolve: (v: QueryResult) => unknown) => Promise.resolve(result).then(resolve);
    return c;
  });
  return { admin: { from } as unknown as AnySupabaseClient, from, inCalls };
}

describe("tag basics", () => {
  test("knows bls and acls, rejects anything else", () => {
    expect([...TEACHING_TAGS]).toEqual(["bls", "acls"]);
    expect(isTeachingTag("acls")).toBe(true);
    expect(isTeachingTag("pals")).toBe(false);
    expect(isTeachingTag(undefined)).toBe(false);
  });

  test("a missing or unknown required tag falls back to bls so a class is never hidden from everyone", () => {
    expect(requiredTagOf("acls")).toBe("acls");
    expect(requiredTagOf(null)).toBe("bls");
    expect(requiredTagOf("nonsense")).toBe("bls");
  });
});

describe("effectiveTags", () => {
  test("everyone has the bls baseline even with nothing stored", () => {
    expect([...effectiveTags([])]).toEqual(["bls"]);
  });

  test("acls implies bls", () => {
    expect([...effectiveTags(["acls"])].sort()).toEqual(["acls", "bls"]);
  });

  test("unknown stored values are ignored", () => {
    expect([...effectiveTags(["pals", "acls"])].sort()).toEqual(["acls", "bls"]);
  });
});

describe("canTeachTag", () => {
  test("an ACLS instructor can teach both ACLS and BLS classes", () => {
    expect(canTeachTag("instructor", ["acls"], "acls")).toBe(true);
    expect(canTeachTag("instructor", ["acls"], "bls")).toBe(true);
  });

  test("a BLS-only instructor can teach BLS but NOT ACLS classes", () => {
    expect(canTeachTag("instructor", [], "bls")).toBe(true);
    expect(canTeachTag("instructor", [], "acls")).toBe(false);
  });

  test("managers are filtered by tags like instructors", () => {
    expect(canTeachTag("manager", [], "acls")).toBe(false);
    expect(canTeachTag("manager", ["acls"], "acls")).toBe(true);
  });

  test("super admins can teach anything with no tags at all", () => {
    expect(canTeachTag("super_admin", [], "acls")).toBe(true);
    expect(canTeachTag("super_admin", [], "bls")).toBe(true);
  });

  test("customers and inspectors never qualify, even holding acls", () => {
    expect(canTeachTag("customer", ["acls"], "bls")).toBe(false);
    expect(canTeachTag("inspector", ["acls"], "bls")).toBe(false);
  });
});

describe("loadTeachingTags", () => {
  test("groups stored tags by profile and skips unknown tag values", async () => {
    const { admin } = fakeAdmin({
      instructor_teaching_tags: {
        data: [
          { profile_id: "p1", tag: "acls" },
          { profile_id: "p1", tag: "bls" },
          { profile_id: "p2", tag: "pals" },
        ],
        error: null,
      },
    });
    const tags = await loadTeachingTags(admin, ["p1", "p2"]);
    expect(tags.get("p1")).toEqual(["acls", "bls"]);
    expect(tags.has("p2")).toBe(false);
  });

  test("does not query when there is nobody to look up", async () => {
    const { admin, from } = fakeAdmin({});
    expect((await loadTeachingTags(admin, [])).size).toBe(0);
    expect(from).not.toHaveBeenCalled();
  });

  test("a database error falls back to the baseline instead of throwing", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { admin } = fakeAdmin({
      instructor_teaching_tags: { data: null, error: { message: "relation does not exist" } },
    });
    const tags = await loadTeachingTags(admin, ["p1"]);
    expect(tags.size).toBe(0);
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });
});

describe("actorCanTeach", () => {
  test("a super admin is qualified without any tag lookup", async () => {
    const { admin, from } = fakeAdmin({});
    expect(await actorCanTeach(admin, { userId: "u1", role: "super_admin" }, "acls")).toBe(true);
    expect(from).not.toHaveBeenCalled();
  });

  test("a non-teaching role is rejected without any tag lookup", async () => {
    const { admin, from } = fakeAdmin({});
    expect(await actorCanTeach(admin, { userId: "u1", role: "customer" }, "bls")).toBe(false);
    expect(from).not.toHaveBeenCalled();
  });

  test("an instructor is checked against their stored tags", async () => {
    const { admin } = fakeAdmin({
      instructor_teaching_tags: { data: [{ profile_id: "u1", tag: "acls" }], error: null },
    });
    expect(await actorCanTeach(admin, { userId: "u1", role: "instructor" }, "acls")).toBe(true);
  });

  test("an instructor with no stored tags cannot claim an ACLS class", async () => {
    const { admin } = fakeAdmin({});
    expect(await actorCanTeach(admin, { userId: "u1", role: "instructor" }, "acls")).toBe(false);
    expect(await actorCanTeach(admin, { userId: "u1", role: "instructor" }, "bls")).toBe(true);
  });
});

describe("getQualifiedTeachers", () => {
  const staff = {
    data: [
      { id: "bls-inst", email: "bls@x.com", role: "instructor" },
      { id: "acls-inst", email: "acls@x.com", role: "instructor" },
      { id: "mgr", email: "mgr@x.com", role: "manager" },
      { id: "boss", email: "boss@x.com", role: "super_admin" },
      { id: "no-email", email: null, role: "instructor" },
    ],
    error: null,
  };
  const tags = {
    data: [{ profile_id: "acls-inst", tag: "acls" }],
    error: null,
  };

  test("a BLS class goes to every active teaching-role staff member with an email", async () => {
    const { admin } = fakeAdmin({ profiles: staff, instructor_teaching_tags: tags });
    const ids = (await getQualifiedTeachers(admin, "bls")).map((t) => t.id).sort();
    expect(ids).toEqual(["acls-inst", "bls-inst", "boss", "mgr"]);
  });

  test("an ACLS class skips BLS-only instructors and untagged managers but keeps super admins", async () => {
    const { admin } = fakeAdmin({ profiles: staff, instructor_teaching_tags: tags });
    const ids = (await getQualifiedTeachers(admin, "acls")).map((t) => t.id).sort();
    expect(ids).toEqual(["acls-inst", "boss"]);
  });

  test("the excluded profile (whoever just cancelled) is left out", async () => {
    const { admin } = fakeAdmin({ profiles: staff, instructor_teaching_tags: tags });
    const ids = (
      await getQualifiedTeachers(admin, "acls", { excludeProfileId: "acls-inst" })
    ).map((t) => t.id);
    expect(ids).toEqual(["boss"]);
  });

  test("if no instructor is qualified only super admins remain", async () => {
    const { admin } = fakeAdmin({ profiles: staff, instructor_teaching_tags: { data: [], error: null } });
    const ids = (await getQualifiedTeachers(admin, "acls")).map((t) => t.id);
    expect(ids).toEqual(["boss"]);
  });

  test("super admins are not included in the tag lookup, since they bypass it", async () => {
    const { admin, inCalls } = fakeAdmin({ profiles: staff, instructor_teaching_tags: tags });
    await getQualifiedTeachers(admin, "acls");
    const lookedUp = inCalls.instructor_teaching_tags[0][1] as string[];
    expect(lookedUp).not.toContain("boss");
    expect(lookedUp).toContain("mgr");
  });
});
