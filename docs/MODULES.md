# Module Manifest — pick-and-plug guide

**Audience:** the session assembling a client build for the 1+3 package.
bright-home is the **reference repo** for these catalog cards: **Dashboard**
(Foundation), **Invoicing & Receipts**, and **Student Records** (see
`threer-landing/docs/FEATURE_CATALOG_BRIEF.md`). threer-lab holds the
reference manifest for expenses/outreach/capital/accounting; four-seasons
for the payment portal and WhatsApp blast.

## How the seam works

`src/config/features.ts` holds one boolean per pickable module. Flipping a
flag to `false`:

- removes the module from `Sidebar` and module-specific settings navigation
- 404s all its routes (guard `layout.tsx` per segment) and API endpoints
- hides its dashboard sections and skips their queries
- skips its permission + catalog seed blocks (`prisma/seed.ts`)

**Client delivery = two steps:** (1) set the flags for the picked modules and
verify on the dev preview; (2) for modules the client did NOT buy, delete the
folders listed below and drop their Prisma models on the next schema init.
Never leave another client's data models in a delivered schema.

Dependency enforced in `features.ts`: `invoicing` force-enables `students`
(every invoice belongs to a Student).

## Foundation (no flag, ships in every build)

Login & roles (`src/lib/auth.ts` — **HMAC cookie sessions, needs
`SESSION_SECRET`**, no Session table), org branding (`settings/org`,
`src/lib/org.ts`, `OrgSettings`), dashboard shell (`src/app/(app)/page.tsx` —
cards inside are flag-gated), admin user management (`src/app/(app)/admin/`),
shared UI kit (`src/components/`), shared date controls (`src/components/form/DatePicker.tsx`: date and month/year selectors), shared libs (`db.ts`, `flash.ts`,
`format.ts`, `forms.ts`, `users.ts`, `workspace-navigation.ts`).

The sidebar groups student operations and teacher management with a sliding
workspace pill when both are available. `workspace-navigation.ts` derives menus
from existing feature flags and access; it does not grant permissions. Shared
centre tools/settings stay singular. Per-user, per-tab browser memory restores
each workspace's last safe view/month and is revalidated against current access.
Creation forms and exports are never restored. The fixed 64px rail reserves page
width; the 256px expanded sidebar overlays it. Preserve the shared layout QA gate
in `AGENTS.md` when copying or modifying this shell.

Foundation env vars: `DATABASE_URL`, `SESSION_SECRET` (+ optional
`OWNER_EMAIL`/`OWNER_PASSWORD`/`OWNER_NAME` for seeding).

**Rebranding is data, not code.** Every client-identifying string — business
name, address, phone, email, bank details, sidebar name and badge initials —
lives in `OrgSettings` and is editable at Settings → Organisation. `appName` /
`appInitials` drive the app chrome (sidebar, login screen) and fall back to
`name` when blank, so an instance only needs the business name filled in.

Two rules follow, and both matter because these instances get shown to
prospects:

1. **Never hardcode a client's identity in a component.** If a client name
   needs to appear on screen, read it from `OrgSettings`.
2. **Never put a real client's values in a schema `@default` or in the
   `getOrgSettings()` upsert.** That function self-heals a missing row, so any
   fresh deployment would boot up wearing whoever's details are baked in.

Standing up a demo instance is therefore: deploy → seed → fill in Settings →
Organisation. No code edit, no branch.

**Demo data:** `npm run db:demo-reset` (`prisma/demo-seed.ts`) restores a
presentable sales-demo state — fictional centre, 12 students, six months of
billing with a rising revenue curve, live overdue and due-soon rows, expenses
across every category, and a populated outreach pipeline. Run it before each
demo so the instance is never dirty from the last one. It is **destructive**
(wipes invoices, students, expenses and outreach records) and refuses to run
unless the target's org name looks like a demo instance, so it cannot flatten a
real client's database by accident.

## Module inventory

### Invoicing & Receipts (+ branded PDF) — flag `invoicing`

- **Routes:** `src/app/(app)/invoices/` (list, new, [id], [id]/print),
  `src/app/(app)/settings/(invoice)/presets/`,
  `src/app/(app)/settings/(invoice)/preview/`
- **API:** `src/app/api/invoices/export/` (Excel)
- **Actions:** `src/app/actions/invoices.ts`, `src/app/actions/presets.ts`
- **Lib:** `src/lib/render-invoice.ts`, `src/lib/templates/` (PDF via the
  print page + browser print CSS — **no puppeteer**; that dependency was
  removed as unused)
- **Models:** `Invoice`, `InvoiceItem`, `LineItemPreset` (+ `Student` via
  dependency)
- **Permissions:** `invoice.create`, `invoice.status` (sent/paid/reopen),
  `invoice.delete`, `preset.manage`, plus the shared `data.export`
- **Seeds:** line-item presets block
- **Dashboard:** revenue/unpaid cards, quick action, recent activity,
  needs-attention rows
- **Depends on:** `students`
- **This repo is the catalog reference** for bulk-create ("multiple
  students") and one-click receipt conversion.

### Subject Price Tags & Monthly Billing — flag `tuitionBilling`

- **Depends on:** both `invoicing` and `students` (direct dependencies).
- **Routes:** `src/app/(app)/settings/subject-fees/`, `src/app/(app)/invoices/monthly/`.
- **Actions:** `fee-plans.ts`, `enrolments.ts`, `monthly-invoices.ts`, `teacher-access.ts` under `src/app/actions/`.
- **Libs:** `tuition-calculation.ts`, `tuition-billing.ts`, `billing-access.ts` under `src/lib/`.
- **Components:** `BillingActionForm.tsx`, `EnrollmentPanel.tsx`, `StudentSubjectPicker.tsx`, `TeacherBillingAccessForm.tsx`; `FeeMatrix.tsx` under the subject-fees route.
- **Models:** `Subject`, `FeePlan`, `FeePlanRate`, `StudentEnrollment`, `UserPermission`, `StudentBillingAccess`; additive `Invoice.billingMonth` and `InvoiceItem.kind/enrollmentId/rateId`.
- **Permissions:** `invoice.monthly.create`, `invoice.misc.add`. OWNER manages catalogue/enrolments/access. STAFF needs explicit role grants. TEACHER uses individual grants and assigned students only, including those students' other subjects. Changing roles clears individual billing access.
- **Integration seams:** student detail enrolments/billing link; scoped student/invoice lists/detail/print; user management; limited teacher home/sidebar; effective user permissions in `auth.ts`; feature/settings navigation; seeds/reset ordering. Retain these seams when copying the module, remove them when extracting it.
- **Migration:** `prisma/migrations/20261014000000_add_tuition_billing/`; installs permission definitions without granting STAFF rights. Existing manual invoices retain a null billing month and legacy items. Monthly items snapshot their price; one monthly invoice per student/month is enforced in the database. Monthly invoices cannot be hard-deleted.
- **UI:** subject × school-level price matrix; multi-subject assignment on student profiles; paginated billing roster with search, level/status filters and automatic selection of ready students.
- **Processing:** personalised preview, per-student extras, groups of up to 25, separate serializable student transactions, safe repeat/concurrency handling. Browser closure interrupts further generation; rerunning discovers already-created monthly invoices. This is not a persistent delivery queue.
- **Excluded:** family payment allocation/credits, payroll/commissions, parent portal and automated WhatsApp delivery.
- **Verification/handoff:** `tests/tuition-billing.test.mjs`, `docs/TUITION_BILLING_DEV.md`.
- **Local environment:** `.env.development.local.example`; Postgres plus a Neon WebSocket proxy are required for this adapter. `NEON_LOCAL=1` and optional `NEON_LOCAL_WS_PORT` apply only outside production. Production remains Neon Postgres.

### Expense Tracking — flag `expenses`

- **Routes:** `src/app/(app)/expenses/`, `src/app/(app)/settings/expense-categories/`
- **API:** `src/app/api/expenses/export/` (Excel)
- **Actions:** `src/app/actions/expenses.ts`
- **Models:** `Expense`, `ExpenseCategory`
- **Permissions:** `expense.*`, plus the shared `data.export`
- **Seeds:** expense categories block
- **Note:** threer-lab is the catalog reference for this module (receipt
  photos + blob storage live there); this fork's copy has no photo upload.

### Student Records — flag `students`

- **Routes:** `src/app/(app)/students/` (list, new, [id])
- **API:** `src/app/api/students/export/` (Excel)
- **Actions:** `src/app/actions/students.ts`
- **Models:** `Student`
- **Permissions:** `student.create`, `student.edit`, `student.delete`, plus the
  shared `data.export`
- **Seeds:** sample students block
- **Note:** the student detail page lists linked invoices — that section
  assumes `invoicing`; strip it for a records-only build.

### Sales Outreach CRM — flag `outreach`

- **Routes:** `src/app/(app)/outreach/`,
  `src/app/(app)/settings/outreach-lists/`
- **API:** `src/app/api/outreach/export/` (Excel),
  `src/app/api/outreach/inbound/` (optional webhook)
- **Actions:** `src/app/actions/outreach.ts`
- **Lib:** `src/lib/outreach.ts`
- **Components:** `src/app/(app)/OutreachStatsFilter.tsx` (dashboard filter)
- **Models:** `Outreach`, `OutreachAuditLog`, `OutreachSector`,
  `OutreachContactMethod`
- **Permissions:** `outreach.view`, `outreach.create`, `outreach.edit`,
  `outreach.delete`, plus the shared `data.export`
- **Seeds:** sectors, contact methods, and fictional demo prospects
- **Dashboard:** all-time/date-filtered outreach, appointment and conversion
  metrics
- **Env:** `OUTREACH_INBOUND_SECRET` only when the inbound webhook is used
- **Source:** adapted from the `threer-lab` reference module; Bright Home uses
  HMAC sessions, `OWNER`, Sidebar navigation, branded export filenames, and the
  shared local-day date parser.

### Teacher remuneration — flag `teachers`

- **Depends on:** `tuitionBilling`, `studentAccounts`, `invoicing`, `students`.
- **Routes:** `src/app/(app)/teachers/` (overview, assignments, individual profile).
- **Actions:** `src/app/actions/teachers.ts`.
- **Lib:** `teacher-calculation.ts`, `teacher-service.ts`, `teacher-access.ts`, `teacher-subjects.ts`, `permission-registry.ts`.
- **UI:** `src/components/operations/` shared controls plus teacher forms.
- **Models:** `Teacher`, `TeacherSubject`, `TeacherPayArrangement`, `TeacherSubjectRate`,
  `TeachingAssignment`, `TeacherStatement`, `TeacherStatementAdjustment`,
  `TeacherFundMovement`, `TeacherSettlement`.
- **Permissions:** `teacher.view`, profile/subject-tag `teacher.manage`, `teacher.assign`, `teacher.rules.manage`, `teacher.statement.manage`, `teacher.collection.manage`; owner has access by default.
  Teachers get only their linked own profile, with no finance management.
- **Integration:** optional `User.teacherProfile`; teaching assignments reference
  `StudentEnrollment`. These do not replace `StudentBillingAccess`.
- **History:** exclusive end months; percentage on normal subject fee; fixed
  RM/student or salary. Approved JSON snapshots remain immutable, with explicit
  adjustments. Retained student collections and payouts are separate records.

### Student payment accounts — flag `studentAccounts`

- **Depends on:** `invoicing`, `students`.
- **Routes:** student detail account panel; `src/app/(app)/payments/[id]/` receipt.
- **Actions/lib:** `src/app/actions/student-accounts.ts`,
  `src/lib/student-accounts.ts`, shared financial helpers in `teacher-service.ts`
  and `teacher-calculation.ts`.
- **UI:** `StudentAccountPanel.tsx`, `operations/StudentPaymentForm.tsx`.
- **Models:** `StudentPayment`, `PaymentAllocation`.
- **Permission:** `account.manage` for verified writes and payment receipts.
- **Integration:** `Student.payments`, `Invoice.allocations`; invoice detail,
  invoice export, student totals and dashboard use allocated balances.
- **Rules:** suggest oldest service month first, editable before saving;
  partial payments and unused credit remain distinct. Applying carried credit
  records no new cash. Legacy paid invoices remain settled without fake payments.
  Issuing a monthly invoice or a manual draft automatically allocates available
  credit to the oldest issued debt in the same serializable transaction. Drafts
  do not consume credit. Original fees and teacher fund custody stay unchanged;
  partial invoice previews/printouts show fees, applied amount and amount due.
  Teachers inform finance staff; they cannot self-verify collections.
- **Env:** existing local/Neon database and HMAC session configuration only.

### Tuition reports — flag `reports`

- **Depends on:** teachers, tuition billing, accounts, invoices, students, expenses.
- **Routes:** `src/app/(app)/reports/`, printable report under `reports/print/`.
- **API:** `src/app/api/reports/export/` (`xlsx`, `csv`). PDF uses the branded
  printable page and browser Save as PDF, following the portfolio print pattern.
- **Lib:** `tuition-reports.ts` is the shared report model; `report-access.ts`
  scopes both downloads and printable reports. Teacher reports remain available
  with `teachers` enabled even when centre Reports is disabled.
- **UI:** `operations/ReportTable.tsx`, `EnrolmentChart.tsx`, period/print controls.
- **Permissions:** centre `report.view` plus `data.export` for downloads/print;
  individual teacher report uses `teacher.view` plus `data.export`, or linked own
  teacher scope. No centre-wide report permission is inherited by teachers.
- **Exports:** same filters/calculations, all pages, numeric amounts and context
  (period, scope, comparison, basis, generation time). UI tables paginate 50 rows.
- **Financial basis:** fees less recorded costs is a management comparison,
  not formal P&L. Unknown setup/history is N/A; partial months are labelled.
- **Schema migration:** `20261015000000_add_teachers_accounts_reports` is additive
  and inserts only the new permissions; it never resets user/student data.

## Fork divergences to respect when copying modules

Same table as `threer-lab/docs/MODULES.md` — the key ones for this repo:
sessions are HMAC cookies (not a DB table), top role is `OWNER` (not
`ADMIN`), `requirePermission` **redirects** (threer-lab's throws), nav is
`Sidebar` (threer-lab uses `TopNav`), billed party is `Student` (threer-lab:
`Client`). When porting a module in, adopt THIS repo's auth calls, nav
component, and billed-party model.

## Adding a new module (checklist)

1. Add the flag to `src/config/features.ts` (+ `REQUIRES` entry if needed).
2. Routes live in one segment folder with a `requireFeature` guard `layout.tsx`.
3. One actions file per module.
4. Prisma models grouped per module; seed block gated by the flag.
5. Permissions tagged with `feature:` in `prisma/seed.ts`.
6. Nav/settings entries carry a `feature:` tag; dashboard card wrapped in a flag check.
7. Update this manifest.

## Deployment region (all builds)

`vercel.json` pins functions to **`sin1`** (Singapore). The Neon database lives
in `ap-southeast-1`, so this keeps the app and its database in the same region.

This matters more than it looks. A page render issues roughly a dozen sequential
database round trips. Co-located that is ~20 ms each; from Vercel's `iad1`
default (Washington DC) it is ~230 ms each, which turns a 200 ms page into two
seconds. bright-home ran on `iad1` until Aug 2026 for exactly that reason.

**Check this on every new client build.** Vercel's account default is not
`sin1`, and the setting only takes effect on the next deployment.

### Teacher identity integration (15 Oct 2026)

The Teachers workflow owns teacher creation and optional sign-in setup. Include
`src/lib/teacher-identity.ts`, `src/components/operations/TeacherLoginForm.tsx`,
the updated teacher profile form/actions and Users guards when assembling it.
The `Teacher.userId` relationship is internal and is not exposed as a selector.
Users links to the teacher's Sign-in & billing section. With Teachers disabled,
the foundation's legacy Teacher-role/billing-access workflow remains available.


### Tuition workflow refinements (18 Oct 2026)

- Migration `20261017000000_teacher_subjects_permissions` adds `TeacherSubject`, derives tags from existing assignment/rule subjects, and preserves legacy teacher-management grants across the new independent actions. It preserves student/invoice/payment records.
- `src/lib/permission-registry.ts` is shared by seeding, permission editing and enabled-module validation. `StaffPermissionEditor` groups current modules, automatically includes teacher viewing for teacher management, and cannot grant owner-only access. New student/fee capabilities are not granted by default.
- Tuition permissions now include `student.subject.manage`, `student.progress`, `fee.manage`. Matching server routes/actions and student controls enforce them.
- Student advancement: `StudentProgression.tsx`, actions `student-progression.ts`, lib `student-progression.ts`; preview, dated next-form enrolments and eligible teacher carry-forward. Missing/ambiguous fees, conflicting future enrolments/assignments, existing future invoices, stale reviews and approved teacher periods block the operation. All subjects commit in one serializable transaction. No new fees, receipts or invoice rewrites represent progression.
- Reports use distinct views: centre summary, enrolment demand/chart, teaching workload matrix, billing/collections, fees/costs. `window=6|12` applies to trend data and all exports. `report-trend.ts` is shared by on-screen/CSV/Excel/print data. Enrolment supports Bars/Line; Teachers uses subject/form monthly counts and has no repeated generic bar chart or middle teacher-link list.
- Teacher details and creation contain subject tags. Commission and teaching assignment actions validate matching tags on the server. Approved historical statements are unaffected; ongoing student assignments must end/transfer before removing a tag.
- The separate interactive handbook is updated to 41 steps and 18 embedded fictional screenshots. Original printable files remain the 17 Oct edition.
- QA evidence and commands: `docs/MODULE_REVAMP_QA_20261018.md`.
