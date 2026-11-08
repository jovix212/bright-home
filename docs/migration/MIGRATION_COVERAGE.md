# Migration coverage: every stored item → where it comes from at cutover

Checked against `prisma/schema.prisma` (all 44 models) and `src/lib/student-import.ts` on 9 Nov 2026.
Template: `Integriti_Jaya_data_template.xlsx` (built by `build_template.py`). Keep this file and the
template in step whenever the data model changes.

Loading: `scripts/migration-load.ts` (runbook: `GO_LIVE_LOAD.md`) reads every sheet below; tested end to end
on 9 Nov 2026.

Legend: **Sheet** = Leo fills it in · **Set up** = 3R or the owner sets it in the app at cutover ·
**Not carried** = stays in the old records (listed on the template's first tab) · **n/a** = created by
the system as it is used, or a module that is off.

## People and setup

| Model / field | Source at cutover |
| --- | --- |
| `Student` name, Chinese name, birth year, date of birth, gender, school, standard/form, parent name, mobile, email, Telegram, address, registration date, status, marketing permission, notes | Sheet **Students** (exactly the 16 `IMPORT_COLUMNS`; uploaded through Students → Import) |
| `Student.studentCode` | System assigns S0001…; old IDs go in Notes |
| `Student.phoneKey` (families) | Derived from Parent mobile; siblings share it |
| `StudentStatusEvent` | Current status only (Students → Status); leaving date in Notes. History before start: **Not carried** |
| `StudentRemark`, `RemarkRead` | Important notes → Students → Notes. Remark threads: **n/a** (start fresh) |
| `Subject` name, code | Sheet **Fees** (Subject, Short code) |
| `FeePlan`, `FeePlanRate` (fee per subject + level, effective month) | Sheet **Fees** (one row per subject + level + start month; future fee changes as extra rows) |
| `FeePlan.mode` | Not used by the fee screens (always blank); nothing to collect |
| `StudentEnrollment` (student takes subject from a month) | Sheet **Subjects** (Student, Subject, Standard/form, Started in) |
| Per-student special fee | Sheet **Subjects** → "Pays a different monthly fee". The system has no per-student price: each case is agreed before loading |
| `Teacher` name, start month, notes | Sheet **Teachers** |
| Teacher mobile | Sheet **Teachers** → Mobile. `Teacher` has no phone field yet (known gap): loaded into notes until the field exists |
| `TeacherSubject` (subjects a teacher can teach) | Sheet **Teachers** → "Subjects they can teach", plus every subject they are assigned on Subjects |
| `TeacherPayArrangement` (salary or commission, from a month) | Sheet **Teachers** → Pay type, Monthly salary; effective from the start month |
| `TeacherSubjectRate` (commission per subject + level) | Sheet **Commission** |
| `TeachingAssignment` (who teaches a student's subject) | Sheet **Subjects** → Teacher, from "Started in" |
| `User` (teacher sign-in) | Sheet **Teachers** → Email for their sign-in |
| `User` (owner and staff sign-in) | Sheet **Staff** (name, email, role). Passwords never collected: each person sets their own |
| `UserPermission`, `StudentBillingAccess` (teacher may bill / see unpaid for own students) | Sheet **Teachers** → the two Yes/No columns |
| `RolePermission` (what all staff may do) | Sheet **Centre** → "What staff may do" (preset) |
| `Permission` | System (migrations) |
| `LineItemPreset` (extra charges) | Sheet **Extra charges**. Replaces the demo seed presets (Daycare Fee, Deposit…) |
| `ExpenseCategory` | Sheet **Expense categories** |
| `OrgSettings` name, tagline, phone, email, address, logo, brand colour, app name, badge | Sheet **Centre** → Your centre |
| `OrgSettings` bank name, account name, account number | Sheet **Centre** → Bank details |
| `OrgSettings.invoiceCounter` | Sheet **Centre** → Next invoice number |
| Receipt numbers (max + 1 of `StudentPayment.receiptNumber`) | Sheet **Centre** → Receipt numbers (start at R-00001 unless Leo asks to continue) |
| `OrgSettings` idle sign-out, attention window, parents page switch | Sheet **Centre** → Staff and safety, Parents online |
| `OrgSettings` Telegram channel, invite link, automatic post, wording | Sheet **Centre** → Telegram (the bot token is set on the server, never in the file) |
| `OrgSettings.defaultTemplate` | Only one invoice design exists; nothing to collect |

## Money on the start date

| Model | Source at cutover |
| --- | --- |
| `Invoice`, `InvoiceItem` (still owed before start) | Sheet **Unpaid before start** → loaded as opening receivables (not as income of the start month) |
| `StudentPayment` unused credit (paid in advance) | Sheet **Paid in advance** → opening student credit |
| Money held by teachers (`StudentPayment` holder TEACHER, `TeacherFundMovement`) | Sheet **Teacher money** → "Parents' money the teacher still holds" → a `TeacherFundMovement` of kind `OPENING` |
| Teacher pay owed (`TeacherStatement` not settled) | Sheet **Teacher money** → "Pay still owed", one month per row → an approved opening statement |
| `Account`, `JournalEntry`, `JournalLine` opening balances | Sheet **Centre** → bank balance, cash in hand, owner capital, business type; plus the three sheets above. The loader posts them as opening balances on the start date |
| `AccountingPeriod` | n/a (months are closed after go-live) |

## Not carried over (stay in the old records)

| Model | Why |
| --- | --- |
| Past `Invoice`/`InvoiceItem`, `StudentPayment`, `PaymentAllocation` | Only balances carry over (above) |
| `ClassSession`, `AttendanceRecord` | Recorded from the start month |
| Past `TeacherStatement`, `TeacherStatementAdjustment`, `TeacherSettlement` | Only pay still owed carries over |
| Past `Expense` | Accounts start on the start month; earlier years stay with the accountant |
| `AuditLog`, `LoginEvent` | History of the new system only |

## Created by use, or modules off

`Announcement` (Telegram posts), `ParentAccess` (parents page sessions), `Outreach`, `OutreachAuditLog`,
`OutreachSector`, `OutreachContactMethod` (Outreach is switched off for Leo).
