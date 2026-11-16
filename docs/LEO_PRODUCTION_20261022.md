# Leo — actual Production presentation, 22 October 2026

This replaces the earlier temporary alias-only switch. The user explicitly
requested an actual Production release and access without a Vercel account.
The application itself continues to require normal sign-in.

- Project: `bright-home` (`prj_MdUIn0Jj5VlwFAqlnM2GAGsEchq3`).
- Production release: `dpl_8dncMGBLewkFhzj3iKS6TmcadWsD`.
- Immutable URL: `bright-home-jw6tny08l-xxjovix96xx-9244s-projects.vercel.app`.
- Presentation URL: https://bright-home-seven.vercel.app.
- Git source: `dev`, exact verified commit
  `2f84fe287d985633acb761caab547aa1612ec632`.
- New build explicitly targets `production` and uses Production variables.
- Code is unchanged from the successful local production build on 22 October.
- Normal source on `main` is preserved for restoration; no force push/revert.

## Isolated production data

Neon branch `leo-production` (`br-morning-heart-aodu2l4n`) is a data-and-schema
copy of `dev`, with no expiry. Endpoint is
`ep-patient-violet-ao6jmab7.c-2.ap-southeast-1.aws.neon.tech`.
The inherited database name is `bright_home_dev2`; the endpoint is independent.
Verified copied counts: 200 students, 20 teachers, 1,100 invoices, 816 payments.
Original normal-demo database, dev, dev2 and local Docker data are unchanged.
Production has a new session secret, so normal app sign-in is required again.

## Preserved environment configuration

`LEO_PRODUCTION_ROLLBACK_20261022.json` records variable IDs and scopes only,
without secret values. Original combined production/preview variables retain
their encrypted values and are temporarily scoped to preview. Three separate
Production variables hold Leo's database URLs and session secret.

## Restore the normal demo only when requested

Use the saved manifest and verify the current settings before editing.

1. Move each of the manifest's `productionVariables` to target `["preview"]`
   with `gitBranch: "leo-production-archive"` through the edit-env API. This
   preserves Leo's encrypted values without deleting them.
2. Restore each `normalVariables` entry's original target list. Leave its
   encrypted value unchanged; do not export or print credentials.
3. Use `vercel rollback dpl_FBsm1tkg5nn9Btnmwn2nKRNF4y5F --yes` to restore the
   saved normal Production deployment and its domains. Confirm the presentation
   domain has `gitBranch: null`.
4. Verify project `targets.production`, the domain's actual deployment ID,
   anonymous login access and normal app sign-in. The normal source commit is
   `0b9dd90088059182c0fbd3356c02fdea7640ede6` on `main`.

Restore configuration as well as traffic before making future normal-demo
production builds. Existing deployment snapshots preserve their own runtime
values, but future builds use the project's current configuration.

The earlier `PRESENTATION_SWITCH_20261022.md` describes the superseded alias
approach; use this document and manifest for the actual Production release.

## Completed verification

- Vercel `targets.production.id` is `dpl_8dncMGBLewkFhzj3iKS6TmcadWsD`.
- Target is `production`, state is Ready, and dashboard displays Production / Current.
- `bright-home-seven.vercel.app` resolves to that exact production deployment.
- An anonymous request returns the Tuition Demo login with HTTP 200, without
  Vercel authentication. Anonymous `/reports` redirects to `/login` (307).
- Normal owner sign-in succeeds against the independent production database;
  the dashboard shows 200 active students and the expected financial summaries.
- Proof: `tuition-ux-review/qa-20261022-production-current.png`.
- The normal demo remains saved for a later requested rollback.

## Update, 5 November 2026

- Database (`leo-production`, database `bright_home_dev2`): applied
  `20261104000000_student_lifecycle_attendance_audit` and
  `20261105000000_remark_reads` through the Neon SQL editor in one transaction,
  with matching `_prisma_migrations` rows (checksums from the repo files).
  Additive only; 200 students and 1,498 invoices kept. All 6 migrations listed.
- Production deployment: `dpl_AAjmUygBuGJNWVSLxAJJVsKpGvTk`
  (`bright-home-t3srlbrt8-…vercel.app`), built with `vercel deploy --prod` from
  a clean `git archive` of commit `65a6106` (branch `codex/leo-earnings-periods`).
  `bright-home-seven.vercel.app` serves it. An identical earlier build
  `bright-home-bwyv5de62` was also created by a repeated command.
- Previous Leo production deployment for rollback: `dpl_8dncMGBLewkFhzj3iKS6TmcadWsD`
  (code from 22 Oct; it does not use the new tables, so it still runs).
- Checked: login 200, protected pages redirect to login, unknown address 404.
  Signed-in check not done (no Production credentials used).

## Update, 5 November 2026 (afternoon)

- Production deployment: `dpl_2Kiy4i3rk1xZvZYrcx4ViRqDTaay`
  (`bright-home-lcbp333uo-…vercel.app`), built with `vercel deploy --prod` from a
  clean `git archive` of commit `18e1c65` (branch `codex/leo-earnings-periods`,
  pushed to origin). `bright-home-seven.vercel.app` serves it (verified with
  `vercel inspect`).
- Contents: Wall Calendar look app-wide, the new Counter (`/counter`, home for
  staff with payment access), P1 fixes and staff guide v3.
- Database: no schema change, so nothing was applied to `leo-production`.
- Checked: anonymous `/login` returns 200 and `/counter` redirects to `/login`
  (307). A signed-in browser session showed the live Counter rendering
  Production data. The family-payment path was verified only on local QA data,
  not on Production.
- Follow-up the same afternoon: `dpl_Dopbnf41TQ3gDqZxWNijcnMaoQER` from a clean
  archive of commit `ddefd1c` (Teachers & pay: narrow tick column, To approve
  rows first). The live domain serves it; the page was verified on local QA
  data only.

## Update, 7 November 2026

- Database (`leo-production`, database `bright_home_dev2`): applied
  `20261106000000_payment_receipt_numbers` through the Neon SQL editor in one
  transaction, with a matching `_prisma_migrations` row (checksum from the repo
  file). Additive only: a nullable `StudentPayment.receiptNumber` column and its
  index. Checked first: 6 migrations applied, column absent, 818 payments and
  200 students kept. Now 7 migrations.
- Production deployment: `dpl_65YVWrrdPZznSN5LCrvHNPbBLm7d`
  (`bright-home-9e122anva-…vercel.app`), built with `vercel deploy --prod` from
  a clean `git archive` of commit `e689180` (branch `codex/leo-earnings-periods`).
  `bright-home-seven.vercel.app` serves it.
- Anonymous checks: `/login` 200, `/reports` and `/counter` redirect to `/login`
  (307), parent link route answers 200, live CSS carries the teal palette.
  Signed-in check not done here (production credentials are the owner's).

## Update, 7 November 2026 (later)

- Production deployment `dpl_BWin5dtpi232P2kw8GQWbwfuDdpd` from a clean
  `git archive` of commit `3af72be`: new public `/parents` page (mobile number
  plus a child's student ID opens a one-hour family session). No database change.
- `/parents` answers 200. It shows "not available" because the production
  setting "Parent document links are open" is off.
- Production deployment `dpl_9os7K8HtjkF8RPJqjes6t8mRZwq2` from commit
  `b4d9cb6`: staff-created parent links removed; links sent earlier no longer
  open and offer "Look up again" (to /parents). No database change.

## Update, 8 November 2026

- Production deployment `dpl_2V4srnsN48zBXYaK2QPyDRQTejrC`
  (`bright-home-mjipxabgs-…vercel.app`) from a clean `git archive` of commit
  `9ad84f4`: the 16 fixes from the full QA run (see
  `pusat-tuisyen-integriti-jaya/qa/PIJ_QA_Test_Cases_20261107.xlsx`). No database change.
- Previous production deployment for rollback: `dpl_9os7K8HtjkF8RPJqjes6t8mRZwq2` (`b4d9cb6`).
- `/login` and `/parents` answer 200; signed-in pages redirect to sign-in.
  `/parents` still shows "not available" because the production setting
  "Parents can view invoices and receipts online" is off. Turn it on before the UAT.

## Update, 8 November 2026 (Telegram)

- Database (`leo-production`, database `bright_home_dev2`): applied
  `20261108000000_telegram_announcements` through the Neon SQL editor in one
  transaction, with a matching `_prisma_migrations` row (checksum `96a4641f…`
  from the repo file). Additive only: four `OrgSettings.telegram*` columns, the
  `Announcement` table and the `announcement.send` permission. Checked first:
  7 migrations, no table or columns. After: 8 migrations; 200 students, 1,498
  invoices and 818 payments kept.
- Production deployment `dpl_a8g9KpG6AHzikojhiBQAjmqQ9fQN`
  (`bright-home-m3qehnuz8-…vercel.app`) from a clean `git archive` of commit
  `87b4765`. `bright-home-seven.vercel.app` serves it.
- Previous production deployment for rollback: `dpl_2V4srnsN48zBXYaK2QPyDRQTejrC` (`9ad84f4`).
  The new columns and table are additive, so the older build runs against them unchanged.
- Anonymous checks: `/login` and `/parents` 200; `/announcements`,
  `/settings/telegram`, `/counter` redirect to sign-in (307).
- `TELEGRAM_BOT_TOKEN` is not set on Vercel yet, so Settings → Telegram shows
  "No bot yet" and posting is disabled. Add it (Production), then redeploy.

## Update, 8 November 2026 (Accounting)

- Database (`leo-production`, `bright_home_dev2`): applied `20261108200000_accounting_ledger`
  through the Neon SQL editor in one transaction with its `_prisma_migrations` row (checksum
  `78e598c2…`). Additive: `Account` (11 fixed accounts seeded), `JournalEntry`, `JournalLine`,
  `AccountingPeriod`, permission `accounts.view`. Before: 8 migrations, no ledger. After: 9
  migrations, 0 entries; 200 students, 1,498 invoices, 818 payments kept.
- Production deployment `dpl_Dw4xZc4Yk1Xfn99pygJ1ePYENPj9` (`bright-home-1bdxvkfiz-…vercel.app`)
  from a clean `git archive` of commit `ab656e1` (accounting phases 1–3 plus the owner rebuild
  button). `bright-home-seven.vercel.app` serves it. Rollback: `dpl_a8g9KpG6AHzikojhiBQAjmqQ9fQN`
  (`87b4765`) — the ledger tables are additive, so the older build runs against them unchanged.
- Anonymous checks: `/login`, `/parents` 200; `/reports/accounts`, `/settings/accounts` 307 to
  sign-in; `/api/reports/accounts/export` 401.
- Backfill done 8 Nov 2026 (22:49 MYT) with the owner's "Rebuild the books" button: 3,407 journal
  entries in 114 s (1,473 invoices, 818 payments, 846 credit applications, 103 statements, 6
  corrections, 97 payouts, 28 handovers, 36 expenses). All 9 reconciliation checks agree.
  Reports → Accounts, 1 Jan–8 Nov 2026: income RM 591,460, expenses RM 194,947.75.
- Opening balances (bank balance, owner capital) still to enter once Leo provides them.
- Same evening: `TELEGRAM_BOT_TOKEN` (a test bot, Production scope) added on Vercel by the user;
  redeployed the same commit `ab656e1` as `dpl_CmPi2LwX4fRwMN2q2xzxoTTLH6EC` so it is picked up.
  Settings → Telegram shows "Bot token set". Swap in Leo's own bot token before real use.

## Update, 9 November 2026 (review fixes)

- Production deployment `dpl_CTmAEMdFCTDW1EEMC4qmtcyWWfjz` (`bright-home-88dhco1bw-…vercel.app`)
  from a clean `git archive` of commit `089f4dd`: resumable "Rebuild the books" (≈45 s steps, no
  up-front wipe), advisory lock for new expense-category accounts, monthly Telegram post no longer
  blocked by students needing a fix. No database change. Rollback: `dpl_CmPi2LwX4fRwMN2q2xzxoTTLH6EC`.
- Checks: `/login`, `/parents` 200; signed-in pages 307 to sign-in; Settings → Accounts (owner)
  shows "Books agree", all 9 checks.

## 11 Nov 2026: Month-end page and system-check fixes

- Production deployment `dpl_ELZosMYGMFtq48jgifBjRjwXWNvb` (`bright-home-4yi6hyzcl-…vercel.app`)
  from a clean `git archive` of commit `2143bed` (branch `codex/leo-earnings-periods`, pushed):
  new `/month` page (Month-end, five steps), future-dated classes refused, overdue wording,
  "Sep" month names, small label fixes. No database change.
  `bright-home-seven.vercel.app` serves it (verified with `vercel inspect`).
  Rollback: `dpl_9brDC6Fh92UWRVCq4tdeA5mmx38u` (`6b08145`).
- Checks: `/login`, `/parents` 200; `/month` 307 to sign-in when signed out. Signed-in pages
  not checked on production (needs the owner's sign-in).
- Later the same day: production deployment `dpl_7xYo3Dy8X3gPeiJXjDnVV56QbMBH` from a clean
  `git archive` of commit `90c7c7d` (Month-end wording "an invoice for <month>"; staff guide v4 is
  docs only). No database change. `bright-home-seven.vercel.app` serves it.
  Rollback: `dpl_ELZosMYGMFtq48jgifBjRjwXWNvb` (`2143bed`). Checks: `/login`, `/parents` 200;
  `/month` 307 when signed out. Signed-in pages not checked on production.

## 12 Nov 2026: Counter overpayment and credit

- Production deployment `dpl_5CzfkJEggSgMtpmv8kkYeiMz55xi` from a clean `git archive` of commit
  `5a467fa`: the Counter accepts more than a family owes (extra kept as credit on a chosen child),
  advance payment when nothing is owed, and the family slip shows credit held. No database change.
  `bright-home-seven.vercel.app` serves it. An intermediate deploy of `8008c29`
  (`dpl_9L43Yfk1mwNmKRrG3z1Mmiv4ksEM`) went Ready although the CLI timed out while polling.
  Rollback: `dpl_7xYo3Dy8X3gPeiJXjDnVV56QbMBH` (`90c7c7d`).
- Checks: `/login`, `/parents` 200; `/counter` 307 when signed out. Signed-in pages not checked on production.

## 15 Nov 2026: Leo's new requirements and attendance-only teacher sign-in

- Production deployment `dpl_HwBPxoJiBgb9SfCfw8ouXkzKqkSe` (`bright-home-l85yc59ji-…vercel.app`)
  from a clean `git archive` of commit `2c0d824` (branch `codex/leo-earnings-periods`, pushed).
  `bright-home-seven.vercel.app` serves it (verified with `vercel inspect`).
  Rollback: `dpl_5CzfkJEggSgMtpmv8kkYeiMz55xi` (`5a467fa`); the old code runs with the new columns present.
- What it adds: online registration (`/register`, staff approve or decline), extra contact numbers
  per student, Teacher ID sign-in (email optional), attendance-only teacher page (`/teacher`,
  Teacher ID + mobile), several Telegram channels or group topics, and the 7-day "Just added" tag.
- Database, applied BEFORE the deploy in the Neon SQL editor (branch `leo-production`, database
  `bright_home_dev2`), in one BEGIN/COMMIT script of 23 statements:
  migrations `20261114000000_registration_contacts_channels_teacher_id` and
  `20261115000000_teacher_mobile`, their two `_prisma_migrations` rows (sha256 checksums, now 11 rows),
  and `OrgSettings.parentPortalEnabled = true`, `registrationEnabled = true` at the user's request
  (the parents page was already on).
  Checked afterwards: 3 new tables, 3 new `Teacher` columns, 20 of 20 teachers numbered T001 to T020.
- Checks on the live address: `/login`, `/register`, `/parents`, `/teacher` 200 and showing their forms
  (registration and parents pages open); `/students`, `/counter`, `/teachers`, `/attendance` 307 to
  sign-in when signed out; `/api/to-settle` 401. Signed-in pages not checked on production (needs
  the owner's sign-in).
- Still to do by the centre: `TELEGRAM_BOT_TOKEN` is not on Vercel, so Telegram cannot post yet; no
  teacher has a mobile number on file, so `/teacher` works only after one is entered in Teacher
  details; 1 of 20 teachers has no password sign-in.
- Later on 15 Nov: deployment `dpl_A4KAYcjcGPeMZc925uDSkMFGUzJq` from commit `83d863c` fixes the
  attendance-only page refusing "Create class" with "Please fix the highlighted fields" when the same
  browser was also signed in as owner or staff. No database change.
  Rollback: `dpl_HwBPxoJiBgb9SfCfw8ouXkzKqkSe` (`2c0d824`).

## 16 Nov 2026: fixes from Leo's own testing

- Production deployment `dpl_3FYaAFu8L42pyVsWZvJ1AJVvJeJM` from commit `63ba99d` (after `ab14c72`,
  deployed first as `dpl_AMnLUTWEJLa71hA4m7P41NedJhLx`). `bright-home-seven.vercel.app` serves it.
  Rollback: `dpl_A4KAYcjcGPeMZc925uDSkMFGUzJq` (`83d863c`); it runs with the new sort order in place.
- Database, applied in the Neon SQL editor before the deploy: migration `20261116000000_name_sorting`
  (collation `en-x-icu` on six name columns) plus its `_prisma_migrations` row (now 12 rows). Sort
  order only; no values changed. Production sorts byte by byte (`C.UTF-8`); the local Docker databases
  use `en_US.utf8`, which is why this never showed locally.
  Checked afterwards: Leo's five test students moved from positions 112 to 205 of 205 to 112 to 116.
- What it fixes: lower-case names buried on the last page of every list; the teacher drop-down hiding
  teachers who are not set to teach every ticked subject (now greyed out with the reason); no way to
  remove a subject added by mistake; Monthly billing not offering the Settings extra charges; a
  misspelt student search ending in "no students match" (now offers similar names); confirmation
  dialogs opening in the top-left corner.
- Checks on the live address: `/login`, `/register`, `/parents`, `/teacher` 200; `/students` 307 when
  signed out. Signed-in pages not checked on production (needs the owner's sign-in); the same build
  was tested locally with copies of Leo's five student names in every search box.

## 16 Nov 2026 (later): QA fixes and staff guide version 7

- Production deployment `dpl_DebtGtmVq6iJ95PKizjqP8YYUPbj` from commit `3fd6409` (code changes are in
  `99cf7dc`). `bright-home-seven.vercel.app` serves it. No database change.
  Rollback: `dpl_3FYaAFu8L42pyVsWZvJ1AJVvJeJM` (`63ba99d`).
- What it fixes (found in 3R's own check, not reported by the centre):
  - Sign-in activity listed attendance-page tries as raw text (`teacher-attendance:T003`) and its
    search missed them. They now read "Attendance page · Teacher ID T003" and search in any case.
  - A change to a teacher's mobile number was not named in the change history.
  - A teacher whose teaching period had ended could still open `/teacher`. It now closes from the
    first inactive month; office staff still record any class that was missed.
  - Telegram: a post for a group's "General" topic is sent to the group without a topic id (Telegram
    refuses topic 1), and a closed topic gets its own message. Not tested against Telegram: there is
    still no `TELEGRAM_BOT_TOKEN` on Vercel.
  - The duplicate check on online registrations could miss a match when more than 400 students share
    a first word. Same mobile, same name, same Chinese name and same-birth-year matches are now
    fetched without a cut-off.
  - Student headcount no longer preloads a page for every figure.
- Staff guide version 7 (`docs/handbook`, 36 pages): Part 6 for the owner now covers setting up in
  order, the Settings pages, subject fees, adding a teacher, commission and salary, teaching
  assignments, sign-ins, Telegram and corrections, with new pictures (`tools/plan-owner.json`).
  It also corrects three statements: Edit profile is in the Profile box, the Family tab has no
  private link, and a monthly invoice cannot be deleted by anyone.
- Checks: 309 tests, lint and build clean; on the local QA copy, a wrong try on `/teacher` showed in
  Sign-in activity in plain words and was found by searching "t003", and a teacher's new mobile
  showed in Change history with old and new value. On the live address: `/login`, `/teacher`,
  `/register`, `/parents` 200; `/students` 307 when signed out. Signed-in pages not checked on
  production (needs the owner's sign-in).
- Later the same day: deployment `dpl_GzrTQ1gn6BzsYTk5T1c1Qk8jStnt` from commit `9acadc8` adds
  **+ One-off invoice** to Invoices & receipts (beside Unpaid fees) and to the student record's Account
  tab (that student pre-ticked). Before this, anyone who could see Unpaid fees, including the owner,
  had no way to reach `/invoices/new`. No database change. Rollback: `dpl_DebtGtmVq6iJ95PKizjqP8YYUPbj`.
  Checked on the local QA copy at desktop and 375 px; 310 tests, lint and build clean. Guide 4.1 and
  FSD 5.4 describe it.
