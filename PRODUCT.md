# Tuition centre system

<!-- impeccable:product-schema 1 -->

## Platform

web

## Scope of this record

This record describes the client delivery for Pusat Tuisyen Integriti Jaya ("Leo's centre"), built on branch `codex/leo-earnings-periods` and presented on Leo's Production deployment. `dev` and `main` still hold 3R's technical demo portal, which uses a different descriptor and keeps Outreach switched on. Merging this branch into them would change the demo, so that is a separate decision. Expenses exists here as a supporting module; Outreach is switched off for this delivery.

## Users

- **Centre owner (shown as "Super Admin") and office staff** keep student records, run monthly billing, record payments, chase unpaid fees, set up teachers and pay, approve statements, record payouts and read reports. They are centre operators, not accountants or technical users.
- **Teachers** mark attendance for their own classes, read and write remarks on the students they teach, and see their own students, headcount and pay. A teacher can be separately granted billing for assigned students or the "See unpaid months" view of them. Teaching a student does not grant billing access.
- Owner/staff and teacher workflows have equal product and UX priority. Equal priority does not mean equal permissions or equal access to financial records.
- **Parents** do not sign in. When the centre switches the feature on, a parent can open a private, revocable family link (no password, expires after 12 months) that shows their children's invoices and receipts for the last 12 months, with Print / Save as PDF. Parent self-service beyond that is not built.

## Product Purpose

Run the centre's monthly operating cycle in one place: register students, keep their subjects and dated fees, assign teachers, record classes and attendance, issue monthly invoices, record payments, follow up unpaid fees, approve teacher pay and record payouts, then review results.

Success means each person can finish their day's work without help, and can see how fees, money received, unpaid balances, unused credit, teacher pay and money still held by teachers relate. Records, printed documents and exports must agree.

## Positioning

Built to Leo's reviewed requirements (3 Nov 2026) as a 3R "1+3" client delivery, not a general tuition SaaS. The mechanism ties month-based subject enrolments and dated fees to monthly invoices, teaching assignments, attendance and dated teacher pay rules. Student payments, credit applied to invoices, money handed over by teachers and teacher payouts are related but separate records. No exclusive market advantage or competitive claim has been established.

## Operating Context

- Malaysian tuition centre, single branch. Money in RM, dates in Asia/Kuala_Lumpur. Students run from Standard 1–6 through Form 1–5. Payment methods: bank transfer, online banking, DuitNow, cash, TNG and other.
- Students may have a Chinese name alongside their main name. Families are grouped by parent mobile number.
- Each workspace opens on **To settle**, a to-do page built from live records with one line per job and its fix button. The menu shows how many items are waiting. Staff land on Students → To settle; teachers start on their own Today page.
- Recurring work: review and issue monthly billing, record payments, chase unpaid fees by age, mark attendance, approve teacher statements (check → approve → record payout) and read reports.
- Initial setup: organisation details, logo and bank details, subject fees, teachers and pay rules, teaching assignments, permissions, then students (typed in or imported from Excel).
- Reports can be reviewed in the app and exported to Excel, CSV and PDF, plus browser Print. Exports follow the selected filters and period and include every matching row, not just the visible page.
- Issuing an invoice or recording a payment never sends a message or moves money. Sharing a document with a parent is a staff action outside the app, or through the family link.

## Capabilities and Constraints

### Current capabilities

- Student master profile (student ID, Chinese name, birth year, school, form, Telegram, address, registration date, marketing permission) with eight lifecycle statuses. Each status change records a date, reason and author. Nothing is deleted.
- Duplicate suggestions when registering or importing. They never merge records automatically.
- Excel student import: template, preview with row errors and likely duplicates, then import of valid rows only.
- Dated subject enrolments and fees with fee change history. Previewed advancement to the next school level.
- Monthly billing with families grouped, balance after each invoice and one confirm step. Extra charges, manual invoices, printable invoices and receipts. An issued invoice is labelled **Unpaid** until settled.
- Payments with partial allocation and carried credit. Issuing applies existing credit to the oldest issued debt in the same transaction; drafts are excluded.
- Unpaid fees with ageing by service month and Record payment on each row.
- Classes and attendance (Present / Late / Absent / Excused) with replacement teachers.
- Teacher profiles, subject tags, dated assignments, salary or per-student commission, approved statement snapshots, collection handovers, payouts and bulk approval of ticked statements.
- Teacher student headcount (start + new − left = current) with a drill-down to the actual students.
- Remarks between teachers and staff, with read/unread status. Teachers without billing access get a remarks-only student page.
- Reports: overview, enrolment, workload, billing and collections, teacher earnings, and a management **Profit & loss** with daily, monthly and yearly views.
- Audit trail with old → new values and reasons, a sign-in log, lockout after five failed sign-ins, inactivity sign-out and a 10+ character password policy.
- Owner, staff and teacher access with module permissions and individual grants, enforced on the server.

### Rules future work must preserve

- One monthly invoice per student and billing month. Issued prices and approved earnings keep their historical snapshots; corrections must be explicit.
- Month-based enrolment and assignment boundaries use an exclusive end month. Student status, teaching dates and sign-in access have different effects and must be labelled as such.
- Commission uses normal subject fees and eligible enrolments, independent of when parents pay. A dated arrangement is either salary or commission; hybrid pay and mid-month proration are not supported.
- Record received money once. Applying credit, handing over collections or offsetting money a teacher holds must not create another payment or deduct funds twice.
- Teacher pay is counted once, in Teachers. It is never copied into Expenses.
- Teachers never see another teacher's pay or centre-wide finance. Money history on a student is shown only to finance or audit roles.
- Nothing is deleted from a student's history; leaving and returning reuse the same record.
- Preserve existing records, Float money fields and dependencies. Schema changes need specific authorisation under AGENTS.md; no dependency upgrades are authorised.
- Keep the existing Next.js, React, TypeScript, Tailwind, Prisma and Postgres stack. Keep local Docker, QA and deployed Neon databases separate.
- Client branding is organisation data in OrgSettings, never hardcoded in components or database defaults. Infrastructure ownership transfers to the client at handover.

### Known limits

- PDF downloads print characters outside Windows-1252, such as Chinese names, as "?". Excel and CSV keep them.
- Families are grouped by parent mobile, so a mistyped number links the wrong family.
- The five-failure lockout can be deliberately triggered against another user's email.

### Deferred or rejected (do not present as available)

- Deferred: Email, Telegram and WhatsApp API sending, announcements and reminders; payment gateway; multiple branches; online registration; commission on cash collected, per class or per replacement; automatic proration, sibling discounts and refunds; class timetable; admin 2FA; reversal/refund of posted payments.
- Not built: one family invoice covering several children (the family link already shows all children's documents).
- Rejected: promises of unlimited users, zero downtime or running five years without a maintainer.
- The Profit & loss is a management view. It must not be presented as statutory accounts, formal revenue recognition or tax compliance.

## Brand Commitments

- The product descriptor is "Tuition centre system", set in `src/config/app.ts`. The centre's name, initials, logo, contact details and bank details are organisation data in Settings. No logo shows until the centre uploads one.
- On-screen wording is plain operator language. Use "Unpaid" (not "Sent"), "Invoices & receipts", "Extra charges", "To settle" and "Record a payment". Avoid jargon such as allocation, offset, explicit adjustment and remuneration. Billing errors say what is wrong and where to fix it.
- Months read "Nov 2026" or "November 2026", and dates read "1 Aug 2026", never raw "2026-11".

## Evidence on Hand

- `../pusat-tuisyen-integriti-jaya/discovery/final-requirements-20261103/`: Leo's source requirements, the reviewed scope and the traceability matrix.
- `../pusat-tuisyen-integriti-jaya/discovery/implementation/BUILD_STATUS_20261104.md`: what is built, what is deferred or rejected and why, the usability revamp, and suggested next steps.
- `../pusat-tuisyen-integriti-jaya/discovery/ui-proposal-20261104/`: the agreed workspace design behind the revamp.
- `docs/handbook/USER_GUIDE.html` and `docs/handbook/Staff_User_Guide.pdf`: the current staff guide (5 Nov 2026), with day-mode screenshots.
- `docs/LEO_PRODUCTION_20261022.md`: the Production deployment record and rollback notes.
- `docs/qa/leo-build-*` and `docs/tuition-ux-review/`: dated QA captures. Check their date against current code before treating them as visual truth.
- Fictional QA data only (517 students, 15 teachers; clean reset via `scripts/leo-clean-demo.ts`). Leo's real data has not been imported yet.
- No testimonials, adoption figures, performance benchmarks or compliance certification exist for product copy.

## Product Principles

1. **Usable without training by non-technical staff.** Each workspace opens on what is waiting, each screen offers one clear next action, and wording is the centre's language, not accounting or software jargon. If staff find something hard to use, fix the flow rather than adding instructions.
2. Give centre operators and teachers equally complete workflows within their own permissions, with no menu items that lead to dead ends.
3. Keep fees, cash, unpaid balances, credit, money held by teachers and teacher pay distinguishable and reconcilable across screens, documents and exports.
4. Preserve history through dated rules, snapshots, audit records and explicit corrections. Nothing silently changes or disappears.
5. Describe only delivered capabilities and verified results; name deferred work honestly.
