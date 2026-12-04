"use client";

/**
 * RestoreTeamInvoiceButton: undoes "paid outside the system" on a team booking.
 * Shown on the team booking card of /admin/sessions/[id] next to the recorded
 * reason, so a mistaken dismissal can be reversed. The booking then alerts and
 * bills as normal again.
 * Used by: SessionDetailClient
 */

import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";

interface Props {
  /** The dismissed team_bookings row. */
  teamBookingId: string;
}

/**
 * Link-style button that clears the dismissal and refreshes the page.
 * Side effects: POST /api/admin/team-bookings/dismiss with action "restore".
 * @param teamBookingId - The booking to restore.
 */
export default function RestoreTeamInvoiceButton({ teamBookingId }: Props): React.ReactElement {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleClick = useCallback(async (): Promise<void> => {
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/team-bookings/dismiss", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ team_booking_id: teamBookingId, action: "restore" }),
      });
      const body = (await response.json().catch(() => null)) as { success?: boolean; error?: string } | null;
      if (response.ok && body?.success) {
        router.refresh();
        return;
      }
      setError(body?.error ?? "Could not undo. Please try again.");
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setPending(false);
    }
  }, [teamBookingId, router]);

  return (
    <span>
      <button
        type="button"
        onClick={() => void handleClick()}
        disabled={pending}
        className="text-xs font-semibold text-indigo-700 hover:underline disabled:opacity-60"
      >
        {pending ? "Undoing…" : "Undo"}
      </button>
      {error && (
        <span role="alert" className="ml-2 text-xs text-red-700">
          {error}
        </span>
      )}
    </span>
  );
}
