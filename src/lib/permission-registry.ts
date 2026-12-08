import { FEATURES, type ModuleKey } from "@/config/features";
export const ALL_PERMISSIONS = [
  { key: "teacher.assign", label: "Assign teaching students", description: "Assign or transfer subject enrolments between teachers", category: "teachers", sortOrder: 3, feature: "teachers" },
  { key: "teacher.rules.manage", label: "Manage pay rules", description: "Set dated salary arrangements and subject commissions", category: "teachers", sortOrder: 4, feature: "teachers" },
  { key: "teacher.statement.manage", label: "Approve earnings & record payouts", description: "Approve statements, add corrections and record completed teacher payouts", category: "teachers", sortOrder: 5, feature: "teachers" },
  { key: "teacher.collection.manage", label: "Record teacher handovers", description: "Record verified money handed from teachers to the centre", category: "teachers", sortOrder: 6, feature: "teachers" },
  { key: "student.subject.manage", label: "Manage student subjects", description: "Assign subjects and change enrolment dates", category: "students", sortOrder: 4, feature: "tuitionBilling" },
  { key: "student.progress", label: "Move students up to the next form", description: "Preview and advance subjects to the next form with dated teacher carry-forward", category: "students", sortOrder: 5, feature: "tuitionBilling" },
  { key: "student.lifecycle", label: "Change student status", description: "Record joins, stops, resumptions, withdrawals and graduations with an effective date and reason", category: "students", sortOrder: 6, feature: "students" },
  { key: "student.import", label: "Import students", description: "Preview and import student records from the Excel template", category: "students", sortOrder: 7, feature: "students" },
  { key: "attendance.manage", label: "Manage attendance", description: "Create class sessions, mark attendance and record replacement teachers for any class", category: "attendance", sortOrder: 1, feature: "teachers" },
  { key: "audit.view", label: "View change history & sign-ins", description: "See who changed what, old and new values, and sign-in activity", category: "admin", sortOrder: 2 },
  { key: "student.outstanding.view", label: "See unpaid months", description: "See which months are unpaid for assigned students (teachers) or all students (staff)", category: "invoicing", sortOrder: 7, feature: "studentAccounts" },
  { key: "fee.manage", label: "Manage subject fees", description: "Edit subjects and dated prices for each school form", category: "settings", sortOrder: 2, feature: "tuitionBilling" },

  { key: "teacher.view", label: "View Teachers", description: "View centre teacher workload, earnings and reconciliation", category: "teachers", sortOrder: 1, feature: "teachers" },
  { key: "teacher.manage", label: "Manage teacher profiles & subjects", description: "Add or edit teachers, teaching periods and subject tags", category: "teachers", sortOrder: 2, feature: "teachers" },
  { key: "account.manage", label: "Manage Student Payments", description: "Verify student payments, partial allocations and carried credit", category: "invoicing", sortOrder: 6, feature: "studentAccounts" },
  { key: "report.view", label: "View Tuition Reports", description: "View centre operational and financial management reports", category: "reports", sortOrder: 2, feature: "reports" },
  // Tuition billing
  { key: "invoice.monthly.create", label: "Issue Monthly Invoices", description: "Issue personalised subject invoices", category: "invoicing", sortOrder: 4, feature: "tuitionBilling" },
  { key: "invoice.misc.add", label: "Add Monthly Miscellaneous Charges", description: "Add extras to monthly student invoices", category: "invoicing", sortOrder: 5, feature: "tuitionBilling" },
  // Invoicing
  { key: "invoice.create", label: "Create Invoices",       description: "Issue new invoices for one or many students", category: "invoicing", sortOrder: 1, feature: "invoicing" },
  { key: "invoice.status", label: "Mark Sent / Paid",      description: "Move invoices through sent and paid, and reopen them", category: "invoicing", sortOrder: 2, feature: "invoicing" },
  { key: "invoice.delete", label: "Delete Invoices",       description: "Permanently delete an invoice",     category: "invoicing", sortOrder: 3, feature: "invoicing" },
  // Students
  { key: "student.create", label: "Add Students",          description: "Enrol new students",                category: "students", sortOrder: 1, feature: "students" },
  { key: "student.edit",   label: "Edit Students",         description: "Change student and parent details", category: "students", sortOrder: 2, feature: "students" },
  { key: "student.delete", label: "Activate / deactivate students", description: "Change whether a student is active",           category: "students", sortOrder: 3, feature: "students" },
  // Expenses
  { key: "expense.create", label: "Record Expenses",       description: "Create new expense entries",        category: "expenses", sortOrder: 1, feature: "expenses" },
  { key: "expense.edit",   label: "Edit Expenses",         description: "Edit existing expense entries",     category: "expenses", sortOrder: 2, feature: "expenses" },
  { key: "expense.delete", label: "Delete Expenses",       description: "Delete expense entries",            category: "expenses", sortOrder: 3, feature: "expenses" },
  // Outreach
  { key: "outreach.view",   label: "View Outreach",         description: "View the outreach pipeline and prospect details", category: "outreach", sortOrder: 1, feature: "outreach" },
  { key: "outreach.create", label: "Add Outreach",          description: "Create new prospect records",                  category: "outreach", sortOrder: 2, feature: "outreach" },
  { key: "outreach.edit",   label: "Edit Outreach",         description: "Edit prospects, statuses and outreach lists", category: "outreach", sortOrder: 3, feature: "outreach" },
  { key: "outreach.delete", label: "Delete Outreach",       description: "Permanently delete prospect records",         category: "outreach", sortOrder: 4, feature: "outreach" },
  // Announcements
  { key: "announcement.send", label: "Post announcements", description: "Post to the centre's Telegram channel and announce monthly invoices", category: "announcements", sortOrder: 1, feature: "announcements" },
  // Reports
  { key: "accounts.view",  label: "View accounts", description: "See the general ledger, trial balance, profit and loss and balance sheet", category: "reports", sortOrder: 3, feature: "accounting" },
  { key: "data.export",    label: "Export reports & records", description: "Download authorised reports and records as Excel, CSV or printable PDF", category: "reports", sortOrder: 1 },
  // Settings
  { key: "preset.manage",  label: "Manage Presets & Categories", description: "Add/edit/delete line item presets and expense categories", category: "settings", sortOrder: 1, feature: "invoicing" },
  // Users — admin only (not editable for STAFF)
  { key: "user.manage",    label: "Manage Users",          description: "Create and manage user accounts",   category: "admin",    sortOrder: 1, adminOnly: true },
];

export const DEFAULT_PERMISSIONS = ALL_PERMISSIONS.filter(
  (p) => !("feature" in p) || FEATURES[p.feature as ModuleKey],
);

export const TEACHER_MANAGEMENT_KEYS = ["teacher.manage", "teacher.assign", "teacher.rules.manage", "teacher.statement.manage", "teacher.collection.manage"];
export function normaliseStaffPermissions(keys: string[]) {
  const allowed = new Set(DEFAULT_PERMISSIONS.filter(p => !("adminOnly" in p && p.adminOnly)).map(p => p.key));
  const result = new Set(keys.filter(k => allowed.has(k)));
  if (TEACHER_MANAGEMENT_KEYS.some(k => result.has(k))) result.add("teacher.view");
  return [...result];
}

/**
 * Starting points for the shared Staff permissions. Picking one replaces the
 * ticked boxes; nothing is saved until "Save staff permissions". Keys for
 * switched-off modules are dropped by normaliseStaffPermissions.
 */
const FRONT_DESK = ["student.create", "student.edit", "student.lifecycle", "account.manage", "student.outstanding.view", "attendance.manage"];
export const STAFF_PRESETS = [
  { key: "front-desk", label: "Front desk", description: "Register students, take payments, see who owes, mark attendance", keys: FRONT_DESK },
  { key: "finance", label: "Front desk + finance", description: "Also monthly billing, teacher pay, expenses and reports",
    keys: [...FRONT_DESK, "invoice.monthly.create", "invoice.misc.add", "invoice.create", "invoice.status", "teacher.view", "teacher.statement.manage", "teacher.collection.manage", "expense.create", "expense.edit", "report.view", "data.export"] },
  { key: "records", label: "Records only", description: "Student details, subjects and attendance; no money",
    keys: ["student.create", "student.edit", "student.lifecycle", "student.subject.manage", "student.import", "attendance.manage"] },
] as const;
