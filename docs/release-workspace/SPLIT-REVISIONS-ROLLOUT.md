# Private split revisions: staging handoff

Base commit: 56bd4b053402938b4b46aaeea8131f09a0a56400.
This adds append-only, unsigned composition and master allocation drafts to the existing private Release Workspace. Incomplete drafts remain valid to save; arithmetic/evidence checks are separate from rights or confirmations. Do not store files, access links, signatures or contractual evidence text in the split form. Store only short opaque evidence references.

## Local verification
- `npm run typecheck`, `npm test -- --reporter=dot`, `npm run build` with local dummy Supabase config.
- Run `verify-split-revisions.mjs` with `PGLITE_MODULE` pointing at a local PGlite ESM install. It creates synthetic owner and non-owner roles and a draft-table fixture, then applies the actual migration and verifies append/reload, read isolation, write isolation, immutability, bad-input denial, and no anonymous/service access. It does not replace hosted integration verification.

## Protected staging only
1. Confirm the existing isolated project reference, plan, access and readiness schema through the authenticated staging project view. Never use production or shared label credentials. No new service or project.
2. Replay `split-revisions.sql` only after `readiness.sql`. Check RLS is enabled and forced and that authenticated has only the intended columns for INSERT and no UPDATE/DELETE.
3. Preview from the pinned project and confirm protection, expected staging URL, and demo disabled before opening the app. Use only disposable, synthetic data with two isolated sign-ins.
4. From mobile-size and iPad views: save a readiness draft, save one split revision, refresh and reopen it from history, create a second and confirm the first is unchanged. Verify signed out and a second owner cannot read/write the first user's data. Confirm malformed or denied saves keep the unsaved entries on screen. Test JSON export separately.
5. Record build, deploy and hosted access evidence; no production promotion.

## Rollback
Revert the application patch first (or restore the prior protected preview) while leaving stored history intact. If access needs to be frozen, revoke authenticated SELECT and INSERT on the new table in staging after checking the target; do not delete rows or drop the schema. Re-enable only after review. No changes to existing production tables, public Passports, agreements or contributors.
