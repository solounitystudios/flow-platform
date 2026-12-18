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
