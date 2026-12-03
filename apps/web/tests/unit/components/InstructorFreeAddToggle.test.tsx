/**
 * Component tests for the Settings > General "Instructor Permissions" switch
 * (app/(admin)/admin/settings/_components/InstructorFreeAddToggle.tsx).
 *
 * The property under test: the switch never claims a state the server did not
 * save. A refused or failed save leaves it where it was and shows why.
 *
 * External dependencies are mocked:
 *   global fetch — POST /api/settings/instructor-free-add
 */
import { describe, test, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import InstructorFreeAddToggle from "@/app/(admin)/admin/settings/_components/InstructorFreeAddToggle";

const fetchMock = vi.fn();

const OFF = { enabled: false, changedBy: null, changedAt: null };

describe("InstructorFreeAddToggle", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  test("starts off and says it has never been changed", () => {
    render(<InstructorFreeAddToggle initial={OFF} />);
    expect(screen.getByRole("switch")).toHaveAttribute("aria-checked", "false");
    expect(screen.getByText(/never changed/i)).toBeInTheDocument();
  });

  test("turning it on saves, flips the switch and shows who changed it", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        enabled: true,
        changedBy: "Nate Hedgeman",
        changedAt: "2026-12-03T19:00:00Z",
      }),
    });
    const user = userEvent.setup();
    render(<InstructorFreeAddToggle initial={OFF} />);

    await user.click(screen.getByRole("switch"));

    await waitFor(() => expect(screen.getByRole("switch")).toHaveAttribute("aria-checked", "true"));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ enabled: true });
    expect(screen.getByText(/by Nate Hedgeman/)).toBeInTheDocument();
  });

  test("a refused save leaves the switch off and shows the reason", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      json: async () => ({ success: false, error: "Could not save the setting. Please try again." }),
    });
    const user = userEvent.setup();
    render(<InstructorFreeAddToggle initial={OFF} />);

    await user.click(screen.getByRole("switch"));

    expect(await screen.findByRole("alert")).toHaveTextContent("Could not save the setting");
    expect(screen.getByRole("switch")).toHaveAttribute("aria-checked", "false");
  });

  test("a network failure leaves the switch where it was", async () => {
    fetchMock.mockRejectedValue(new Error("offline"));
    const user = userEvent.setup();
    render(<InstructorFreeAddToggle initial={{ ...OFF, enabled: true }} />);

    await user.click(screen.getByRole("switch"));

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("switch")).toHaveAttribute("aria-checked", "true");
  });
});
