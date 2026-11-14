# State machines

Every record in this app that changes state, what each state means, which moves are allowed, and where
each rule is enforced. Read this before you change how a status is written.

**Rules for code**

- Stored statuses are plain strings. There are no database enums, and adding them would be a schema change.
  The allowed values and moves live in [`src/lib/lifecycles.ts`](../src/lib/lifecycles.ts). Student
  statuses live in [`src/lib/student-lifecycle.ts`](../src/lib/student-lifecycle.ts), and `lifecycles.ts`
  re-exports them.
- Write a move as a conditional update:
  `updateMany({ where: { id, status: { in: [...MOVE.from] } }, data: { status: MOVE.to } })`.
  A count of 0 means someone already moved the record: tell the person and change nothing.
  Never read a status and then write it unconditionally.
- When a move also depends on other rows (for example "no payments recorded"), check those rows inside the
  same serializable transaction, or lock the row with `SELECT … FOR UPDATE`.
- The UI offers only moves the rules allow. The server checks again: a page may be stale.
- `tests/lifecycles.test.mjs` fails if code in `src/` (or the go-live loader) writes an invoice, class or
  announcement status as a bare string. Use the constants.

## Stored lifecycles (enforced)

### Invoice: `Invoice.status`

```
            issue                       payments cover it
  DRAFT ─────────────▶ SENT ("Unpaid") ◀────────────────▶ PAID
    ▲                                                       │
    └──────────── reopenToDraft (hand-marked paid only) ────┘
```

| Move | From → To | Who / when | Enforced in |
| --- | --- | --- | --- |
| create (manual) | → DRAFT | New invoice | `actions/invoices.ts` `createInvoice` (`INVOICE_START.manual`) |
| create (monthly) | → SENT | Monthly billing | `lib/tuition-billing.ts` (`INVOICE_START.monthly`) |
| create (go-live) | → SENT | Opening balances | `scripts/migration-load.ts` (`INVOICE_START.opening`) |
| issue | DRAFT → SENT | "Mark as sent"; applies credit in the same transaction | `markInvoiceSent` |
| payments | SENT ↔ PAID | Recording, applying or cancelling a payment. `invoiceStatusFor(due)` decides | `lib/student-accounts.ts` |
| markPaidByHand | DRAFT/SENT → PAID | Only with the student-accounts module **off** | `markInvoicePaid` |
| reopenToDraft | PAID → DRAFT | Only when no payment is recorded against it | `reopenInvoice` (serializable) |
| delete | any → gone | Manual invoices with no recorded payment; never monthly ones | `deleteInvoice` (serializable) |

`paidAt` and `paymentMethod` are set only while the invoice is PAID. `SENT` is shown as "Unpaid"
(`lib/format.ts`).

### Student: `Student.status` (+ `Student.active`, `StudentStatusEvent`)

States: NEW, ACTIVE, TEMPORARY_STOP, INACTIVE, WITHDRAWN, GRADUATED, TRANSFERRED, NEVER_ATTENDED.
`active` is always `isCurrentStatus(status)` (NEW or ACTIVE) and is written together with it.

- Any status may follow any other: students stop, leave and come back.
- Not to the same status.
- Not to **New** or **Registered, never attended** once the student has a class marked Present or Late
  (held classes only). The attendance record would contradict it.

Rule: `studentMoveProblem(from, to, attended)`. Server: `changeStudentStatus` (row locked `FOR UPDATE`).
UI: `ChangeStatusButton` offers only allowed statuses and says why some are missing. Every move writes a
`StudentStatusEvent` (history) and an activity-log line. Leaving statuses can end subjects and teaching
from a chosen month.

### Class: `ClassSession.status`

```
  HELD ──cancel──▶ CANCELLED ──restore──▶ HELD
```

Attendance can be marked only while HELD. `saveAttendance` locks the class row and checks again inside its
transaction. `setSessionCancelled` uses the conditional move, so a stale page can't log the same cancel twice.

### Telegram announcement: `Announcement.status`

```
  (new) ─▶ SENDING ──delivered──▶ SENT
               └─────failed─────▶ FAILED ──retry──▶ SENDING
```

`billingMonth` is unique, so a month can only be announced once. A row settles (SENT or FAILED) only while
it is still SENDING. Retry is allowed from FAILED, or from SENDING once it is older than
`ANNOUNCEMENT_STUCK_MS` (5 min, a send interrupted by a restart). Code: `lib/announcements.ts`.

### Accounting month: `AccountingPeriod.closed`

Open ⇄ Closed. Close needs the month to have ended and all 9 reconciliation checks to agree. Reopen needs a
reason of 5 or more characters. Both run in a serializable transaction and refuse a repeat
(`lib/accounting-periods.ts`). `JournalEntry.locked` mirrors the closed state for anyone reading the
database. Closed months are never changed: corrections post in the next open month (`repost` in
`lib/accounting.ts`).

### Sign-in account: `User.active`, `User.role`

Active ⇄ Blocked. Role: Super Admin (OWNER) / Staff (teachers are managed from Teachers). There must always
be at least one active owner. That is checked inside a serializable transaction when demoting, blocking or
deleting, so two owners acting at once can't remove the last one. You can't change your own role or block
or delete your own account; the form locks those fields on your own row. Code: `actions/users.ts`.

## Derived lifecycles (computed, nothing stored to keep in step)

| Lifecycle | States | Computed by |
| --- | --- | --- |
| Teacher pay month | setup → running → approve → unpaid → paid (projected for future months) | `teacherPayState` in `lib/to-settle.ts`; moves: approve / adjust / settle in `actions/teachers.ts` (serializable, idempotent request keys) |
| Monthly billing row | ready / attention / invoiced | `invoices/monthly/page.tsx` from `previewMonthlyBatch` |
| Telegram line on Monthly billing | waiting / sending / sent / failed | `announceLine` in `invoices/monthly/page.tsx` → `MonthAnnounce` |
| Payment credit | unused → part-applied → applied | payment amount minus its allocations (`lib/student-accounts.ts`) |
| Money a teacher holds | held → handed over / kept from pay | `heldByTeacher` (`lib/teacher-service.ts`) and `fundMovementOut` (`lib/teacher-calculation.ts`) |
| Parent link | active → expired / revoked | `lib/parent-access.ts` (`expiresAt`, `revokedAt`, the parents-page switch) |
| Enrolment, teaching assignment, teacher | current while `startMonth ≤ month < endMonth` (endMonth exclusive) | `eligibleMonth` in `lib/tuition-calculation.ts` |

## Online registration (`RegistrationRequest.status`)

```
(parent sends the form) ─▶ PENDING ──approve──▶ APPROVED   (the Student is created in the same transaction)
                                  └──decline──▶ DECLINED
```

Moves are `REGISTRATION.approve` and `REGISTRATION.decline` in `lib/lifecycles.ts`, written as conditional
updates in `actions/registration.ts`. A decided registration never moves again; if two staff press at once,
the second sees "someone else has already dealt with this registration" and no second student is created.

## On/off switches

`active` on ExpenseCategory, LineItemPreset, Subject, FeePlan and Account: switched off means hidden from new
choices. Past records keep their value. `OrgSettings.parentPortalEnabled`, `registrationEnabled` and
`telegramAutoMonthly` are plain settings. `TelegramChannel.active` hides a channel from the "Post to" list.

## Screen flows (client state)

Written as one explicit state value, not several flags that could disagree:

- Student import: `lastRun` (preview / commit) picks which result is shown (`students/import/ImportForm.tsx`).
- Rebuild the books: `RebuildPhase` (idle / confirm / running / done / failed) in `settings/accounts/MonthControls.tsx`.
  A run that stops before finishing now says so.
- Close or reopen a month: `mode` (idle / confirm) in the same file.
- Forms keep what was typed after a refused save (`submitKeepingInput` in `components/form/useSavedAction.ts`).

## Not covered

Outreach (`Outreach.status`, any status to any status) belongs to a module that is switched off for this
build. It was left as it is.
