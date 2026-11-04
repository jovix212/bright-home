# Staff user guide

- `USER_GUIDE.html`: the guide (source). Open it in a browser.
- `Staff_User_Guide.pdf`: printable copy, rendered from the HTML with headless Chrome:
  `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --no-pdf-header-footer --print-to-pdf="$PWD/Staff_User_Guide.pdf" "file://$PWD/USER_GUIDE.html"`
- `images/`: screenshots at 1440 px wide, taken from the local QA build after running
  `node scripts/module-qa-server.mjs scripts/leo-clean-demo.ts` (fictional demo data).
- `archive-2026-10/`: the October handbook, which describes the old screens. Kept for reference only.

Update the screenshots and text together whenever a screen changes.
