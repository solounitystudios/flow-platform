/**
 * Pure domain helpers for SplitProof's output/Passport handoff.
 * Inputs MUST be resolved from authoritative server records, never from client JSON.
 * No authentication, persistence, signature verification, or credential issuance occurs here.
 */
export type WorkState = "current" | "superseded" | "revoked";
export type ClaimState = "declared" | "confirmed" | "disputed" | "withdrawn";
export type Scope = "work_summary" | "credits";
export interface WorkSnapshot {
  id: string;
  version: number;
  title: string;
  state: WorkState;
  contributions: readonly Contribution[];
}
export interface Contribution {
  id: string;
  profileId: string;
  displayName: string;
  role: string;
  state: ClaimState;
  workId: string;
  workVersion: number;
  // Private references must never appear in recipient projections.
  evidenceIds: readonly string[];
}
export interface RecipientGrant {
  workId: string;
  workVersion: number;
  recipientId: string;
  scopes: readonly Scope[];
  expiresAtMs: number;
  revoked: boolean;
}
export type RecipientResult =
  | { ok: false; reason: "unavailable" }
  | { ok: true; work: { id: string; version: number; title: string }; credits?: { displayName: string; role: string; status: "collaborator-confirmed" }[] };
const validVersion = (value: number) => Number.isSafeInteger(value) && value > 0;
const belongsTo = (work: WorkSnapshot, claim: Contribution) =>
  claim.workId === work.id && claim.workVersion === work.version;
const uniqueClaim = (work: WorkSnapshot, claim: Contribution) =>
  work.contributions.filter(c => c.id === claim.id).length === 1;

/** Fail closed; the caller must already authenticate the recipient and load the grant. */
export function projectRecipient(
  work: WorkSnapshot, grant: RecipientGrant, authenticatedRecipientId: string, nowMs: number
): RecipientResult {
  if (!authenticatedRecipientId || !work.id || !validVersion(work.version) ||
      work.state !== "current" || grant.revoked !== false ||
      grant.recipientId !== authenticatedRecipientId ||
      grant.workId !== work.id || grant.workVersion !== work.version ||
      !Number.isSafeInteger(nowMs) || nowMs < 0 ||
      !Number.isSafeInteger(grant.expiresAtMs) || nowMs >= grant.expiresAtMs ||
      !grant.scopes.includes("work_summary")) return { ok: false, reason: "unavailable" };
  const summary = { id: work.id, version: work.version, title: work.title };
  if (!grant.scopes.includes("credits")) return { ok: true, work: summary };
  return { ok: true, work: summary, credits: work.contributions
    .filter(c => c.state === "confirmed" && belongsTo(work, c) && uniqueClaim(work, c))
    .map(c => ({ displayName: c.displayName, role: c.role, status: "collaborator-confirmed" as const })) };
}

export type PassportHandoff =
  | { eligible: false; reason: "unavailable" | "consent_required" }
  | { eligible: true; kind: "verification_request_candidate"; profileId: string; workId: string; workVersion: number; contributionId: string; role: string; idempotencyKey: string };

/** Produces a candidate ONLY; FLOW's existing verification paths must decide issuance.
 * Consent is resolved by the trusted service for this exact subject, work/version and claim.
 * The adapter must enforce membership, issuer authorization, privacy and revocation.
 */
export function planPassportHandoff(
  work: WorkSnapshot, contributionId: string, authenticatedSubjectId: string,
  consent: boolean
): PassportHandoff {
  const matches = work.contributions.filter(c => c.id === contributionId);
  const claim = matches[0];
  if (!authenticatedSubjectId || !contributionId || !work.id || !validVersion(work.version) ||
      work.state !== "current" || matches.length !== 1 || !claim ||
      claim.profileId !== authenticatedSubjectId || !belongsTo(work, claim) ||
      claim.state !== "confirmed" || !claim.role.trim()) {
    return { eligible: false, reason: "unavailable" };
  }
  if (consent !== true) return { eligible: false, reason: "consent_required" };
  return { eligible: true, kind: "verification_request_candidate",
    profileId: claim.profileId, workId: work.id, workVersion: work.version,
    contributionId: claim.id, role: claim.role,
    idempotencyKey: JSON.stringify(["splitproof", work.id, work.version, claim.id, claim.profileId]) };
}
