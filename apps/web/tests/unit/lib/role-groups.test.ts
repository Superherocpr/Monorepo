/**
 * Unit tests for the teaching-role group in lib/auth/view-as-constants.ts, plus
 * a source scan that keeps managers from being silently left out of instructor
 * features again.
 *
 * Background: managers teach classes too, and must get every instructor
 * capability on top of their own. Before TEACHING_ROLES existed, instructor
 * features were gated on hand-written ["instructor", "super_admin"] arrays, and
 * every new feature quietly excluded managers (grading, CCF, payouts, rollcall
 * code verification...). The scan below fails the build if that pattern returns.
 */
import { describe, test, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "fs";
import { join, relative } from "path";
import {
  TEACHING_ROLES,
  INSTRUCTOR_LEVEL_ROLES,
  isTeachingRole,
  isInstructorLevel,
  canUseInstructorToolsOn,
} from "@/lib/auth/view-as-constants";

const ME = "11111111-1111-1111-1111-111111111111";
const SOMEONE_ELSE = "22222222-2222-2222-2222-222222222222";

describe("TEACHING_ROLES / isTeachingRole", () => {
  test("covers instructor, manager, super_admin, and inspector (inspectors may teach too)", () => {
    expect([...TEACHING_ROLES].sort()).toEqual(["inspector", "instructor", "manager", "super_admin"]);
  });

  test("managers are a teaching role", () => {
    expect(isTeachingRole("manager")).toBe(true);
  });

  test("inspectors teach too", () => {
    expect(isTeachingRole("inspector")).toBe(true);
  });

  test("customers do not", () => {
    expect(isTeachingRole("customer")).toBe(false);
  });
});

describe("isInstructorLevel (limited to their own classes)", () => {
  test("instructors and inspectors are limited to their own classes", () => {
    expect([...INSTRUCTOR_LEVEL_ROLES].sort()).toEqual(["inspector", "instructor"]);
    expect(isInstructorLevel("instructor")).toBe(true);
    expect(isInstructorLevel("inspector")).toBe(true);
  });

  test("managers, super admins and customers are not instructor level", () => {
    expect(isInstructorLevel("manager")).toBe(false);
    expect(isInstructorLevel("super_admin")).toBe(false);
    expect(isInstructorLevel("customer")).toBe(false);
  });
});

describe("canUseInstructorToolsOn", () => {
  test("a manager may use instructor tools on their own class", () => {
    expect(canUseInstructorToolsOn("manager", ME, ME)).toBe(true);
  });

  test("a manager may NOT grade or invoice another instructor's class", () => {
    expect(canUseInstructorToolsOn("manager", ME, SOMEONE_ELSE)).toBe(false);
  });

  test("an instructor is limited to their own class", () => {
    expect(canUseInstructorToolsOn("instructor", ME, ME)).toBe(true);
    expect(canUseInstructorToolsOn("instructor", ME, SOMEONE_ELSE)).toBe(false);
  });

  test("a super admin may act on any class, including unassigned ones", () => {
    expect(canUseInstructorToolsOn("super_admin", ME, SOMEONE_ELSE)).toBe(true);
    expect(canUseInstructorToolsOn("super_admin", ME, null)).toBe(true);
  });

  test("an unassigned class belongs to no teaching role below super admin", () => {
    expect(canUseInstructorToolsOn("manager", ME, null)).toBe(false);
    expect(canUseInstructorToolsOn("instructor", ME, undefined)).toBe(false);
  });

  test("an inspector who teaches gets instructor tools on their own class, like an instructor", () => {
    expect(canUseInstructorToolsOn("inspector", ME, ME)).toBe(true);
  });

  test("an inspector may NOT use instructor tools on someone else's class or an unassigned one", () => {
    expect(canUseInstructorToolsOn("inspector", ME, SOMEONE_ELSE)).toBe(false);
    expect(canUseInstructorToolsOn("inspector", ME, null)).toBe(false);
  });

  test("customers never get instructor tools, even on a record bearing their id", () => {
    expect(canUseInstructorToolsOn("customer", ME, ME)).toBe(false);
  });
});

// ── Source scan ──────────────────────────────────────────────────────────────

const WEB_ROOT = join(__dirname, "..", "..", "..");
const SCANNED_DIRS = ["app", "lib", "components"];

/** Recursively lists .ts/.tsx files under a directory. */
function listSourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return listSourceFiles(full);
    return /\.tsx?$/.test(name) ? [full] : [];
  });
}

/** True for a line that is only a comment (JSDoc body, // line, or block-comment start). */
function isCommentLine(line: string): boolean {
  return /^\s*(\*|\/\/|\/\*)/.test(line);
}

describe("instructor gates always include managers", () => {
  const offenders: string[] = [];

  for (const dir of SCANNED_DIRS) {
    for (const file of listSourceFiles(join(WEB_ROOT, dir))) {
      const lines = readFileSync(file, "utf8").split("\n");
      lines.forEach((line, i) => {
        if (isCommentLine(line) || !line.includes('"instructor"')) return;
        const where = `${relative(WEB_ROOT, file)}:${i + 1}: ${line.trim()}`;

        // e.g. ["instructor", "super_admin"] or role === "instructor" || role === "super_admin":
        // a gate naming instructors and super admins but not managers.
        if (line.includes('"super_admin"') && !line.includes('"manager"')) {
          offenders.push(where);
          return;
        }

        // e.g. requireApiRole(["instructor"]) or roles: ["instructor"]: any one-line
        // array made only of string literals (a role list, not a type index like
        // Data["instructor"]) that admits instructors must admit managers too.
        const roleLists = line.match(/(?<![\w\]])\[\s*"[a-z_]+"(?:\s*,\s*"[a-z_]+")*\s*\]/g) ?? [];
        if (roleLists.some((arr) => arr.includes('"instructor"') && !arr.includes('"manager"'))) {
          offenders.push(where);
        }
      });
    }
  }

  // Deliberate exception: INSTRUCTOR_LEVEL_ROLES, the roles limited to their own
  // records (instructors and inspectors who teach). The sidebar's instructor-only
  // entries and the reference page's "instructorOnly" key use it, so managers get
  // their own entries and stay hidden from restrictions that do not bind them.
  const ALLOWED = [
    // The instructor level (instructors and inspectors who teach): the group of
    // roles that are limited to their own records, by definition not managers.
    'lib/auth/view-as-constants.ts: export const INSTRUCTOR_LEVEL_ROLES = ["instructor", "inspector"] as const;',
  ];

  test("no role gate admits instructors while excluding managers", () => {
    const unexpected = offenders.filter(
      (o) => !ALLOWED.some((a) => o.replace(/:\d+:/, ":") === a)
    );
    // If this fails, use TEACHING_ROLES / isTeachingRole / canUseInstructorToolsOn
    // from lib/auth/view-as-constants.ts instead of a literal role list.
    expect(unexpected).toEqual([]);
  });

  test("the allowlist only names lines that still exist", () => {
    for (const a of ALLOWED) {
      expect(offenders.some((o) => o.replace(/:\d+:/, ":") === a)).toBe(true);
    }
  });
});

describe("restrictions on 'an instructor' also bind inspectors who teach", () => {
  // Inspectors teach, so a check that restricts "an instructor" to their own
  // records must also restrict an inspector. Otherwise the inspector falls into
  // the "everyone else" branch and is treated like a manager. Use
  // isInstructorLevel() (lib/auth/view-as-constants.ts) instead of comparing
  // the role to the literal "instructor".
  const offenders: string[] = [];
  const LITERAL_CHECK = /\b(?:[Rr]ole|userRole|effectiveRole)\s*===\s*"instructor"/;

  for (const dir of SCANNED_DIRS) {
    for (const file of listSourceFiles(join(WEB_ROOT, dir))) {
      readFileSync(file, "utf8")
        .split("\n")
        .forEach((line, i) => {
          if (isCommentLine(line) || !LITERAL_CHECK.test(line)) return;
          offenders.push(`${relative(WEB_ROOT, file)}:${i + 1}: ${line.trim()}`);
        });
    }
  }

  // Deliberate exceptions: pure display labels and filters, and the line that picks a
  // phone number for a booking creator (it names both instructor and inspector).
  const ALLOWED_LITERALS = [
    'app/api/staff/invite/route.ts: role === "instructor" ? "Instructor" : role === "manager" ? "Manager" : "Inspector";',
    '(creator?.role === "instructor" || creator?.role === "inspector") && creator.phone',
    // The Staff list's role filter compares against the chosen filter label.
    '(roleFilter === "Instructor" && staff.role === "instructor") ||',
  ];

  test("no code restricts only the literal instructor role", () => {
    const unexpected = offenders.filter(
      (o) => !ALLOWED_LITERALS.some((a) => o.replace(/:\d+:/, ":").includes(a))
    );
    // If this fails, use isInstructorLevel(role) from lib/auth/view-as-constants.ts.
    expect(unexpected).toEqual([]);
  });
});
