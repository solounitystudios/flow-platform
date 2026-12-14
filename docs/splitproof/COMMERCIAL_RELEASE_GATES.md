# SplitProof commercial foundation — release gates

SplitProof is a standalone commercial experience backed by shared FLOW provenance services. This PR is an isolated first step, not the standalone launch.

## Candidate schema
`commercial-schema-candidate.sql` is intentionally outside the migration directory. The live FLOW project's migration status is flagged MIGRATIONS_FAILED and the repository's migration README documents an incomplete historical baseline. Reconcile these first. No live schema change is authorized by this file.

On an isolated test database with the correct baseline, apply the candidate, run database advisors, and verify the following with disposable test users and no production data:

| Case | Required outcome |
| --- | --- |
| Anonymous visitor and anonymous sign-in | Cannot list or insert any records |
| Signed-in user not provisioned as owner | Cannot list or insert any records |
| Owner A | Can read own owner row and own prospect records only |
| Owner A writes Owner B ID | Denied by RLS |
| Owner A inserts only the three allowed columns | Research stage assigned by default |
| Duplicate organization/ID within owner | Database rejects duplicate; caller reconciles rather than overwrites |
| Explicit stage, update, delete, owner provisioning via authenticated client | Permission denied |
| Owner A and Owner B use same external ID | Independent records, no cross-tenant disclosure |
| Page renders without schema or on failed queries | Generic unavailable state; no fabricated metrics |
| Owner signed out, switches account, or requests a cached page | No other owner's data returned |

Provision owners only through an authenticated, trusted administration process. Verify JWT claim behavior on the real auth setup, including existing sessions. No service-role key is needed for the dashboard. Regenerate the Supabase types and remove the temporary narrow client assertion when the schema is available. Add database integration tests and run full application typecheck, lint, build and test suite. Test the route /splitproof/control with an owner, a non-owner and a logged-out visitor, including an iPad viewport. Do not import actual contacts, drafts or customer information into the public repository.

## Remaining commercial work
Owner-authorized JSON staging is implemented as a single bulk insert with conflict/invalid counts; verify the actual database transaction and concurrency, then add durable audit receipts and full CRM metadata import. The staged identity import accepts only ID and organization, never contact/draft fields. Reconcile Unicode normalization (TypeScript NFKC vs current SQL normalization) before importing. Add contact/source verification, immutable approval revisions, server-enforced state transitions, suppression checks, and separate consent for outbound sending. Client access is read-only after staging. Billing, independent branded onboarding, FLOW credential exchange and enterprise API require their own reviewed changes. Do not advertise launch readiness from this PR.
