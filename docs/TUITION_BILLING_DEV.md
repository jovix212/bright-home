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
