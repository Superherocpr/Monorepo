/**
 * The super-admin setting that lets instructors add students to their own
 * classes without taking payment.
 *
 * Off by default. Stored in system_settings as the strings "true"/"false", with
 * a second row recording who last changed it. Every read fails closed: a missing
 * row or a failed read means "off", so an outage can never grant the permission.
 *
 * Read by: /api/customers/[id]/add-booking (the enforcement point) and the
 * session and settings pages (to show or hide the controls).
 * Written by: /api/settings/instructor-free-add (super admin only).
 */

import { createAdminClient } from "@/lib/supabase/server";
import { getSetting } from "@/lib/zoho";

/** system_settings key holding "true" or "false". */
export const INSTRUCTOR_FREE_ADD_KEY = "instructor_free_add_enabled";

/** system_settings key holding the display name of whoever last changed the setting. */
export const INSTRUCTOR_FREE_ADD_CHANGED_BY_KEY = "instructor_free_add_changed_by";

/** The setting plus its change history, for the Settings page. */
export interface InstructorFreeAddSetting {
  enabled: boolean;
  /** Display name of the super admin who last changed it, or null if never changed. */
  changedBy: string | null;
  /** ISO timestamp of the last change, or null if never changed. */
  changedAt: string | null;
}

/**
 * Whether instructors may currently add students without payment.
 * Fails closed: any missing value or read error reads as false.
 * @returns true only when the setting is exactly "true".
 */
export async function isInstructorFreeAddEnabled(): Promise<boolean> {
  return (await getSetting(INSTRUCTOR_FREE_ADD_KEY)) === "true";
}

/**
 * Loads the setting with who changed it and when, for the Settings page.
 * Fails closed to "off, never changed" on a read error.
 * @returns The current setting and its last-change details.
 */
export async function getInstructorFreeAddSetting(): Promise<InstructorFreeAddSetting> {
  const supabase = await createAdminClient();
  const { data, error } = await supabase
    .from("system_settings")
    .select("key, value, updated_at")
    .in("key", [INSTRUCTOR_FREE_ADD_KEY, INSTRUCTOR_FREE_ADD_CHANGED_BY_KEY]);

  if (error || !data) {
    if (error) console.error("[instructor-free-add] settings read failed:", error);
    return { enabled: false, changedBy: null, changedAt: null };
  }

  const flag = data.find((row) => row.key === INSTRUCTOR_FREE_ADD_KEY);
  const who = data.find((row) => row.key === INSTRUCTOR_FREE_ADD_CHANGED_BY_KEY);
  return {
    enabled: flag?.value === "true",
    changedBy: who?.value ?? null,
    changedAt: flag?.updated_at ?? null,
  };
}

/**
 * Turns the setting on or off and records who did it.
 * Unlike updateSetting in lib/zoho, this checks the write result, so a failed
 * save is reported instead of the toggle appearing to work.
 * Side effects: upserts two system_settings rows.
 * @param enabled - The new value.
 * @param changedBy - Display name of the super admin making the change.
 * @returns `{ error: null }` on success, otherwise a message safe to log.
 */
export async function setInstructorFreeAddEnabled(
  enabled: boolean,
  changedBy: string
): Promise<{ error: string | null }> {
  const supabase = await createAdminClient();
  const now = new Date().toISOString();
  const { error } = await supabase.from("system_settings").upsert(
    [
      { key: INSTRUCTOR_FREE_ADD_KEY, value: enabled ? "true" : "false", updated_at: now },
      { key: INSTRUCTOR_FREE_ADD_CHANGED_BY_KEY, value: changedBy, updated_at: now },
    ],
    { onConflict: "key" }
  );
  return { error: error ? error.message : null };
}
