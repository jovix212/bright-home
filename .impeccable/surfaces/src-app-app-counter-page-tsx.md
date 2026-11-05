---
version: 1
slug: "src-app-app-counter-page-tsx"
primary_target: "src/app/(app)/counter/page.tsx"
related_targets: []
---

# Counter (staff home)

**Mode:** Operate. Code-led build. The first surface of the revamp (critique 2026-11-05, 25/40).
**Audience and job:** front-desk staff (e.g. Nur Liyana) at a shoplot tuition centre, with parents arriving after school to pay cash, DuitNow or TNG. Job: find the family, see what each child owes by month, take the money, give a receipt, all in 3 actions. Secondary: see who owes 2+ months, and what was taken today.
**Content and proof:** live records only. The family is grouped by parent mobile (familyKey); unpaid months per child come from invoiceBalance; daily takings come from StudentPayment receivedAt. No invented figures.
**Constraints:** PRODUCT.md rules (record money once, credit applied oldest-first, issuing never sends anything), Float money, no schema change, no new dependency, permission-filtered (account.manage to take payment). The new IA is Counter / Month / Records for staff, replacing the Students/Teachers workspace switch over the course of the revamp.
**Unresolved:** (1) whether the shell (rail, tokens, type) switches app-wide when the Counter ships or only on the Counter first; (2) lunar dates need a correct conversion, otherwise drop them; never show wrong ones; (3) public holidays need an agreed source list (Malaysia/Selangor 2026) before any day is marked red for a holiday; Sundays are always red; (4) the Month and Records surfaces come next.

## Direction contract

THESIS: The centre runs on a month, so the Counter sits under this week's calendar. The family at the desk is the work, and the dated week is its frame. It refuses the category default of a teal sidebar plus stat-tile row plus card grid.

OWN-WORLD: The free kedai/bank wall calendar in two-colour print. Paper white ground; calendar red #d71920 for Sundays, holidays and money owed only; ink #111 for type and 1–2px rules; almanac blue #1d4fa0 for actions and focus; grey #737373 for secondary text. Archivo with its width axis: condensed 800 numerals for days and money, regular for UI. Square corners, rules instead of shadows and cards, a red month tab at the top of the rail.

STORY: Staff see today in the week, type who's at the counter, read each child's owed months circled in red the way a date is circled on a calendar, take the full balance with Cash preselected, and print or WhatsApp the receipt. They leave knowing today's takings and who still owes 2+ months.

FIRST VIEWPORT: Left rail of 232px: red "NOV 2026" tab, IJ mark, then Counter, Month ("4 to settle" in red), Records, and Settings/Night mode/user at the foot. Main area: "Counter" title with the date and "RM x taken this week" on the right; a 7-day week strip (2px ink top rule, 60px condensed day numerals, today outlined, Sunday red, takings under past days); a 56px "Who's at the counter?" search with a blue focus ring; below it a two-column grid: the family slip (parent, phone, children; per child Sep/Oct/Nov with owed months hand-circled in red; still owes per child; family owes RM at 40px red) and a Take payment panel of 420px (amount prefilled to the full balance, oldest first; Paid by segmented control with Cash selected and remembered; Received today / Another day; "A teacher took this money" checkbox; blue primary "Take RM x · print receipt", secondary "WhatsApp receipt"). Under the slip: "Owe for 2 months or more" rows.

FORM: Wall Calendar, position 1 on the ordered grounded list (kedai/bank wall calendar). Chosen as IMPECCABLE'S PICK over the dealt Kopitiam Price Board. Signature move: the dated week strip with daily takings, plus owed months circled in red. seed:0965abd0d65335dc

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
