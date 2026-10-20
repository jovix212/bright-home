# Dev2 deployment — 20 October 2026

## Scope

The user requested a separate Vercel build named `dev2`, with a copy of the
current local test data. This is an isolated preview of the completed tuition
modules; it must not replace the existing `dev` or `main` deployments.

Included: subject fees, student subject enrolments and progression, monthly
billing, carried student credit, payment receipts, teacher workload/pay rules,
teacher collections/statements, reports/exports, current permissions and the
workspace navigation changes.

Not implemented: Telegram bot, automatic group announcements, parent
authentication or a parent document portal. Those remain design proposals.

## Isolation requirements

- Git branch: `dev2`, deployed through the existing Vercel Git integration.
- A separate Neon database must be provisioned before the first push.
- Configure `DATABASE_URL`, `DATABASE_URL_UNPOOLED` and a distinct
  `SESSION_SECRET` as Preview overrides scoped specifically to `dev2`.
- Confirm both database URLs resolve to the dev2 destination; do not inherit
  database credentials from the existing preview or production environments.
- Do not set `NEON_LOCAL`, `NEON_LOCAL_WS_PORT` or `BRIGHT_HOME_QA` on Vercel.
- Keep `.env.development.local` and the local Docker database unchanged.
- Do not commit database dumps, environment files or credentials.

Provisioned destination:

- Neon project: `bright-home` (`divine-frog-27964935`).
- Neon branch: `dev2` (`br-billowing-dust-aoqmmjax`), schema-only fork,
  with automatic deletion disabled.
- Dedicated database: `bright_home_dev2`.
- Direct endpoint: `ep-dark-haze-aop2d16u.c-2.ap-southeast-1.aws.neon.tech`.
- Runtime endpoint: the corresponding `-pooler` endpoint.
- Region: AWS Singapore; PostgreSQL 18.
- Existing production branch and database were not modified.

## Data copy

Source: Docker container `tl-pg-test`, database `bright_home_dev`.

Verified source counts before the snapshot:

| Record | Count |
| --- | ---: |
| Students | 200 |
| Teachers | 20 |
| Invoices | 1,100 |
| Student payments | 816 |

The source has all four repository migrations applied, ending with
`20261017000000_teacher_subjects_permissions`. Its original foundation tables
predate the migration history in this repository. Therefore a fresh destination
needs the complete schema and data snapshot, including migration history;
running only the incremental migrations against an empty database is not enough.

Restore only into a verified, empty dev2 destination. Never use `--clean`, reset
an existing database, or run the legacy demo-reset script for this transfer.
Compare every public table's row count and validate foreign keys after restore.
Copy the existing user password hashes unchanged; use a new deployment session
secret so staff must sign in again on the separate preview.

## Verification

Completed before deployment:

- `npm test`: 87 passed.
- `npm run lint`: passed.
- `node scripts/local-app.mjs build-check`: passed; runs
  `prisma generate && next build` in the isolated local build directory.
- `git diff --check`: passed.
- Build script regenerates the Prisma client.
- Existing Vercel project is Git-connected to `jovix212/bright-home`, with
  production branch `main` and function region `sin1`.
- Restored the complete local snapshot into the verified-empty
  `bright_home_dev2` database in one transaction, without `--clean`.
- Every one of the 32 public table counts matches the source snapshot.
- All destination constraints are validated.
- Existing Vercel preview sign-in protection remains enabled.
- The production Prisma adapter successfully reads the copied records through
  the new pooled endpoint, including 838 payment allocations.
- `prisma migrate status` against the new dev2 destination reports all four
  migrations applied and the database up to date.
- `vercel env ls preview dev2` confirms `DATABASE_URL`,
  `DATABASE_URL_UNPOOLED` and `SESSION_SECRET` exist only as `Preview (dev2)`
  overrides. A new session secret is used.

Live verification:

- Git-triggered preview reached Vercel Ready for application commit
  `cebc7d0a75db71af58104c67f52e9d6860b9acea`.
- Normal copied staff sign-in succeeded. Dashboard, Students (200 records),
  Invoices & Receipts and Expenses rendered the copied data without application
  errors. Normal sign-out returned to the login page.
- Normal copied teacher sign-in succeeded. Teacher access redirected to that
  teacher's own workload/statements. The yearly trend rendered subject/form
  student counts without earnings columns.
- Owner-only live administration and centre reports were not retested: creating
  a credential-derived test session was rejected by automatic approval review.
  No authentication bypass or password change was performed. The existing owner
  credentials are copied unchanged and can be used for further owner review.
- The local 87-test suite and previous local module/report QA remain the broader
  functional verification; this release smoke check is not a new exhaustive
  production UAT.
- Screenshot: `tuition-ux-review/qa-20261020-dev2-live.png`.

## Deployment result

- Stable URL: https://bright-home-git-dev2-xxjovix96xx-9244s-projects.vercel.app
- Initial verified deployment: `dpl_FfKSvJiaSk68hPzvvLqBpb8CQM7x`.
- Initial immutable URL:
  https://bright-home-19rpigjnw-xxjovix96xx-9244s-projects.vercel.app
- Database: `bright_home_dev2` on the isolated Neon `dev2` branch.
- Source accounts and passwords are unchanged. Vercel preview protection remains
  enabled. No Telegram bot or parent portal has been deployed.
