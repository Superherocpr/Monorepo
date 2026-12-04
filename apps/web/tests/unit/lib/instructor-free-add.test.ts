/**
 * Unit tests for lib/instructor-free-add.ts
 *
 * The property under test: the permission FAILS CLOSED. A missing row, a failed
 * read or any value other than the exact string "true" means instructors may not
 * add students without payment, so an outage can never grant the permission.
 * Also covers that a failed save is reported rather than swallowed.
 *
 * External dependencies are mocked:
 *   @/lib/supabase/server — admin client returning canned system_settings rows
 *   @/lib/zoho            — getSetting (the single-key reader)
 */
import { describe, test, expect, vi, beforeEach } from "vitest";
import {
  isInstructorFreeAddEnabled,
  getInstructorFreeAddSetting,
  setInstructorFreeAddEnabled,
} from "@/lib/instructor-free-add";

const getSettingMock = vi.fn();
let selectResult: { data: unknown; error: unknown } = { data: [], error: null };
const upsertSpy = vi.fn();

vi.mock("@/lib/zoho", () => ({ getSetting: (key: string) => getSettingMock(key) }));
vi.mock("@/lib/supabase/server", () => ({
  createAdminClient: vi.fn(async () => ({
    from: () => ({
      select: () => ({ in: async () => selectResult }),
      upsert: upsertSpy,
    }),
  })),
}));

describe("isInstructorFreeAddEnabled", () => {
  beforeEach(() => getSettingMock.mockReset());

  test("is on only for the exact string 'true'", async () => {
    getSettingMock.mockResolvedValue("true");
    expect(await isInstructorFreeAddEnabled()).toBe(true);
  });

  test.each([["false"], ["TRUE"], ["1"], [""], [null]])("is off for %j", async (value) => {
    getSettingMock.mockResolvedValue(value);
    expect(await isInstructorFreeAddEnabled()).toBe(false);
  });
});

describe("getInstructorFreeAddSetting", () => {
  test("returns the flag with who changed it and when", async () => {
    selectResult = {
      data: [
        { key: "instructor_free_add_enabled", value: "true", updated_at: "2026-12-03T19:00:00Z" },
        { key: "instructor_free_add_changed_by", value: "Nate Hedgeman", updated_at: "2026-12-03T19:00:00Z" },
      ],
      error: null,
    };
    expect(await getInstructorFreeAddSetting()).toEqual({
      enabled: true,
      changedBy: "Nate Hedgeman",
      changedAt: "2026-12-03T19:00:00Z",
    });
  });

  test("reads as off and never changed when nothing is stored", async () => {
    selectResult = { data: [], error: null };
    expect(await getInstructorFreeAddSetting()).toEqual({
      enabled: false,
      changedBy: null,
      changedAt: null,
    });
  });

  test("fails closed when the read errors", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    selectResult = { data: null, error: { message: "boom" } };
    expect((await getInstructorFreeAddSetting()).enabled).toBe(false);
  });
});

describe("setInstructorFreeAddEnabled", () => {
  beforeEach(() => upsertSpy.mockReset());

  test("writes the flag and who changed it together", async () => {
    upsertSpy.mockResolvedValue({ error: null });
    const result = await setInstructorFreeAddEnabled(true, "Nate Hedgeman");
    expect(result.error).toBeNull();
    const rows = upsertSpy.mock.calls[0][0] as Array<{ key: string; value: string }>;
    expect(rows).toEqual([
      expect.objectContaining({ key: "instructor_free_add_enabled", value: "true" }),
      expect.objectContaining({ key: "instructor_free_add_changed_by", value: "Nate Hedgeman" }),
    ]);
  });

  test("reports a failed save instead of swallowing it", async () => {
    upsertSpy.mockResolvedValue({ error: { message: "permission denied" } });
    const result = await setInstructorFreeAddEnabled(false, "Nate Hedgeman");
    expect(result.error).toBe("permission denied");
  });
});
