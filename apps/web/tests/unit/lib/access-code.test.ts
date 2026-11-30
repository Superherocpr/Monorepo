/**
 * Unit tests for lib/access-code.ts
 *
 * Covers: generateAccessCode format; assignFreshAccessCode's success,
 * collision-retry, non-collision-error, and give-up-after-max-attempts paths;
 * isAccessCodeCurrent; and ensureCurrentAccessCode, which the dashboard and
 * the check-in QR display rely on to never show (or overwrite) the wrong code.
 * The Supabase client is mocked — only the update().eq() chain the helper
 * uses is stubbed.
 */
import { describe, test, expect, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  generateAccessCode,
  assignFreshAccessCode,
  isAccessCodeCurrent,
  ensureCurrentAccessCode,
} from "@/lib/access-code";

/**
 * Builds a mock SupabaseClient whose profiles.update().eq() resolves with the
 * given error results in order (null = success). Records how many update
 * attempts were made.
 */
function mockClient(errorSequence: Array<{ code?: string; message: string } | null>) {
  let call = 0;
  const eq = vi.fn().mockImplementation(() => {
    const error = errorSequence[Math.min(call, errorSequence.length - 1)];
    call += 1;
    return Promise.resolve({ error });
  });
  const client = {
    from: vi.fn().mockReturnValue({ update: vi.fn().mockReturnValue({ eq }) }),
  } as unknown as SupabaseClient;
  return { client, attempts: () => call };
}

describe("generateAccessCode", () => {
  test("always returns exactly 6 digits, zero-padded", () => {
    for (let i = 0; i < 200; i++) {
      expect(generateAccessCode()).toMatch(/^\d{6}$/);
    }
  });
});

describe("assignFreshAccessCode", () => {
  test("returns the code and timestamp on first-try success", async () => {
    const { client, attempts } = mockClient([null]);
    const result = await assignFreshAccessCode(client, "user-1");
    expect(result.error).toBeNull();
    expect(result.data?.code).toMatch(/^\d{6}$/);
    expect(Date.parse(result.data!.generatedAt)).not.toBeNaN();
    expect(attempts()).toBe(1);
  });

  test("retries on unique-violation (23505) and succeeds", async () => {
    const { client, attempts } = mockClient([
      { code: "23505", message: "duplicate key value" },
      { code: "23505", message: "duplicate key value" },
      null,
    ]);
    const result = await assignFreshAccessCode(client, "user-1");
    expect(result.error).toBeNull();
    expect(result.data?.code).toMatch(/^\d{6}$/);
    expect(attempts()).toBe(3);
  });

  test("returns the error immediately on a non-collision failure", async () => {
    const { client, attempts } = mockClient([
      { code: "42501", message: "permission denied" },
    ]);
    const result = await assignFreshAccessCode(client, "user-1");
    expect(result.data).toBeNull();
    expect(result.error).toBe("permission denied");
    expect(attempts()).toBe(1);
  });

  test("gives up after max attempts of persistent collisions", async () => {
    const { client, attempts } = mockClient([
      { code: "23505", message: "duplicate key value" },
    ]);
    const result = await assignFreshAccessCode(client, "user-1");
    expect(result.data).toBeNull();
    expect(result.error).toContain("5 attempts");
    expect(attempts()).toBe(5);
  });
});

/** A timestamp well inside the previous business day, whatever the hour. */
const YESTERDAY = new Date(Date.now() - 30 * 60 * 60 * 1000).toISOString();

describe("isAccessCodeCurrent", () => {
  test("a code generated now is current", () => {
    expect(isAccessCodeCurrent({ code: "123456", generatedAt: new Date().toISOString() })).toBe(true);
  });

  test("a code from a previous business day is not current", () => {
    expect(isAccessCodeCurrent({ code: "123456", generatedAt: YESTERDAY })).toBe(false);
  });

  test("a missing code or timestamp is not current", () => {
    const now = new Date().toISOString();
    expect(isAccessCodeCurrent({ code: null, generatedAt: now })).toBe(false);
    expect(isAccessCodeCurrent({ code: "123456", generatedAt: null })).toBe(false);
  });
});

describe("ensureCurrentAccessCode", () => {
  test("leaves a current code alone: no write, same code back", async () => {
    // A current code may already be on another screen; renewing it would kill that QR.
    const { client, attempts } = mockClient([null]);
    const stored = { code: "654321", generatedAt: new Date().toISOString() };
    const result = await ensureCurrentAccessCode(client, "instructor-1", stored);
    expect(result).toEqual({ ...stored, isCurrent: true });
    expect(attempts()).toBe(0);
  });

  test("renews a stale code for the given profile", async () => {
    const { client, attempts } = mockClient([null]);
    const result = await ensureCurrentAccessCode(client, "instructor-1", {
      code: "654321",
      generatedAt: YESTERDAY,
    });
    expect(attempts()).toBe(1);
    expect(result.isCurrent).toBe(true);
    expect(result.code).toMatch(/^\d{6}$/);
    expect(isAccessCodeCurrent(result)).toBe(true);
    // The write targets the profile passed in, not whoever is calling.
    const from = client.from as unknown as ReturnType<typeof vi.fn>;
    const { eq } = from.mock.results[0].value.update.mock.results[0].value;
    expect(eq).toHaveBeenCalledWith("id", "instructor-1");
  });

  test("renews when no code was ever generated", async () => {
    const { client, attempts } = mockClient([null]);
    const result = await ensureCurrentAccessCode(client, "instructor-1", {
      code: null,
      generatedAt: null,
    });
    expect(attempts()).toBe(1);
    expect(result.isCurrent).toBe(true);
  });

  test("on renewal failure, reports not current so the dead code isn't shown as working", async () => {
    const { client } = mockClient([{ code: "42501", message: "permission denied" }]);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const stored = { code: "654321", generatedAt: YESTERDAY };
    const result = await ensureCurrentAccessCode(client, "instructor-1", stored);
    expect(result).toEqual({ ...stored, isCurrent: false });
    errorSpy.mockRestore();
  });
});
