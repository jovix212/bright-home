---
target: Leo proposed tuition interfaces in this chat, desktop-first; anchored on Student Account
total_score: 26
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 2
target_identity: "file:/Users/jovixtee/Project 3R/bright-home/src/app/(app)/students/[id]/page.tsx"
target_fingerprint: "sha256:708c0f13cec9131dec03f4411ac5329ec46ad350872d9a56ff860c48a0ef28c7"
target_path: /Users/jovixtee/Project 3R/bright-home/src/app/(app)/students/[id]/page.tsx
timestamp: 2026-11-02T07-18-21Z
slug: src-app-app-students-id-page-tsx
---
# Leo desktop UI review

Method: dual-agent (A: impeccable_assessment_a · B: impeccable_assessment_b). 2 November 2026. Desktop-first, as confirmed by the user.

The earlier proposal has a sound workflow direction, but it is not yet a complete, consistently friendly desktop interface. Keep the contextual editing, one Student Account, one payment editor and the Students/Teachers workspace switch. Refine hierarchy, visible transaction scope and consistent navigation. A replacement brand or decorative redesign would add little value.

## Design health of the earlier proposal

This is a provisional design assessment, not a usability-study result or accessibility certification. It covers the five earlier AI mockups, the original clickable planning prototype, the local implemented Account capture and relevant current source. It is not a fresh authenticated production audit. The new proposal below has not been assigned a new heuristic score.

| Heuristic | /4 | Main reason |
| --- | ---: | --- |
| Visible system status | 3 | Dates and preview states are clear; selected billing scope is weak. |
| Familiar language | 3 | Tuition language fits; invoice/receipt and applied/settled need care. |
| Control and freedom | 3 | Contextual cancel and draft safeguards are good. |
| Consistency | 2 | Workspace switch placement and document/control names vary. |
| Error prevention | 2 | Some policy copy implies a decision that has not been made. |
| Recognition over memory | 3 | Task groups help; payment review figures can leave the visible area. |
| Efficiency | 2 | Batch intent is good; the pictures do not prove fixture-scale task efficiency. |
| Minimalism | 3 | Calm visual language; contact column and equal-weight totals weaken Account. |
| Recovery | 3 | Existing source protects drafts and receipt results; images omit most error states. |
| Help | 2 | Useful finance notes; broader task help remains visually unresolved. |
| **Total** | **26/40** | **Good foundation; targeted improvement needed.** |

## What works

- Each task has a clear owner: Students for the person and enrolments; Billing for charges/documents/payments; Teachers for teaching/setup/pay; Reports for analysis.
- Fees, received cash, credit, earnings and teacher-held funds remain distinct. Preserve this even when simplifying the layout.
- Contextual editors reduce repeated searches and navigation. Existing save protection, focus return, payment result and actual receipt behavior are valuable and must survive visual changes.

## Four priorities

1. **P1 — Put transaction scope beside the committing action.** In the original 1280×720 prototype, payment Save stayed visible while a later child allocation and verification totals were below view. The billing picture did not show the selected-family count and amount next to Review and issue. Use a persistent review summary and explicit whole-group selection. Suggested work: Impeccable layout/shape.
2. **P1 — State policy uncertainty honestly.** The earlier billing image combines “Fee policy awaiting confirmation” with “No attendance adjustment required.” That implies a settled outcome. Say that attendance has not changed the preview amount and that charging policy is unconfirmed. An issued-invoice follow-up note must not look like a final-fee editor. Suggested work: Impeccable clarify.
3. **P2 — Make Account serve the collection task.** The implemented Account dedicates a permanent column to sparse contact details, gives four figures equal weight, and makes payment look secondary while Mark inactive is prominent. Use compact contact details, a clear outstanding balance, primary Record payment and secondary lifecycle actions. Keep every financial basis and history link. Suggested work: Impeccable layout/typeset.
4. **P2 — Use one shell and one state vocabulary.** Keep the pill in the accepted shell, use one counted billing-state control, and give Reports/Settings singular destinations. An optional pinned-label desktop mode can help occasional staff; it is a proposal to assess, not approval to replace the existing rail. Suggested work: Impeccable distill/clarify.

## Cognitive load and trust

Assessment A found moderate cognitive load: three of eight checklist areas need work—hierarchy, repeated choices and remembering payment verification while scrolling. The highest-risk emotional point is confirming a financial action. Visible scope, protected previews and an honest result/receipt provide reassurance. Avoid a new confirmation step for every ordinary edit; reserve protected focus for financial review and changes with real consequences.

Finance operators need fast access to debt and payment with visible batch scope. New staff need stable names and explicit distinctions between invoices and payment receipts. Keyboard/low-vision users need actual zoom/reflow, focus and announcement checks; the pictures cannot prove these.

## Whole-system recommendation

| Area | Keep / refine |
| --- | --- |
| Students and setup | One saved student identity, compact contact header, Subjects & classes and Account. Resume staged setup; never replay an ambiguous create blindly. Attendance appears only when delivered. |
| Billing and payment | Monthly billing / Documents / Payments have separate jobs in one shell. Resolve exceptions in context, retain drafts/selection, show whole-group scope, and use the canonical payment/credit services. |
| Teachers | One teacher identity/setup flow; Teaching / Pay & settlement / Setup. Add Month/Year earnings comparison and exact-month drill-down. Earned pay and custody remain distinct. |
| Reports | One shared destination, distinct report questions, visible date/filter basis and matching full exports. With sparse history, lead with known data; retain useful charts/matrices when history supports them. |
| Expenses | One filtered total/list and one reusable contextual editor, including category/date/method/receipt. Closed-list state needs an obvious Record expense action. |
| Today and Settings | Today orders real permitted tasks, without repeating an analytics dashboard. One Settings destination with complete local categories and role boundaries. |
| Attendance and parent documents | Future role-specific flows, not extra Parents administration. Phone identifies confirmed recipients; private authorization controls child scope. No public phone-only lookup. |

## Revised desktop proposal

Open comparison.html for the five comparisons and the extra payment frame, or index.html for the review prototype. Everything is fictional and isolated from the application.

- **Billing:** counted Needs review / Ready / Issued states, disabled incomplete groups, one checkbox per complete family and visible selected children/amount. Family grouping and monthly overrides are explicitly future concepts.
- **Student Account:** compact contact details, clear outstanding debt, original issued/applied/credit figures and one dated activity area. Drafts remain visible but excluded from debt.
- **Payment:** one native side editor; student/invoice identity, received amount, allocations, unused credit and remaining debt can be reviewed beside commit. Reference entry is secondary. Sample completion explicitly says no real records changed.
- **Teacher Year:** Jan–Dec comparison, provisional current month, future exclusion, incomplete amounts distinct from zero, and known subtotal distinct from a complete total. This is an added overview; the earlier settlement detail remains.
- **Reports:** useful scoped demand and available history replace the large empty historical area in this particular sparse-data example.
- **Expenses:** populated list plus the same contextual entry grammar, retaining the actual field set.

The optional pinned-label shell and new layout are review candidates only. No permanent application DESIGN.md, navigation contract or implementation gate was changed. The independent finish review requested four P2 fixes: first-viewport Billing action placement, one selection state, child/mobile search and retained workspace on shared pages. They were fixed in one batch and checked in the browser. finish-verdict.md scores all four resolved and returns ship at that four-fix proposal scope. This is not whole-application approval or a new heuristic score.

## Mechanical findings and limits

The original scan covered six curated TSX targets and the original HTML prototype. It found three warnings in the prototype: two dialog-padding warnings disproved by padded inner sections and one Geist-font warning that is not a demonstrated usability problem in an operations tool. Source-only TSX scans returned zero findings; that is not a rendered accessibility pass.

Assessment B measured one low-contrast caption token in the original prototype (#8593a0 on white, 3.14:1) and a control-border pair needing review. The revised candidate uses darker secondary text and a separate control-border token. The new prototype's one detector run recorded six warnings; functional tiny text, hierarchy and colored shadow were adjusted. Geist is retained deliberately. Raw scans are archived; there is no claim that a repeated detector run returned zero. The comparison gallery scan has two warnings: its initially empty image viewer is populated before opening, and the deliberately retained Geist font. Neither establishes a visible broken image or a reason to change the operational typeface.

No mutable browser overlay was injected: the supported CUA evaluation is read-only. Evidence is the CLI scan, read-only browser observations, source and actual browser captures. Two independent assessments were kept separate until A finished. The new proposal received a separate fresh finish review. This is not a production financial/security audit or a cleared UI-06 calculation review.

Absence charging, lesson denominators, billing timing, sibling credit sharing and attendance-based teacher earnings remain unresolved. No financial history, app source, schema, data, access grants, deployment or parent links changed. Announcements remain outside scope. No new UI library or skill import is required to adopt this direction.
