/**
 * rollcall-display.spec.ts — the check-in QR display opened by a super admin
 * on another instructor's class.
 * Verifies the outcome, not just that the page loads: the super admin reaches
 * the display from "Show QR Page", the page renews the CLASS INSTRUCTOR's
 * stale code (never the super admin's), the code it shows really verifies to
 * this class, and the "Get new code" button (which would renew the viewer's
 * own code) is hidden.
 * Runs under the "admin" project (super_admin storage state).
 */

import { test, expect } from "@playwright/test";
import {
  seedRollcallScenario,
  cleanupRollcallScenario,
  fetchAccessCode,
  type SeededRollcall,
} from "./helpers/rollcall-seed";
import { isAccessCodeCurrent } from "../../lib/access-code";

/** The super admin the "admin" project signs in as (see auth/admin.setup.ts). */
const SUPER_ADMIN_EMAIL = process.env.TEST_ADMIN_EMAIL ?? "danny@superherocpr.com";

test.describe("Rollcall QR display for a super admin (seeded)", () => {
  // Seeds staging Supabase via .env.local, so only valid against localhost.
  const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
  test.skip(
    !baseURL.includes("localhost"),
    "Seeded tests seed staging Supabase — only valid when target is localhost"
  );

  // verify-code rate-limits by IP (10/hour): isolate this run's bucket.
  test.use({
    extraHTTPHeaders: {
      "x-forwarded-for": `10.98.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}`,
    },
  });

  let seed: SeededRollcall;

  test.beforeEach(async () => {
    // Yesterday's code: the case a super admin actually hits, because an
    // instructor who hasn't opened the admin today has no working code.
    seed = await seedRollcallScenario({
      codeGeneratedAt: new Date(Date.now() - 36 * 60 * 60 * 1000),
    });
  });

  test.afterEach(async () => {
    if (seed) await cleanupRollcallScenario(seed);
  });

  test("shows the class instructor's renewed code, which verifies to this class", async ({
    page,
  }) => {
    const adminBefore = await fetchAccessCode("email", SUPER_ADMIN_EMAIL);
    expect(adminBefore).not.toBeNull();

    // Reach the display the way staff do: the button on the session page.
    await page.goto(`/admin/sessions/${seed.sessionId}`);
    await page.getByRole("link", { name: "Show QR Page" }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/sessions/${seed.sessionId}/checkin`));

    // The page says whose code it is and offers no "Get new code".
    await expect(page.getByText(/Rollcall code for E2E-Instructor/)).toBeVisible();
    await expect(page.getByRole("button", { name: /new rollcall code/i })).toHaveCount(0);

    const shown = (await page.locator("p.font-mono").textContent())?.trim() ?? "";
    expect(shown).toMatch(/^\d{6}$/);

    // DB: the instructor's code was renewed to exactly what the page shows.
    const instructorAfter = await fetchAccessCode("id", seed.instructorId);
    expect(instructorAfter?.code).toBe(shown);
    expect(shown).not.toBe(seed.code);
    expect(isAccessCodeCurrent(instructorAfter!)).toBe(true);

    // DB: the super admin's own code was not touched.
    const adminAfter = await fetchAccessCode("email", SUPER_ADMIN_EMAIL);
    expect(adminAfter).toEqual(adminBefore);

    // Outcome: a student entering the shown code lands on this class.
    const res = await page.request.post("/api/rollcall/verify-code", {
      data: { code: shown },
    });
    const body = (await res.json()) as {
      valid: boolean;
      instructorId?: string;
      sessions?: Array<{ id: string }>;
    };
    expect(body.valid).toBe(true);
    expect(body.instructorId).toBe(seed.instructorId);
    expect(body.sessions?.map((s) => s.id)).toContain(seed.sessionId);
  });
});
