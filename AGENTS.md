<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

<!-- BEGIN:3r-working-rules -->
# Working rules — 3R Strategy Lab

## Git (hard rule)

Every change goes through `dev` before `main`. **No exceptions** — not for tiny
fixes, docs, cosmetic changes, or when the request seems urgent.

> **This repo is exempt from the promotion gate (3 Aug 2026).** Bright Home
> declined the offer, so this is no longer a client delivery — it is 3R's
> technical demo asset with no production users. After merging a feature branch,
> push `dev` **and** `main` together in the same action. Steps 1, 2 and 5 below
> still apply; only the "verify before promoting" wait in step 3 is lifted, and
> only here. `threer-lab` and `threer-landing` keep the strict flow — those are
> real production systems.

1. Branch off `dev` (e.g. `claude/<feature>`), commit, push → Vercel builds an
   isolated preview with its own Neon `preview/<branch>` DB branch.
2. Merge feature branch → `dev`, push → dev preview.
3. Only after verification, promote `dev` → `main` (production deploy).
4. Keep `dev` and `main` in sync after promotion.
5. **Delete merged feature branches — local AND origin — in the same session
   they land on `dev`.** Don't defer to a later cleanup. A repo should normally
   show only `dev` and `main`.

Scoped deployment exception authorised on 20 Oct 2026: publish the current
tuition modules on an isolated `dev2` preview branch, with a separate Neon
database copied from the existing local test database. Do not promote this
deployment to `dev` or `main`, and do not apply its migrations or data copy to
their databases. Keep the local Docker configuration unchanged.

Scoped promotion authorised on 21 Oct 2026: promote the verified tuition code
from `dev2` to `dev` for external demo review. Configure `dev` with its own Neon
branch copied from `dev2` and a dev-only shareable address. This supersedes the
20 Oct restriction for `dev` only; do not promote to `main`. Retain `dev2` as an
active isolated deployment, rather than treating it as a merged feature branch.

Scoped production presentation authorised on 22 Oct 2026: deploy Leo’s verified
tuition version to the actual Vercel Production environment at the existing
presentation URL. Preserve `main`, the normal demo deployment, and its encrypted
configuration for restoration when the user requests it. Use a separate
`leo-production` Neon branch copied from dev; retain dev/dev2 isolation. This
supersedes the earlier production restriction for this temporary presentation.
See docs/LEO_PRODUCTION_20261022.md and its rollback manifest.

## Product model

3R Strategy Lab sells a **"1+3 package"**: the client picks features from a
catalog at requirement freeze → 1-month build → deliver → 3-month maintenance.

**Identical repo forks are intentional.** Features are pre-built modules dropped
into each client build. Do not propose multi-tenant consolidation.

A client build = flip flags in `src/config/features.ts`, verify the preview, then
delete unpicked folders per the manifest in `docs/MODULES.md`. Assembly sessions
should read manifests and copy listed files — never explore or recode. The point
is minimal work per client build.

Plumbing drift (auth/roles across forks) is a known, accepted gap. Align only if
it actually bites during a real build.

## This repo

**3R's technical demo portal** — originally a daycare client build, repurposed
after Bright Home declined (Aug 2026). The Neon database holds disposable demo
data, not client data.

- Product descriptor lives in one constant: `src/config/app.ts`.
- Client branding is **data, not code** — `OrgSettings.appName`/`appInitials`
  drive the app chrome and fall back to the business name. Never hardcode a
  client name in a component, and never put real client values in a schema
  `@default` or in the `getOrgSettings()` upsert (it self-heals, so baked-in
  defaults leak into every fresh deployment).
- `npm run db:demo-reset` restores a presentable demo dataset. Destructive but
  guarded against non-demo databases.

- `REVAMP_PLAN.md` §2 DO-NOTs still bind: **no schema changes, money stays
  `Float`, no dependency upgrades.**
  Scoped exception authorised by the user on 14 Oct 2026: additive subject fee
  plans, dated enrolments, monthly invoice provenance/uniqueness and individual
  teacher billing access, as specified in the saved invoice enhancement plan.
  Preserve legacy invoice data and Float money fields; no dependency upgrades.
  Additional scoped exception authorised on 15 Oct 2026: additive teacher
  profiles, dated teaching assignments/pay rules, approved statements,
  student payments/allocations, teacher collection custody and settlements,
  plus linked Reports and exports. See docs/TEACHERS_REPORTS_BUILD.md.
  Scoped extension authorised on 18 Oct 2026: additive teacher subject tags, dated student form advancement with eligible teacher carry-forward, and module-level permission definitions. Preserve past invoices/statements and all Float money fields.
  Scoped extension authorised on 6 Nov 2026: additive nullable `StudentPayment.receiptNumber` (printed receipt numbers; one number per counter family payment). Existing payments are not backfilled and print a short fallback code.
  Scoped extension authorised on 8 Nov 2026: additive Telegram announcement channel — four `OrgSettings` telegram fields, an `Announcement` table (once-per-month unique `billingMonth`) and the `announcement.send` permission. The bot token stays in the `TELEGRAM_BOT_TOKEN` env var. Posts carry no student names or amounts.
  Scoped extension authorised on 8 Nov 2026: additive double-entry ledger ported from threer-lab — `Account`, `JournalEntry`, `JournalLine`, `AccountingPeriod` tables and the `accounts.view` permission (docs/ACCOUNTING_PORT_PLAN.md). Posting runs inside the money write's own transaction; existing money tables and Float fields are unchanged.
  Scoped extension authorised on 14 Nov 2026 (Leo's new requirements): additive `RegistrationRequest` (parent self-registration, staff approve or decline), `StudentContact` (extra mobile numbers per student; the family is still grouped by `Student.phoneKey`), `TelegramChannel` plus `Announcement.channelName/chat/topicId` (several Telegram channels or group topics), `Teacher.teacherCode` (sign-in by Teacher ID) and `OrgSettings.registrationEnabled`. Migration `20261114000000_registration_contacts_channels_teacher_id`; no new permission (registrations use `student.create`, channels are owner-only).
  Scoped extension authorised on 15 Nov 2026 (attendance-only teacher sign-in): additive nullable `Teacher.phone` and `Teacher.phoneKey` (migration `20261115000000_teacher_mobile`). Nothing existing is changed.
  Scoped change on 16 Nov 2026 (Leo test feedback): migration `20261116000000_name_sorting` sets the sort order (collation `en-x-icu`) of `Student.name`, `Student.parentName`, `Teacher.name`, `Subject.name`, `FeePlan.label` and `User.name`, because production sorts byte by byte and put lower-case names after "Z". No column, row or value changes.
  Apply additive migrations to verified local Docker databases only during
  this development session. Existing student/invoice records must survive.
- Has `src/config/features.ts` and `docs/MODULES.md` (per-module extraction
  manifest: files, models, permissions, env vars, fork divergences).
<!-- END:3r-working-rules -->

## Status changes (state machines)

Before changing how any status is written (invoice, student, class, Telegram post, accounting month,
sign-in account), read `docs/STATE_MACHINES.md`. Write moves through `src/lib/lifecycles.ts` as conditional
updates; `tests/lifecycles.test.mjs` fails on a bare status string.

## Shared layout regression gate

When changing sidebar sizing/hover, shared form controls or operations CSS:
- Verify Teachers (roster, detail/pay rules, assignments) and every Reports tab,
  plus Monthly billing, Students and Expenses in the actual browser.
- Cover collapsed/expanded navigation at desktop and 768px, plus 375px mobile.
  Use populated QA fixtures (500 students/15 teachers) and empty dev states.
- Size cards/forms by available content width; viewport breakpoints alone ignore
  sidebar width. Never squeeze four summary cards into a narrow content pane.
- Inspect delivered computed styles, padding and dimensions after navigation and
  reload. Wide tables/charts must scroll within their panel, not widen the page.
- Source checks alone are insufficient; save visual proof before completion.

## Teacher identity integration

Teachers is the single teacher creation/editing flow while the module is enabled.
Optional sign-in is created atomically with the teacher or enabled on that same
record later. Users must link to it, never expose another teacher editor or a
separate Teacher-role creation path. Existing incomplete accounts use the explicit
finish-setup flow; never match people by name or reassign a payroll identity.
Keep name changes synchronized with the account. Sign-in access and teaching
periods have different effects and must be labelled accordingly. Preserve approved
statements and collections when blocking access. Check creation, disabled-account
editing, role/deletion guards, self access and cross-module names when extending
this workflow.

## Student credit regression gate

Issuing a monthly invoice or issuing a manual draft must apply existing student
credit in the same transaction, oldest issued debt first. Never reduce subject
fees or create another payment to represent carried credit. Drafts are excluded;
cash received and teacher-held funds do not change when credit is allocated.
Verify the full overpayment -> next invoice -> account -> preview/print flow,
including partial/full settlement, surplus, retries and concurrent issuance.
Keep the document's gross fees, applied amount and remaining amount distinct.
Do not silently backfill already-issued user records during a code fix.
