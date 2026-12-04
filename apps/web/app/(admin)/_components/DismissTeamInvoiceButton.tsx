"use client";

/**
 * DismissTeamInvoiceButton: marks a team booking "paid outside the system".
 *
 * Sits next to RaiseTeamInvoiceButton in the Invoices page alert. Some
 * companies pay by check or cash, so there will never be an invoice; dismissing
 * records why (required) and takes the booking out of the alert, the nightly
 * retry sweep and the health check. "Paid by check" is the common case, so it
 * is preselected and the whole thing is two taps. The session page's team card
 * offers Undo.
 *
 * Used by: InvoicesClient
 */

import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { DISMISS_REASON_PRESETS, DISMISS_REASON_MAX } from "@/lib/team-booking-dismiss";

const OTHER = "other";

interface Props {
  /** The team_bookings row to dismiss. */
  teamBookingId: string;
}

/**
 * Button plus a small inline panel to pick or type the reason.
 * Side effects: POST /api/admin/team-bookings/dismiss, then a router refresh so
 * the row leaves the list.
 * @param teamBookingId - The booking to dismiss.
 */
export default function DismissTeamInvoiceButton({ teamBookingId }: Props): React.ReactElement {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<string>(DISMISS_REASON_PRESETS[0]);
  const [otherText, setOtherText] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reason = choice === OTHER ? otherText.trim() : choice;

  const handleConfirm = useCallback(async (): Promise<void> => {
    if (!reason) {
      setError("Type a reason.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/team-bookings/dismiss", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ team_booking_id: teamBookingId, action: "dismiss", reason }),
      });
      const body = (await response.json().catch(() => null)) as { success?: boolean; error?: string } | null;
      if (response.ok && body?.success) {
        router.refresh();
        return;
      }
      setError(body?.error ?? "Could not dismiss. Please try again.");
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setPending(false);
    }
  }, [reason, teamBookingId, router]);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center px-3 py-1.5 text-xs font-semibold rounded-md border border-gray-300 text-gray-700 bg-white hover:bg-gray-50 transition-colors"
      >
        Dismiss
      </button>
    );
  }

  return (
    <div className="w-full sm:w-72 space-y-2 rounded-md border border-gray-200 bg-gray-50 p-3 text-left">
      <p className="text-xs font-semibold text-gray-800">Paid outside the system?</p>
      <p className="text-xs text-gray-500">
        This removes the alert and stops any invoice from being raised. You can undo it from the class page.
      </p>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Reason">
        {[...DISMISS_REASON_PRESETS, OTHER].map((option) => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={choice === option}
            onClick={() => setChoice(option)}
            className={[
              "px-2.5 py-1 text-xs font-medium rounded-full border transition-colors",
              choice === option
                ? "bg-gray-900 border-gray-900 text-white"
                : "bg-white border-gray-300 text-gray-700 hover:bg-gray-100",
            ].join(" ")}
          >
            {option === OTHER ? "Other" : option}
          </button>
        ))}
      </div>
      {choice === OTHER && (
        <input
          type="text"
          value={otherText}
          onChange={(event) => setOtherText(event.target.value)}
          maxLength={DISMISS_REASON_MAX}
          placeholder="Why is there no invoice?"
          aria-label="Reason"
          className="w-full text-xs border border-gray-300 rounded-md px-2.5 py-1.5"
        />
      )}
      {error && (
        <p role="alert" className="text-xs text-red-700">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => void handleConfirm()}
          disabled={pending || !reason}
          className="px-3 py-1.5 text-xs font-semibold rounded-md bg-gray-900 text-white hover:bg-gray-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
        >
          {pending ? "Dismissing…" : "Dismiss alert"}
        </button>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setError(null);
          }}
          disabled={pending}
          className="px-3 py-1.5 text-xs font-medium rounded-md text-gray-600 hover:bg-gray-100 transition-colors"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
