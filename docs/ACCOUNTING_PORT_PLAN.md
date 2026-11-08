# Plan: port 3R's double-entry accounting into PIJ

Status: phases 1–2 committed (36b1a3f, 993c251); **phase 3 built** (8 Nov 2026, uncommitted). Phase 4 (deploy) not started.

Phase 3 delivered: Settings → Accounts (owner): books-agree check, months that have ended with Close / Reopen
(reason required, both in the activity log). `repost` never touches entries in closed months: an edit posts a
"Correction to a closed month" dated today, a deletion posts a reversal, an unchanged re-save posts nothing,
and an entry that belongs to a closed month lands on the first day of the next open month. `rebuildLedger`
clears only open months and revisits deleted records that have closed-month entries. Closing needs all
reconciliation checks to pass. Logic in `accounting-periods.ts` and the helpers at the end of
`accounting-rules.ts`; 4 more tests. Opening balances are still to do, once Leo gives them. There is no rebuild
button in the app: rebuilding a large history can outlast a web request, so it stays a script.

Phase 2 delivered: Reports → Accounts (`/reports/accounts`, permission `accounts.view`, tab shown only to those
allowed): Profit & loss, Balance sheet (as at), Trial balance and General ledger with a running balance and
each line linked to its invoice, student account, teacher pay or expense; quick periods; Excel, CSV and PDF
(`/api/reports/accounts/export`, also needs `data.export`). Builders in `src/lib/accounting-reports.ts`
(Malaysian day boundaries, totals summed in the database); 7 tests in `tests/accounting-reports.test.mjs`.

Phase 1 delivered: migration `20261108200000_accounting_ledger` (applied to the local QA database only),
`src/lib/accounting-rules.ts` (posting rules), `src/lib/accounting.ts` (writer, 18 hooks, `rebuildLedger`),
`src/lib/accounting-check.ts` (9 reconciliation checks), `scripts/ledger.ts` (rebuild/check),
`scripts/ledger-live-qa.ts` (live flow check), `tests/accounting.test.mjs` (14 tests). On the QA data the
backfill posted 428 entries; live payment, credit, issue, cancel, expense, approval, payout, handover and
invoice-delete flows all reconciled, and a full rebuild reproduced the live balances exactly.

Decision taken in phase 1: invoice entries are dated by **issue date** (the legal invoice date). The existing
monthly Profit & loss report groups fees by **service month**, so a month's figures can differ when invoices
are issued before their month starts; all-time totals agree exactly.
Source module: `threer-lab` — `src/lib/accounting.ts` (posting core), `src/lib/reports.ts`
(trial balance, general ledger, P&L, balance sheet), `src/app/(app)/accounts/*` (four report pages),
models `Account`, `JournalEntry`, `JournalLine`, `AccountingPeriod`.

## Goal

Every money event PIJ already records posts a balanced journal entry automatically, so the centre gets a
general ledger, trial balance, P&L and balance sheet without anyone keying entries. Staff workflows do not
change. Leo's requirement 17 (automatic P&L) is already met by Reports → Profit & loss; this adds the books an
accountant or LHDN filing needs.

## What carries over, and what does not

| From threer-lab | Use in PIJ |
| --- | --- |
| `repost(source, sourceId, …)` idempotent posting, balance check, `round2` | Reuse as is |
| `accountIdByCode` self-healing chart, dynamic 5xxx expense accounts per category | Reuse as is |
| `syncExpense` | Reuse, but PIJ expenses have no "paid" flag: always Cr Cash on the expense date |
| `syncInvoice` | Rewrite: PIJ invoices are settled by `PaymentAllocation`, not by `paidAt` |
| `syncCapital`, `Partner`, profit allocation | Not ported (partnership-specific). Owner capital/drawings: see decisions |
| `getTrialBalance`, `getGeneralLedger`, `getProfitAndLoss`, `getBalanceSheet` | Reuse; add Excel/CSV/PDF through PIJ's existing export code |
| `AccountingPeriod.closed`, `JournalEntry.locked` | Present in threer-lab but **never enforced**. PIJ must enforce them (below) |
| Tests | threer-lab has **no accounting tests**. PIJ adds them |

## Chart of accounts (PIJ)

| Code | Account | Type |
| --- | --- | --- |
| 1000 | Cash & bank (centre) | Asset |
| 1050 | Cash held by teachers | Asset |
| 1100 | Fees receivable | Asset |
| 2100 | Student credit (paid in advance) | Liability |
| 2200 | Teacher pay payable | Liability |
| 3000 / 3100 | Owner capital / drawings (if decided) | Equity |
| 3900 | Opening balances | Equity |
| 4000 | Tuition fees (subject lines) | Income |
| 4100 | Other charges (extra charge lines) | Income |
| 5000 | Teacher pay (salary and commission) | Expense |
| 5001+ | One account per expense category, created on first use | Expense |

## Posting rules

| Event (where it happens today) | Entry | Date |
| --- | --- | --- |
| Invoice issued — monthly `issueMonthly`, manual `createInvoice`/`markInvoiceSent` | Dr 1100; Cr 4000 (subject lines) and 4100 (extra lines) | Issue date |
| Draft invoice, reopened to draft, or deleted draft | No entry / entry removed | — |
| Payment recorded — `recordPayment`, `recordFamilyPayment` | Dr 1000 (centre) or 1050 (held by teacher); Cr 2100 | Received date |
| Money applied to an invoice — `allocate`, `applyCredit`, `applyAvailableStudentCredit` | Dr 2100; Cr 1100 (one entry per allocation) | Date applied |
| Payment cancelled — `cancelPayment` | Payment and its allocation entries removed (or reversed if the month is closed) | Cancel date if reversed |
| Teacher statement approved — `approveTeacherStatement(s)` | Dr 5000; Cr 2200 (statement gross) | Last day of the statement month |
| Statement correction — `adjustTeacherStatement` | Dr/Cr 5000 vs 2200 for the correction | Correction date |
| Teacher paid out — `settleTeacherStatement` | Dr 2200 (paid + kept); Cr 1000 (paid); Cr 1050 (kept from held money) | Payout date |
| Teacher hands money in — `recordTeacherHandover` | Dr 1000; Cr 1050 | Handover date |
| Expense recorded / edited / deleted — `actions/expenses.ts` | Dr 5xxx category; Cr 1000 / reposted / removed | Expense date |
| Old invoices marked PAID with no payment records (pre-ledger data) | Dr 1000; Cr 1100 for the unallocated part (backfill only) | `paidAt` |

Why payments and allocations are separate entries: credit is often applied weeks later, when the next invoice
is issued. Posting the allocation at the payment date would clear receivables before the invoice existed, and
"as at" balance sheets would be wrong.

Recognition basis is accrual (fees when issued, teacher pay in its service month), which matches the existing
monthly Profit & loss. The existing daily view stays as the cash view.

## Integration

- Posting runs **inside the same transaction** as the money write, so the ledger can never disagree with the
  records. Each posting is a few inserts; the existing serializable transactions already wrap these writes.
- New flag `accounting` in `src/config/features.ts`. Off = every sync is a no-op (threer-lab pattern), so a
  build without the module is unchanged.
- About 15 call sites: `tuition-billing.ts`, `student-accounts.ts` (5 functions), `actions/invoices.ts` (4),
  `actions/teachers.ts` (4), `actions/expenses.ts` (3).
- **Rebuild ledger** (owner action + script): deletes and reposts every open-period entry from the records.
  Used for the initial backfill and as a repair tool. Idempotent.

## Closed months

threer-lab never enforces closing. PIJ will:

- The owner closes a month after the accountant has checked it. Closed months never change.
- A later change to a closed month's record (a cancelled payment, an expense edit) posts a **reversal** dated
  in the current open month instead of rewriting the closed one. Staff workflows are not blocked.
- Rebuild ledger skips closed months.

## Screens

Reports gets an **Accounts** section (owner, plus a new `accounts.view` permission; teachers never):

- Profit & loss by period, with account lines
- Balance sheet as at a date
- Trial balance
- General ledger per account, each line linking to its invoice, payment, statement or expense
- Excel, CSV and PDF downloads through the existing export code
- Settings → Accounts (owner): close a month, opening balances, rebuild ledger

## Safety checks (tests)

1. Every posting rule above: correct accounts, balanced, right date.
2. Reconciliation, run against the QA fixture (~500 students):
   - Ledger P&L for each month = existing Profit & loss report for that month
   - 1100 balance = total still owed on issued invoices
   - 2100 balance = total unused student credit
   - 1050 balance = total money held by teachers (`heldByTeacher`)
   - Trial balance always balances
3. Cancel, reopen, delete and edit remove or reverse their entries; closed months stay unchanged.
4. Feature off: no journal rows written, all existing 237 tests still pass.
5. Concurrency: two issues for the same student-month still produce one invoice and one entry.

## Database change (needs approval)

Additive only, money stays `Float` (REVAMP_PLAN rule): `Account`, `JournalEntry` (index on source + sourceId),
`JournalLine`, `AccountingPeriod`, one permission `accounts.view`. No existing table changes. Record the scoped
exception in `AGENTS.md` before migrating.

## Phases and estimate

| Phase | Work | Estimate |
| --- | --- | --- |
| 1 | Schema, chart, posting core, the 15 hooks, backfill / rebuild, reconciliation tests | 1.5 days |
| 2 | Accounts reports and exports | 0.5–1 day |
| 3 | Month closing and reversals | 0.5 day |
| 4 | QA on the fixture, FSD update, deploy to Leo Production with migration + backfill | 0.5 day |
| | **Total** | **about 3 days** |

## Decisions needed before building

1. **Approve the database change** (four additive tables and one permission).
2. **Scope**: change request, or part of the 1+3 package? Leo's requirements did not ask for double-entry books.
3. **Leo's business type and opening balances**: sole proprietor or Sdn Bhd; bank balance and owner capital at
   the ledger start date. Without them the balance sheet shows movements only, not true balances.
4. **Ledger start date**: from the first record (full history backfill) or from a go-live month with opening
   balances. Recommended: go-live month plus opening balances, agreed with Leo's accountant.
5. **Closed months**: reversals dated in the open month (recommended) or block changes to closed months.
