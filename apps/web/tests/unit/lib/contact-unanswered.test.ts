/**
 * Unit tests for countUnansweredContacts (sidebar Contact badge count).
 * A message counts only while it is neither replied to nor marked called.
 */
import { describe, test, expect, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { countUnansweredContacts } from "@/lib/contact-unanswered";
import { NAV_ITEMS } from "@/lib/admin-nav";

/** Fake client recording the filters applied to contact_submissions. */
function fakeClient(result: { count: number | null; error: unknown }) {
  const eq = vi.fn();
  const chain = { eq } as { eq: typeof eq };
  eq.mockImplementation((column: string, value: unknown) => {
    void column;
    void value;
    return eq.mock.calls.length >= 2 ? Promise.resolve(result) : chain;
  });
  const from = vi.fn(() => ({ select: vi.fn(() => chain) }));
  return { client: { from } as unknown as SupabaseClient, from, eq };
}

describe("countUnansweredContacts", () => {
  test("filters on replied = false AND called = false", async () => {
    const { client, from, eq } = fakeClient({ count: 4, error: null });
    expect(await countUnansweredContacts(client)).toBe(4);
    expect(from).toHaveBeenCalledWith("contact_submissions");
    expect(eq).toHaveBeenCalledWith("replied", false);
    expect(eq).toHaveBeenCalledWith("called", false);
  });

  test("returns 0 when the count is null", async () => {
    const { client } = fakeClient({ count: null, error: null });
    expect(await countUnansweredContacts(client)).toBe(0);
  });

  test("returns 0 on a query error instead of throwing", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { client } = fakeClient({ count: 9, error: { message: "boom" } });
    expect(await countUnansweredContacts(client)).toBe(0);
    spy.mockRestore();
  });
});

describe("Contact nav item", () => {
  test("is the only item that shows the contact count, and only for staff who can open it", () => {
    const flagged = NAV_ITEMS.filter((i) => i.showsContactCount);
    expect(flagged.map((i) => i.href)).toEqual(["/admin/contact"]);
    expect(flagged[0].roles).toEqual(["manager", "super_admin"]);
  });
});
