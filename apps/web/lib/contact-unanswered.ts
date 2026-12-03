/**
 * Count of contact form messages that still need staff attention, for the
 * sidebar Contact badge. A message is handled once it has been replied to OR
 * marked "called", so both flags must be false to count.
 * Used by: app/(admin)/layout.tsx
 */

import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Counts contact_submissions rows with replied = false and called = false.
 * A failed query yields 0 and is logged, so it can never break the auth-guarded
 * admin layout.
 * @param admin - Service-role Supabase client.
 * @returns The number of unanswered, uncalled submissions.
 */
export async function countUnansweredContacts(admin: SupabaseClient): Promise<number> {
  const { count, error } = await admin
    .from("contact_submissions")
    .select("id", { count: "exact", head: true })
    .eq("replied", false)
    .eq("called", false);
  if (error) {
    console.error("[admin layout] unanswered contact count failed:", error);
    return 0;
  }
  return count ?? 0;
}
