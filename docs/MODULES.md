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
role-specific task links and existing-data summaries are flag-gated), admin user management (`src/app/(app)/admin/`),
shared UI kit (`src/components/`), shared date controls (`src/components/form/DatePicker.tsx`: date and month/year selectors), shared libs (`db.ts`, `flash.ts`,
`format.ts`, `forms.ts`, `users.ts`, `workspace-navigation.ts`).

The sidebar groups student operations and teacher management with a sliding
workspace pill when both are available. `workspace-navigation.ts` derives menus
from existing feature flags and access; it does not grant permissions. Shared
centre tools/settings stay singular. Per-user, per-tab browser memory restores
each workspace's last safe view/month and is revalidated against current access.
Centre Reports has one shared entry; its validated view/period/filter memory is
separate from both workspaces. Changing report sections retains the active
workspace. Report-only staff do not need teacher-profile access; Teacher sign-in
keeps its own teaching/pay routes without a centre Reports link. Report memory
uses the existing return validators and rechecks current features/permissions.
Settings has one sidebar entry and one local category navigation on every
existing settings/Owner Access screen. Copy `settings-navigation.ts` (pure list),
`settings-access.ts` (server capability loader), `SettingsNavigation.tsx` and
`SettingsTabs.tsx` with the shell. Both entry points receive the same minimal
permitted category DTO; Owner-only pages and independent fee/preset/outreach
grants remain separate. Existing routes/forms/writers remain authoritative.
Creation forms and exports are never restored. The default 64px rail reserves
page width; its 256px hover expansion overlays it. Optional desktop pinning
reserves that labelled width and remembers only the explicit display preference
in per-user local browser storage. Phones keep the rail/drawer and retain the
saved desktop choice. Pin/Unpin never changes task state or access. Preserve the shared layout QA gate
in `AGENTS.md` when copying or modifying this shell.

Today copies `today-navigation.ts` with the foundation: one pure period/access
link builder, inclusive calendar-month strings and Malaysia calendar due labels.
It links current billing/setup/earnings/expense tasks to canonical modules and
keeps charts in Reports. Teacher handling returns before centre/org readers;
only a minimal own-profile lookup and existing individual billing grants select
their shortcuts. Other roles retain existing module read scopes and independent
report/teacher grants. Issued fees use sent/paid invoice issue dates in the current
month, outstanding uses sent debt across periods after allocations, expenses use
the same month's expense dates, and active students are current records. These
figures are not received cash or profit. Due rows are capped at five using the
existing attention window; recent rows retain actual document status/date/full
fees. Optional Outreach keeps its own flag, grant, dates and status definitions.
No new readiness counts, attendance/pay policy, editor, permission or model is
introduced. Future family/versioned document readers must update this existing
legacy invoice projection under their owning financial contracts.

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
- **Routes:** `src/app/(app)/teachers/` (overview, assignments, individual profile, `pay/` Month/Year earnings and `pay/print/`). Centre report-only readers use `/reports?section=earnings`; they do not receive profile access.
- **Earnings API:** `src/app/api/teachers/earnings/export/route.ts` (Excel/CSV; actual calendar-year metadata). Print and downloads share the same authorized reader and all-filtered DTO.
- **Actions:** `src/app/actions/teachers.ts`.
- **Lib:** `teacher-calculation.ts`, `teacher-service.ts`, `teacher-access.ts`, `teacher-subjects.ts`, `permission-registry.ts`.
- **Read-only earnings:** `teacher-earnings-overview.ts` is the pure Month/Year projection using existing `teacherMonth`; `teacher-earnings-access.ts` checks the constant server-selected entry, `teacher-earnings-query.ts` validates filters and loads one repeatable-read source, and `teacher-earnings-export.ts` projects numeric rows. `operations/TeacherEarningsOverview.tsx` renders the shared page/print; `TeacherEarningsFocus.tsx` restores the visible teacher row and month. Preserve the narrow earnings return allowlist in `return-location.ts` and navigation integration/tests when extracting.
- **UI:** `src/components/operations/` shared controls plus teacher forms.
- **Teacher profile navigation:** `teacher-profile-navigation.ts` maps old subjects/trend/statement/collections/details/access/rules links to canonical Teaching / Pay & settlement / Setup with section and month retained. Own-teacher rules history remains a read-only Pay subview; Setup never grants management. Keep return-location/workspace-memory canonical tab/section support and alias/capability tests when extracting. The profile loads sign-in/grant/student-picker context only in authorized Profile & access, and passes only profile fields into its client editor. Assignment setup recovery is a separate UI-08 unit; this presentation adapter changes no writer.
- **Assignment subject recovery:** `TeachingAssignmentForm` reuses `TeacherSubjectFields` in the shared contextual editor, outside its assignment form. `addTeacherSubjectsInPlace` delegates to additive-only `addTeacherTeachingSubjects` in `teacher-identity.ts`, which checks current transaction permission and preserves the latest saved tags through canonical `saveTeacherSubjects`. The page supplies subject choices only to profile managers. Keep `tests/teacher-subject-recovery.test.mjs`; selection/filter/page/month survive refresh. This does not create identities, change pay rules, save assignments or grant billing access; pay-rule recovery uses the separate capability described below.
- **Assignment commission recovery:** `CommissionEditor` has an opt-in `ContextActionForm` wrapper and keeps the full-profile `ActionForm` default. Both `saveTeacherRates` and `saveTeacherRatesInPlace` validate once and delegate to `teacher-commission.ts` inside the existing serializable transaction. Preserve fresh `teacher.rules.manage`, approved-period and active tagged-fee checks, identical replay and conflicting same-month rejection. The assignment page sends current relevant summaries only to rule managers; salary amounts/accounts/statements/grants never enter this DTO. Keep `tests/teacher-commission-recovery.test.mjs` and the identity/subject recovery regressions. Recovery uses the assignment month, retains the assignment selection and does not submit it. Dated arrangements use the separate canonical form below; normal-fee commission/salary calculations are unchanged.
- **Dated pay-arrangement recovery:** `TeacherPayArrangementForm` shares the existing profile fields and contextual opt-in; profile retains its dated picker/default, recovery requires explicit structure and fixes the assignment month. Both pay actions use `teacher-pay-arrangement.ts` under the existing serializable transaction/current rules capability, approved-period and employment checks. Preserve same normalized replay and conflicting same-month rejection; do not overwrite history. Assignment summaries contain mode/effective month but no salary amount. Keep focused arrangement-recovery tests and VM-import adapters. No attendance/cash payroll basis, automatic assignment, identity/grant or settlement effect. Native context focus/dirty/pending protections are shared with subject/commission recovery.
- **Assignment history:** `TeachingAssignmentHistory` receives minimal authorised Setup history fields, lazily mounts a searchable10-row page, and opens one protected end-month editor. Keep the existing teacher source used for calculations; this bounds DOM/interactive controls, not payroll query retention. `endTeachingAssignment` and contextual `endTeachingAssignmentInPlace` share `endTeacherTeachingAssignment` in teacher-service.ts under current teacher.assign/serializable/date/approved-period guards. Only the end month is updated. Preserve search/page/month/open state, pending/dirty/error/focus and historical entries. Keep `tests/teaching-assignment-history.test.mjs`; full teacher identity/role/settlement acceptance remains a separate C unit.
- **Models:** `Teacher`, `TeacherSubject`, `TeacherPayArrangement`, `TeacherSubjectRate`,
  `TeachingAssignment`, `TeacherStatement`, `TeacherStatementAdjustment`,
  `TeacherFundMovement`, `TeacherSettlement`.
- **Permissions:** `teacher.view`, profile/subject-tag `teacher.manage`, `teacher.assign`, `teacher.rules.manage`, `teacher.statement.manage`, `teacher.collection.manage`; owner has access by default.
  Teachers get only their linked own profile, with no finance management.
- **Earnings access:** staff `/teachers/pay` requires `teacher.view`; the independent Reports entry requires enabled Reports plus `report.view`. Staff exports/print require `data.export` AND (`teacher.view` OR enabled `report.view`). Teacher role is checked first and queries only its server-resolved own ID, preserving own export even with centre Reports disabled. `focusMonth` is validated view state only; query flags never select an authorization branch. No new grant or model is added.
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

### Double-entry ledger — flag `accounting`

- **Screens:** Reports → Accounts (`/reports/accounts`), export `/api/reports/accounts/export`; builders in `accounting-reports.ts`.
- **Go-live balances:** invoice lines of kind `OPENING`, payments with method "Brought forward", statements with `snapshot.opening`, fund movements of kind `OPENING` and the `OPENING` journal entry post against Opening balances (3900); see `docs/migration/GO_LIVE_LOAD.md`. Held-money totals go through `fundMovementOut`.
- **Closed months:** Settings → Accounts (owner) closes/reopens months (`accounting-periods.ts`); closed-month entries never change, corrections post today.
- **Status:** phases 1–3 (posting, backfill, screens, month closing) built; deploy is phase 4 in
  `docs/ACCOUNTING_PORT_PLAN.md`. Ported from threer-lab's accounting core.
- **Lib:** `accounting-rules.ts` (pure posting rules, chart of accounts), `accounting.ts` (writes entries inside
  the caller's transaction; `rebuildLedger`), `accounting-check.ts` (reconciliation against the records).
- **Hooks:** `tuition-billing.ts`, `student-accounts.ts`, `actions/invoices.ts`, `actions/teachers.ts`,
  `actions/expenses.ts`. Any new money write must post too; `tests/accounting.test.mjs` checks the hook list.
- **Model:** `Account`, `JournalEntry` (source + sourceId), `JournalLine`, `AccountingPeriod`. Migration
  `20261108200000_accounting_ledger` seeds the fixed chart. Permission `accounts.view` (used from phase 2).
- **Scripts:** `LEDGER_REBUILD=1 node scripts/module-qa-server.mjs scripts/ledger.ts` rebuilds and checks;
  demo resets rebuild automatically. Direct database edits to money tables need a rebuild afterwards.

### Telegram announcements — flag `announcements`

- **Depends on:** nothing to post general announcements; the monthly "invoices
  are ready" post also needs `tuitionBilling`.
- **Routes:** `src/app/(app)/announcements/` (compose + history, Retry),
  `src/app/(app)/settings/telegram/` (owner only: channel, invite link,
  automatic switch, monthly wording, Check connection).
- **Actions:** `src/app/actions/announcements.ts`. Monthly hook in
  `actions/monthly-invoices.ts` schedules `announceMonthIfComplete` with `after()`.
- **Lib:** `telegram.ts` (dependency-free Bot API calls, wording, validation),
  `announcements.ts` (claim → send → record; once-per-month rule),
  `request-origin.ts` (site address for the `/parents` link).
- **UI hooks:** Telegram line on Monthly billing (`invoices/monthly/MonthAnnounce.tsx`),
  join link on `/parents`, sidebar item, Settings tab.
- **Model:** `Announcement` (unique `billingMonth` = one monthly post) and four
  `OrgSettings.telegram*` fields. Migration `20261108000000_telegram_announcements`
  is additive and inserts the `announcement.send` permission (staff start without it).
- **Env:** `TELEGRAM_BOT_TOKEN` (server secret, never stored in the database).
- **Rules:** posts are plain text with no student names or amounts. The automatic
  post fires once, when no active student is left to invoice for the month;
  Telegram failures are recorded for Retry and never fail invoicing.

### Added 14 Nov 2026 (inside existing flags)

- **Online registration** (`students`): public `src/app/register/`, staff review
  `src/app/(app)/students/registrations/`, `actions/registration.ts`,
  `lib/registration.ts` (pure rules), `lib/registration-server.ts`. Model
  `RegistrationRequest`; switch `OrgSettings.registrationEnabled` (Settings →
  Organisation). Approval creates the `Student` (status New) in one transaction.
- **Extra contact numbers** (`students`): model `StudentContact`; actions in
  `actions/students.ts`; shown on the student's Family tab. Matched by Students
  search, Counter search and the `/parents` lookup. Family grouping is unchanged.
- **Newly added highlight** (`students`): `lib/student-filters.ts`
  (`NEWLY_ADDED_DAYS`, `added=week`), tag and tile on `students/page.tsx`.
- **Teacher ID sign-in** (`teachers`): `Teacher.teacherCode`, `lib/teacher-code.ts`,
  resolved in `actions/auth.ts`. The email is optional for a teacher: without one the
  account is stored as `<id>@teacher-id.invalid` (`teacherIdEmail`) and every screen
  shows it through `signInName()` as "Teacher ID T007". The schema is unchanged.
- **Attendance-only teacher sign-in** (`teachers`, added 15 Nov 2026): public pages
  `/teacher` and `/teacher/class/[id]`. Teacher ID + mobile number (`Teacher.phone`,
  `Teacher.phoneKey`), no password, own classes only. It uses its own cookie
  (`bh_attend`, `lib/teacher-attendance-access.ts`, 12 hours, signed with the mobile
  number) that only `attendanceActor()` and the `/teacher` pages read; `lib/auth.ts`
  never sees it, so pay, students and every other page still need the password
  sign-in. `tests/teacher-attendance-access.test.mjs` pins that list of readers.
  Tries are logged as `teacher-attendance:<ID>` sign-in events and paused after 5
  failures per ID or 10 per device in 15 minutes.
- **Several Telegram channels** (`announcements`): model `TelegramChannel`,
  `telegramDestinations()` in `lib/announcements.ts`, list editor
  `settings/telegram/TelegramChannels.tsx`. A destination is a channel or one
  topic in a group ("chat/topic"). Monthly invoice posts use the main channel.
- Migration `20261114000000_registration_contacts_channels_teacher_id` (additive).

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
- Reports section links use `src/lib/report-navigation.ts` and `operations/ReportNavigation.tsx`: compatible Enrolment/Teachers filters survive section changes; whole-centre totals clear scope; earnings carries month/teacher only. The selected section stays in the rail's own horizontal viewport, including after pin resizing. Centre earnings uses the same section rail; teacher-own pay never receives centre navigation. Preserve its existing independent earnings query/access/export adapters.
- Legacy Reports has one native `operations/ReportExportMenu.tsx` disclosure with the current full-filter Excel/CSV/print URLs. Report/earnings calculations, print/export services and capability checks stay authoritative. Include these three navigation/export files and `tests/report-navigation.test.mjs` when assembling Reports; no new model, permission or dependency is needed.
- Teacher details and creation contain subject tags. Commission and teaching assignment actions validate matching tags on the server. Approved historical statements are unaffected; ongoing student assignments must end/transfer before removing a tag.
- The separate interactive handbook is updated to 41 steps and 18 embedded fictional screenshots. Original printable files remain the 17 Oct edition.
- QA evidence and commands: `docs/MODULE_REVAMP_QA_20261018.md`.

### Contextual Expenses (UI-10)

- Include `src/lib/expense-access.ts`, `operations/ExpenseEditor.tsx` and the existing Expenses routes/form/actions. One provider/editor serves list create/edit and detail Edit; the direct new/detail URLs remain available. The existing ContextEditor/ContextActionForm primitives supply dirty, pending and focus behavior. No model, permission or dependency is added.
- ExpenseForm shares one accessible field body between direct/context modes. Saved inactive categories/unknown payment methods remain explicit saved options. Validation errors retain the draft and focus its first invalid control. Receipt URL remains a link and recurring is a classification, not an automated posting.
- `createExpense`/`updateExpense` and their contextual adapters share the same current authorized field writer. Context returns only expenseId and refreshes the current filters/page; direct wrappers retain flash/detail navigation with a validated Expenses-list return. Pending prevents ordinary repeated submit; creation has no new persisted idempotency guarantee and an uncertain result requires checking Expenses before retry.
- Feature/non-Teacher guards precede expense/category/creator reads; Staff read scope and existing create/edit/delete grants are preserved. Export/filtered totals and all accounting/report services remain unchanged. Preserve these guards and `tests/expense-context.test.mjs` during extraction. No payroll-to-expense posting, receipt upload or new financial policy is included.
