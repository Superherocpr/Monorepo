/**
 * Source-scan guard: nothing running as the signed-in user may write `profiles`.
 *
 * Background (THREAT-071): `profiles` stores `role`, `deactivated` and the
 * rollcall access code, and the app trusts it as the only source of authority.
 * `authenticated` and `anon` once held INSERT and UPDATE on every column, so
 * any signed-in visitor could rewrite their own role from the browser. Migration
 * 0086 revokes those grants; every legitimate write now goes through a server
 * route using the service-role (admin) client.
 *
 * This scan fails the build if the hole can be reopened from the code side:
 *   1. Browser code (anything importing lib/supabase/client) writing profiles.
 *   2. Server code writing profiles with a client built by createClient()
 *      (the signed-in user's session) instead of createAdminClient().
 * And from the migration side:
 *   3. A migration after 0086 granting write access on profiles to anon or
 *      authenticated, or creating a write policy for them.
 *
 * The live database has the matching safeguard: health check #20
 * (profiles_client_writable) reports any such grant or policy nightly.
 */
import { describe, test, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "fs";
import { join, relative } from "path";

const WEB_ROOT = process.cwd();
const MIGRATIONS_DIR = join(WEB_ROOT, "..", "migrations");

/** Recursively lists .ts/.tsx source files, skipping dependencies and build output. */
function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (["node_modules", ".next", "tests", "test-results", "playwright-report"].includes(entry)) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full));
    else if (/\.(ts|tsx)$/.test(entry)) out.push(full);
  }
  return out;
}

/** `<client>.from("profiles").insert|update|upsert|delete(` ; group 1 is the client variable. */
const PROFILES_WRITE = /(\w+)\s*\.from\(\s*["']profiles["']\s*\)\s*\.(?:insert|update|upsert|delete)\s*\(/g;

/** Returns the client variable names a file uses to write profiles. */
function profileWriters(source: string): string[] {
  return [...source.matchAll(PROFILES_WRITE)].map((m) => m[1]);
}

const allFiles = [
  ...sourceFiles(join(WEB_ROOT, "app")),
  ...sourceFiles(join(WEB_ROOT, "components")),
  ...sourceFiles(join(WEB_ROOT, "lib")),
];

describe("code running as the signed-in user cannot write profiles", () => {
  test("the pattern detects a profiles write (not a vacuous check)", () => {
    expect(profileWriters('await admin.from("profiles").update({ a: 1 })')).toEqual(["admin"]);
    expect(profileWriters("await supabase\n  .from('profiles')\n  .insert({})")).toEqual(["supabase"]);
    expect(profileWriters('await supabase.from("profiles").select("id")')).toEqual([]);
  });

  test("the scan really sees the admin-client profile writes it is meant to allow", () => {
    const writers = allFiles.filter((f) => profileWriters(readFileSync(f, "utf8")).length > 0);
    expect(writers.length).toBeGreaterThanOrEqual(10);
  });

  test("no browser-client file writes profiles", () => {
    const offenders = allFiles.filter((f) => {
      const source = readFileSync(f, "utf8");
      return /from\s+["']@\/lib\/supabase\/client["']/.test(source) && profileWriters(source).length > 0;
    });
    expect(offenders.map((f) => relative(WEB_ROOT, f))).toEqual([]);
  });

  test("no server file writes profiles with a session client", () => {
    const offenders = allFiles.filter((f) => {
      const source = readFileSync(f, "utf8");
      return profileWriters(source).some((variable) =>
        new RegExp(`(?:const|let)\\s+${variable}\\s*=\\s*(?:await\\s+)?createClient\\s*\\(`).test(source)
      );
    });
    expect(offenders.map((f) => relative(WEB_ROOT, f))).toEqual([]);
  });
});

describe("migrations cannot give browsers write access to profiles again", () => {
  /** `grant insert|update|delete|all ... on [table] profiles ... to ... anon|authenticated|public`. */
  const WRITE_GRANT =
    /\bgrant\b[^;]*?\b(?:insert|update|delete|all)\b[^;]*?\bon\s+(?:table\s+)?(?:public\.)?profiles\b[^;]*?\bto\b[^;]*?\b(?:anon|authenticated|public)\b/i;
  /** `create policy ... on profiles for insert|update|delete|all ... to ... anon|authenticated|public`. */
  const WRITE_POLICY =
    /create\s+policy[^;]*?\bon\s+(?:public\.)?profiles\b[^;]*?\bfor\s+(?:insert|update|delete|all)\b[^;]*?\bto\b[^;]*?\b(?:anon|authenticated|public)\b/i;

  const files = readdirSync(MIGRATIONS_DIR).filter((f) => /^\d{4}_.*\.sql$/.test(f));
  const stripComments = (sql: string): string => sql.replace(/--.*$/gm, "");

  test("the policy pattern detects the original open policies (not a vacuous check)", () => {
    const original = readFileSync(join(MIGRATIONS_DIR, "0023_enable_rls.sql"), "utf8");
    expect(WRITE_POLICY.test(stripComments(original))).toBe(true);
    expect(WRITE_GRANT.test("grant update on table public.profiles to authenticated;")).toBe(true);
    expect(WRITE_GRANT.test("revoke update on public.profiles from authenticated;")).toBe(false);
  });

  test("no migration after 0086 grants write access or adds a write policy for browser roles", () => {
    const later = files.filter((f) => Number(f.slice(0, 4)) > 86);
    const offenders = later.filter((f) => {
      const sql = stripComments(readFileSync(join(MIGRATIONS_DIR, f), "utf8"));
      return WRITE_GRANT.test(sql) || WRITE_POLICY.test(sql);
    });
    expect(offenders).toEqual([]);
  });
});
