/**
 * Unit tests for POST /api/settings/instructor-free-add
 * (app/api/settings/instructor-free-add/route.ts)
 *
 * The property under test: only a super admin can change the setting, only with
 * a real boolean, and a failed save is reported as a failure (never a false
 * "saved"), because the permission it grants is financial.
 *
 * External dependencies are mocked:
 *   @/lib/auth/effective-role — role gate
 *   @/lib/instructor-free-add — the writer
 */
import { describe, test, expect, vi, beforeEach } from "vitest";
import { NextResponse } from "next/server";
import { POST } from "@/app/api/settings/instructor-free-add/route";

const setSpy = vi.fn();
let allowed = true;

vi.mock("@/lib/auth/effective-role", () => ({
  requireApiRole: vi.fn(async (roles: readonly string[]) => {
    if (!allowed || !roles.includes("super_admin")) {
      return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
    }
    return { actor: { profile: { first_name: "Nate", last_name: "Hedgeman" } } };
  }),
}));

vi.mock("@/lib/instructor-free-add", () => ({
  setInstructorFreeAddEnabled: (enabled: boolean, by: string) => setSpy(enabled, by),
}));

/**
 * Sends a request to the route.
 * @param body - JSON body to send
 */
function post(body: unknown): Promise<Response> {
  return POST(
    new Request("http://test/api/settings/instructor-free-add", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
  );
}

describe("POST /api/settings/instructor-free-add", () => {
  beforeEach(() => {
    allowed = true;
    setSpy.mockReset();
    setSpy.mockResolvedValue({ error: null });
  });

  test("a super admin can turn it on, and it records who", async () => {
    const res = await post({ enabled: true });
    expect(res.status).toBe(200);
    expect(setSpy).toHaveBeenCalledWith(true, "Nate Hedgeman");
    expect(await res.json()).toMatchObject({ success: true, enabled: true, changedBy: "Nate Hedgeman" });
  });

  test("anyone else is refused and nothing is written", async () => {
    allowed = false;
    const res = await post({ enabled: true });
    expect(res.status).toBe(403);
    expect(setSpy).not.toHaveBeenCalled();
  });

  test.each([[{}], [{ enabled: "true" }], [{ enabled: 1 }], [null]])(
    "rejects a body that is not a boolean: %j",
    async (body) => {
      const res = await post(body);
      expect(res.status).toBe(400);
      expect(setSpy).not.toHaveBeenCalled();
    }
  );

  test("reports a failed save as a failure", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    setSpy.mockResolvedValue({ error: "db down" });
    const res = await post({ enabled: true });
    expect(res.status).toBe(500);
    expect((await res.json()).success).toBe(false);
  });
});
