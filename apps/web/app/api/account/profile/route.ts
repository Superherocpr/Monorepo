/**
 * PATCH /api/account/profile
 * Called by: /dashboard/settings (SettingsClient.tsx — the Save button)
 * Auth: Requires an active Supabase session; acts ONLY on the caller's own row.
 * Saves a customer's name, phone and mailing address.
 *
 * Why this is a route and not a browser write: browser sessions hold no write
 * access to `profiles` (THREAT-071). That table also stores `role`,
 * `deactivated` and the rollcall access code, and a browser-held write grant
 * let any signed-in user rewrite them. This route is the allowlist: only the
 * seven columns below can ever be changed from here, whatever the body says.
 * Email and password changes stay in Supabase Auth (confirmation email flow).
 */

import { createClient, createAdminClient } from "@/lib/supabase/server";

/** Longest value accepted for any free-text field; stops absurd payloads. */
const MAX_FIELD_LENGTH = 200;

/** Reads an optional address field: trimmed string, or null when blank. */
function optionalText(value: unknown): string | null | "invalid" {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") return "invalid";
  const trimmed = value.trim();
  if (trimmed.length > MAX_FIELD_LENGTH) return "invalid";
  return trimmed === "" ? null : trimmed;
}

/**
 * Updates the signed-in customer's own name, phone and address.
 * Side effects: updates the caller's profiles row (service-role write, scoped
 * to the id from the verified session).
 * @param request - PATCH body: { first_name, last_name, phone, address?, city?, state?, zip? }
 * @returns 200 { success: true }, or an error response.
 */
export async function PATCH(request: Request): Promise<Response> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return Response.json({ success: false, error: "Not authenticated" }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (typeof parsed !== "object" || parsed === null) throw new Error("not an object");
    body = parsed as Record<string, unknown>;
  } catch {
    return Response.json({ success: false, error: "Invalid request body." }, { status: 400 });
  }

  const firstName = typeof body.first_name === "string" ? body.first_name.trim() : "";
  const lastName = typeof body.last_name === "string" ? body.last_name.trim() : "";
  // Phone is required site-wide: it may be changed but never blanked.
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";

  if (!firstName || !lastName) {
    return Response.json(
      { success: false, error: "First and last name are required." },
      { status: 400 }
    );
  }
  if (!phone) {
    return Response.json({ success: false, error: "Phone number is required." }, { status: 400 });
  }
  if (
    firstName.length > MAX_FIELD_LENGTH ||
    lastName.length > MAX_FIELD_LENGTH ||
    phone.length > MAX_FIELD_LENGTH
  ) {
    return Response.json({ success: false, error: "One of the values is too long." }, { status: 400 });
  }

  const address = optionalText(body.address);
  const city = optionalText(body.city);
  const state = optionalText(body.state);
  const zip = optionalText(body.zip);
  if ([address, city, state, zip].includes("invalid")) {
    return Response.json({ success: false, error: "One of the address values is invalid." }, { status: 400 });
  }

  const admin = await createAdminClient();

  // An archived or deactivated account is closed; it must not be edited here.
  const { data: current } = await admin
    .from("profiles")
    .select("archived, deactivated")
    .eq("id", user.id)
    .single();

  if (!current || current.archived || current.deactivated) {
    return Response.json({ success: false, error: "Account not found." }, { status: 404 });
  }

  const { error } = await admin
    .from("profiles")
    .update({
      first_name: firstName,
      last_name: lastName,
      phone,
      address,
      city,
      state,
      zip,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);

  if (error) {
    console.error("[account/profile] Update failed:", error.message);
    return Response.json({ success: false, error: "Failed to update profile." }, { status: 500 });
  }

  return Response.json({ success: true });
}
