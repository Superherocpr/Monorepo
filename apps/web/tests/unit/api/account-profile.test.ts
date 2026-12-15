/**
 * Unit tests for PATCH /api/account/profile.
 *
 * This route replaced a browser-side write to `profiles` (THREAT-071). What
 * matters: it refuses anonymous callers, it can only ever change the seven
 * allowlisted columns whatever the body contains (above all never `role`), it
 * writes only the caller's own row, and it never lets phone be blanked.
 */
import { describe, test, expect, vi, beforeEach } from "vitest";
import { PATCH } from "@/app/api/account/profile/route";

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
  createAdminClient: vi.fn(),
}));

import { createClient, createAdminClient } from "@/lib/supabase/server";

const USER_ID = "11111111-1111-1111-1111-111111111111";
const updateMock = vi.fn();
const updateEqMock = vi.fn();

/** Wires the session client (identity) and admin client (profile read + write). */
function stub(opts: {
  user?: { id: string } | null;
  profile?: { archived: boolean; deactivated: boolean } | null;
  updateError?: { message: string } | null;
}): void {
  vi.mocked(createClient).mockResolvedValue({
    auth: { getUser: async () => ({ data: { user: opts.user === undefined ? { id: USER_ID } : opts.user } }) },
  } as never);

  updateEqMock.mockResolvedValue({ error: opts.updateError ?? null });
  updateMock.mockReturnValue({ eq: updateEqMock });
  vi.mocked(createAdminClient).mockResolvedValue({
    from: () => ({
      select: () => ({
        eq: () => ({
          single: async () => ({
            data: opts.profile === undefined ? { archived: false, deactivated: false } : opts.profile,
          }),
        }),
      }),
      update: updateMock,
    }),
  } as never);
}

function patch(body: unknown): Request {
  return new Request("https://superherocpr.com/api/account/profile", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const VALID = { first_name: "Dana", last_name: "Lee", phone: "941-555-0100" };

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("PATCH /api/account/profile", () => {
  test("refuses a caller who is not signed in", async () => {
    stub({ user: null });
    const res = await PATCH(patch(VALID));
    expect(res.status).toBe(401);
    expect(updateMock).not.toHaveBeenCalled();
  });

  test("writes only the allowlisted columns, even when the body tries to set privileged ones", async () => {
    stub({});
    const res = await PATCH(
      patch({
        ...VALID,
        address: "1 Main St",
        role: "super_admin",
        deactivated: false,
        archived: false,
        is_lead_instructor: true,
        daily_access_code: "123456",
        email: "owner@example.com",
        id: "someone-else",
      })
    );

    expect(res.status).toBe(200);
    const written = updateMock.mock.calls[0][0] as Record<string, unknown>;
    expect(Object.keys(written).sort()).toEqual(
      ["address", "city", "first_name", "last_name", "phone", "state", "updated_at", "zip"].sort()
    );
    expect(written).not.toHaveProperty("role");
    expect(written).not.toHaveProperty("email");
    expect(written.address).toBe("1 Main St");
  });

  test("writes only the caller's own row, never an id taken from the body", async () => {
    stub({});
    await PATCH(patch({ ...VALID, id: "someone-else" }));
    expect(updateEqMock).toHaveBeenCalledWith("id", USER_ID);
  });

  test("turns blank address fields into null", async () => {
    stub({});
    await PATCH(patch({ ...VALID, address: "  ", city: "", state: undefined }));
    const written = updateMock.mock.calls[0][0] as Record<string, unknown>;
    expect(written.address).toBeNull();
    expect(written.city).toBeNull();
    expect(written.state).toBeNull();
  });

  test("never lets the phone number be blanked", async () => {
    stub({});
    const res = await PATCH(patch({ ...VALID, phone: "   " }));
    expect(res.status).toBe(400);
    expect(updateMock).not.toHaveBeenCalled();
  });

  test("requires first and last name", async () => {
    stub({});
    const res = await PATCH(patch({ ...VALID, last_name: "" }));
    expect(res.status).toBe(400);
    expect(updateMock).not.toHaveBeenCalled();
  });

  test("rejects a non-string address value and oversized values", async () => {
    stub({});
    expect((await PATCH(patch({ ...VALID, zip: 12345 }))).status).toBe(400);
    expect((await PATCH(patch({ ...VALID, first_name: "x".repeat(201) }))).status).toBe(400);
    expect(updateMock).not.toHaveBeenCalled();
  });

  test("refuses an archived or deactivated account", async () => {
    stub({ profile: { archived: true, deactivated: false } });
    expect((await PATCH(patch(VALID))).status).toBe(404);
    stub({ profile: { archived: false, deactivated: true } });
    expect((await PATCH(patch(VALID))).status).toBe(404);
    expect(updateMock).not.toHaveBeenCalled();
  });

  test("returns a generic error when the write fails, without leaking details", async () => {
    stub({ updateError: { message: 'permission denied for table "profiles"' } });
    const res = await PATCH(patch(VALID));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ success: false, error: "Failed to update profile." });
  });
});
