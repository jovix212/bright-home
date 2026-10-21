# Shared dev demo — 21 October 2026

The user requested promotion of the tuition version to `dev` so other people
can access the deployed demo. The application code is the verified dev2 version
at `6014bb2`; this promotion adds only deployment documentation.

## Deployment configuration

- Vercel project: `bright-home`, connected to `jovix212/bright-home`.
- Deploy branch: `dev`, through Git integration.
- Shareable address: https://bright-home-dev.vercel.app, registered and verified
  as a project domain assigned specifically to `dev`.
- The application login remains required. Project-wide Vercel protection is
  unchanged; the named project domain is the intended reviewer entry point.
- `main` and its production database are not part of this promotion.
- `dev2` remains an active isolated preview with its own data.

## Database isolation

- Neon project: `divine-frog-27964935` (`bright-home`).
- New branch: `dev`, ID `br-green-truth-ao4ltsbv`, copied with schema and data
  from `dev2`. Automatic deletion is disabled.
- Endpoint: `ep-fancy-firefly-aod4xpj4.c-2.ap-southeast-1.aws.neon.tech`.
- Database name inside this new branch: `bright_home_dev2` (inherited name).
  This is a separate endpoint and independent data copy, despite the name.
- Verified counts: 200 students, 20 teachers, 1,100 invoices, 816 student
  payments and 838 allocations. All four migrations are present.
- Sensitive `DATABASE_URL` / `DATABASE_URL_UNPOOLED` overrides are scoped to
  Preview (`dev`). `SESSION_SECRET` is newly generated for this environment.
- No source database migration, reset or record deletion was performed.
- Copied accounts retain their dev2 passwords. Credentials must not be added
  to this document or committed to Git.

## Validation before push

- `node scripts/local-app.mjs build-check`: passed, including Prisma generation,
  TypeScript and Next.js production build. Network access was required for the
  existing Google Fonts fetch.
- `git diff --check`: passed.
- No application source changes were made after dev2's 87-test pass and live
  sign-in checks. This promotion requires live verification on the new address
  after the Git-triggered deployment reaches Ready.

Telegram announcements and the parent document portal remain concept proposals;
this deployment does not implement the poster's proposed flows.
