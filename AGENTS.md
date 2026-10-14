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
- Has `src/config/features.ts` and `docs/MODULES.md` (per-module extraction
  manifest: files, models, permissions, env vars, fork divergences).
<!-- END:3r-working-rules -->
