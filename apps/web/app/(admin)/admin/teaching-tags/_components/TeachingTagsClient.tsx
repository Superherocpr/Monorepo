"use client";

/**
 * TeachingTagsClient: the Teaching Tags list with an ACLS switch per person.
 * Used by: /admin/teaching-tags (page.tsx).
 * Each switch saves immediately via PUT /api/staff/[id]/teaching-tags and rolls
 * back with an error message if the save fails.
 */

import { useState } from "react";
import { TEACHING_TAG_LABELS, type TeachingTag } from "@/lib/teaching-tags";

/** One teaching staff member and the tags stored for them. */
export interface TeachingTagsMember {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  role: string;
  tags: TeachingTag[];
}

/** Display labels for the roles shown on this page. */
const ROLE_LABELS: Record<string, string> = {
  instructor: "Instructor",
  manager: "Manager",
  super_admin: "Super Admin",
};

/**
 * Renders the staff list. Super admins show "All classes" with no switch.
 * @param members - Active instructors, managers and super admins with their tags.
 */
export default function TeachingTagsClient({ members }: { members: TeachingTagsMember[] }) {
  const [tagsById, setTagsById] = useState<Record<string, TeachingTag[]>>(
    Object.fromEntries(members.map((m) => [m.id, m.tags]))
  );
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  /**
   * Turns the ACLS tag on or off for one person.
   * Side effect: PUT /api/staff/[id]/teaching-tags with the person's full new tag list.
   * @param memberId - The staff member's profile id.
   * @param enable - Whether ACLS should be on after this change.
   */
  async function setAcls(memberId: string, enable: boolean) {
    const before = tagsById[memberId] ?? [];
    const without = before.filter((t) => t !== "acls");
    const next: TeachingTag[] = enable ? [...without, "acls"] : without;

    setError(null);
    setSavingId(memberId);
    setTagsById((prev) => ({ ...prev, [memberId]: next }));
    try {
      const res = await fetch(`/api/staff/${memberId}/teaching-tags`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tags: next }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => null);
        throw new Error(json?.error ?? "Could not save. Please try again.");
      }
    } catch (err) {
      setTagsById((prev) => ({ ...prev, [memberId]: before }));
      setError(err instanceof Error ? err.message : "Could not save. Please try again.");
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Teaching Tags</h1>
        <p className="text-sm text-gray-500 mt-1 max-w-2xl">
          Choose who can teach ACLS classes. Everyone on this list can teach BLS level classes.
          When a class is cancelled or a customer requests one, only people who can teach that
          class are told about it and allowed to take it. Super admins can teach every class.
        </p>
      </div>

      {error && (
        <p role="alert" className="text-sm font-medium text-red-700">
          {error}
        </p>
      )}

      {members.length === 0 && (
        <p className="text-sm text-gray-500">No instructors or managers to show.</p>
      )}

      <ul className="divide-y divide-gray-200 rounded-lg border border-gray-200 bg-white">
        {members.map((member) => {
          const fullName = `${member.first_name} ${member.last_name}`;
          const hasAcls = (tagsById[member.id] ?? []).includes("acls");
          const isSuperAdmin = member.role === "super_admin";
          return (
            <li
              key={member.id}
              className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="font-semibold text-gray-900">{fullName}</p>
                <p className="text-sm text-gray-500 break-all">
                  {ROLE_LABELS[member.role] ?? member.role} · {member.email}
                </p>
              </div>

              {isSuperAdmin ? (
                <span className="inline-flex w-fit items-center rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-700">
                  All classes
                </span>
              ) : (
                <div className="flex items-center gap-3">
                  <span className="text-sm text-gray-700">
                    {hasAcls
                      ? `${TEACHING_TAG_LABELS.acls} and ${TEACHING_TAG_LABELS.bls} classes`
                      : `${TEACHING_TAG_LABELS.bls} classes only`}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={hasAcls}
                    aria-label={`Can teach ACLS: ${fullName}`}
                    disabled={savingId === member.id}
                    onClick={() => setAcls(member.id, !hasAcls)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 disabled:opacity-50 ${
                      hasAcls ? "bg-red-600" : "bg-gray-200"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        hasAcls ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
