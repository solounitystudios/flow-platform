# FLOW migration recovery — verified 2026-12-14

The hosted migration history contains 51 entries, from 20260818115113 to 20260918011342. The branching status is MIGRATIONS_FAILED. The production project is healthy, but the repository README acknowledges missing historical migrations. The migration table retains statements for all 51 entries. Do not mark migrations applied or reverted simply to clear an error.

## Recovery sequence (authorized maintainer, isolated checkout)

1. Verify the current branch and coordinate with active FLOW/SplitProof development. Keep the checkout separate from other work.
2. Verify the CLI version and help for migration list/fetch, link and db reset. Use the linked FLOW project, not any other business database. Authenticate directly using the CLI; do not put secrets in source control.
3. Run `supabase migration list --remote` and record the local/remote differences. Back up the current local migration files before using `supabase migration fetch --remote` (see official CLI reference). Fetch is for retrieving migration history, not applying migrations.
4. Review recovered SQL privately for credentials, customer identifiers, private seed data, personal information and destructive operations before committing anything. FLOW is a public repository. Keep sensitive files private and resolve any replay dependencies explicitly. Do not overwrite a differing migration without reviewing why it differs.
5. Run the complete replay against a disposable local database with no production data. Verify the schema, grants, RLS, triggers, view dependencies and tests. Confirm that all 51 historical versions are reconciled and investigate any subsequent versions.
6. Resolve branching integration and retry the failed migration deployment only after replay works. Do not reset, repair, push or rebase the hosted production project automatically.
7. Generate the new CRM migration from its reviewed candidate and test owner/nonowner/anonymous access, duplicate constraints, denied updates and deletes, and session switching before production rollout.

## Security findings

The database advisor identifies public.passport_summary as a security-definer view. Live definition filters public/self/admin and blocked profiles but also aggregates ledger amounts and other user activity. Changing to security_invoker may change aggregation results or break public Passport access; test the visibility matrix and aggregate grants before making that change. Review whether public financial/activity aggregates are intentional. Do not revoke the view or underlying RPCs blindly.

Two anonymous and 45 authenticated SECURITY DEFINER function warnings require function-by-function classification, including callers, access checks, search_path and required API roles. Some are intentional RPC boundaries. Leaked password protection is disabled; verify feature availability and cost before enabling.

References:
- https://supabase.com/docs/guides/deployment/database-migrations
- https://supabase.com/kb/troubleshooting/branch-in-migrations-failed-status
- https://supabase.com/docs/guides/database/database-linter?lint=0010_security_definer_view

No live migration history was changed by this document.
