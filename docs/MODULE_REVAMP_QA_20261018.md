# Tuition module refinements — 18 October 2026

Implemented locally. No commit, deployment, dependency upgrade or Neon migration was performed.

## Result

- Reports now have distinct jobs: a concise centre overview, enrolment demand, teaching workload, billing/collections, and recorded fees/costs.
- Enrolment offers 6/12 months, Students/Subject enrolments, and Bars/Line. Changing the period retains the selected chart style. Teacher reports use a 6/12-month teacher × subject/form × month matrix, without the repeated enrolment bar chart or the middle teacher-detail link list. Fees/costs trend tables also respect 6/12 months.
- Long monthly matrices split into groups of six months on print/PDF pages, retaining teacher/subject/form on each group so 12 months do not squeeze into one paper-width table. Excel/CSV retain the full matrix.
- Excel, CSV and print use the selected period/scope and every matching row. Teacher workload reports exclude earnings; individual pay statements retain them.
- Teacher creation/details include teaching-subject tags. Pay-rule editors and teaching assignment choices are scoped to those subjects. Both server actions reject forged out-of-scope subjects. Existing tags were derived from recorded rates and assignments. Ongoing assignments must end/transfer before a tag is removed; earlier statements/rules remain intact.
- Teacher roster replaces subject-enrolment and previous-month columns with subject-code badges. Detail metrics distinguish unique students from distinct subject/form groups.
- Students have **+1 year · advance subjects**: choose a month, preview all continuing subjects, then confirm once. New prices must exist; tags and teaching dates determine whether the same teacher carries forward. Earlier enrolments/assignments end at the boundary and new ones start there. Existing future invoices, conflicts, stale previews or approved teacher periods block the change.
- Staff permissions are grouped by current module. Profiles/tags, assignments, pay rules, statement approval/payouts and handovers are independent teacher grants; student subjects, progression and subject fees have their own grants. Owners retain full access. Teacher self-service and optional billing grants remain separate.
- Separate interactive handbook: 9 walkthroughs, **41 steps**, **18 embedded screenshots**, refreshed reference and FAQs. Original printable files remain the 17 October edition.

## Database boundary

Migration: `prisma/migrations/20261017000000_teacher_subjects_permissions/`.

Applied only to the verified local Docker databases `bright_home_dev` and `bright_home_qa_20261015` on localhost:55432. Additive `TeacherSubject` table and permission definitions/backfill; no student, invoice, payment, statement or money-column deletion/reset. Existing teacher managers inherit the split abilities they previously had. New student/fee abilities are not granted to Staff by default.

The dev snapshot before migration contained 200 students and 902 invoices. The final read-only smoke check observed 200 students, 927 invoices, 20 teachers and 112 subject tags while the development environment remained in active use. No test student/invoice was inserted into dev by this work. Permission-definition synchronization preserves grants and does not run the general demo seed.

Dev server restarted on **3015** to load the generated Prisma client. Isolated QA ran on **3016**, with 516 fictional students and 15 existing teaching profiles; one additional BM-only teacher was created through the UI to verify subject-filtered setup. Progression integration records were rolled back. Temporary QA staff grants were restored in `finally`.

## Verification

- `npm test`: **87/87 pass**, including financial/credit, identity, billing, workspace and new permission/tag rejection tests.
- `npm run lint`: pass.
- `node scripts/local-app.mjs build-check`: complete production build passes, with generated Prisma client. Restricted-network attempt first stopped at existing Google fonts; rerun with network access passed. No font/dependency changes.
- `scripts/module-revamp-qa.ts`: distinct report models and 6/12 periods; atomic three-subject advancement; missing price rejection; tagged/untagged teacher carry-forward; protected ongoing tags; denied teacher writes; stale preview, approved-period and duplicate advancement protection; old billing unchanged; new fees/commissions and teacher end boundaries linked. All progression fixtures roll back.
- `scripts/report-export-permissions-qa.ts`: real Excel, CSV and print responses for all five kinds; numeric Excel values, complete section row counts, 12-month columns; independent report-only staff, export grant enforcement, readonly/assignment/progression controls, own-teacher exports and cross-teacher denial. Next.js streamed not-found responses are checked by denied content, rather than assuming a 404 HTTP status after streaming begins.
- `scripts/local-module-smoke.ts`: **11 authenticated read-only dev routes** on 3015 pass.
- Browser: 39 settled module/width combinations, 375/768/1280px; every report tab, Teachers, pay rules, assignments, student detail, monthly billing, Students, Expenses, permissions. Page/main overflow checked, not just source classes. At 768px expanded sidebar is 256px while main content remains 704px; cards remain 304px. Extra mobile checks cover long subject tags and open progression preview (at most 1px border rounding inside main).
- Browser: create BM-only teacher; commission editor shows only BM; permission selection auto-includes View Teachers without saving a grant; 12-month Line selection persists through period navigation; missing progression prices show explicit errors with no confirmation button.
- Handbook: all four new steps render with valid embedded screenshots and no page overflow; bundled runtime passes `node --check`. Learning completion was not reset.
- `git diff --check`: pass.

## Evidence

Under `docs/tuition-ux-review/`:

- `qa-20261018-teacher-report-final.jpg`
- `qa-20261018-enrolment-trend.jpg`
- `qa-20261018-teacher-roster.jpg`
- `qa-20261018-teacher-tags.jpg`
- `qa-20261018-filtered-commission.jpg`
- `qa-20261018-student-progression.jpg`
- `qa-20261018-permissions.jpg`
- `qa-20261018-tablet-navigation.jpg`
- `qa-20261018-mobile-advancement.jpg`
- `qa-20261018-module-layouts.json` and `qa-20261018-extra-layouts.json`

Reusable harness: `module-layout-qa.html`. It was temporarily served from `public/__module-layout-qa.html` for same-origin iframe measurements and removed from public afterward.

## Re-run

Use the local guarded runners; do not run unqualified Prisma migrations or the general seed (those may resolve a different environment).

```sh
node scripts/local-prisma.mjs generate
node scripts/local-prisma.mjs migrate deploy
node scripts/local-prisma.mjs --qa migrate deploy
node scripts/module-qa-server.mjs
# Separate terminal, after the isolated QA app is ready:
node scripts/module-qa-server.mjs scripts/sync-local-permissions.ts
node scripts/module-qa-server.mjs scripts/module-revamp-qa.ts
node scripts/module-qa-server.mjs scripts/report-export-permissions-qa.ts
npm test
npm run lint
node scripts/local-app.mjs build-check
python3 docs/handbook/interactive/build-guide.py
```

Missing next-form fees are intentionally not invented. Final-form/custom levels without a configured next level require an administrator’s review. No refunds, attendance, bulk delivery or external integrations were added in this pass.
