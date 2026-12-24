/**
 * Static content data for the Admin Feature Reference page.
 * Used by: /admin/reference (ReferenceContent client component)
 * Update this file whenever admin pages or features change: see rule §5 in CLAUDE.md.
 */

/**
 * Who a section or bullet applies to.
 * - "instructor": every teaching role (instructor, manager, super admin, inspector). Managers and
 *   inspectors teach too.
 * - "instructorOnly": a restriction that applies only to the instructor level (instructors and
 *   inspectors who teach), e.g. "once approved, only a manager can edit them". Hidden from managers.
 */
export type RoleKey = "super" | "manager" | "all" | "instructor" | "instructorOnly";

/** A single bullet point: either plain text (visible to anyone who can see the section)
 *  or a role-gated object (only shown to users who meet that role requirement). */
export type Bullet = string | { text: string; role: RoleKey };

export const ROLE_LABELS: Record<RoleKey, string> = {
  super: "Super Admin",
  manager: "Manager+",
  all: "All Staff",
  instructor: "Instructor+",
  instructorOnly: "Instructor",
};

export const ROLE_CLASSES: Record<RoleKey, string> = {
  super: "bg-red-100 text-red-800",
  manager: "bg-amber-100 text-amber-800",
  all: "bg-green-100 text-green-800",
  instructor: "bg-blue-100 text-blue-800",
  instructorOnly: "bg-sky-100 text-sky-800",
};

export interface SectionDef {
  id: string;
  name: string;
  url: string;
  role: RoleKey;
  bullets: Bullet[];
}

export interface GroupDef {
  id: string;
  label: string;
  sections: SectionDef[];
}

export const GROUPS: GroupDef[] = [
  {
    id: "home",
    label: "Dashboard",
    sections: [
      {
        id: "dashboard",
        name: "Dashboard",
        url: "/admin",
        role: "all",
        bullets: [
          { text: "Your daily rollcall code, open classes you can claim (cancelled classes that have students and match your teaching tags), today's classes, active promo codes, your classes with ungraded students, and your unpaid invoices", role: "instructorOnly" },
          { text: "Managers teach too: a My Teaching section at the top shows the same widgets an instructor sees, for the classes you teach yourself", role: "manager" },
          { text: "Unanswered contact messages and pending approvals sit side by side at the very top, above everything else", role: "manager" },
          { text: "Today's classes across all instructors, recent bookings, and low stock alerts", role: "manager" },
          { text: "Super admins also see quick stats, recent activity, ungraded classes, and every unpaid (sent) invoice across all instructors. The daily rollcall code is not shown on this dashboard; open a class's QR page to see it", role: "super" },
        ],
      },
      {
        id: "whats-new",
        name: "What's New",
        url: "/admin/whats-new",
        role: "all",
        bullets: [
          "A running list of new features and changes, newest first, grouped by the version number shown at the bottom of the sidebar",
          "A red number beside What's New in the sidebar counts the entries you have not read yet. Opening the page clears it, and the entries that were new to you stay marked Unread until you leave",
          "You only see entries that apply to your role; a change to Payouts is not listed for instructors",
          "Your read position is saved to your account, so it follows you to another device",
          "Entries with a Go to this feature link take you straight to the page that changed",
          "Developers add an entry for every visible change when they ship it; nothing is written here by hand through the site",
        ],
      },
    ],
  },
  {
    id: "sessions",
    label: "Sessions",
    sections: [
      {
        id: "sessions-list",
        name: "Sessions List",
        url: "/admin/sessions",
        role: "all",
        bullets: [
          "View all scheduled class sessions, grouped and sorted by month",
          "Filter by date range, class type, and approval status",
          { text: "Filter by instructor", role: "manager" },
          { text: "My Class Sessions in the sidebar opens this list filtered to the classes you teach yourself", role: "manager" },
          "Session cards show status badges, spots remaining, instructor, and location at a glance",
          "Jump directly to New Session, Bulk Create, or Instructor Requests from this page",
        ],
      },
      {
        id: "sessions-new",
        name: "New Session",
        url: "/admin/sessions/new",
        role: "all",
        bullets: [
          "Create a single class session: pick class type, location, date/time, and max capacity",
          "The time you enter is the time everyone sees: on the booking page, in confirmation emails, and on every admin screen. It is never adjusted for anyone's timezone, so enter the local time at the venue",
          "Set a discount percent or travel fee for the session",
          { text: "Assign an instructor to the session", role: "manager" },
          "Attach eligible add-ons from a checklist automatically filtered to the chosen class type",
          "Submission routes the session to the approvals queue for manager review before it goes live",
          "Tick \"This is a team / corporate booking\" to set up a company class instead: enter the company name and contact, then choose who pays under \"Who is paying?\"",
          "Who is paying? has three options: Each employee (they pay their own way at signup), The company (invoiced one flat total straight away), or Company, per signup (the company is billed a set rate for each person who signs up, invoiced after the class)",
          "When the company pays (The company, or Company, per signup) a Travel & Setup Fee box appears, pre-filled with $65. It is added on top of the price as its own line on the company's invoice, once per class, not per person. Change the amount or enter 0 to waive it. When each employee pays their own seat there is no fee",
          "The signup link is emailed to the company contact automatically, so there is nothing to forward by hand. You still get your own copy of the link, and a Copy signup link button on the class page for resending",
          "Team classes are hidden from the public schedule and are only reachable through their link; add-ons are not offered on them",
          { text: "Team bookings you create go live immediately, and the contact is emailed their link on the spot", role: "manager" },
          { text: "Team bookings you create still go to the approvals queue first. The contact is not emailed until a manager approves it, then the link goes out to them automatically", role: "instructorOnly" },
        ],
      },
      {
        id: "sessions-bulk",
        name: "Bulk Session Create",
        url: "/admin/sessions/bulk",
        role: "all",
        bullets: [
          "Create many sessions at once by selecting multiple dates with a single set of shared settings",
          "Set class type, location, instructor, and capacity once: applies to every date selected",
          "Saves time when scheduling recurring weekly or monthly classes",
          { text: "Assign any instructor to all sessions in the batch", role: "manager" },
        ],
      },
      {
        id: "sessions-approvals",
        name: "Instructor Requests",
        url: "/admin/sessions/approvals",
        role: "manager",
        bullets: [
          "Review all sessions waiting for approval before they appear on the public schedule",
          "Approve individual sessions or use Approve All to clear the queue in one click",
          "Reject a session with a written reason: it returns to the instructor for corrections",
          "Resubmitted (previously rejected) sessions are highlighted at the top of the queue",
          "A badge in the header shows the live count of pending approvals",
        ],
      },
    ],
  },
  {
    id: "within-a-session",
    label: "Within a Session",
    sections: [
      {
        id: "session-detail",
        name: "Session Detail",
        url: "/admin/sessions/[id]",
        role: "all",
        bullets: [
          "Edit session fields: class type, location, instructor, assistant instructor, date/time, capacity, discount, travel fee, and notes",
          { text: "Approve or reject the session with a reason", role: "manager" },
          "Add or remove add-ons and manage per-add-on pricing",
          "Cancel the session: blocked within 48 hours (prompts to call Daniel instead)",
          "A cancelled class only becomes an open opportunity when it has students (an active booking, or an unpaid group invoice with students). A cancelled class with nobody booked is just cancelled: no emails go out and no one can claim it",
          "When a class with students is cancelled, managers and super admins get the cancellation notice, and the open class is offered by email to staff who can teach that class type (set under Change Role on Staff Management). The person who cancelled it is left off the offer, and super admins are always included",
          "The Claim This Class banner (cancelled classes) and the Accept to Teach banner (customer requested classes) only show to staff who are qualified for the class type; an ACLS class cannot be claimed by someone without the ACLS tag",
          "If nobody who is qualified claims a cancelled class with students, super admins get the existing reminder at the 48 hour mark",
          "Submit to Enrollware: marks the session as submitted to the Enrollware platform",
          "Export student list as a CSV file",
          "View a combined student table of all bookings and imported roster records, deduplicated by email",
          "On a class that has not finished, a Live / Not live indicator and a Refresh roster button sit above the table: check-ins appear on their own, and if one is missing, press the button to reconnect and reload",
          "Edit customer contact info directly from this page via a modal",
          {
            text: "Upload, view, and delete per-student photos/documents (e.g. certification cards) via the Photos button on each student row",
            role: "manager",
          },
          {
            text: "Upload, view, and delete per-student photos/documents for your own sessions via the Photos button on each student row",
            role: "instructorOnly",
          },
          "Send Invoice: opens the invoice creation form pre-filled with this session",
          "Team / corporate classes show a Team Booking badge and a highlighted panel near the top with the company and contact details, the agreed price (for per-seat bookings this is what each employee pays after the class discount), and the signup link, plus a Copy signup link button",
          "That panel also says whether the contact has been emailed the link yet, and the date it went out",
          { text: "If a flat company-paid team class was never invoiced, that panel says so in red and gives you a Raise invoice button; it re-checks first, so pressing it twice never bills the company twice", role: "manager" },
          { text: "A per-signup team class shows Not invoiced yet with a Raise invoice button. That is normal before the class: it bills automatically the day after, or you can raise it early for whoever has signed up so far", role: "manager" },
          "Team / corporate classes can be edited at any time, including after approval: unlike an ordinary class, saving a change never pulls it off the schedule or requires re-approval, so the signup link stays open throughout",
          "If you change a team class's certification, date, time, or location, everyone already signed up is automatically emailed the corrected details",
          { text: "Ordinary classes you created can only be edited before they're approved; once approved, only a manager can edit them", role: "instructorOnly" },
          "Log a payment for a student manually",
          "Add Student: search customers by name, email, or phone, or create an account on the spot for a walk-in who isn't in the system yet",
          {
            text: "Add Student: add someone to the class without taking payment with the Add button in the search results",
            role: "manager",
          },
          {
            text: "Add Student: when charging a card, choose Charge and add to class (the default) to take the payment and add the student in one step, refunded automatically if they can't be added, or Charge only to record the payment without adding them",
            role: "manager",
          },
          {
            text: "Add Student: take a card payment for your own class, typing in the amount you're charging; the student is added only when the charge goes through, and is never added if it declines",
            role: "instructorOnly",
          },
          {
            text: "Add Student: if a super admin has turned on Let instructors add students without payment, the Add button also appears on your own class. Type a reason first, such as that the student paid cash; it is saved on their booking",
            role: "instructorOnly",
          },
          "View all invoices linked to this session and their current status",
          { text: "On classes you teach yourself, managers get the full instructor toolset: grading, student verification, CCF scores, customer info, and invoices. On other instructors' classes those stay with that instructor and super admins", role: "manager" },
          "View roster upload history and any pending customer-submitted roster files",
        ],
      },
      {
        id: "session-roster",
        name: "Roster Import",
        url: "/admin/sessions/[id]/roster",
        role: "manager",
        bullets: [
          "Upload a CSV file to import a student roster for the session",
          "Walks through a 4-step flow: upload → parse → review → confirm",
          "Duplicate detection: flags any email that already exists on the roster",
          "Review and de-select individual rows before confirming the import",
          "A banner appears if the customer has submitted their own roster file for this session",
        ],
      },
      {
        id: "session-checkin",
        name: "Check-in / Rollcall Display",
        url: "/admin/sessions/[id]/checkin",
        role: "instructor",
        bullets: [
          "Opened with the Show QR Page button on a session: the class's own instructor sees it on their classes",
          { text: "Super admins see Show QR Page on every approved upcoming or in-progress class that has an instructor, and can run rollcall for that instructor", role: "super" },
          "Shows a QR code designed to be projected on screen for students to scan and check in. The code is always the class instructor's, so students land on that class",
          "Shows a live-updating list of students who have successfully verified their attendance",
          "A Live / Not live indicator and a Refresh button sit above the list: if a student is missing, press Refresh to reconnect and reload the roster (the page no longer reloads itself on a timer). Refresh also picks up a code that was renewed on another screen",
          "Codes are valid for the current business day. Opening the page renews yesterday's code automatically; a code that is still valid is never changed by opening the page",
          { text: "Only the class's own instructor sees Get new code. A super admin on someone else's class sees whose code it is instead", role: "super" },
          "Session header displays class type, location, and time for easy reference at the front of the room",
          "A student is sent a branded welcome email the first time they're confirmed: not on repeat check-ins",
          "If a student corrects their email at check-in (password required), their sign-in email changes to match",
        ],
      },
      {
        id: "session-grades",
        name: "Grading Tool",
        url: "/admin/sessions/[id]/grades",
        role: "instructor",
        bullets: [
          { text: "Instructors and managers grade their own classes; super admins can grade any class", role: "manager" },
          "Assign a grade to each student on the session roster using one-click preset grade buttons",
          "Preset grade options are configurable in Settings: only options valid for this class type appear",
          "Optionally record a CCF compression score per student",
          "Student list is sorted by last name for easy reference against a physical roster",
        ],
      },
    ],
  },
  {
    id: "customers",
    label: "Customers",
    sections: [
      {
        id: "customers-list",
        name: "Customers List",
        url: "/admin/customers",
        role: "manager",
        bullets: [
          "Search customers by name or email: results update live as you type",
          "Filter by certification status (active, expiring, expired), booking activity, and account status",
          "Table shows: name, email, phone, upcoming and total bookings, active certifications, and account age",
          "Create a new customer from a slide-in panel: sends them a setup email automatically",
          "Click any row to open the full Customer Detail page",
        ],
      },
      {
        id: "customer-detail",
        name: "Customer Detail",
        url: "/admin/customers/[id]",
        role: "manager",
        bullets: [
          "Edit profile fields inline: name, email, phone, and address; changes save immediately",
          "Archive or unarchive the customer account",
          "Bookings tab: view upcoming, past, and cancelled bookings; add a new booking; cancel a booking with a reason",
          "Certifications tab: issue a new certification (type, dates, cert number, notes); edit or delete existing certs",
          "Orders tab: view merch orders; update order status; add a tracking number",
          "Payments tab: view full payment history including PayPal transaction IDs; log a manual payment",
          "Notes tab: write and save internal staff notes visible only in admin; auto-saves on blur",
        ],
      },
      {
        id: "archived",
        name: "Archived Accounts",
        url: "/admin/archived",
        role: "super",
        bullets: [
          "View all customers who have been archived, with their archive date, booking count, cert count, and order count",
          "Search archived accounts by name or email",
          "Restore an account: re-enables the customer's login and removes the archived status",
          "Confirm step prevents accidental restores",
        ],
      },
    ],
  },
  {
    id: "finance",
    label: "Finance",
    sections: [
      {
        id: "payments",
        name: "Payments",
        url: "/admin/payments",
        role: "manager",
        bullets: [
          "View all payments across the platform: 50 records per page with pagination",
          "Filter by payment type (online, cash, check, deposit, invoice), status, date range, customer, and instructor",
          "Summary strip at the top shows the current month's total online + invoice revenue, total cash/check/deposit revenue, and the number of failed payment attempts",
          "Failed and declined online payment attempts are recorded automatically: click the Failed Attempts card, or the Failed status filter, to see them",
          "The Details column explains why each payment failed (card declined, class filled up during checkout, captured and refunded, and so on)",
          { text: "Failed payments also appear in the Recent Activity feed on the admin dashboard with a red badge", role: "super" },
          "Table columns: customer, session, instructor, payment type, status, amount, date, and who logged it",
        ],
      },
      {
        id: "invoices",
        name: "Invoices",
        url: "/admin/invoices",
        role: "all",
        bullets: [
          "View all invoices with columns for invoice number, recipient, company, session, student count, amount, and status",
          "Filter by status (sent, paid, cancelled), invoice type (individual or group), date range, and class type",
          { text: "Filter by instructor", role: "manager" },
          { text: "Instructors see only their own invoices", role: "manager" },
          "Button to create a new invoice at the top of the page",
          "Corporate invoices raised from a team booking carry a Team tag so you can pick them out from ordinary group invoices",
          { text: "A red panel above the list shows any company team bookings that were never invoiced, with the total owed and a one-click Raise invoice for each: these have no invoice yet, so they cannot appear in the list itself", role: "manager" },
          { text: "If a company paid outside the system, press Dismiss next to Raise invoice, pick Paid by check, Paid in cash or type a reason, and confirm. The booking leaves the panel and is never invoiced automatically. Undo it from the class page if it was a mistake", role: "manager" },
          { text: "Per-signup team bookings only join that panel once their class has ended, since before that they are meant to be uninvoiced. They show the rate per signup rather than a total, because the total depends on final numbers", role: "manager" },
        ],
      },
      {
        id: "invoice-create",
        name: "Create Invoice",
        url: "/admin/invoices/new",
        role: "instructor",
        bullets: [
          { text: "Super admins first select the instructor, then choose a session from their list", role: "super" },
          "Set invoice type (individual or group), recipient name, company, email, and student count",
          "Optionally override the price, and optionally add a travel fee, which is added on top and shown to the customer as its own line",
          "Session picker has Upcoming and Past tabs and a search box. Upcoming classes show remaining spots, which account for existing bookings and unpaid invoice students",
          "Past classes can be invoiced at any time and have no spot limit",
          "If the recipient email already has an unpaid or paid invoice for the class, a warning links to it and reminds you to edit that invoice or cancel it if the new one replaces it. It warns only and never blocks",
          "Instructors and managers who haven't set a PayPal payout email are redirected to Payout Settings before proceeding",
          { text: "Managers invoice only the classes they teach themselves, the same as instructors", role: "manager" },
          "Can be pre-filled from the Session Detail page via the Send Invoice button",
        ],
      },
      {
        id: "invoice-detail",
        name: "Invoice Detail",
        url: "/admin/invoices/[id]",
        role: "all",
        bullets: [
          "View invoice header: number, status badge, class/session, location, recipient, student count, and total amount",
          { text: "Mark your own invoices as paid, edit them, resend them to the recipient, or cancel them", role: "instructor" },
          { text: "Mark any invoice as paid, edit it, resend it, or cancel it", role: "super" },
          { text: "Edit Invoice changes the student count, price per student, travel fee, the recipient name and email, and the company name (group invoices) on an unpaid invoice. PayPal is updated first, then the customer is emailed the corrected invoice. Flat-rate team invoices edit the flat price instead of a student count, and the new price, and any new company name, are also saved on the team booking. Paid and cancelled invoices cannot be edited", role: "all" },
          { text: "When marking an invoice paid you choose how it was paid: PayPal, check, cash, bank transfer, or other. Only PayPal has a collection fee; the others are recorded as a $0 fee", role: "all" },
          { text: "The invoice page shows how it was paid and the PayPal fee. A PayPal fee reads Waiting for PayPal for a few hours after payment, then fills in on its own", role: "all" },
          { text: "Managers can view other instructors' invoices but not act on them", role: "manager" },
          "Full activity log timeline: every action on the invoice with actor name and timestamp",
        ],
      },
      {
        id: "payouts",
        name: "Payouts",
        url: "/admin/payouts",
        role: "super",
        bullets: [
          "Upcoming payouts split into three groups: payable now, waiting on payout setup, and in flight at PayPal",
          "Expand any instructor to see which classes the money came from: class name, date, students sold, and the totals for each class",
          "Revenue summary showing what customers were charged, what was deposited to PayPal after collection fees, the SuperHeroCPR cut, PayPal fees, and what the business actually keeps. An asterisk means some payments have no fee recorded yet",
          "Warns when an instructor is missing a PayPal email (their earnings are held, not lost, until they add one)",
          "Choose who to pay: tick an instructor to pay everything they are owed, or expand them and tick individual classes. Pay all selects everything payable in one click, and it disappears as soon as you tick anything individually so nobody pays everyone by accident",
          "The send button at the bottom spells out what is ticked, for example Send $150.00 to 1 instructor (2 classes). Clicking it asks you to confirm (with estimated PayPal fees), then sends one PayPal batch with only those payments. Nothing is sent until you confirm; unticked payments stay waiting for next time",
          "Payout history showing every batch, its per-instructor lines, PayPal fees, and retry lineage. Denied payouts read Not charged and payouts paid by hand show no fee",
          "Each instructor line in Upcoming payouts shows the estimated PayPal fee to send it, learned from the fees PayPal has reported on your account. You pay that fee; the instructor receives the full amount",
          "Batches PayPal has accepted show as \"assumed complete\" until PayPal confirms delivery: it can still deny a payout at that stage",
          "Sync status: re-checks unconfirmed batches against PayPal (also runs automatically every hour)",
          "Mark denied: records that PayPal returned the money, for a whole batch or one instructor; refuses if PayPal says the payout succeeded, and requires typing the batch id",
          "Resend: sends a denied or failed batch again as a new linked batch",
          "Release a batch that never reached PayPal, including one stuck in \"needs review\" after an uncertain result, once you have confirmed no payout was created",
          "Paid manually: when PayPal denies a payout and you pay the instructor yourself, expand the batch and use Paid manually on their line. Choose how you paid (Zelle, check, cash, and so on), enter a reference and the date, retype the amount and the batch id. Their earnings are marked paid so they are never sent again, and the instructor gets an email",
          "Paid manually only works on payouts PayPal returned or that failed to send; payouts still moving at PayPal (unclaimed or assumed sent) are refused because PayPal could still deliver them, and \"needs review\" payouts must be released first",
          "A batch where some instructors were paid and others were returned by PayPal shows as Partly paid; the returned ones are still in the payable queue",
          "Undo on a manually paid line puts the earnings back in the payable queue if you recorded it by mistake; the original record and your reason stay visible",
          "Daily email digest to all super admins listing any batch still stuck in needs review, denied, or failed: repeats every 18+ hours until the batch is released, resent, or resolved",
          "The same upcoming-payouts and history panels also appear on the Settings → Payouts tab",
        ],
      },
      {
        id: "promo-codes",
        name: "Promo Codes",
        url: "/admin/promo-codes",
        role: "super",
        bullets: [
          "Create a promo code: set the code string, discount type (fixed dollar, percent off, or free), value, and expiry date",
          "Toggle a code active or inactive without deleting it",
          "Scope a code to all sessions, specific class types, or specific individual sessions",
          "Edit or delete any existing code",
          "List view shows code, discount details, expiry, active status, and scope at a glance",
        ],
      },
    ],
  },
  {
    id: "merchandise",
    label: "Merchandise",
    sections: [
      {
        id: "merch",
        name: "Merch Management",
        url: "/admin/merch",
        role: "super",
        bullets: [
          "Add a product: name, description, price, image (uploads to S3), size variants with initial stock quantities, and a low-stock threshold",
          "Edit an existing product's details or replace its image",
          "Activate or deactivate a product to show or hide it from the public store",
          "Adjust stock per size variant from a dedicated slide-in panel: edit each size's quantity individually",
          "Low-stock warnings appear when a variant falls below the configured threshold",
        ],
      },
      {
        id: "orders",
        name: "Orders",
        url: "/admin/orders",
        role: "super",
        bullets: [
          "View all merchandise orders: 50 per page with pagination",
          "Filter by order status (pending, paid, shipped, delivered, cancelled), date range, and customer name/email",
          "Order rows show: customer, items with size and quantity, total, status, shipping info, and tracking number",
          "Update order status and add a tracking number inline from the list view",
        ],
      },
    ],
  },
  {
    id: "people",
    label: "People",
    sections: [
      {
        id: "staff",
        name: "Staff Management",
        url: "/admin/staff",
        role: "super",
        bullets: [
          "Invite a new staff member via a slide-in panel: enter their name, email, phone, and role (Instructor, Manager, or Inspector; Super Admin must be assigned afterwards). If the email already belongs to a customer, the panel asks to confirm, then makes that account staff and keeps their booking history",
          "Phone is required when inviting staff: an instructor's number is printed on the booking confirmation customers receive for their classes",
          "Change Role for any existing staff member. For instructors and managers the same panel has a Can teach list of tickboxes (BLS, ACLS, PALS, Super Hero CPR) and one Save for both. ACLS and PALS also cover BLS, and every tag covers Super Hero CPR classes; the Super Hero CPR tag alone covers only those brand classes, not BLS. Instructors and managers must have at least one ticked, and someone with none saved is treated as BLS. Inspectors teach too, so they can be given tags as well, but with nothing ticked an inspector is not offered any class. The list is hidden for Super Admin, who can teach everything",
          "A small badge next to the role shows what a person can teach once they are beyond plain BLS (for example ACLS or Super Hero CPR). These tags decide who is offered, and may claim, a cancelled class with students or an approved customer request. Tags decide, not the role: an instructor, manager, or inspector is offered a class when their tags cover it, and super admins are always offered everything. An inspector who is offered and claims a class runs it with the same class-day tools as an instructor",
          "Only super admins can open this page today. The save that sets teaching tags is also open to managers on the server, so giving managers this page later needs no extra work. Instructors can never change their own tags",
          "Inspectors who teach get exactly what an instructor gets: the same menu, dashboard, class-day tools, rollcall, invoices for their own classes, and payout settings and payouts. They appear in the instructor lists (new session, bulk create, new invoice, payments filter, public About page) only once at least one teaching tag is ticked for them. The Inspector role is kept for its own future capabilities",
          "Deactivate an account to revoke login access, or reactivate a deactivated account",
          "Edit Info panel, available for every staff member: set their Directory Title, an optional Directory Email, and an optional Directory Phone (the email and phone are shown on the Staff Directory page instead of their real ones, useful for keeping a personal address or number private), and tick Hide from Staff Directory for test accounts (they can still sign in and still show on this page). For instructors and super admins it also includes photo, description, credentials, and published/unpublished toggle for the public About page",
          "Filter the list by status (active/deactivated) and role; search by name",
          "Owner accounts are protected: no action buttons shown for them",
        ],
      },
      {
        id: "directory",
        name: "Staff Directory",
        url: "/admin/directory",
        role: "all",
        bullets: [
          "Read-only internal contact list for every active staff member, grouped by role (Super Admin, Manager, Instructor, Inspector)",
          "Each card shows name, directory title (if set), click-to-call phone, and click-to-email address (shows their Directory Email override instead of their real email when one is set)",
          "A Can teach line of badges shows what each instructor and manager is set up to teach (BLS, ACLS, PALS, Super Hero CPR, including what their tags cover). Super admins show All classes. Set from Change Role on Staff Management",
          "A Has taught section lists the distinct class types (BLS, Heartsaver, etc.) that person has completed as lead instructor, so staff can see who has taught what",
          "A person with no phone number on file shows no phone line; set a Directory Phone for them from Edit Info on Staff Management (this works for owner accounts too, whose regular contact info cannot be edited)",
          "Accounts marked Hide from Staff Directory (test accounts) are left off this page",
          "Not editable here: directory titles and contact info are updated from Staff Management by a super admin",
        ],
      },
    ],
  },
  {
    id: "content",
    label: "Content & Outreach",
    sections: [
      {
        id: "blog",
        name: "Blog Posts",
        url: "/admin/blog",
        role: "super",
        bullets: [
          "View all blog posts with title, slug, tags, publish status (Draft / Published), and publish date",
          "Create a new post: full editor with title, slug, body (rich text), excerpt, cover image, SEO fields, target keyword, and tag selector",
          "Edit any existing post: same full editor, pre-populated with current content",
          "Publish or unpublish a post without deleting it",
          "Manage blog tags from a linked Tags page",
        ],
      },
      {
        id: "blog-tags",
        name: "Blog Tags",
        url: "/admin/blog/tags",
        role: "super",
        bullets: [
          "Create a tag: enter a name and a URL slug is auto-generated",
          "Delete a tag: removes it from all posts that use it; shows a confirmation prompt",
          "Tag list shows each tag's name, public URL path (/blog/tag/[slug]), and a delete button",
          "Updates happen without a full page reload",
        ],
      },
      {
        id: "contact",
        name: "Contact Submissions",
        url: "/admin/contact",
        role: "manager",
        bullets: [
          "View all contact form submissions from the public website",
          "Filter by inquiry type, replied status (unanswered / replied), and date range",
          "Unanswered submissions are shown first; a badge in the header shows the unreplied count",
          "Expand any submission to read the full message and reply thread",
          "Reply directly via Zoho Mail from within the admin panel",
          "Mark as replied to move it out of the unanswered queue",
          "Toggle Called: marks that a phone conversation happened; card shows a blue 'Called' badge and tinted background",
          "Notes tab (inside expanded card): add free-form internal staff notes about the conversation; auto-saves on blur",
          "Zoho connection status is checked on load: reply button is disabled if Zoho is not connected",
        ],
      },
    ],
  },
  {
    id: "operations",
    label: "Operations",
    sections: [
      {
        id: "class-requests",
        name: "Customer Requests",
        url: "/admin/class-requests",
        role: "manager",
        bullets: [
          "View all private class requests submitted by customers through the public site",
          "Requests arrive from two places: the Request a Class form, and the public class finder at /find-a-class when it recommends a course with no dates on the schedule",
          "A rise in requests for one course usually means that course needs more dates on the calendar, since the finder only sends people here when it finds none",
          "Filter by status using tabs: All, Pending, Approved, Instructor Assigned, Rejected",
          "Request cards show: class type, customer name and email, preferred date, venue, group size, travel fee, and submitted date",
          "Pending count badge displayed when viewing the All tab",
          "Click any request to open the full detail view",
        ],
      },
      {
        id: "class-request-detail",
        name: "Customer Request Detail",
        url: "/admin/class-requests/[id]",
        role: "manager",
        bullets: [
          "View full request details: class type, customer contact info, preferred date/time, group size, venue address, notes, and travel fee",
          "Approve: automatically creates a linked session from the request data and redirects to it, and offers the class by email to staff who can teach that class type (an ACLS request is not offered to anyone whose tags do not cover it, whatever their role; super admins always get it)",
          "Reject: requires a written reason (minimum 10 characters); reason is displayed on the record",
          "If already approved, shows a direct link to the created session",
          "Convert to Team Booking: for corporate callers, opens the New Session form pre-filled with the company and contact details so you can set up a private class plus a signup link",
          "Approve, Reject, and Convert buttons only appear for pending requests",
        ],
      },
      {
        id: "certifications",
        name: "Certifications",
        url: "/admin/certifications",
        role: "super",
        bullets: [
          "Issue a new certification: select customer, cert type, issue date, expiry date, cert number, notes, and optionally link a session",
          "Edit or delete any existing certification",
          "Certifications table shows: customer, cert type, issue/expiry dates, cert number, reminder sent flag, and linked session",
          "Manage cert types: create or edit types with name, description, validity period (months), issuing body, card design, active toggle, and linked class type",
          "Reminder emails send automatically via a daily cron sweep at 90, 60, 30, and 7 days before a cert expires: no manual trigger needed",
          "\"Send Reminders to All\" button still available for an on-demand run of the same due-milestone logic",
          "Pause or resume cert expiry reminder emails system-wide",
          "A banner appears when reminders are currently paused",
        ],
      },
      {
        id: "enrollware",
        name: "Enrollware Tool",
        url: "/admin/enrollware-tool",
        role: "all",
        bullets: [
          "Shows today's scheduled classes for the logged-in instructor at a glance: class type, time, location, student count, and Enrollware submission status",
          "Generate an Enrollware bookmarklet API key: a personal key that powers the Enrollware browser bookmarklet",
          "Revoke an existing API key if it needs to be reset",
          "Step-by-step instructions for installing the bookmarklet in the browser",
          "The bookmarklet auto-fills Enrollware class forms using data from this system and imports the student roster",
        ],
      },
    ],
  },
  {
    id: "config",
    label: "Data & Configuration",
    sections: [
      {
        id: "analytics",
        name: "Analytics",
        url: "/admin/analytics",
        role: "super",
        bullets: [
          "Choose any custom date range: defaults to the last 90 days",
          "Overview: KPI strip with total revenue, sessions held, and students trained",
          "Revenue charts: revenue over time (line chart), by class type (bar chart), and by instructor for invoice revenue",
          "Classes & Students: enrollment trends, class type activity, and student volume charts",
          "Invoices: invoice volume and value metrics",
          "Merch: merchandise sales charts",
          "Each section is individually collapsible to focus on what matters",
          "Export CSV: downloads all data for the current date range in one file",
        ],
      },
      {
        id: "settings",
        name: "Settings",
        url: "/admin/settings",
        role: "all",
        bullets: [
          "Account tab: update your own first name, last name, phone number, and email address",
          "Account tab: the email here is both your contact address and the address you sign in with; they are always the same",
          "Account tab: your name, phone, and email are what students see on the booking page and in confirmation emails, and update everywhere as soon as you save",
          "Account tab: change your password, or use the reset link to have a new-password email sent to you",
          "Account tab: changing your email or password requires entering your current password first",
          "General tab, Appearance: choose a Light, Dark, or System theme for the admin area. It is saved on this device only and never changes the public website",
          "The sun/moon button in the top bar switches between light and dark without opening Settings. The check-in screen shown to students always stays light",
          { text: "General tab, Instructor Permissions: turn Let instructors add students without payment on or off. It is off by default. When on, an instructor can add a student to their own class without charging a card, but must type a reason that is saved on the booking. When off, instructors can only add a student by charging their card. The page shows who last changed it and when", role: "super" },
          { text: "General tab: toggle public nav pages on/off: Classes, Schedule, Merch, Blog, About, Contact", role: "super" },
          { text: "Class Types tab: create, edit, delete, or deactivate class types; set name, description, duration, price, capacity, AHA certified flag (auto-set when a cert type is selected), linked certification type, the instructor qualification (BLS, ACLS, PALS, or Super Hero CPR), and eligible add-ons", role: "super" },
          { text: "Class Types tab: the instructor qualification (BLS, ACLS, PALS, or Super Hero CPR) decides who is offered, and may claim, open classes of that type. The form shows exactly which tags reach the class you picked. BLS classes reach BLS, ACLS and PALS instructors; ACLS and PALS classes only their own tag; Super Hero CPR brand classes reach anyone with any tag. Mark your own brand classes as Super Hero CPR yourself. Any class type with ACLS or PALS in its name should be set to match: a nightly health check warns if one is not", role: "super" },
          { text: "Class Types tab: renaming a class type changes the link the public class finder uses to recommend it. The finder falls back to the request form rather than breaking, but tell a developer after a rename so the course stays recommendable", role: "super" },
          { text: "Grades tab: configure preset grade values and labels used in the Grading Tool", role: "super" },
          { text: "Locations tab: create, edit, or delete training locations; set address, notes, and home-base flag", role: "manager" },
          { text: "Locations tab: any number of locations can be a home base at once, e.g. an instructor's own address. Every home-base location appears as a venue choice on the public Request a Class page, with no travel fee", role: "manager" },
          { text: "About Page tab (instructors and managers): upload your headshot and edit the bio and credentials shown on the public About page", role: "instructor" },
          "Enrollware tab: generate or revoke your personal Enrollware bookmarklet API key",
          { text: "Payouts tab: set the platform fee percentage, payout trigger mode, and payout schedule", role: "super" },
          { text: "Payouts tab: shows what each platform fee percentage actually nets after PayPal's fees, and warns if the fee is set below break-even", role: "super" },
          { text: "Payouts tab: warns when Immediate mode would cost more in PayPal payout fees than batching the same payments", role: "super" },
          { text: "Payouts tab: includes the full upcoming-payouts and payout-history panels, the same ones on the Payouts page", role: "super" },
          "How-To Guides tab: step-by-step walkthroughs that highlight the real page elements for a task, one at a time, until it's done",
          { text: "How-To Guides tab: managers and super admins see every walkthrough across all roles, grouped by role, instead of just their own", role: "manager" },
          { text: "Social tab: manually trigger a sync of the Facebook social feed cache", role: "super" },
        ],
      },
      {
        id: "payout-settings",
        name: "Payout Settings",
        url: "/admin/profile/payment",
        role: "instructor",
        bullets: [
          "Save a PayPal payout email: the address where instructor earnings are sent when a payout batch runs",
          "Required before you can create invoices: the invoice creation flow redirects here if no email is set",
          { text: "Managers who teach are paid for their classes exactly like instructors, so set your payout email here too", role: "manager" },
          "Can be updated at any time; the next payout batch will use the current address on file",
          "My Earnings panel: shows a summary of lifetime earnings: total earned, amount paid out, amount pending, and amount currently in flight at PayPal",
          "Earnings breakdown table: lists every individual earning with the source (class or invoice), date, your share, and status; filter by year and month",
          "Payout history table: shows every payout batch you were included in, with amount sent, PayPal fee, status, and any denial or error notes",
          "Payout history always shows the PayPal address the money was actually sent to, even if you've updated your email since",
          "A payout the business paid you directly (for example by Zelle or check) shows as Paid directly, with the method and date",
        ],
      },
    ],
  },
];

/** Total section count across all groups: used for search result counters. */
export const TOTAL_SECTIONS = GROUPS.reduce((n, g) => n + g.sections.length, 0);
