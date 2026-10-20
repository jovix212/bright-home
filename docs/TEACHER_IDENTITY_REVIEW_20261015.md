# Teacher identity and cross-module review — 15 October 2026

The review covered Users, teacher setup, sign-in, role changes, deletion,
invoice permissions, teaching assignments, approved pay, student payments,
report access and the layouts affected by this change.

## Findings and fixes

| Finding | Resolution | Implementation |
| --- | --- | --- |
| Two creation paths required a manual teacher/login connection | Teachers owns creation, including optional sign-in in one transaction. Users opens the existing teacher. | `src/lib/teacher-identity.ts`, teacher actions/forms, Users page/actions |
| Two editable names could disagree | Teacher details is the only name editor. Saves synchronize the account. Users and the teacher sidebar display the teacher name for legacy records too. | identity service, Users page, app layout |
| Role changes could disconnect a payroll identity | The generic Users actions reject teacher role/identity changes, including stale forms and existing profile/role mismatches. | `src/app/actions/users.ts` |
| Deleting an account could hit a foreign-key failure | Teacher accounts expose access blocking in their own record; generic deletion is blocked with a history-preservation explanation. | Users page/actions, `TeacherLoginForm.tsx` |
| A blocked login prevented ordinary profile edits | Existing identity is retained; editing teaching information no longer selects/revalidates an active login. | identity service |
| Old Teacher users could have no teaching profile | The explicit Finish existing teacher setup flow retains their account and completes teaching/pay details. No name-based matching or silent merging. | Teachers page/profile form, identity service |
| Billing permissions listed hundreds of checkboxes | Search, select/deselect all matching, retained selection across pages, 50 visible students and selected count. Miscellaneous fees require invoice-issuing permission. | `TeacherBillingAccessForm.tsx`, teacher-access action |
| Client drafts could survive a context change | Teacher/profile/access forms and commission editor are keyed by person/month as appropriate. | teacher detail page |
| The Users header and content used different widths | Both now share the same centred content width. Add teacher opens the combined setup form. | Users page, teacher creation links |

The old login selector is removed. An internal one-to-one relationship remains
because sign-in credentials and payroll history serve different purposes.
Administrators no longer manage that relationship as a separate task.

## Related boundaries verified

- Employment period and sign-in access have separate, clearly labelled effects.
  Blocking sign-in does not erase assignments, approved pay or collections.
- Teaching assignments control subject workload/earnings. Billing permissions
  independently control access to student invoices. No billing grants are added
  merely by assigning a teaching subject or creating a sign-in account.
- Parent payment status still does not determine teacher earnings. Percentage
  commission uses the normal subject fee before discounts.
- Approved statement dates/rules remain protected; existing snapshots retain
  history. No statement, settlement or allocation was rewritten by this review.
- Invoice payment entry already routes to the student ledger while student
  accounts are enabled. The legacy mark-paid action is also blocked server-side.
- Teacher report access is bound to the signed-in teacher. Centre reports remain
  permission-controlled; another teacher's profile is denied.
- The Teachers-off foundation flow remains behind its feature flag; the new
  integration does not require a schema change or dependency upgrade.

## Validation

- 61 automated tests, including eight new Users/teacher identity regression tests.
- 11 real database identity checks against the isolated QA database, all rolled
  back: create account/profile/pay arrangement, synchronized rename, blocked
  sign-in profile edit, re-enable preserving identity, teacher self-access denial,
  offline teacher, later sign-in creation, duplicate email rejection, legacy
  completion without duplication, reassignment rejection and approved-pay guard.
- Browser: one-step offline teacher creation; existing-account finish setup;
  Users-to-existing-teacher navigation; teacher sign-in and own profile; another
  teacher denied; centre report permission redirect; no access-edit tabs for
  teachers; unsaved name/commission drafts reset on context change.
- Browser: 504 matching students select across pages, 50 visible rows, search
  retains selection, reload discards unsaved permission changes (25 originally
  saved students remained 25).
- Browser: 375px access form and 768px Teachers, assignments, monthly billing,
  Students, Expenses and all five report categories had no document overflow.
- Final lint, TypeScript (in the build) and full production build passed after
  the UI and state-reset refinements. No dependency or schema changes.

Local user-entered students and invoices were untouched. One offline fictional
teacher was added only in QA for browser testing. The local existing Demo Teacher
account remains available to finish with the user's chosen teaching/pay details.
No pay basis or starting month was guessed for that existing account.
