# 3R Technical Demo Portal — Screen Walkthrough

A quick visual tour of every screen in the prototype. Read top to bottom and you'll have seen the whole system.

---

## 1. Sign In

**`/login`**

![Sign in screen](docs/screenshots/login.png)

The front door. One email, one password — no sign-up, no password reset clutter. Built for a single-operator daycare where the owner (or one trusted admin) is the only user.

- Pre-filled with the demo account so you can land on the dashboard in one click.
- Branded: Bright Home colours, soft gradient background.

> **Why it matters:** First impression. The login screen sets the tone — clean, calm, professional. Not a generic Microsoft form.

---

## 2. Dashboard (Home)

**`/`**

![Dashboard](docs/screenshots/dashboard.png)

The "good morning" screen. Everything that matters this month, on one page, no scrolling.

**Top row — at-a-glance numbers:**
- **Revenue this month** — total collected, with a small trend line.
- **Unpaid** — count and outstanding ringgit amount, in amber so it's noticeable but not alarming.
- **Students** — active student count.

**Middle row:**
- **Quick Action tile** — a big green "+ New Invoice" card. The single most common action gets the loudest button.
- **Recent Activity** — the last few invoices, with status dot, student name, date, amount. One click into any of them.

**Bottom row — Needs Attention:**
- Lists invoices that have been *sent* and are *due within X days* (X is configurable in Settings → default 7).
- Each item shows "due in 3d" (amber) or "5d overdue" (red).
- Empty state: a calm green "✓ You're on track."

> **Why it matters:** This is the one screen the owner will live on. It answers "what do I need to do today?" without making them hunt.

---

## 3. Invoices & Receipts — List

**`/invoices`**

![Invoices list](docs/screenshots/invoices-list.png)

Every invoice the daycare has ever issued, filterable by status.

- **Tabs:** All · Draft · Sent · Paid — with counts.
- **Columns:** Invoice number, student & parent name, type (Invoice or Receipt), date, amount, status pill.
- One click on a row → detail page.

**Key concept:** there are no separate "invoices" and "receipts." A receipt is just an invoice that's been marked paid. Same record, different label. Less to keep track of.

> **Why it matters:** Bright Home doesn't need a complicated ledger — they need to see who's paid and who hasn't, fast.

---

## 4. New Invoice

**`/invoices/new`**

![New invoice form](docs/screenshots/new-invoice.png)

The form to issue a bill.

- Pick one or more students (bulk-create if a parent has multiple kids enrolled).
- Pick from saved **line item presets** (Daycare Fee, Registration, Meals, etc.) — no retyping every month.
- Set issue date, optional due date, optional notes.
- Live total at the bottom.

Saves as a **Draft** by default — nothing is sent until the owner explicitly marks it sent.

> **Why it matters:** Issuing the monthly bill should take under a minute, even for a parent with two children on different fee structures.

---

## 5. Invoice Detail

**`/invoices/[id]`**

![Invoice detail](docs/screenshots/invoice-detail.png)

The single source of truth for one invoice.

**Left side — the document preview:**
- A live render of the actual invoice / receipt as the parent will see it.
- Zoom controls. The preview matches the printed version exactly — what you see is what they get.

**Right side — the action panel:**
- **Summary:** student, parent, phone, total, status pill.
- **Actions** depending on status:
  - Draft → "Mark as sent"
  - Sent → "Mark as paid" (with payment method + optional proof URL)
  - Paid → green "Paid ✓" card with re-open option
- **View / Print** button — opens the clean print view in a new tab.
- **Send via WhatsApp** button — pre-fills a WhatsApp message to the parent's phone, including invoice number, student name, and total. One tap.
- **Danger zone:** delete invoice (rarely needed, kept tucked away).

> **Why it matters:** This is where the daily work happens. Sending an invoice via WhatsApp and marking it paid when the transfer comes in — both two clicks.

---

## 6. Print View

**`/invoices/[id]/print`**

![Print view — invoice](docs/screenshots/print-invoice.png)

![Print view — receipt](docs/screenshots/print-receipt.png)

A full-bleed, print-optimised version of the invoice or receipt.

- A4 portrait, no margins, no app chrome — just the document.
- The browser's print dialog handles "Save as PDF" natively.
- Same layout the parent receives, whether printed on paper or shared as a PDF over WhatsApp.

**One document, two states:**
- Status = Sent → renders as **Invoice**
- Status = Paid → renders as **Receipt** (header changes, "PAID" stamp, payment date and method shown)

> **Why it matters:** No separate receipt-design step. Marking paid automatically becomes a receipt. Print or save-as-PDF in two clicks.

---

## 7. Students — List

**`/students`**

![Students list](docs/screenshots/students-list.png)

The roster.

- **Columns:** student name, parent, phone, active status, total billed, quick action.
- Inactive students are kept (not deleted) so historical invoices still resolve correctly.
- "+ New Student" button top-right.

> **Why it matters:** A daycare's customer list. Quick to scan, quick to find the right family when a parent calls.

---

## 8. New Student

**`/students/new`**

![New student form](docs/screenshots/new-student.png)

A short form: student name, parent name, parent phone, status (active by default), notes. Submit and you're back on the list.

> **Why it matters:** Onboarding a new family takes 30 seconds.

---

## 9. Student Detail

**`/students/[id]`**

![Student detail](docs/screenshots/student-detail.png)

Everything about one student.

**Left side — profile card:**
- Student name (editable).
- Parent name & phone (editable).
- Active toggle.
- Notes field for anything that doesn't fit a column.

**Right side — invoice history:**
- Every invoice ever issued for this student, newest first.
- Status pill, date, amount. Click any row → invoice detail.

> **Why it matters:** When a parent calls asking "did I pay last month's fee?" — you find the answer in one click, without scrolling through every invoice.

---

## 10. Settings — Organisation

**`/settings/org`**

![Organisation settings](docs/screenshots/settings-org.png)

The daycare's own details — what appears on every invoice and receipt.

- Business name, address, phone, email.
- Logo upload (or pick a brand colour).
- Bank details for the "transfer to" line on the invoice.
- **Invoice defaults:**
  - Default invoice prefix (e.g. `INV-2026-`)
  - **Needs Attention window** — how many days before due date to flag an unpaid invoice on the dashboard.

> **Why it matters:** Set once, applies to every document forever. Re-branding the entire system is a 30-second job.

---

## 11. Settings — Document Preview

**`/settings/preview`**

A live preview of the invoice and receipt, drawn with the current organisation
details and sample data.

- Toggle between **Invoice** and **Receipt** to see both states of the same record.
- Zoom controls; the preview matches the printed page exactly.
- Change a logo, brand colour or bank account on the Organisation tab and it shows
  here immediately — no need to create a real invoice to check.

> **Why it matters:** Branding changes are made on one screen but only ever seen on
> a document. This closes that loop, so nobody has to issue a throwaway invoice just
> to check what a logo looks like.

---

## 12. Settings — Line Item Presets

**`/settings/presets`**

![Line item presets](docs/screenshots/settings-presets.png)

The library of recurring fee items.

- Each preset has: description, default price, and an optional display label (e.g. `RM650/month`).
- Active / inactive toggle (inactive ones disappear from the new-invoice picker but stay in past invoices).
- Inline edit — change a price or label without leaving the page.

> **Why it matters:** This is the secret to fast invoice creation. Once Daycare Fee, Registration, Meals, Transport are set up here, issuing a monthly invoice is just clicking checkboxes.

---

## How it all fits together

A typical month for the Bright Home owner:

1. **Beginning of month:** Open Dashboard → click "+ New Invoice" → tick students + presets → save → mark as sent → tap "Send via WhatsApp." Repeat for each family. **Total time: ~10 minutes for the whole school.**
2. **As parents pay:** Dashboard shows paid count climbing, unpaid count dropping. One click into any invoice → "Mark as paid" → it becomes a receipt. WhatsApp the receipt back if requested.
3. **Mid-month:** Dashboard's "Needs Attention" surfaces anyone who hasn't paid yet and is approaching due date. One click to chase up.
4. **End of year:** All historical invoices and receipts remain searchable per student. Print or PDF anything, any time.

No spreadsheets. No re-typing. No "where did I save that receipt?"

---

## Outreach CRM

**`/outreach`**

The outreach pipeline keeps prospecting activity in the same portal:

- Search and filter prospects by date or status.
- Track each lead from New through Contacted, Appointment and Converted.
- Update status directly from the list and retain a status history.
- Manage reusable sectors and contact methods under Outreach Lists.
- Export the filtered pipeline to Excel.
- Optionally receive new website leads through the secured inbound webhook.
