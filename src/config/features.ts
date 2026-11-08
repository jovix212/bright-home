// ── 3R module registry ───────────────────────────────────────────────────────
// One flag per pickable catalog module. docs/MODULES.md maps each flag to its
// routes, actions, Prisma models, permission keys and seed blocks — that doc
// plus this file is the pick-and-plug seam for client builds.
//
// Foundation (login & roles, org branding, dashboard shell, settings/org,
// admin/users) has no flag: it ships in every build.
//
// Flipping a flag to false hides the module from nav/dashboard/settings,
// 404s its routes and API endpoints, and skips its seed blocks. Permanent
// removal for a client delivery = also delete the folders listed in
// docs/MODULES.md.

const PICKED = {
  invoicing: true, // Invoicing & Receipts + branded PDF templates
  expenses: true, // Expense Tracking
  students: true, // Student Records (billed party for invoicing)
  outreach: false, // Sales Outreach CRM — not in Leo's final requirements (4 Nov 2026)
  tuitionBilling: true, // Subject price tags and personalised monthly invoices
  teachers: true, // Teaching assignments, remuneration and collection reconciliation
  studentAccounts: true, // Payments, partial allocations and carried credit
  reports: true, // Tuition operations, trends and full filtered exports
  accounting: true, // Double-entry ledger: every money record posts a journal entry (reports in phase 2)
  announcements: true, // Telegram announcement channel (monthly "invoices ready" + general posts)
};

export type ModuleKey = keyof typeof PICKED;

// Hard dependencies: enabling the key force-enables the listed modules.
// invoicing → students: every invoice belongs to a Student record.
const REQUIRES: Partial<Record<ModuleKey, ModuleKey[]>> = {
  invoicing: ["students"],
  tuitionBilling: ["invoicing", "students"],
  teachers: ["tuitionBilling", "invoicing", "students", "studentAccounts"],
  studentAccounts: ["students", "invoicing"],
  reports: ["teachers", "tuitionBilling", "studentAccounts", "invoicing", "students", "expenses"],
};

function resolve(picked: Record<ModuleKey, boolean>): Record<ModuleKey, boolean> {
  const out = { ...picked };
  for (const [key, deps] of Object.entries(REQUIRES) as [ModuleKey, ModuleKey[]][]) {
    if (out[key]) for (const dep of deps) out[dep] = true;
  }
  return out;
}

export const FEATURES: Readonly<Record<ModuleKey, boolean>> = resolve(PICKED);

// NOTE: keep this file free of Next.js imports — prisma/seed.ts (plain tsx
// runtime) reads FEATURES too. Route guards live in ./feature-guards.ts.
