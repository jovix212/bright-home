# Tuition Centre Operations

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- Tuition-centre owners and authorised office staff manage student records, monthly billing, payments, teaching assignments, teacher remuneration and operational reports.
- Teachers use their own teaching, student workload and pay views. Separately authorised teachers may issue monthly invoices for explicitly assigned students.
- Owner/staff and teacher workflows have equal product and UX priority. Equal priority does not mean equal permissions or access to financial records.
- Parents currently receive invoices and receipts outside the application. Parent self-service is not an implemented capability or a confirmed commitment.

## Product Purpose

Support the tuition centre's operating cycle: set dated subject fees, enrol students, assign teachers, issue monthly invoices, record verified payments, reconcile collections and review teacher earnings.

Success means each authorised person can complete their work and understand the relationship between fees, money received, outstanding debt, unused credit, teacher earnings and funds still held by teachers. Records, printed documents and exports must agree.

## Positioning

This product record focuses exclusively on tuition-centre operations. It is not a product brief for the wider 3R module catalogue.

The existing mechanism connects month-based subject enrolments and effective prices with student invoices, teaching assignments and dated teacher pay rules. Student payments, invoice allocations, collection custody and teacher payouts are related but distinct records. No exclusive market advantage or competitive claim has been established.

## Operating Context

- Malaysian tuition operations use RM and Asia/Kuala_Lumpur dates. Subject fees cover primary Standard 1–6 and secondary Form 1–5.
- Initial setup covers organisation details, subject fees, students and enrolments, teachers and pay rules, teaching assignments and permissions.
- Recurring work includes reviewing and issuing monthly invoices, recording verified payments, checking arrears and credit, reconciling teacher collections, approving statements and recording completed payouts.
- Student and Teacher workspaces organise tasks while sharing the same identity, records and permission system. Switching workspace must not grant access or duplicate data.
- Reports support review in the application and export to Excel, CSV and browser Print / Save as PDF. Exports use the selected scope and period and include all matching rows rather than only the visible page.
- Issuing an invoice, recording a payment or marking a document sent does not itself send a message or transfer money. Current document sharing requires staff action outside the app.

## Capabilities and Constraints

### Current tuition capabilities

- Student contact records, dated subject enrolments, effective monthly subject prices and previewed advancement to the next school level.
- Personalised monthly invoice review and bulk issuance, permitted extras, manual invoices and printable invoice/receipt documents.
- Student payments, partial allocations, carried credit and payment receipts. Issuance applies existing student credit to the oldest issued debt in the same transaction; drafts are excluded. Original fees, amounts applied and outstanding balances remain distinct.
- Teacher profiles and subject tags, dated teaching assignments, salary or subject commission, approved statement snapshots, collection handovers and payout records.
- Reports for centre overview, enrolment demand, teaching workload, billing/collections, recorded fees/costs and individual teacher earnings, with six- or twelve-month trends where applicable.
- Owner, staff and teacher access with module permissions, individual teacher billing grants and server-side enforcement. Teaching assignments do not automatically confer invoice permission.

### Rules future work must preserve

- One monthly invoice per student and billing month. Issued prices and approved earnings retain their historical snapshots; corrections must be explicit.
- Month-based enrolment and assignment boundaries use an exclusive end month. Student inactivity, teaching dates and sign-in access have different effects.
- Commission uses normal subject fees and eligible enrolments, independently of parent payment timing. A dated arrangement chooses salary or commission; a hybrid or mid-month proration is not supported.
- Record received money once. Allocating credit, handing over collections or offsetting teacher-held funds must not create another payment or deduct funds twice.
- Teachers must not see another teacher's earnings or centre-wide finance. Report access and teacher-profile access are independent permissions.
- Preserve existing records, Float money fields and dependencies. Schema changes require specific authorisation under AGENTS.md; no dependency upgrades are authorised.
- Retain the existing Next.js, React, TypeScript, Tailwind, Prisma and Postgres implementation. Keep local Docker and deployed Neon environments separate; deployment and presentation exceptions remain governed by AGENTS.md.
- Client branding belongs in OrgSettings, not hardcoded components or database defaults. Eventual client infrastructure ownership remains with the client.

### Open or deferred decisions

- Public product name and any product-specific accessibility standard remain unconfirmed.
- Family accounts and cross-student credit allocation, parent self-service, automated bulk notification/delivery, attendance and external payment or e-invoice integrations are deferred rather than promised capabilities.
- Posted payment reversal/refund workflows remain to be designed. Reports of recorded fees and costs must not be presented as validated statutory accounts, formal P&L recognition or tax compliance.

## Brand Commitments

Organisation name, initials, logo, contact information and bank details are configurable organisation data. Do not make a particular centre's identity the product's permanent identity. The current source descriptor is `3R Technical Demo Portal` in `src/config/app.ts`; this init does not authorise changing that deployed wording.

## Evidence on Hand

- `src/config/features.ts`: enabled modules and their dependencies. Expenses and outreach also exist in this repository; they are supporting capabilities, not the focus of this tuition product brief.
- `src/lib/permission-registry.ts` and `src/lib/workspace-navigation.ts`: access definitions and task navigation.
- `src/lib/tuition-calculation.ts`, `src/lib/teacher-calculation.ts` and `src/lib/tuition-reports.ts`: calculation and reporting rules.
- `docs/TEACHERS_REPORTS_BUILD.md`, `docs/STUDENT_CREDIT_QA_20261017.md` and `docs/MODULE_REVAMP_QA_20261018.md`: build decisions, limits and historical verification records. These are not fresh verification of the current working tree.
- `docs/handbook/USER_HANDBOOK.md` and `docs/handbook/interactive/`: operating instructions and an interactive guide. The printable handbook predates later refinements; verify instructions against current source before reuse.
- `docs/tuition-ux-review/`: prior screenshots and QA artifacts. Check their date and correspondence with current code before treating them as visual truth.
- No verified testimonials, adoption numbers, performance benchmarks or compliance certification have been established for product copy.

## Product Principles

1. Give centre operators and teachers equally complete workflows within their own permissions.
2. Organise the product around real tuition tasks and explain the next action in the operating cycle.
3. Keep fees, cash, debt, credit, custody and earnings distinguishable and reconcilable across screens and documents.
4. Preserve history through dated rules, snapshots and explicit corrections.
5. Describe only delivered capabilities and verified results; identify deferred functionality honestly.
