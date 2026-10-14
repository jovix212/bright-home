# Tuition billing — dev handoff

Implemented on `codex/subject-monthly-billing`, branched from `dev`. No push, deployment or promotion has been performed. Only fictional data in the isolated local `bright_home_dev` database has been created.

## Database prerequisite

The existing local `.env` points to an old SQLite file, whereas the installed Prisma schema and Neon adapter require Postgres. Preserve that file. Docker Desktop and existing `tl-pg-test` / `tl-wsproxy` containers are now running. A separate `bright_home_dev` database was created; the existing dev schema was installed as its baseline and the additive tuition migration applied successfully. Do not substitute the production Neon database.

Use `.env.development.local.example` once the local services exist. Both database URLs must identify the same local database; runtime uses `DATABASE_URL`, Prisma CLI uses `DATABASE_URL_UNPOOLED`. Next loads `.env.development.local`, but Prisma config loads `.env`: explicitly supply the local migration URL when invoking Prisma. Never print credentials. Keep `NEON_LOCAL` off in production.

Before applying migrations, verify host, database, existing tables and migration history. The repository's older migrations do not establish all original core tables. An existing Postgres dev database therefore needs a matching baseline, not blind `migrate deploy`. A confirmed empty disposable local database can be initialised from the current schema, with migration history deliberately baselined; SQL-only checks and the two new permission definitions also need applying because schema push does not install them. Do not reset an existing database or mark unperformed changes applied. Preserve and review migration history first.

## Fictional acceptance fixture

Create these through the new UI on the local dev database; no reset script is needed. Use fictional parent contact details and passwords.

| Subject | Price tag | Effective month | Monthly fee |
|---|---|---|---:|
| Bahasa Melayu | BM Form 1 | 2026-09 | RM60 |
| English | English Form 1 | 2026-09 | RM70 |
| Chinese | Chinese Form 1 | 2026-09 | RM80 |

1. As OWNER, create the subjects/tags under Settings → Subject fees.
2. Create Ali Demo; assign all three tags starting September 2026. Create another demo student with BM only.
3. Preview October: Ali RM210, other student RM60. Add RM10 materials to Ali only; issue totals RM220/RM60. Both remain unpaid.
4. Repeat October issuance: existing invoice links, no new charges or invoice numbers. Check stored lines in invoice detail and print.
5. Add a new BM rate RM75 effective November. October invoice keeps RM60 BM; November uses RM75. End Chinese enrolment in November: November excludes Chinese. End month is exclusive; no daily prorating.
6. Create a TEACHER user. Grant monthly issuance and optional misc charges; assign Ali only. Verify Ali's complete subject invoice is visible. The other student's list/detail/print and forged issuing requests must fail. Catalogue, student editing, exports and centre finance screens must remain unavailable.
7. Revoke assignment/grant or deactivate account: access stops. Change the teacher to STAFF and back: previous individual grants/assignments do not return.
8. Existing STAFF manual billing remains governed by existing permissions. Monthly issuance/misc require the new explicit grants. Mark a generated invoice paid using OWNER/permitted STAFF: receipt retains stored prices. Teachers cannot mark payments or delete invoices.
9. Test a mixed batch including missing rates: correction required before issue. Retry an interrupted batch. In two concurrent browser sessions issue the same student/month: only one monthly invoice should exist. A real simultaneous two-request issuance check passed through the local proxy.
10. Disable `tuitionBilling`: new routes/actions and teacher billing access become unavailable; ordinary manual billing continues.

## Automated verification

`npm test` covers existing regressions plus month boundaries, price versions, snapshots, duplicate issuance, stale previews and teacher scoping. Tests use mocked transactions; they do not prove actual Postgres constraint/locking behaviour. Run lint and production build as well. Live SQL migration and real concurrent issuance passed. Browser checks verified owner preview, the stored RM220 invoice, teacher-only student selection and denial of an unassigned student. The full role/receipt/catalogue acceptance checklist remains available for user review.

Bulk message delivery is deferred until the user prompts us to revisit it. No timed reminder, parent portal or WhatsApp integration is included.

## Ready local preview

Open http://localhost:3015. Fictional accounts: `owner@tuition.test` and `teacher@tuition.test`, password `local-demo-only`. Targeted fixture/live-check script: `prisma/tuition-dev-check.ts`, restricted to local `bright_home_dev` and `NEON_LOCAL=1`. Load `.env.development.local` into its process environment before running it; it does not reset data.

## UX revision — 14 October 2026

The spreadsheet registration/control views were rechecked against the initial UI feedback. Subject fees now use a subject × school-level matrix with primary/secondary views, effective month, optional class mode and one save for changed cells. Saved monthly versions remain immutable; change the effective month for later prices. New columns support other level names. Price history and archive controls are kept behind a separate view.

Student status has one control at the top right (Mark inactive / Reactivate). Contact saves never alter it. New students open on their profile with no subjects assigned. The Student subjects panel offers level selection, multi-subject assignment, rates/total and enrolment date history. Ali's original subjects are fictional fixture data, not automatic enrolment logic.

Monthly billing is a paginated roster (25 visible rows) with search, level/status filters, automatic selection of ready students and selection across pages. Existing invoices and problem records are excluded from default issuance. A filtered list can replace the selection with its ready students. Subject details/extras expand within one row; one summary bar issues the selected batch. Billing-month changes clear the old preview. All backend batches remain limited to 25 students.

Live browser verification: saved BM/English Form 2 rates (RM65/RM75); created an empty student; assigned both in one action (RM140); deactivated/reactivated Other Demo and confirmed a contact save preserved inactivity; issued two ready October invoices while skipping Ali's existing invoice. November review selected all three ready students for RM410. The three-record fixture checks the workflow; a 500-record live load test has not been run. Screenshots are in `docs/tuition-ux-review/`.

Final revision verification: 33 automated tests, lint, TypeScript and production build passed. Ready for user review on the local preview; no deployment performed.

## Clean testing workspace and date selectors — 14 October 2026

At the user's explicit request, all local students, invoice items/invoices, enrolments and student billing assignments were cleared from `bright_home_dev` in one transaction. Subject catalogue/rates, users and organisation settings were retained; invoice counter reset to zero. Backup: `/private/tmp/bright-home-before-cleanup-20261014.sql` (local, restricted permissions). Do not rerun the fictional fixture script during the user's clean testing session, as it would recreate the sample students.

All editable period/date fields now use shared dropdown selectors in `src/components/form/DatePicker.tsx`: month/year for pricing, enrolments and billing periods; day/month/year for exact invoice/expense/outreach dates and filters. Optional dates can be cleared; day choices follow the selected month/year, including leap years. Browser checks confirmed year/month selection, leap-day adjustment, optional clearing and the empty student roster. 33 tests, lint and TypeScript checks passed. The dev server remains running for user testing.

## Subject catalogue simplification — 14 October 2026

User removed custom Add column and class mode from the requested workflow. Pricing now uses fixed Standard 1–6 / Form 1–5 columns, with no class-mode input or display. Existing database fields/prices remain intact for compatibility. Each active subject row has Edit subject for its name and unique short code. Renaming updates future plan labels in a transaction; issued item descriptions and amounts remain untouched. Browser verified the edit fields and simplified table; 34 tests, lint and TypeScript pass. No test records were recreated.

Expenses UI follow-up: aligned list/form headings and content, organised search/date/export controls in a responsive filter panel, removed unused summary slots when no expenses exist, matched form field styling, and corrected the mobile table footer. Browser verified desktop/mobile layouts and filter/clear pagination reset. No expense records were modified.
