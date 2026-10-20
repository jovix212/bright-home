# Teachers and Reports — build record

Authorised 15 October 2026. Local development only; no deployment or dependency upgrades.

## Agreed rules

- Commission is per monthly subject enrolment: percentage of normal subject fee or fixed RM per student. Discounts and parent payment timing do not reduce teacher earnings.
- A dated pay arrangement chooses salary OR commission. No assumed hybrid or mid-month proration. Assignment boundaries are month based; end month is exclusive, matching existing enrolments.
- One teaching assignment per enrolment per month. Existing teacher billing access is a separate permission and relationship.
- Approved statements retain their student, fee, rule and total snapshots. Subsequent corrections must be explicit; never silently recalculate approved earnings.
- Student debt and unused credit remain distinct balances. A payment is recorded once; invoice allocation and custody movements are separate.
- Deduct only verified funds still held by the teacher. Direct centre payments and handovers do not get deducted twice. Salary offsets are not a second expense or a second student payment.
- Preserve legacy paid invoices as settled history without manufacturing new cash receipts.
- Reports use the same filtered data for screen, Excel, CSV and printable PDF. Label recorded fees/costs honestly; formal P&L recognition remains unconfirmed.
- Teacher own views never expose another teacher's earnings or centre-wide financial reports.

## Implementation checklist

- [x] Additive schema and guarded local migrations
- [x] Teacher profiles, pay rules and bulk dated subject assignments
- [x] Monthly/annual teacher workload, drill-down and approved statements
- [x] Student payments, allocations/credit and teacher custody reconciliation
- [x] Reports, trends, setup gaps and full filtered exports
- [x] Navigation, permissions and module extraction manifest
- [x] Regression tests, local build, functional and responsive browser QA

Verified: 53 automated tests, lint, TypeScript and production build passed.
Real local Postgres checks cover financial atomicity, allocation races,
permissions, credit retries, legacy paid compatibility and statement snapshots.
Browser checks used the separate 500-student/15-teacher QA dataset. Downloaded
Excel contained all 1,500 enrolments; a filtered CSV contained exactly the 34
matching teacher/subject rows. PDF print-view rendering was checked; native
Save as PDF file output was not automated.

## Confirmed payment allocation

Payment allocation suggestion: explained with September RM100 + October RM100,
payment RM150. User confirmed oldest month first, with editable allocation
before saving. Updated 17 October: monthly/manual invoice issuance automatically
allocates that student's existing credit to the oldest issued debt in the same
transaction. Finance staff can also explicitly apply existing credit to an
already-issued invoice without recording a new payment.

## Later roadmap

Family accounts/payment allocation, parent download portal, attendance,
WhatsApp, iPay88, e-invoice/integrations and CP58/accountant review.
Bulk delivery for 500 students is explicitly deferred until the user prompts.

## Review flow in local dev

1. Teachers → Add teacher. Choose subject commission or monthly salary and,
   optionally, enable sign-in in the same form. The account is created and
   connected automatically. Users opens that same teacher record. Existing
   incomplete accounts appear under Finish existing teacher setup; no manual
   login selector is used. Manage sign-in and invoice permissions from the
   teacher’s Sign-in & billing section.
2. Teacher → Pay rules. Set dated percentage/fixed rules in the subject/form
   table; use multi-row fill to avoid editing every price separately.
3. Teachers → Assign students in bulk. Filter by subject/form/month. Select all
   matching enrolments across pages, then choose the teaching teacher.
4. Teacher → Subjects & students / Yearly trend. Counts link to the matching
   student roster. One student taking several subjects is counted once in the
   unique student total and separately for each subject enrolment.
5. Student → Student account → Record payment. Review oldest-first allocation,
   adjust if needed, and choose centre-held or teacher-held funds. Overpayments
   remain credit and are applied when the next invoice is issued. Use Apply
   existing credit to allocate credit to an already-issued invoice explicitly.
6. Teacher → Collections. Record only verified handovers. Teacher → Statement:
   review and approve earnings, then record the completed payout and offset.
7. Reports → choose section/month/scope. Export Excel/CSV or open PDF / Print.
   Screen pagination never limits exported rows.

New staff permissions are not granted automatically. Owner can grant the
appropriate teacher/report/payment permissions through the existing user admin.
Teaching assignments and invoice permissions are managed separately.

## Current boundaries

- Month-based assignments only; no mid-month splits, attendance proration or
  salary/commission hybrids have been assumed.
- Approved earnings have explicit corrections; settled statements remain locked.
  Posted student payments are immutable in this version; payment reversal/refund
  workflows remain to be designed before production use.
- Carried credit is visible and can be applied explicitly. New invoice issuance
  automatically allocates it to that student's oldest issued debt. There is no
  transfer of credit between family members.
- Subject enrolment end months govern teacher counts. Archiving a student
  profile is separate from ending their dated subject enrolments.
- PDF is browser Print / Save as PDF. It is not an external PDF API integration.
- User-entered local students/invoices were preserved. Test profiles, payments
  and statements were created only in the separate fictional QA database.
