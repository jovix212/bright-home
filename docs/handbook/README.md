# Staff guide

- `USER_GUIDE.src.html`: the guide's source (version 5, 15 Nov 2026). Edit this file, not the built one. Numbered pointers are written as `<!--PINS:image-name-->` placeholders.
- `USER_GUIDE.html`: the built guide. Pointers are filled in from `tools/pins.json`, and page numbers in the contents and "I want to…" tables come from the printed PDF.
- `Staff_User_Guide.pdf`: the printable A4 copy, with "Page N" at the foot of each page.
- `images/`: cropped screenshots at device pixel ratio 2, in the current teal look (re-captured 11 Nov 2026). Staff screens are cropped to the content area (the menu is shown only in the Part 2 tour). Teacher screens are 390x844 phone views.
- `fonts/`: Archivo (SIL Open Font License), copied from the app's own build, so the PDF prints the right font without internet.
- `tools/`: everything needed to rebuild the guide.

## Rebuild after a screen changes

1. Reset the demo data and start the QA server:
   ```
   node scripts/module-qa-server.mjs scripts/leo-clean-demo.ts
   node scripts/module-qa-server.mjs
   ```
2. Capture the screenshots and record where each pointer goes:
   ```
   node docs/handbook/tools/capture.mjs <png-out-dir> owner@qa.test <QA password> docs/handbook/tools/plan-staff.json docs/handbook/tools/pins.json
   node docs/handbook/tools/capture.mjs <png-out-dir> teacher@qa.test <QA password> docs/handbook/tools/plan-teacher.json docs/handbook/tools/pins.json
   ```
   - Each plan entry gives a URL, a crop, and the elements to point at (CSS selector or starting text).
   - Pointers are placed just outside their target.
   - The QA password is in `scripts/leo-clean-demo.ts`.
3. Convert the screenshots: `sips -s format jpeg -s formatOptions 72 <png> --out images/<name>.jpg`.
4. Build the guide and print it:
   ```
   python3 docs/handbook/tools/build.py docs/handbook docs/handbook/tools '<pages-json>'
   ```
   Then print it with headless Chrome:
   ```
   --headless=new --no-pdf-header-footer --allow-file-access-from-files --virtual-time-budget=8000 --print-to-pdf=...
   ```
5. Find which page each section landed on, put those numbers back into step 4, and repeat until they stop changing:
   ```
   swift docs/handbook/tools/findpages.swift Staff_User_Guide.pdf "pay=3.1 Take a payment" …
   ```
6. `22-paid` records one demo payment, so run the staff capture once per reset, and reset the QA data afterwards.
7. `01-tour` switches animations off before the shot; otherwise headless Chrome catches the menu half-open.

## Archive

- `archive-2026-11-04/`: version 1 (old teal screens, no Counter).
- `archive-2026-10/`: the October handbook.

Both are kept for reference only.
