/**
 * POST /api/account/archive
 * Called by: /dashboard/settings (SettingsClient.tsx — Delete Account confirm flow)
 * Auth: Requires active Supabase session (user must be logged in)
 * Sets profiles.archived = true and archived_at = now.
 * Sends an account-deletion confirmation email via Resend.
 * Does NOT delete the auth user — records are preserved for certification history.
 */

import { createClient, createAdminClient } from "@/lib/supabase/server";
import { sendEmail } from "@/lib/send-email";
import { accountDeletedEmail } from "@/lib/emails";

/** Archives the authenticated customer's account and sends a confirmation email. */
export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return Response.json(
      { success: false, error: "Not authenticated" },
      { status: 401 }
    );
  }

  // Browser sessions hold no write access to profiles (THREAT-071), so the
  // archive is written with the service-role client, scoped to the verified
  // caller's own id.
  const admin = await createAdminClient();

  // Fetch profile for the email before archiving
  const { data: profile } = await admin
    .from("profiles")
    .select("first_name, email")
    .eq("id", user.id)
    .single();

  const { error } = await admin
    .from("profiles")
    .update({
      archived: true,
      archived_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);

  if (error) {
    return Response.json(
      { success: false, error: "Failed to archive account" },
      { status: 500 }
    );
  }

  // Send account deletion confirmation email — non-fatal if this fails; the
  // archive is already committed and must not be reported as failed.
  if (profile) {
    const { subject, html } = accountDeletedEmail({ firstName: profile.first_name });
    await sendEmail({
      context: "account/archive",
      to: profile.email,
      subject,
      html,
    });
  }

  return Response.json({ success: true });
}
