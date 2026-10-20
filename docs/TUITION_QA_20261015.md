## Unified teacher identity review

The manual teacher/login selector has been removed. Teachers owns creation,
optional sign-in, profile editing and invoice permissions. Users opens the same
record. Existing incomplete Teacher users have a finish-setup path.

Final validation: 61 automated tests, 11 real QA database checks (rolled back),
lint, TypeScript and full build passed. Browser coverage includes creation,
legacy setup, Users navigation, own-teacher sign-in, another teacher denied,
report permission redirect, paginated bulk billing selection/search, draft reset
across teacher/month changes, 375px access forms and 768px cross-module layouts.
No local student, invoice, account or teacher data was modified. One future-month
offline teacher was created only in the isolated QA database during browser QA.

See `TEACHER_IDENTITY_REVIEW_20261015.md` for findings, source locations and scope.
Evidence: `tuition-ux-review/qa-20261015-unified-teacher-setup.jpg`,
`tuition-ux-review/qa-20261015-unified-teacher-users.jpg`,
`tuition-ux-review/qa-20261015-unified-teacher-mobile.jpg`.

## Teachers / Reports layout regression follow-up

- Reproduced four 108px metric cards at a 768px viewport with the sidebar expanded.
  The old breakpoint used viewport width rather than available content width.
- Metrics now use the operations page's content container: one column on small
  mobile, two from 460px of content, four from 920px. No orphan three-plus-one row.
- Forms use minimum readable field widths and wrap within their container.
  Table cells retain readable widths/padding; wide tables and charts scroll locally.
- Verified populated QA data (500 enrolled students, 15 teachers), empty dev
  Teachers, teacher detail/pay rules, all five report categories on mobile,
  report month submission, and navigation expanded/collapsed. Checked 375, 768,
  1024 and 1280px viewports; no document-level horizontal overflow in these checks.
- Linked screen smoke checks at 768px: teaching assignments, monthly billing,
  students and expenses. No document overflow.
- Confirmed delivered styles; moved stale QA dev cache to a temporary backup and
  rebuilt it when it retained the intermediate three-column rule.
- Validation: lint, TypeScript, production build and all 53 tests passed.
  Browser QA used the supported local dev runtime. A production-runtime local
  attempt was stopped: its existing DB adapter deliberately disables Docker's
  WebSocket routing under NODE_ENV=production. No DB routing changes were made.
- Added a mandatory shared-layout regression gate to AGENTS.md and recorded
  observation 49 so navigation changes cannot be signed off on sidebar-only QA.
- Evidence: `tuition-ux-review/qa-20261015-teachers-responsive-expanded.jpg`,
  `tuition-ux-review/qa-20261015-reports-responsive-expanded.jpg`,
  `tuition-ux-review/qa-20261015-reports-responsive-mobile.jpg`.

# Tuition UI repair and functional QA — 15 October 2026

The normal dev preview is http://localhost:3015. Its existing records were preserved: **2 students, 1 invoice**. Mutating QA used a separate Docker Postgres database, `bright_home_qa_20261015`, and http://127.0.0.1:3016, with fictional records. Nothing was deployed.

## Repairs

- Rebuilt the stale dev cache. The live stylesheet had no sidebar rules, despite the new component being present; collapse changed its state without changing its width.
- Capped month/year selectors at 224px and exact-date selectors at 288px, allowing them to shrink inside narrow containers. Exact dates use abbreviated month names.
- Kept student rows as cards until the desktop columns have enough space. Billing tables scroll inside their containers, and the mobile fee table can scroll past the subject column.
- Moved invoice dates into an expandable section above the roster. The batch action stays at the top of the scrolling workspace and does not cover those fields.
- Added an explicit operation lock throughout fee review and invoice issuance, including all groups in a large batch.
- Corrected invoice/receipt month and payment-reference labels to use the billing month, with the issue month retained as the fallback for legacy invoices.
- Future enrolments show the fee effective at their start month.

## Verified results

| Check | Result |
|---|---|
| Desktop navigation | Expanded 220px → collapsed 56px → expanded; one active destination |
| Mobile navigation | Drawer opens/closes and closes after following a link |
| Responsive layout | Students, monthly billing, subject fees and expenses checked on mobile; 320px checks also covered outreach date controls. Student columns checked at 768px and 1024px; desktop billing checked at 1280px. No overflow outside the page container or date controls |
| 500-student review | All 500 ready students selected across 20 pages; parent search and page changes preserve selection |
| Batch issuance and recovery | October completed to 500 after continuation; a fresh November job completed all 500. Exactly 500 distinct students/invoices in each month, with no duplicate monthly charges |
| Extras | Incomplete entry rejected; RM10 × 2 saved as a RM20 miscellaneous line |
| New student | Starts with zero subjects; two explicitly assigned December subjects create two lines totaling RM135 |
| Status and contact editing | Inactivity survives a contact save; reactivation permits subject assignment |
| Subject editing / prices | Name and code save; December BM price RM65 persisted while September price RM60 and already-issued descriptions/amounts stayed intact |
| Invoice / receipt | November invoice issued in October shows November; marking the fictional invoice paid produces a receipt and working print view |
| Expense / dates / export | RM187.50 saved; date range applied; leap day clamps when changing to a non-leap year; optional date clears; downloaded filtered workbook contains the expected vendor and amount |
| Teacher access | Granted fixture teacher sees its 25 configured students and no owner settings; unassigned record is denied; teacher without a grant has no monthly link and is redirected when opening the route |
| Automated / build | 35 tests, lint, TypeScript and production build passed |

SQL checks found **1,001 invoices**: 500 in October, 500 in November and one personalised December invoice. Their stored items total **RM210,155**, including the RM20 extra and RM135 December invoice.

## Local QA tooling

`node scripts/tuition-qa.mjs dev` starts the isolated preview with its own `.next-qa` build directory. `seed` only populates an empty, explicitly guarded local QA database; it refuses the normal dev or a remote database. Do not rerun it against the retained QA dataset. The initial fixture contains 500 active students, one inactive student and 15 teachers; this session added one student through the UI.

This verifies the local application and existing access policies. Neon deployment, WhatsApp delivery and payment-gateway integration were outside this QA pass. Bulk document delivery remains deferred as previously requested.

![Desktop billing](tuition-ux-review/qa-20261015-monthly-desktop.png)

![Mobile billing](tuition-ux-review/qa-20261015-monthly-mobile.png)

## Enrolment-month correction

Monthly billing now filters its roster, count, pagination and review batch by subject enrolment dates. A student starting October 2026 is absent from September and present in October; verified against the existing local enrolments without changing data. Issued monthly invoices remain visible if enrolment dates subsequently change. Students without any subject assignments have a separate setup notice. Boundary, re-enrolment-gap and pre-start billing regressions pass; the suite now has 38 passing tests, with lint and TypeScript also passing.
# Teachers, student accounts and Reports — 15 October follow-up

## Sidebar hover follow-up

- Desktop starts as the 56px icon rail. Native hover expands to 220px, with
  the existing 240ms transition; leaving returns to the rail. Desktop hover
  devices do not show a redundant toggle. Keyboard link focus reveals labels.
- At 375px the explicit tap toggle remains; a tap outside the 220px drawer
  closed it. Temporary viewport override was reset. Lint/type checks passed.
- Verified delivered CSS after refreshing the identified stale `.next/dev`
  assets. Previous cache was moved to a temporary backup, not deleted.
- Hover proof: `docs/tuition-ux-review/qa-20261015-sidebar-hover-open.jpg`.

- 53 automated tests passed, including all 38 existing regressions. Lint,
  TypeScript and the full production build passed after the new modules.
- Applied additive migration only to `bright_home_dev` and the separate
  `bright_home_qa_20261015`. Saved a dev backup before migration. QA baseline
  history was repaired only after Prisma diff confirmed the prior schema match.
- Local dev records preserved: 2 students, 1 invoice, no fictional teacher or
  payment records. QA fixtures remain in the separate database only.
- Financial integration checks passed: RM150 split over two RM100 invoices;
  overpayment credit; credit applied without new cash; duplicate/retried credit
  submission; direct-to-centre payment excluded from held funds; rejected writes
  roll back atomically; parallel payments cannot over-allocate an invoice;
  teacher writes denied; legacy paid invoices remain settled.
- Approved September teacher snapshot stayed RM4,216 after later rule changes;
  historical setup changes were blocked. October browser approval and settlement
  preserved gross earnings RM4,216, after RM50 handover left RM100 held; payout
  recorded RM4,116 with RM100 collection offset. Later QA integration runs add
  further explicitly labelled fictional receipts, so current held balance changes.
- Browser payment: QA Student 002 received RM450 via teacher-held TNG, cleared
  two RM210 invoices, and retained RM30 credit. Student view contains no teacher
  salary/commission figures.
- Bulk teaching assignment: selected 500 matching BM enrolments across ten
  pages; retained 500 selections on page 2. Cleared selection, then transferred
  one enrolment from November without changing October assignments or payouts.
- Excel download verified: 1,500 enrolments, 500 distinct students and report
  metadata. Filtered CSV verified: 34 BM enrolments for QA Teacher 01 only.
  Printable report contains all rows; native PDF saving itself was not automated.
- Teacher self-service shows own records, no management controls/centre reports.
  Another teacher's direct profile URL renders the unavailable-record page;
  centre Reports redirects to own workspace. Export guard unit tests cover the
  same scope and independent export permission. Direct forbidden API navigation
  was blocked by the browser tooling, so that HTTP status was not claimed tested.
- Phone QA at 375px: document width stayed 375px; metric grid remained two
  columns; the 740px teacher table scrolled within its 285px panel. Temporary
  viewport overrides were reset.
- Screenshots: `docs/tuition-ux-review/qa-20261015-reports-built.jpg`,
  `qa-20261015-teachers-built.jpg`, `qa-20261015-teachers-mobile-built.jpg`.
- Dev restarted on port 3015 with current models. No deployment, Neon migration,
  dependency change, data reset, or outbound parent messages.
