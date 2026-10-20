# Student credit carry-forward — 17 October 2026

## Fix

Unused payment credit was present in the student account but neither invoice
issuance path allocated it. The invoice template also rendered gross fees only.

- Monthly invoice issuance and manual draft issuance now allocate existing credit
  inside their issuing transaction, oldest issued service month first.
- Partial invoice previews, print pages and prepared WhatsApp text show gross
  fees, applied payments/credit and the remaining amount separately.
- Original charges, cash receipts and teacher-held collections are unchanged.
- Drafts do not consume credit. Retrying a monthly invoice does not retroactively
  allocate later payments or duplicate allocations.
- Invoice, student account, payment receipt, report and dashboard caches refresh
  after allocation. No dependency or schema changes were needed.

## Verification

- `npm test`: 79 tests passed, including 7 credit regression tests.
- `npm run lint`, TypeScript check and local production build: passed.
- `node scripts/tuition-qa.mjs credit`: 11 real database cases passed against
  the guarded `bright_home_qa_20261015` database, using fictional records only.
- Cases: exact RM350 receipt against two RM150 invoices then RM150 next month;
  repeated issuance; full settlement and surplus next month; multiple receipts;
  oldest issued debt and skipped drafts; student isolation/no-credit; concurrent
  issuance; rollback; manual draft issuance; cent precision; stale preview.
- Browser: reviewed and issued one fictional next-month invoice through Monthly
  billing. Invoice summary, document preview and print page showed RM150 fees,
  RM50 applied and RM100 due. Account then showed RM100 unpaid and RM0 credit;
  payment history still contained one RM350 receipt. No console errors observed.
- Browser viewport override did not take effect in this runtime; this session
  verified the delivered desktop layout, not a mobile breakpoint.
- No WhatsApp messages were sent. Prepared text was checked on the local page.

## Approved correction

After the user explicitly approved, applied the existing RM50 credit to local
Invoice #3 through the existing idempotent `applyCredit` service. Guarded the
database host/name, student, invoice, original payment, amounts and active owner
before writing. Verified RM150 gross, RM50 applied, RM100 outstanding; the two
earlier invoices remain paid and the single original RM350 payment is unchanged.
No automatic backfill of other already-issued invoices was performed.

## Evidence

- `tuition-ux-review/qa-20261017-credit-invoice.jpg`: fictional end-to-end result.
- `tuition-ux-review/qa-20261017-credit-print.jpg`: printable balance rows.
- `tuition-ux-review/qa-20261017-viola-credit-fixed.jpg`: approved local correction.

Re-run database cases only with `node scripts/tuition-qa.mjs credit`; its target
guard prevents use on the developer's working data or Neon. It appends isolated
fictional fixtures rather than resetting the database.
