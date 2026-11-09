# Temporary Leo presentation — 22 October 2026

> Superseded: Leo now has a true Production release. Use
> `LEO_PRODUCTION_20261022.md` and its environment rollback manifest instead.

User instruction: show Leo's tuition version at the existing production link
now; restore the normal demo later, when requested.

## Presentation address

https://bright-home-seven.vercel.app

The normal production link was still serving the old demo, while the tuition
version was deployed on `dev`. No failed local build was found: the current
Prisma generation, TypeScript and Next.js production build passed.

For this temporary presentation, route only the named presentation domain to
the already-verified tuition deployment. Keep its isolated dev database and
runtime configuration. Do not rebuild the tuition code against the normal
production database, which has different data/schema. Do not reset either DB.

## Saved restore target

- Vercel project: `prj_MdUIn0Jj5VlwFAqlnM2GAGsEchq3` (`bright-home`).
- Normal release: `dpl_FBsm1tkg5nn9Btnmwn2nKRNF4y5F`.
- Normal immutable URL:
  `bright-home-5185mdal8-xxjovix96xx-9244s-projects.vercel.app`.
- Normal code: `0b9dd90088059182c0fbd3356c02fdea7640ede6` (`main`).
- Original domain configuration: `gitBranch: null`, no redirect.
- The normal deployment and original production environment are preserved.

## Leo presentation target

- Tuition release: `dpl_CEWXuxHTwV6RwsEfqpMvKUxsqkmp`.
- Tuition immutable URL:
  `bright-home-99zsivx5m-xxjovix96xx-9244s-projects.vercel.app`.
- Code: `2f84fe287d985633acb761caab547aa1612ec632` (`dev`).
- Presentation domain retains its original `gitBranch: null` classification;
  its alias temporarily points to the Leo deployment. The user explicitly
  approved access to the app login without Vercel sign-in.
- Runtime database: the isolated Neon `dev` branch
  `br-green-truth-ao4ltsbv`; database name `bright_home_dev2`.
- No main-branch promotion or production secret changes are needed for this
  temporary domain switch. Keep these targets separate when restoring.

## Restore when the user requests it

1. Return the presentation domain to its original production tracking:

   ```sh
   vercel api /v9/projects/prj_MdUIn0Jj5VlwFAqlnM2GAGsEchq3/domains/bright-home-seven.vercel.app -X PATCH -F gitBranch=null
   ```

2. Explicitly assign the saved normal deployment:

   ```sh
   vercel alias set bright-home-5185mdal8-xxjovix96xx-9244s-projects.vercel.app bright-home-seven.vercel.app
   ```

3. Confirm the public login shows the normal demo and test normal sign-in.
   Keep the Leo dev site and database available independently.

Do not schedule an automatic restore; the user will ask when ready. Credentials
must not be added to this document or committed to Git.

## Completed verification

- Public request reaches the Tuition Demo app login with HTTP 200 and no
  Vercel sign-in gate.
- Normal owner sign-in succeeds at the original presentation address.
- Dashboard shows copied tuition data, including 200 active students.
- Monthly Billing loads the 199 students eligible for the selected month.
- Teachers loads 20 roster rows; Reports loads its enrolment tables and export
  links without an application error.
- Screenshot: `tuition-ux-review/qa-20261022-presentation-live.png`.
- This is deployment smoke verification, not a new exhaustive financial UAT.
