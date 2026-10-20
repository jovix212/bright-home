# Local walkthrough data — 17 October 2026

App: http://localhost:3015 · database: `localhost:55432/bright_home_dev`.

The dataset tops up the existing two students and two teachers to **200 active students and 20 teachers**. Existing students, teacher profiles, invoices, invoice items, payment allocations and payments were compared before/after and preserved. No reset, migration, dependency change or deployment was performed.

| Data | Total after seeding |
| --- | ---: |
| Students / teachers | 200 / 20 |
| Subjects / fee plans | 6 / 24 |
| Dated enrolments / teaching assignments | 794 / 794 |
| Invoices / payments / allocations | 902 / 815 / 817 |
| Approved statements / adjustments / settlements | 102 / 6 / 96 |
| Teacher fund movements | 56 |
| Expenses | 36 |
| Outreach prospects / history entries | 35 / 30 |
| Users / permissions / line-item presets | 21 / 22 / 4 |

History runs from May to October 2026. Review October for paid, unpaid, partial, draft and credit examples; teacher salary, percentage and fixed-per-student rules; preview, approved and settled statements; teacher-held collections, offsets and handovers. Six months of expenses and enrolment history populate the reporting trends. Payments and teacher payouts are fictional database records; no money was moved and no messages were sent.

October reports show **199 enrolled students**: one pre-existing student has no enrolments and was intentionally left unchanged. Student Records still shows 200 active / 200 total. All 788 currently eligible subject enrolments have complete fee and teaching setup.

The existing owner sign-in is unchanged. Added teacher sign-ins are `teacher1@local-demo.example` through `teacher18@local-demo.example`, password `local-demo-only`. Each account links atomically to its teacher and has billing access only to assigned demo students. A sample staff account uses `staff@local-demo.example` with the same password and inherits the existing STAFF role policy; existing role grants were preserved. These accounts exist only in this local database.

## Recheck

From the Bright Home repo:

```sh
node --import tsx scripts/local-demo-seed.ts
```

`--apply` inserts only when this dataset is absent. A repeat execution was verified to leave all counts unchanged. The script rejects production, non-loopback hosts, other database names and other Postgres/proxy ports. It loads `.env.development.local` explicitly and verifies `current_database()` before any writes. The insertion runs in one transaction under an advisory lock.

Validation passed: TypeScript check; original-record preservation; exact roster counts; invoice/payment allocation limits and student identity; paid/draft consistency; teacher pay calculations; settlement totals; nonnegative custody at every point in history; repeat-run idempotence; all six report kinds populated. Browser checks confirmed the dashboard, student/teacher rosters, finance report and expenses render the inserted data.

The older `db:demo-reset` is a separate destructive seed for the legacy model. It was not used for this walkthrough dataset.
