/**
 * The staff "What's New" changelog: every change worth telling staff about.
 * Shown at /admin/whats-new, with an unread count in the admin sidebar.
 *
 * HOW TO ADD AN ENTRY (CLAUDE.md rule 14): when a user-visible feature or
 * behavior change lands on staging, add an entry at the TOP of this list in
 * the same task, under the version you are bumping to (rule 13).
 *  - Write for the person using the admin, not for developers: what changed and
 *    what they can now do. No jargon, no file names, no em dashes (rule 11).
 *  - Set `roles` when only some staff care (omit it for everyone).
 *  - Every entry of one version shares one `date`; `title` is unique per version.
 *  - Pure fixes and internal work with no visible effect do not need an entry.
 * tests/unit/lib/changelog.test.ts enforces ordering, format, and that a new
 * minor or major version in package.json has an entry.
 *
 * Versions up to 1.7.0 were reconstructed from git history: each entry is filed
 * under the first version bump at or after the work landed. 1.7.0 also holds the
 * What's New page itself and the team-invoice travel fee fix, because the app
 * version was rolled back to 1.7.0 on 2026-10-17 (the 1.8.0 and 1.9.0 bumps were
 * folded into it).
 */

import type { ChangelogEntry } from "@/types/changelog";

export const CHANGELOG: readonly ChangelogEntry[] = [
  // ── 1.12.2 ─────────────────────────────────────────────────────────────────
  {
    version: "1.12.2",
    date: "2026-12-20",
    kind: "fixed",
    title: "Invite staff who already have a customer account",
    summary:
      "Inviting someone who had already booked a class used to fail with a vague error. Now the invite panel tells you they have a customer account and offers to make them staff. Their booking history stays and they sign in with their current password.",
    href: "/admin/staff",
    roles: ["super_admin"],
  },
  // ── 1.12.0 ─────────────────────────────────────────────────────────────────
  {
    version: "1.12.0",
    date: "2026-12-09",
    kind: "improved",
    title: "Edit the company name on a group invoice",
    summary:
      "Edit Invoice now has a Company name field on group invoices, so a misspelled or changed company can be fixed after the invoice is sent. The customer gets the updated invoice email with the corrected name, and a team class's company name is updated to match.",
    href: "/admin/invoices",
  },
  {
    version: "1.12.0",
    date: "2026-12-09",
    kind: "new",
    title: "Choose what each instructor can teach",
    summary:
      "On Staff Management, Change Role now has a Can teach list for instructors and managers: BLS, ACLS, PALS, and Super Hero CPR. ACLS and PALS also cover BLS. Every tag covers Super Hero CPR classes, but the Super Hero CPR tag covers only those brand classes. Instructors and managers need at least one ticked, and anyone with nothing saved is treated as BLS. Inspectors can be given tags too, and teach nothing until some are ticked. One Save covers role and tags together. A small badge on each row shows ACLS, PALS, or Super Hero CPR.",
    roles: ["super_admin"],
    href: "/admin/staff",
  },
  {
    version: "1.12.0",
    date: "2026-12-09",
    kind: "improved",
    title: "Inspectors who teach now get the instructor tools",
    summary:
      "An inspector can now do everything an instructor can: the same menu and dashboard, rollcall, grading and invoices for their own classes, and payout settings and payouts. They can be offered and claim classes by their teaching tags like anyone else. An inspector shows in the instructor lists and on the public team page once at least one teaching tag is ticked for them.",
  },
  {
    version: "1.12.0",
    date: "2026-12-09",
    kind: "improved",
    title: "The Staff Directory shows what each person can teach",
    summary:
      "Each card now has a Can teach line (for example ACLS, BLS, Super Hero CPR). Super admins show All classes. The old Teaches list is now called Has taught, since it shows classes someone has already completed.",
    href: "/admin/directory",
  },
  {
    version: "1.12.0",
    date: "2026-12-09",
    kind: "new",
    title: "Set which qualification each class type needs",
    summary:
      "Each class type in Settings now has an Instructor qualification: BLS, ACLS, PALS, or Super Hero CPR. The form shows exactly which instructors a choice reaches. Mark your own brand classes as Super Hero CPR.",
    roles: ["super_admin"],
    href: "/admin/settings",
  },
  {
    version: "1.12.0",
    date: "2026-12-09",
    kind: "improved",
    title: "Open classes only go to people who can teach them",
    summary:
      "When a class with students is cancelled, or a customer request is approved, the offer email now only goes to staff whose teaching tags cover that class, whatever their role. An ACLS class is no longer offered to BLS-only instructors, and they cannot claim it. An inspector with the right tags is offered it. Super admins always get every offer. The person who cancelled a class is no longer offered it back.",
  },
  {
    version: "1.12.0",
    date: "2026-12-09",
    kind: "improved",
    title: "Cancelled classes with nobody booked stay quiet",
    summary:
      "A cancelled class with no students now just shows as cancelled. No cancellation emails go out, it does not appear under Open Opportunities, and nobody can claim it. A class counts as having students when someone has booked it, or when it has an unpaid group invoice with students on it.",
  },
  // ── 1.11.0 ─────────────────────────────────────────────────────────────────
  {
    version: "1.11.0",
    date: "2026-12-03",
    kind: "improved",
    title: "Dashboard puts contact messages and approvals first",
    summary:
      "Unanswered contact messages and pending approvals now sit side by side at the very top of the dashboard. The daily rollcall code card is gone from the super admin dashboard; open a class's QR page to see a code.",
    roles: ["manager", "super_admin"],
    href: "/admin",
  },
  {
    version: "1.11.0",
    date: "2026-12-03",
    kind: "new",
    title: "Dismiss a team booking that was paid outside the system",
    summary:
      "On the Invoices page, each team booking awaiting an invoice now has a Dismiss button next to Raise invoice. Use it when the company paid some other way. Pick Paid by check, Paid in cash, or type your own reason, which is saved. A dismissed booking leaves the alert and will never be invoiced automatically. If you dismiss one by mistake, open the class and press Undo next to the reason.",
    roles: ["manager", "super_admin"],
    href: "/admin/invoices",
  },
  {
    version: "1.11.0",
    date: "2026-12-03",
    kind: "new",
    title: "Unanswered contact messages show a badge",
    summary:
      "The Contact item in the menu now shows a red number for contact form messages that nobody has dealt with yet. A message stops counting as soon as you send a reply, mark it replied, or mark it called. On a phone, the menu button shows a red dot when there is anything unanswered or unread.",
    roles: ["manager", "super_admin"],
    href: "/admin/contact",
  },
  {
    version: "1.11.0",
    date: "2026-12-03",
    kind: "new",
    title: "Let instructors add students without payment",
    summary:
      "Super admins can now turn on Let instructors add students without payment under Settings, General, Instructor Permissions. It is off by default. When it is on, an instructor sees an Add button next to each customer on their own class, with no card charge. They must type a reason first, such as that the student paid cash, and it is saved on the booking. When it is off, instructors can still add a student by charging their card. Managers and super admins are not affected, and adding the same student to a class twice is now refused.",
    href: "/admin/settings",
  },
  // ── 1.10.0 ─────────────────────────────────────────────────────────────────
  {
    version: "1.10.0",
    date: "2026-11-30",
    kind: "new",
    title: "Run rollcall for any class",
    summary:
      "Super admins now see the Show QR Page button on every approved class that has an instructor, not just their own. The QR page shows that instructor's code, so students who scan it land on the right class, and it says whose code it is. If the instructor's code is from an earlier day, opening the page makes a fresh one. The Get new code button only appears for the class's own instructor.",
    roles: ["super_admin"],
    href: "/admin/sessions",
  },
  {
    version: "1.10.0",
    date: "2026-11-30",
    kind: "fixed",
    title: "Rollcall codes no longer change during evening classes",
    summary:
      "Every rollcall code used to be replaced at 7 pm (8 pm in summer), so a QR code on screen during an evening class quietly stopped working. Codes now last the whole day. The QR page also opens with a working code even if yesterday's was still loaded, and pressing Refresh on the QR page picks up a code that was changed on another screen.",
    roles: ["super_admin", "manager", "instructor"],
    href: "/admin/sessions",
  },
  // ── 1.9.1 ──────────────────────────────────────────────────────────────────
  {
    version: "1.9.1",
    date: "2026-11-20",
    kind: "fixed",
    title: "Add a student after the class has started",
    summary:
      "Once an instructor pressed Start Class, adding a student without charging them failed with a 'not available for booking' error, and the class no longer showed in the Add Booking list on a customer's page. Both now work until the class ends, so late arrivals and walk-ins can be added at the door.",
    roles: ["super_admin", "manager"],
    href: "/admin/customers",
  },
  {
    version: "1.9.1",
    date: "2026-11-20",
    kind: "fixed",
    title: "Editing a customer's details now saves",
    summary:
      "Changes to a customer's name, phone, address, city, state or ZIP on their page were not being saved at all. They now save when you click out of the field, and you see a Saved message or the reason it was refused. A name or phone number can no longer be cleared, and if a new login email is already used by another account, nothing is changed and you are told why.",
    roles: ["super_admin", "manager"],
    href: "/admin/customers",
  },
  // ── 1.9.0 ──────────────────────────────────────────────────────────────────
  {
    version: "1.9.0",
    date: "2026-11-17",
    kind: "new",
    title: "Edit an invoice after it is sent",
    summary:
      "Open an unpaid invoice and press Edit Invoice to change the number of students, the price per student, the travel fee, or the recipient's name and email. On a flat-rate team invoice you change the price and travel fee instead, which is how to adjust a corporate class price. The invoice is updated in PayPal and the customer is emailed the corrected invoice, so you no longer have to cancel and start over. Paid and cancelled invoices stay locked.",
    roles: ["super_admin", "manager", "instructor"],
    href: "/admin/invoices",
  },
  {
    version: "1.9.0",
    date: "2026-11-17",
    kind: "improved",
    title: "Invoice past classes and add a travel fee",
    summary:
      "When you create an invoice, the class picker now has Upcoming and Past tabs and a search box, and a class that has already happened can be invoiced even if it was full. There is also a new optional Travel fee box, added on top of the price and shown to the customer as its own line. If the same email already has an invoice for that class, you now get a warning with a link to it, so nobody is billed twice by accident.",
    roles: ["super_admin", "manager", "instructor"],
    href: "/admin/invoices/new",
  },
  // ── 1.8.0 ──────────────────────────────────────────────────────────────────
  {
    version: "1.8.0",
    date: "2026-11-14",
    kind: "improved",
    title: "Refresh button for live check-ins",
    summary:
      "The check-in display and the session roster now show whether check-ins are coming through live, with a clear Refresh button beside it. If a student says they checked in and you do not see them, press Refresh and the page reconnects and loads the latest roster. The pages also no longer reload themselves every 30 to 45 seconds.",
    roles: ["super_admin", "manager", "instructor"],
    href: "/admin/sessions",
  },
  // ── 1.7.2 ──────────────────────────────────────────────────────────────────
  // NOTE: deliberate exception to rule 14. This is an invisible security update, but
  // the owner wants staff to see that protections are actively maintained.
  {
    version: "1.7.2",
    date: "2026-10-26",
    kind: "improved",
    title: "Security protections updated",
    summary:
      "We updated the software that runs the site to close several newly reported security problems, including one that could have let someone knock the site offline with specially crafted requests.",
  },
  // ── 1.7.0 ──────────────────────────────────────────────────────────────────
  {
    version: "1.7.0",
    date: "2026-10-17",
    kind: "fixed",
    title: "Travel and setup fee on company team invoices",
    summary:
      "Team classes where the company pays now include the $65 travel and setup fee as its own line on the invoice, added on top of the price. For a per-signup class it is added once, not per person. The fee box on the New Session form is pre-filled with $65 and you can change it or set it to 0. Classes where each employee pays their own seat have no fee.",
    roles: ["super_admin", "manager", "instructor"],
    href: "/admin/sessions/new",
  },
  {
    version: "1.7.0",
    date: "2026-10-17",
    kind: "new",
    title: "What's New page",
    summary:
      "This page. Whenever a feature is added or something changes in a way that matters to you, it is listed here under the version number shown at the bottom of the sidebar. A number beside What's New in the menu tells you how many entries you have not read yet.",
    href: "/admin/whats-new",
  },
  {
    version: "1.7.0",
    date: "2026-10-17",
    kind: "new",
    title: "Pay only the instructors you choose",
    summary:
      "On the Payouts page you can now tick the instructors or classes you want to pay, review the total, and confirm. Only the ones you picked are sent. Pay all is still there when you want everyone.",
    roles: ["super_admin"],
    href: "/admin/payouts",
  },
  {
    version: "1.7.0",
    date: "2026-10-17",
    kind: "new",
    title: "Invoices record how they were paid and what it cost",
    summary:
      "Marking an invoice paid now asks how the money came in. Check, cash and other methods are recorded with no fee. For PayPal payments the collection fee is read from PayPal and shown on the invoice.",
    roles: ["manager", "super_admin"],
    href: "/admin/invoices",
  },

  // ── 1.6.0 ──────────────────────────────────────────────────────────────────
  {
    version: "1.6.0",
    date: "2026-10-12",
    kind: "improved",
    title: "Students can sign up until the class ends",
    summary:
      "The booking cutoff moved from the class start time to the class end time. A student who arrives late, or decides after it begins, can still book while the class is running. The messaging on the booking pages was updated to match.",
  },
  {
    version: "1.6.0",
    date: "2026-10-12",
    kind: "improved",
    title: "Partly paid badge on payout batches",
    summary:
      "A payout batch where some instructors were paid and PayPal sent others back now shows Partly paid instead of Confirmed paid. The returned ones stay in the payable queue so you can retry them.",
    roles: ["super_admin"],
    href: "/admin/payouts",
  },

  // ── 1.5.0 ──────────────────────────────────────────────────────────────────
  {
    version: "1.5.0",
    date: "2026-10-10",
    kind: "new",
    title: "Dark mode for the admin area",
    summary:
      "Choose Light, Dark, or System under Settings, or use the sun and moon button in the top bar. It is saved on the device you are using and never changes the public website or the student check-in screen.",
    href: "/admin/settings",
  },
  {
    version: "1.5.0",
    date: "2026-10-10",
    kind: "fixed",
    title: "Sidebar sections match your role",
    summary:
      "Managers used to see Contact, Directory and Settings listed under Financial. Each role now gets its own correctly labeled sections.",
    roles: ["manager"],
  },

  // ── 1.4.1 ──────────────────────────────────────────────────────────────────
  {
    version: "1.4.1",
    date: "2026-10-07",
    kind: "improved",
    title: "Contact form: Instructor inquiries",
    summary:
      "The Hiring option on the public contact form is now Instructor, for people who want to teach with us. Past submissions that used Hiring now read as Instructor.",
    roles: ["manager", "super_admin"],
    href: "/admin/contact",
  },

  // ── 1.4.0 ──────────────────────────────────────────────────────────────────
  {
    version: "1.4.0",
    date: "2026-10-07",
    kind: "new",
    title: "Paid manually payouts",
    summary:
      "PayPal has been declining payouts, so you can now pay an instructor yourself and record it as Paid manually. If you record one by mistake, Undo (with a reason) puts the earnings back in the payable queue.",
    roles: ["super_admin"],
    href: "/admin/payouts",
  },
  {
    version: "1.4.0",
    date: "2026-10-07",
    kind: "new",
    title: "Staff Directory",
    summary:
      "A new page with every active staff member's name, role, phone and email, plus the class types each instructor has taught. Click a phone number to call or an email to write. Super admins can set a different directory phone or email for someone, or hide test accounts.",
    href: "/admin/directory",
  },
  {
    version: "1.4.0",
    date: "2026-10-07",
    kind: "improved",
    title: "Managers get every instructor tool",
    summary:
      "Managers can now do everything an instructor can for the classes they teach themselves: rollcall, grading, class invoices and payouts. Their own rollcall code also shows on the manager dashboard.",
    roles: ["manager"],
    href: "/admin",
  },
  {
    version: "1.4.0",
    date: "2026-10-07",
    kind: "fixed",
    title: "Class discount now applies to team rates",
    summary:
      "If you set a discount percent on a team booking class, it was being ignored. It is now taken off the team's per-seat rate, and the signup link and checkout show and charge the same discounted price.",
    roles: ["manager", "super_admin"],
  },
  {
    version: "1.4.0",
    date: "2026-10-07",
    kind: "improved",
    title: "Payout email reminder when changing a role",
    summary:
      "When you change someone's role to one that teaches, Staff Management reminds you that they need to add their PayPal payout email before they can be paid.",
    roles: ["super_admin"],
    href: "/admin/staff",
  },

  // ── 1.3.0 ──────────────────────────────────────────────────────────────────
  {
    version: "1.3.0",
    date: "2026-09-17",
    kind: "new",
    title: "Guided walkthroughs",
    summary:
      "Step-by-step tours that highlight each button as you go. There are walkthroughs for creating a class, setting up a team booking, and adding a student to a class. Start one from the Tour button on the page, or from the How-To Guides tab.",
  },

  // ── 1.2.5 ──────────────────────────────────────────────────────────────────
  {
    version: "1.2.5",
    date: "2026-09-15",
    kind: "fixed",
    title: "No unclaimed-class alerts for empty classes",
    summary:
      "The reminder that a class still needs an instructor was also firing for classes with nobody signed up. It now skips those.",
    roles: ["manager", "super_admin"],
  },

  // ── 1.2.4 ──────────────────────────────────────────────────────────────────
  {
    version: "1.2.4",
    date: "2026-09-14",
    kind: "fixed",
    title: "Daily summary email is more reliable",
    summary:
      "The morning digest of what happened in the business now still goes out if looking up one of its recipients fails.",
    roles: ["manager", "super_admin"],
  },

  // ── 1.2.3 ──────────────────────────────────────────────────────────────────
  {
    version: "1.2.3",
    date: "2026-09-12",
    kind: "fixed",
    title: "Scheduled jobs log the real reason they failed",
    summary:
      "When a behind-the-scenes job such as the social feed refresh fails, the log now records the actual error instead of only a status code. You will not notice a change unless one breaks.",
    roles: ["super_admin"],
  },

  // ── 1.2.2 ──────────────────────────────────────────────────────────────────
  {
    version: "1.2.2",
    date: "2026-09-08",
    kind: "improved",
    title: "Home page sends visitors through Find a Class",
    summary:
      "The main buttons on the public home page now lead into the guided class finder first, so new visitors are matched to the right course before they see the schedule.",
  },

  // ── 1.2.0 ──────────────────────────────────────────────────────────────────
  {
    version: "1.2.0",
    date: "2026-09-08",
    kind: "new",
    title: "Home base venue for class requests",
    summary:
      "People requesting a class can now pick one of your home base locations as the venue, with no travel fee. When you approve the request, the existing location is reused instead of creating a duplicate. Mark a location as a home base under Settings, Locations.",
    roles: ["manager", "super_admin"],
    href: "/admin/class-requests",
  },

  // ── 1.1.0 ──────────────────────────────────────────────────────────────────
  {
    version: "1.1.0",
    date: "2026-09-08",
    kind: "new",
    title: "Guided class finder on the public site",
    summary:
      "Find a Class is a short set of questions that recommends the right course and shows which dates are open. It helps new customers who do not know whether they need BLS, ACLS, or something else.",
  },

  // ── 1.0.0 ──────────────────────────────────────────────────────────────────
  {
    version: "1.0.0",
    date: "2026-09-07",
    kind: "new",
    title: "Version number in the sidebar",
    summary:
      "The bottom of the sidebar now shows the exact version of the site you are using. Quote it when you report a bug or a problem, so we know which build you were on.",
  },
  {
    version: "1.0.0",
    date: "2026-09-07",
    kind: "improved",
    title: "Team bookings: bill per signup, automatic share link",
    summary:
      "A company can now be billed per signup instead of one flat price. The signup link is emailed to the company contact as soon as you approve the booking. Team classes can also be edited at any time, and everyone already signed up is notified of the change instead of the class being sent back for approval.",
    roles: ["manager", "super_admin"],
    href: "/admin/sessions",
  },
];
