# Career services

The homepage links to /careers. The free assessment is a client-side checklist.
No résumé is uploaded. Pricing uses USD cents. Packages are inquiries only.
This patch does not charge customers, ask for card details, send notifications,
or provision an operator account.

## Verification

Run `npm test`, `npm run typecheck` and `npm run build -- --webpack` with the CI
placeholder values. The optional PostgreSQL check uses a temporary in-memory
database. From the repository root, copy tests/isolated/careers.mjs into a
temporary folder with @electric-sql/pglite 0.3.14 installed there and run
`node <temporary-folder>/careers.mjs`. No backend credentials are needed.
It verifies default insert denial, applicant isolation, duplicate request
prevention, document isolation and anonymous denial.

## Staging gates

No migration or launch permission follows from this PR. For an isolated staging
trial, review migration 20261217163000 with an operator. It intentionally leaves
customer insertion disabled. Only after confirming the correct environment,
grant INSERT on the five columns customer_id, package_id, price_cents, consent_given and
target_role to authenticated. Set FLOW_CAREER_INTAKE to enabled and rebuild.
Use two synthetic members to verify one open inquiry per account and ensure
neither can retrieve the other member’s file.

A trusted operator must separately manage status and delivery. Use synthetic
plain text only in testing. Set document_text and delivered status atomically.
History shows the newest 25 requests. To pause requests while keeping history,
revoke the column-level INSERT permission, unset FLOW_CAREER_INTAKE, set
FLOW_CAREER_HISTORY to enabled and rebuild. Changing flags alone does not
revoke database permissions. Preserve records during rollback.

Before any launch, approve service scope, operator access, customer contact,
document retention and the account removal policy. The user foreign key
restricts removal while requests remain. Confirm staging authorization and
privacy checks. A later payment integration must rederive prices from package IDs,
verify event signatures, deduplicate payment events and reconcile refunds.
A request or delivery status is never evidence of payment.

Both the action and database require affirmative consent. The staging grant
allows direct inserts. Keep it out of production until launch review.
Delivered records should remain delivered. Closing a delivered row would
require removing the document, which is outside this workflow.

## Fulfillment and support rehearsal

The queue at `/admin/careers` requires an active admin using MFA at AAL2,
an explicit assignment and `FLOW_CAREER_FULFILLMENT=enabled`. Customers see
stage-specific updates in their own history at `/careers`. The implementation
sends no email or SMS. Use [the operator playbook](CAREER_OPERATOR.md).

Run the in-memory test above from the repository root. It applies both career
migrations, the actual admin helper and synthetic session claims. It checks the
operator grants are absent initially. The test temporarily grants the queue and
transition functions to the authenticated role **inside the fixture only**.
It exercises unassigned, low-assurance, customer and assigned identities,
transition ordering, stale writes, document visibility and event recording.
It does not exercise a real sign-in, token verification, MFA enrollment or a hosted database.

For a separately approved isolated staging environment, review migration
20261218022500 after 20261217163000. Confirm existing helper and role grants.
An authorized administrator must assign a synthetic request ID and a different
synthetic operator ID in career_assignments. The two function signatures
are public.career_queue() and public.progress_career_request(uuid,text,text,text).
Review granting execute to authenticated for these two functions only.
No app role needs access to career_assignments or career_events. Verify a
second MFA admin with no assignment sees an empty list. Confirm an ordinary
customer and a low-assurance admin cannot transition any request.

The local rehearsal appears only when fulfillment and
`FLOW_CAREER_REHEARSAL=enabled` are both enabled and VERCEL_ENV differs
from production. Select each package, then exercise approved, declined and
cancelled. Every result must display zero charged, disappear after reload
and have no effect on stage or delivery. No checkout provider is contacted.

Pause fulfillment by revoking execute from authenticated for both RPCs and
disabling both operator flags. Confirm queue access and updates are denied.
Do not delete requests, assignments, audit events or delivered documents.
Keep reviewed customer history available unless responding to a privacy incident.

## Local document transport verification

Run `node tests/isolated/career-document-http.mjs` in the repository root after
installing dependencies. The rehearsal needs loopback sockets and a temporary
directory that supports symlinks. Use a disposable development host. It copies
only the route, middleware and required configuration and types, builds them with
Next.js Webpack, then starts two ephemeral 127.0.0.1 listeners. No hosted
credentials, .env file or real documents are used.

The test exercises the production route code, proxy, cookie handling and Supabase
SSR client against synthetic Auth and REST endpoints. It checks owner and
non-owner GET and HEAD requests, missing and rejected sessions, malformed IDs,
undelivered content and backend failure. It verifies private attachment headers,
non-cacheable responses and identity filtering independent of RLS. This does
not verify hosted Auth, real MFA, production network settings or live database
policies. Run the separate database rehearsal for the RLS checks.
