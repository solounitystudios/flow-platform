# SplitProof × FLOW: customer experience, first production slice

Status: proposed domain implementation, not deployed. Parallel work; do not merge ahead of the active commercial/provenance work without reconciliation. No new database, authentication system, public verification link, or credential issuer is created here.

## Customer journey and immediate output

| Stage | Interaction | Output |
|---|---|---|
| Intake | Create a work and upload authorized material | Project ID, version, private manifest, processing receipt |
| Investigation | Inspect observed audio properties and declare origin | Separate observations, declarations, evidence references and unknowns |
| Replay | Add meaningful creative events | Versioned timeline and activity receipts |
| Split Room | Invite contributors, review claims and agreements | Pending/confirmed/disputed claims; proposed splits kept separate from creative-origin assessment |
| Output Studio | Select a recipient and purpose | Preview of a minimal, scoped report; private evidence excluded by default |
| Recipient Portal | Authenticate and open granted work/version | Current scoped summary, permitted confirmed credits, or a generic unavailable state |
| Passport | Subject opts in to share a confirmed contribution | Candidate for FLOW verification; never an automatically issued credential |
| Correction | Dispute, revoke, supersede or withdraw consent | Deny new handoffs, invalidate affected grants/credits through existing authoritative services; preserve appropriate audit history |

## First code slice

`lib/splitproof/experience-output.ts` is pure policy/projection logic. It consumes trusted snapshots and grants; it is not an authorization boundary. Its confirmed state specifically represents a current collaborator-confirmed claim, not copyright, identity verification or legal clearance. The recipient scope must cover disclosure of the named contributors; the adapter must establish that permission separately before constructing its inputs. Private evidence IDs and profile IDs are excluded from recipient output. Passport candidates are explicitly not credentials. The idempotency key is a deterministic tuple, not a secret or an authorization token.

## Integration order

1. Reconcile with current creative project, contribution and verification records in FLOW, and the Creative Capture evidence contract. Do not create duplicate identity or verification tables. The existing verification-actions and server-side collaborator/organization RPCs remain authoritative.
2. Build a server-only adapter that authenticates the caller, resolves workspace membership, trusted claim status, per-contributor disclosure permissions, the exact recipient grant and consent, and the latest version from authoritative records. Validate all runtime inputs. Never trust state, scopes, expiry, recipient identity or confirmation supplied by a browser. Read and write under transactional consistency; recheck authorization on every request.
3. Connect private intake and evidence storage; implement resumable upload, visible progress and explicit errors. Do not send private audio to unapproved external services.
4. Implement SplitProof Studio screens: project intake, DNA/evidence inspector, origin replay, split room, output studio. Label detection and fictional previews explicitly; unknown is a valid outcome. Use original or consented pilot assets only.
5. Implement recipient preview and authenticated share endpoint. Scope/expiry/revocation on every read; no public storage URLs, no cache leaks, generic denied responses. A public QR mode is a separate design requiring explicit public disclosure, opaque revocable tokens, abuse controls, and security review.
6. Wire Passport handoff to the existing verification workflow. Persist the candidate idempotently with authoritative source references; existing verification paths decide whether a credential may issue. Withdrawal, dispute and supersession must reconcile prior claims and downstream credentials, not merely block future requests.
7. Add accessible iPhone/iPad/desktop layouts and touch-friendly controls. Keep standalone SplitProof branding and entry independent; FLOW account linking and credit import are optional for customers.
8. Pilot a single authorized work from intake to real recipient output and FLOW credit request in a private preview. No production migration, billing, external delivery or deployment without the appropriate release gates.

## Acceptance gates

- Unit tests: wrong recipient/work/version, expired/revoked grant, missing scope, stale/disputed/duplicated claim, missing consent, wrong subject, deterministic candidate, no evidence ID leakage.
- Server integration tests: unauthenticated, cross-tenant, forged inputs, revoked membership, withdrawn consent, duplicate replay/concurrency, source revocation after issuance, stale cache, unauthorized contributor names, private asset link leakage.
- End-to-end: original authorized work -> upload receipt -> confirmed claim -> scoped report -> recipient view -> pending Passport verification -> authorized resolution -> dispute/withdrawal -> corrected public and private state.
- Full typecheck/lint/test/build, real RLS checks and actual iPad Safari validation. No production-readiness claim until results are recorded. No spend.
