/**
 * access-code.ts — rollcall access-code generation.
 *
 * Single source of truth for creating an instructor's 6-digit rollcall code.
 * Used by the admin dashboard and the check-in QR display (auto-refresh on
 * load, via ensureCurrentAccessCode) and /api/rollcall/refresh-my-code
 * (manual refresh button). Codes are only ever created on demand: there is no
 * nightly regeneration job (migration 0082 removed it).
 *
 * Codes are unique across instructors (enforced by the partial unique index
 * profiles_daily_access_code_unique, migration 0034). On a collision the
 * update fails with Postgres error 23505 and we retry with a new code —
 * without this, two instructors sharing a code would break rollcall for both.
 */

import { randomInt } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isSameBusinessDay } from "@/lib/business-time";

/** Postgres unique-violation error code. */
const UNIQUE_VIOLATION = "23505";

/** How many collision retries before giving up (collisions are ~1e-6 each). */
const MAX_ATTEMPTS = 5;

/**
 * Generates a cryptographically random 6-digit code, zero-padded.
 * crypto.randomInt over Math.random — this is a security code, however
 * short-lived, and must not come from a predictable PRNG.
 */
export function generateAccessCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

/**
 * Assigns a fresh access code to the given profile, retrying on the (rare)
 * unique-index collision with another instructor's live code.
 *
 * Side effect: updates profiles.daily_access_code, access_code_generated_at,
 * and updated_at for `userId`.
 *
 * @param supabase - any Supabase client allowed to update the row (the
 *   user's own authenticated client under RLS, or the admin client)
 * @param userId - profile id to assign the code to
 * @returns { data: { code, generatedAt }, error: null } on success,
 *          { data: null, error } after MAX_ATTEMPTS failures or a
 *          non-collision DB error.
 */
export async function assignFreshAccessCode(
  supabase: SupabaseClient,
  userId: string
): Promise<
  | { data: { code: string; generatedAt: string }; error: null }
  | { data: null; error: string }
> {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const code = generateAccessCode();
    const now = new Date().toISOString();

    const { error } = await supabase
      .from("profiles")
      .update({
        daily_access_code: code,
        access_code_generated_at: now,
        updated_at: now,
      })
      .eq("id", userId);

    if (!error) return { data: { code, generatedAt: now }, error: null };

    // Another instructor holds this code right now — try a different one
    if (error.code === UNIQUE_VIOLATION) continue;

    return { data: null, error: error.message };
  }

  return {
    data: null,
    error: `Could not find a free access code after ${MAX_ATTEMPTS} attempts.`,
  };
}

/** A profile's stored rollcall code, as read from profiles. */
export interface StoredAccessCode {
  code: string | null;
  generatedAt: string | null;
}

/**
 * Whether a stored code still verifies right now. Mirrors the check in
 * /api/rollcall/verify-code: a code is valid for the business day it was
 * generated on and dies at midnight Eastern.
 * @param stored - the profile's current code and its generation timestamp
 * @param now - the instant to check against (defaults to the current time)
 * @returns True when the code exists and was generated today (business time).
 */
export function isAccessCodeCurrent(stored: StoredAccessCode, now: Date = new Date()): boolean {
  return (
    stored.code !== null &&
    stored.generatedAt !== null &&
    isSameBusinessDay(new Date(stored.generatedAt), now)
  );
}

/**
 * Returns the profile's code if it is still current, otherwise assigns a fresh
 * one. Replacing a stale code is always safe: verify-code already rejects it,
 * so no screen showing it can still be working.
 *
 * Side effect: when the stored code is missing or stale, updates the profile's
 * daily_access_code, access_code_generated_at, and updated_at.
 *
 * @param supabase - a client allowed to update `userId`'s row (the admin
 *   client when acting on someone else's profile)
 * @param userId - profile id whose code to return or renew
 * @param stored - that profile's current code, already read by the caller
 * @returns The code to display plus whether it is current. If renewal fails,
 *   the stored values come back with isCurrent false so callers never present
 *   a dead code as working.
 */
export async function ensureCurrentAccessCode(
  supabase: SupabaseClient,
  userId: string,
  stored: StoredAccessCode
): Promise<StoredAccessCode & { isCurrent: boolean }> {
  if (isAccessCodeCurrent(stored)) return { ...stored, isCurrent: true };

  const { data, error } = await assignFreshAccessCode(supabase, userId);
  if (data) return { code: data.code, generatedAt: data.generatedAt, isCurrent: true };

  console.error(`[access-code] Could not renew code for profile ${userId}:`, error);
  return { ...stored, isCurrent: false };
}
