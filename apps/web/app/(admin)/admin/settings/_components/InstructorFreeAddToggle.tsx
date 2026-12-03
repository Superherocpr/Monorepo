"use client";

/**
 * Super-admin switch for letting instructors add students without payment.
 * Rendered in Settings > General (SettingsClient.tsx, super admin only).
 */

import { useState } from "react";
import { BUSINESS_TIME_ZONE } from "@/lib/business-time";
import type { InstructorFreeAddSetting } from "@/lib/instructor-free-add";

interface InstructorFreeAddToggleProps {
  /** The setting as loaded by the server when the page rendered. */
  initial: InstructorFreeAddSetting;
}

/**
 * Formats a real timestamp (when the setting last changed) in the business
 * time zone. Not a class time, so it is converted rather than read as floating.
 * @param iso - ISO timestamp.
 * @returns e.g. "Dec 3, 2026, 2:15 PM".
 */
function formatChangedAt(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: BUSINESS_TIME_ZONE,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}

/**
 * The "Instructor Permissions" card: one switch, plus who last changed it.
 * Saves immediately through POST /api/settings/instructor-free-add and rolls
 * the switch back if the save fails.
 * Side effects: writes the system setting through the API.
 */
export default function InstructorFreeAddToggle({ initial }: InstructorFreeAddToggleProps) {
  const [setting, setSetting] = useState<InstructorFreeAddSetting>(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Flips the switch and persists it; restores the previous state on failure. */
  async function toggle(): Promise<void> {
    if (saving) return;
    const next = !setting.enabled;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/settings/instructor-free-add", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: next }),
      });
      const json: {
        success?: boolean;
        error?: string;
        changedBy?: string;
        changedAt?: string;
      } = await res.json().catch(() => ({}));

      if (!res.ok || !json.success) {
        setError(json.error ?? "Could not save the setting. Please try again.");
        return;
      }
      setSetting({
        enabled: next,
        changedBy: json.changedBy ?? null,
        changedAt: json.changedAt ?? null,
      });
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="section-instructor-permissions">
      <h2
        id="section-instructor-permissions"
        className="text-lg font-semibold text-gray-900 mb-4"
      >
        Instructor Permissions
      </h2>
      <div className="bg-white border border-gray-200 rounded-lg p-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-gray-900">
              Let instructors add students without payment
            </p>
            <p className="text-xs text-gray-500 mt-0.5">
              When on, an instructor can add a student to their own class without charging a
              card. They must type a reason, which is saved on the booking. When off,
              instructors can only add a student by charging their card. Managers and super
              admins are not affected.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={setting.enabled}
            onClick={() => void toggle()}
            disabled={saving}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 disabled:opacity-50 ${
              setting.enabled ? "bg-red-600" : "bg-gray-200"
            }`}
          >
            <span className="sr-only">Let instructors add students without payment</span>
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                setting.enabled ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>
        {error && (
          <p role="alert" className="mt-3 text-sm text-red-700">
            {error}
          </p>
        )}
        <p className="mt-3 text-xs text-gray-400">
          {setting.changedAt
            ? `Last changed ${formatChangedAt(setting.changedAt)}${
                setting.changedBy ? ` by ${setting.changedBy}` : ""
              }.`
            : "Never changed. Off by default."}
        </p>
      </div>
    </section>
  );
}
