# Go-live data load: runbook

Loads Leo's filled `Integriti_Jaya_data_template.xlsx` into a fresh database, all or nothing.
Code: `src/lib/migration-workbook.ts` (checks the workbook) and `scripts/migration-load.ts` (loads it).
Coverage of every stored item: `MIGRATION_COVERAGE.md`.

Tested 9 Nov 2026 on a fresh local database with a 520-student sample: 13 s to load, every count and total
matched the workbook, all 9 reconciliation checks agreed, and day-one billing (credit applied to the first
invoice), a Counter payment of a brought-forward debt, and a teacher payout using money held at go-live all
worked and kept the books agreeing.

## 1. Check the workbook (as often as needed)

```bash
node --import tsx scripts/migration-load.ts path/to/filled.xlsx
```

Prints every problem by sheet and row, plus warnings. Nothing is written. Send the list back to Leo until it
says "The workbook is ready to load".

- **Special fees** (Subjects sheet, last column) stop the load. The system bills the standard fee for a
  subject and form; agree each case with Leo, clear the cell, or load with `--accept-standard-fees`.
- Warnings do not stop the load; read them (missing business type, bank details, commission rates…).

## 2. Prepare a fresh database

The migrations do not create the original core tables, so a new database is built from the schema and its
migration history marked as applied (see `docs/TUITION_BILLING_DEV.md`):

```bash
npx prisma db push
for m in $(ls prisma/migrations | grep -v lock); do npx prisma migrate resolve --applied "$m"; done
SEED_SAMPLE_STUDENTS=0 OWNER_EMAIL=<leo's email> OWNER_PASSWORD=<set by the person running it> npx tsx prisma/seed.ts
```

`SEED_SAMPLE_STUDENTS=0` keeps the four demo students out; the loader refuses a database with students,
teachers or invoices. The seed's default extra charges and expense categories are replaced by the workbook.
Point `DATABASE_URL` and `DATABASE_URL_UNPOOLED` at the target yourself; never paste them into chat.

## 3. Load

```bash
node --import tsx scripts/migration-load.ts path/to/filled.xlsx --apply
```

One transaction: if anything fails, nothing is saved. At the end it prints the 9 reconciliation checks (all
must PASS), the sign-ins that need a password, and the manual steps.

## 4. After loading

1. Settings → Access: set a password for each listed person (staff, owner and teachers with sign-in).
2. Settings → Organisation: upload the logo.
3. Telegram: set `TELEGRAM_BOT_TOKEN` on the server, then Settings → Telegram → Check connection.
4. Settings → Accounts: confirm "Books agree". Give the accountant the business type and the opening balance
   sheet (Reports → Accounts → Balance sheet as at the day before the start month).
5. Stop taking payments in the old system from the start date.

## How the start-date balances are stored

All are dated the last moment before the start month and post against **Opening balances** (3900), so they
are neither income nor costs of the new system's months.

| Workbook | Stored as | Books |
| --- | --- | --- |
| Unpaid before start | An invoice per student-month, line kind `OPENING`, "(brought forward)", numbered before the next invoice number | Dr Fees receivable / Cr Opening balances |
| Paid in advance | A payment, method "Brought forward", left as credit (used by the next invoice) | Dr Opening balances / Cr Student credit |
| Parents' money a teacher holds | Teacher fund movement of kind `OPENING` (adds to what they hold) | Dr Cash held by teachers / Cr Opening balances |
| Pay still owed to a teacher | An approved statement for that month, snapshot `opening: true`; pay it out as normal | Dr Opening balances / Cr Teacher pay payable |
| Bank balance + cash in hand, owner capital | Journal entry, source `OPENING` | Dr Cash & bank / Cr Opening balances; capital moved to 3000 |

Because they are dated before the start month, a payout can use money held at go-live only on or after the
start date (the app refuses a payout dated earlier than the funds).

Things the loader cannot do, reported at the end: the logo, the business type (no field: for the accountant),
and carrying on an old receipt-number sequence (receipts start at R-00001).
