/**
 * Walkthrough steps for the "Add a Student to a Class" tour.
 * Used by: SessionDetailClient.tsx, via components/tours/TourButton.tsx.
 * Registered in: lib/tours/registry.ts (id: "add-student", all staff).
 *
 * Entry is a two-hop design, not auto-launched: the How-To Guides card
 * links to /admin/sessions (there's no single "right" session to deep-link
 * into), and this tour's TourButton lives on the session detail page for
 * the user to trigger manually once they've clicked into a real session.
 *
 * Demonstrates one golden path (search -> Select -> charge panel), which
 * works for every role, rather than also walking through the free "Add"
 * shortcut. Whoever has that shortcut (`canAddFree`: managers, and instructors
 * while a super admin has the setting on) gets role-specific copy on the steps
 * whose behavior differs. Managers and super admins (`hasManagerRegister`)
 * also get one extra step for their "Charge and add to class" / "Charge only"
 * choice.
 *
 * Ends at the card/Charge step as a highlight-only warning: submitting
 * charges a real card immediately with no second confirmation, so this
 * tour never demonstrates clicking it.
 */

import type { DriveStep } from "driver.js";

/** What the viewer can do in the Add Student modal; decides which tour copy applies. */
export interface AddStudentTourAccess {
  /** True when a free "Add" button appears on each search result. */
  canAddFree: boolean;
  /** True for manager/super_admin, who also choose between "Charge and add" and "Charge only". */
  hasManagerRegister: boolean;
}

/**
 * Builds the Add Student walkthrough steps for the viewer's access.
 * @param access - Which actions the viewer has in the modal.
 */
export function getAddStudentSteps({
  canAddFree,
  hasManagerRegister,
}: AddStudentTourAccess): DriveStep[] {
  return [
    {
      element: '[data-tour="add-student-button"]',
      popover: {
        title: "Add a Student",
        description: "Click here to search for a student and add them to this class.",
      },
    },
    {
      element: '[data-tour="add-student-search"]',
      popover: {
        title: "Search for the Student",
        description: "Type their name, email, or phone number to find them.",
      },
    },
    // Instructors have no standing permission to add for free, so the reason
    // field only exists for them, and only while the setting is on.
    ...(canAddFree && !hasManagerRegister
      ? [
          {
            element: '[data-tour="add-student-reason"]',
            popover: {
              title: "Give a Reason",
              description:
                "To add a student without charging them, type why here first, for example that they paid cash. It is saved on their booking.",
            },
          },
        ]
      : []),
    {
      element: '[data-tour="add-student-results"]',
      popover: {
        title: "Pick the Student",
        description: canAddFree
          ? "Find them in the list. Click Add to add them for free with no charge, or Select to charge their card."
          : "Find them in the list and click Select. They're only added once the charge below goes through.",
      },
    },
    {
      element: '[data-tour="add-student-amount"]',
      popover: {
        title: "Confirm the Amount",
        description: canAddFree
          ? "This is pre-filled from the class price. Adjust it if needed, or leave this panel alone if you used the free Add button instead."
          : "This is pre-filled from the class price. Adjust it if needed before charging.",
      },
    },
    ...(hasManagerRegister
      ? [
          {
            element: '[data-tour="add-student-mode"]',
            popover: {
              title: "Choose What the Charge Does",
              description:
                "Charge and add to class takes the payment and adds the student in one step, and refunds automatically if they can't be added. Charge only records the payment without adding them.",
            },
          },
        ]
      : []),
    {
      element: '[data-tour="add-student-description"]',
      popover: {
        title: "Add a Description (Optional)",
        description: "A short label for this charge, like \"Manual register charge.\"",
      },
    },
    {
      element: '[data-tour="add-student-notes"]',
      popover: {
        title: "Add Notes (Optional)",
        description: "Any internal note about this charge.",
      },
    },
    {
      element: '[data-tour="add-student-payment"]',
      popover: {
        title: "Enter Card & Charge",
        description: hasManagerRegister
          ? "Enter the card, then click Charge. This charges immediately with no second confirmation. With Charge and add to class, the student is added only if it succeeds; with Charge only, they are not added. Double check the amount first."
          : "Enter the card, then click Charge. This charges immediately with no second confirmation, and only adds the student if it succeeds. Double check the amount first.",
      },
    },
  ];
}
