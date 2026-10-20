# Student / Teacher workspace switch — 16 October 2026

Implemented the approved horizontal pill in the existing sidebar. Icons and
labels sit inside a rounded track; the selected background slides left/right
over 240ms. Minimized navigation retains the selected icon. Desktop hover,
keyboard focus, Escape, outside dismissal and the mobile tap drawer remain
available. Reduced-motion styles disable the transitions.

Student operations contains monthly billing, students, invoices/receipts and
student reports. Teacher management contains teachers, permitted bulk teaching
assignments and teacher reports. Existing teacher details still owns subject
counts, pay rules, statements and collections. Centre tools/settings remain shared.
The switch reorganizes navigation, never roles, accounts, records or permissions.

The rail reserves 64px at every viewport. Expanding to 256px overlays the page
without reducing its available width. No module content or summary grid is resized
by the sidebar transition.

## Verification

- 72 automated tests pass, including 11 new navigation/access/restoration cases.
- Lint and final production build pass; the build includes TypeScript checking.
- 36 populated QA page checks and 30 local small/empty page checks, each with
  collapsed and expanded navigation, at verified 1280px, 768px and 375px widths.
- Populated coverage: Teachers roster, subject detail, pay rules, assignments,
  all five Reports tabs, monthly billing, Students and Expenses. Local coverage
  repeats these except the two profile views, since local has no teaching profile.
- Every measured page kept its main width, with no document overflow or horizontal
  overflow in the main pane. Wide data tables retained their local scroll panels.
- Teacher metrics: four 272px columns at desktop; two 304px columns at 768px;
  one 279px column at 375px. Expanding navigation preserved those dimensions.
- Native hover entry/leave, outside dismissal, Escape, keyboard disclosure and
  mobile tap switching verified. The phone drawer stayed open while switching
  menus and closed on an outside tap. Pointer entry/click no longer double-toggles
  the brand disclosure; focus changes respect a pointer still inside the pane.
- Monthly billing now reflects its selected month in the URL and accepts the
  restored month. September survived switching to Teachers, switching back and
  reloading. Bulk fee review still selected all 500 ready invoices automatically;
  no invoices were issued during this pass.
- Teacher sign-in: own teaching/pay only, no assignments/centre reports/settings/
  Users; the student billing view retained its existing 25-student scope.
- Staff report permission and teacher-profile permission remain independent:
  report-only viewers can switch to teacher reports without receiving profile
  or assignment links. This permission combination has a dedicated unit check.
- Browser storage is optional and scoped to user and tab. Stored destinations
  are checked against current flags/access, restricted to local view routes and
  known filters, and exclude creation/edit/print/export actions.
- Light/dark palettes visually checked. Final clean browser session logged no
  errors or warnings. Reduced-motion behavior is covered by the CSS rule, without
  changing the computer's accessibility preferences.

Raw geometry evidence: `tuition-ux-review/qa-20261016-workspace-measurements.json`.
Representative captures: `qa-20261016-workspace-pill-final.jpg`,
`qa-20261016-workspace-teachers-mobile.jpg` and
`qa-20261016-workspace-reports-dark.jpg` in that same directory.

The app remains on `http://localhost:3015/` against the existing local dev database.
The populated fixtures were used only through the separate local QA database.
No student/invoice/payroll data, schema, dependency versions or production
deployment was changed by this navigation work.
