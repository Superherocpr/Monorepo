/**
 * Unit tests for lib/teaching-tags.ts: who is qualified to teach which class.
 *
 * Tags: bls, acls, pals, super. ACLS and PALS cover BLS; every tag covers the
 * Super Hero CPR brand classes; `super` covers ONLY those, not even BLS. Tags
 * are explicit (no automatic BLS) except that an instructor or manager with none
 * saved defaults to BLS so nobody is locked out (an inspector has no default).
 * TAGS decide eligibility, not the role: any role that can hold tags (instructor,
 * manager, inspector) is qualified when their tags cover the class. super_admins
 * bypass, customers never qualify, and a failed tag lookup degrades to the
 * default rather than throwing.
 */
import { describe, test, expect, vi } from "vitest";
import {
  TEACHING_TAGS,
  TEACHING_TAG_LABELS,
  TEACHING_TAG_DESCRIPTIONS,
  isTeachingTag,
  requiredTagOf,
  tagsOrDefault,
  effectiveTags,
  teachableTags,
  tagsThatCover,
  isTaggableRole,
  displayTagsFor,
  requiresAtLeastOneTag,
  withoutUntaggedInspectors,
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
  test("knows bls, acls, pals and super, rejects anything else", () => {
    expect([...TEACHING_TAGS]).toEqual(["bls", "acls", "pals", "super"]);
    expect(isTeachingTag("pals")).toBe(true);
    expect(isTeachingTag("super")).toBe(true);
    expect(isTeachingTag("wizard")).toBe(false);
    expect(isTeachingTag(undefined)).toBe(false);
  });

  test("every tag has a label and a description for the admin forms", () => {
    for (const tag of TEACHING_TAGS) {
      expect(TEACHING_TAG_LABELS[tag]).toBeTruthy();
      expect(TEACHING_TAG_DESCRIPTIONS[tag]).toBeTruthy();
    }
  });

  test("a missing or unknown required tag falls back to bls so a class is never hidden from everyone", () => {
    expect(requiredTagOf("acls")).toBe("acls");
    expect(requiredTagOf("super")).toBe("super");
    expect(requiredTagOf(null)).toBe("bls");
    expect(requiredTagOf("nonsense")).toBe("bls");
  });
});

describe("tagsOrDefault", () => {
  test("a person with no tags saved defaults to bls so nobody is locked out", () => {
    expect(tagsOrDefault([])).toEqual(["bls"]);
  });

  test("saved tags are returned in display order, not the default", () => {
    expect(tagsOrDefault(["pals", "bls"])).toEqual(["bls", "pals"]);
    expect(tagsOrDefault(["super"])).toEqual(["super"]);
  });

  test("only-unknown saved values count as none saved", () => {
    expect(tagsOrDefault(["wizard"])).toEqual(["bls"]);
  });
});

describe("effectiveTags (what each tag covers)", () => {
  test("bls covers itself and the Super Hero CPR classes", () => {
    expect([...effectiveTags("instructor", ["bls"])].sort()).toEqual(["bls", "super"]);
  });

  test("acls covers bls and super", () => {
    expect([...effectiveTags("instructor", ["acls"])].sort()).toEqual(["acls", "bls", "super"]);
  });

  test("pals covers bls and super", () => {
    expect([...effectiveTags("instructor", ["pals"])].sort()).toEqual(["bls", "pals", "super"]);
  });

  test("super covers ONLY the Super Hero CPR classes, not bls", () => {
    expect([...effectiveTags("instructor", ["super"])]).toEqual(["super"]);
  });

  test("combined tags union their coverage", () => {
    expect([...effectiveTags("instructor", ["acls", "pals"])].sort()).toEqual(["acls", "bls", "pals", "super"]);
  });

  test("with nothing saved the default (bls) and its coverage apply", () => {
    expect([...effectiveTags("instructor", [])].sort()).toEqual(["bls", "super"]);
  });

  test("unknown stored values are ignored", () => {
    expect([...effectiveTags("instructor", ["wizard", "acls"])].sort()).toEqual(["acls", "bls", "super"]);
  });

  test("an untagged inspector can teach nothing, an untagged instructor defaults to bls", () => {
    expect([...effectiveTags("inspector", [])]).toEqual([]);
    expect([...effectiveTags("instructor", [])].sort()).toEqual(["bls", "super"]);
  });
});

describe("teachableTags (for the Directory)", () => {
  test("lists everything covered, in display order", () => {
    expect(teachableTags("instructor", ["acls"])).toEqual(["bls", "acls", "super"]);
    expect(teachableTags("instructor", ["super"])).toEqual(["super"]);
    expect(teachableTags("instructor", [])).toEqual(["bls", "super"]);
  });
});

describe("taggable roles and what the admin UI shows", () => {
  test("instructors, managers and inspectors can hold tags; super admins and customers cannot", () => {
    expect(isTaggableRole("instructor")).toBe(true);
    expect(isTaggableRole("manager")).toBe(true);
    expect(isTaggableRole("inspector")).toBe(true);
    expect(isTaggableRole("super_admin")).toBe(false);
    expect(isTaggableRole("customer")).toBe(false);
  });

  test("an instructor or manager with none saved shows the BLS default", () => {
    expect(displayTagsFor("instructor", [])).toEqual(["bls"]);
    expect(displayTagsFor("manager", [])).toEqual(["bls"]);
  });

  test("an inspector with none saved shows nothing: no default, they teach nothing", () => {
    expect(displayTagsFor("inspector", [])).toEqual([]);
  });

  test("saved tags show in display order for every taggable role", () => {
    expect(displayTagsFor("inspector", ["pals", "bls"])).toEqual(["bls", "pals"]);
    expect(displayTagsFor("instructor", ["super"])).toEqual(["super"]);
  });
});

describe("requiresAtLeastOneTag", () => {
  test("instructors and managers need a tag; inspectors may have none; others are n/a", () => {
    expect(requiresAtLeastOneTag("instructor")).toBe(true);
    expect(requiresAtLeastOneTag("manager")).toBe(true);
    expect(requiresAtLeastOneTag("inspector")).toBe(false);
    expect(requiresAtLeastOneTag("super_admin")).toBe(false);
  });
});

describe("withoutUntaggedInspectors (instructor pickers)", () => {
  const rows = [
    { id: "i1", role: "instructor" },
    { id: "m1", role: "manager" },
    { id: "s1", role: "super_admin" },
    { id: "p-tagged", role: "inspector" },
    { id: "p-plain", role: "inspector" },
  ];

  test("keeps everyone except inspectors with no tags", async () => {
    const { admin } = fakeAdmin({
      instructor_teaching_tags: { data: [{ profile_id: "p-tagged", tag: "super" }], error: null },
    });
    const kept = (await withoutUntaggedInspectors(admin, rows)).map((r) => r.id);
    expect(kept).toEqual(["i1", "m1", "s1", "p-tagged"]);
  });

  test("makes no tag lookup when there are no inspectors in the list", async () => {
    const { admin, from } = fakeAdmin({});
    const kept = await withoutUntaggedInspectors(admin, rows.filter((r) => r.role !== "inspector"));
    expect(kept.map((r) => r.id)).toEqual(["i1", "m1", "s1"]);
    expect(from).not.toHaveBeenCalled();
  });

  test("when the tag lookup fails, inspectors are dropped rather than shown by mistake", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { admin } = fakeAdmin({
      instructor_teaching_tags: { data: null, error: { message: "boom" } },
    });
    const kept = (await withoutUntaggedInspectors(admin, rows)).map((r) => r.id);
    expect(kept).toEqual(["i1", "m1", "s1"]);
    errorSpy.mockRestore();
  });
});

describe("tagsThatCover (who a class requirement reaches)", () => {
  test("a BLS class reaches BLS, ACLS and PALS instructors", () => {
    expect(tagsThatCover("bls")).toEqual(["bls", "acls", "pals"]);
  });

  test("an ACLS class reaches only ACLS", () => {
    expect(tagsThatCover("acls")).toEqual(["acls"]);
  });

  test("a PALS class reaches only PALS", () => {
    expect(tagsThatCover("pals")).toEqual(["pals"]);
  });

  test("a Super Hero CPR class reaches every tag", () => {
    expect(tagsThatCover("super")).toEqual(["bls", "acls", "pals", "super"]);
  });
});

describe("canTeachTag", () => {
  test("an ACLS instructor can teach ACLS, BLS and brand classes, but not PALS", () => {
    expect(canTeachTag("instructor", ["acls"], "acls")).toBe(true);
    expect(canTeachTag("instructor", ["acls"], "bls")).toBe(true);
    expect(canTeachTag("instructor", ["acls"], "super")).toBe(true);
    expect(canTeachTag("instructor", ["acls"], "pals")).toBe(false);
  });

  test("a PALS instructor can teach PALS, BLS and brand classes, but not ACLS", () => {
    expect(canTeachTag("instructor", ["pals"], "pals")).toBe(true);
    expect(canTeachTag("instructor", ["pals"], "bls")).toBe(true);
    expect(canTeachTag("instructor", ["pals"], "acls")).toBe(false);
  });

  test("a BLS-only instructor can teach BLS and brand classes but not ACLS or PALS", () => {
    expect(canTeachTag("instructor", ["bls"], "bls")).toBe(true);
    expect(canTeachTag("instructor", ["bls"], "super")).toBe(true);
    expect(canTeachTag("instructor", ["bls"], "acls")).toBe(false);
    expect(canTeachTag("instructor", ["bls"], "pals")).toBe(false);
  });

  test("a Super-only instructor can teach ONLY Super Hero CPR brand classes", () => {
    expect(canTeachTag("instructor", ["super"], "super")).toBe(true);
    expect(canTeachTag("instructor", ["super"], "bls")).toBe(false);
    expect(canTeachTag("instructor", ["super"], "acls")).toBe(false);
    expect(canTeachTag("instructor", ["super"], "pals")).toBe(false);
  });

  test("with no tags saved an instructor is treated as BLS, not locked out", () => {
    expect(canTeachTag("instructor", [], "bls")).toBe(true);
    expect(canTeachTag("instructor", [], "super")).toBe(true);
    expect(canTeachTag("instructor", [], "acls")).toBe(false);
  });

  test("managers are filtered by tags like instructors", () => {
    expect(canTeachTag("manager", [], "acls")).toBe(false);
    expect(canTeachTag("manager", ["acls"], "acls")).toBe(true);
    expect(canTeachTag("manager", ["super"], "bls")).toBe(false);
  });

  test("super admins can teach anything with no tags at all", () => {
    for (const tag of TEACHING_TAGS) expect(canTeachTag("super_admin", [], tag)).toBe(true);
  });

  test("customers never qualify, even if tags somehow existed for them", () => {
    expect(canTeachTag("customer", ["acls"], "bls")).toBe(false);
  });

  test("tags decide, not the role: an inspector holding acls is qualified for ACLS, BLS and brand classes", () => {
    expect(canTeachTag("inspector", ["acls"], "acls")).toBe(true);
    expect(canTeachTag("inspector", ["acls"], "bls")).toBe(true);
    expect(canTeachTag("inspector", ["acls"], "super")).toBe(true);
    expect(canTeachTag("inspector", ["acls"], "pals")).toBe(false);
  });

  test("an inspector with no tags is qualified for nothing, with no BLS default", () => {
    for (const tag of TEACHING_TAGS) expect(canTeachTag("inspector", [], tag)).toBe(false);
  });

  test("the same tags give the same answer whatever the role (instructor, manager, inspector)", () => {
    for (const role of ["instructor", "manager", "inspector"]) {
      expect(canTeachTag(role, ["pals"], "pals")).toBe(true);
      expect(canTeachTag(role, ["pals"], "acls")).toBe(false);
      expect(canTeachTag(role, ["super"], "bls")).toBe(false);
    }
  });
});

describe("loadTeachingTags", () => {
  test("groups stored tags by profile and skips unknown tag values", async () => {
    const { admin } = fakeAdmin({
      instructor_teaching_tags: {
        data: [
          { profile_id: "p1", tag: "acls" },
          { profile_id: "p1", tag: "bls" },
          { profile_id: "p2", tag: "wizard" },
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

  test("a database error falls back to the default instead of throwing", async () => {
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

  test("an inspector holding the right tags is qualified, so tags decide not the role", async () => {
    const { admin } = fakeAdmin({
      instructor_teaching_tags: { data: [{ profile_id: "u1", tag: "acls" }], error: null },
    });
    expect(await actorCanTeach(admin, { userId: "u1", role: "inspector" }, "acls")).toBe(true);
  });

  test("an untagged inspector is not qualified for anything", async () => {
    const { admin } = fakeAdmin({});
    expect(await actorCanTeach(admin, { userId: "u1", role: "inspector" }, "bls")).toBe(false);
    expect(await actorCanTeach(admin, { userId: "u1", role: "inspector" }, "super")).toBe(false);
  });

  test("an instructor is checked against their stored tags", async () => {
    const { admin } = fakeAdmin({
      instructor_teaching_tags: { data: [{ profile_id: "u1", tag: "acls" }], error: null },
    });
    expect(await actorCanTeach(admin, { userId: "u1", role: "instructor" }, "acls")).toBe(true);
  });

  test("an instructor with no stored tags cannot claim an ACLS class but can claim BLS", async () => {
    const { admin } = fakeAdmin({});
    expect(await actorCanTeach(admin, { userId: "u1", role: "instructor" }, "acls")).toBe(false);
    expect(await actorCanTeach(admin, { userId: "u1", role: "instructor" }, "bls")).toBe(true);
  });

  test("a Super-only instructor cannot claim a BLS class", async () => {
    const { admin } = fakeAdmin({
      instructor_teaching_tags: { data: [{ profile_id: "u1", tag: "super" }], error: null },
    });
    expect(await actorCanTeach(admin, { userId: "u1", role: "instructor" }, "bls")).toBe(false);
    expect(await actorCanTeach(admin, { userId: "u1", role: "instructor" }, "super")).toBe(true);
  });
});

describe("getQualifiedTeachers", () => {
  const staff = {
    data: [
      { id: "bls-inst", email: "bls@x.com", role: "instructor" },
      { id: "acls-inst", email: "acls@x.com", role: "instructor" },
      { id: "super-inst", email: "super@x.com", role: "instructor" },
      { id: "mgr", email: "mgr@x.com", role: "manager" },
      { id: "boss", email: "boss@x.com", role: "super_admin" },
      { id: "no-email", email: null, role: "instructor" },
      { id: "acls-insp", email: "acls-insp@x.com", role: "inspector" },
      { id: "plain-insp", email: "plain-insp@x.com", role: "inspector" },
    ],
    error: null,
  };
  const tags = {
    data: [
      { profile_id: "acls-inst", tag: "acls" },
      { profile_id: "super-inst", tag: "super" },
      { profile_id: "acls-insp", tag: "acls" },
    ],
    error: null,
  };

  test("a BLS class goes to everyone who can teach BLS, but not a Super-only instructor", async () => {
    const { admin } = fakeAdmin({ profiles: staff, instructor_teaching_tags: tags });
    const ids = (await getQualifiedTeachers(admin, "bls")).map((t) => t.id).sort();
    expect(ids).toEqual(["acls-insp", "acls-inst", "bls-inst", "boss", "mgr"]);
  });

  test("a Super Hero CPR class goes to everyone with any tag, including Super-only", async () => {
    const { admin } = fakeAdmin({ profiles: staff, instructor_teaching_tags: tags });
    const ids = (await getQualifiedTeachers(admin, "super")).map((t) => t.id).sort();
    expect(ids).toEqual(["acls-insp", "acls-inst", "bls-inst", "boss", "mgr", "super-inst"]);
  });

  test("an ACLS class skips BLS-only, Super-only and untagged managers but keeps super admins", async () => {
    const { admin } = fakeAdmin({ profiles: staff, instructor_teaching_tags: tags });
    const ids = (await getQualifiedTeachers(admin, "acls")).map((t) => t.id).sort();
    expect(ids).toEqual(["acls-insp", "acls-inst", "boss"]);
  });

  test("tags decide, not the role: a tagged inspector is offered the class and an untagged inspector is not", async () => {
    const { admin } = fakeAdmin({ profiles: staff, instructor_teaching_tags: tags });
    const bls = (await getQualifiedTeachers(admin, "bls")).map((t) => t.id);
    expect(bls).toContain("acls-insp");
    expect(bls).not.toContain("plain-insp");
    const brand = (await getQualifiedTeachers(admin, "super")).map((t) => t.id);
    expect(brand).not.toContain("plain-insp");
  });

  test("a PALS class goes only to PALS-tagged staff and super admins", async () => {
    const { admin } = fakeAdmin({ profiles: staff, instructor_teaching_tags: tags });
    const ids = (await getQualifiedTeachers(admin, "pals")).map((t) => t.id);
    expect(ids).toEqual(["boss"]);
  });

  test("the excluded profile (whoever just cancelled) is left out", async () => {
    const { admin } = fakeAdmin({ profiles: staff, instructor_teaching_tags: tags });
    const ids = (
      await getQualifiedTeachers(admin, "acls", { excludeProfileId: "acls-inst" })
    ).map((t) => t.id);
    // The cancelling ACLS instructor is gone; the tagged inspector and the super admin remain.
    expect(ids.sort()).toEqual(["acls-insp", "boss"]);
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
