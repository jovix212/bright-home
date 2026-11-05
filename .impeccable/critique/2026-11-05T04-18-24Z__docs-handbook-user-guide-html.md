---
target: Staff user guide v2 (docs/handbook/USER_GUIDE.html)
total_score: 24
max_score: 40
na_heuristics: 
p0_count: 1
p1_count: 3
target_identity: "file:/Users/jovixtee/Project 3R/bright-home/docs/handbook/USER_GUIDE.html"
target_fingerprint: "sha256:46ccda24425434d2271cc9ef8af16f6fede3b3962abdc78d6fcde4d0c8b10c96"
target_path: /Users/jovixtee/Project 3R/bright-home/docs/handbook/USER_GUIDE.html
timestamp: 2026-11-05T04-18-24Z
slug: docs-handbook-user-guide-html
---
Method: dual-agent (A: teaching and design review · B: detector, browser and PDF evidence)

## Heuristics: 24/40 (Acceptable)
1 Where am I 2 (no PDF page numbers or contents) · 2 Language 3 · 3 Control 2 (no contact details) · 4 Consistency 2 (text vs screenshots; duplicate pin "2") · 5 Error prevention 3 · 6 Recognition 2 (steps and their figure on different pages) · 7 Efficiency 3 · 8 Minimalist 3 (sidebar wastes ~18% of each shot; blank pages) · 9 Recovery 2 (missing forgot-password, wrong-invoice cases) · 10 Getting started 2 (no address, no password source, no sign-out)

## Detector
Static scan: 0. Rendered page: 7 long lines (~120 chars per line at 1440), 4 lone last words, contrast passes, 17/17 images load, 13/13 links resolve, no overflow at 390px. App text in screenshots prints at ~5pt (0.54x) and ~3px on a phone (0.25x). PDF fonts embedded as Type3.

## Priority issues
- [P0] No way in: no address, no first-password source, no sign-out, "Super Admin" never defined → "Before you start" page.
- [P1] Text contradicts screenshots: "nothing is deleted" vs the Delete Invoices permission; "owed is always red" vs amber in several screenshots; To settle page titled "Students"; button clipped to "Excuse".
- [P1] Part 6 presets read as per-person but apply to all staff.
- [P1] Print can't be navigated: no page numbers or contents, half-blank pages, steps and figure split across pages.
- [P2] Screenshots unreadable in print; pins without a key; pins on top of their targets → crop to the relevant area.
- [P2] Three audiences in one book; four ways to take money with no rule given.

## Personas
Kak Liyana (blocked at sign-in, tiny screenshots, no receipt-reprint task), Mr Wong (part starts on p17, unreadable phone screenshots, icons unexplained), Leo (no training order, presets trap), Sam (pins read as bare numbers, meaning carried by colour).
