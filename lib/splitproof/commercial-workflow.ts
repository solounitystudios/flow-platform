/**
 * Pure validation helpers for a private, server-side commercial import.
 * This module does not grant access, persist data, or send messages.
 * Caller must enforce workspace membership and owner authorization.
 */
export type ProspectCandidate = { id: string; organization: string; status: "Research" };
export type ImportPlan = {
  create: ProspectCandidate[];
  skipped: string[];
  conflicts: { id: string; reason: string }[];
  invalid: { index: number; reason: string }[];
};
const clean = (v: unknown): string => typeof v === "string" ? v.trim() : "";
const normalize = (v: string) => v.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();

export function planProspectImport(input: unknown, existing: readonly { id: string; organization: string }[]): ImportPlan {
  if (!Array.isArray(input) || input.length > 500) throw new Error("Expected an array of at most 500 candidates");
  const result: ImportPlan = { create: [], skipped: [], conflicts: [], invalid: [] };
  const byId = new Map(existing.map(row => [row.id, normalize(row.organization)]));
  const byOrg = new Map(existing.map(row => [normalize(row.organization), row.id]));
  input.forEach((raw: unknown, index: number) => {
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
      result.invalid.push({ index, reason: "Expected an object" }); return;
    }
    const row = raw as Record<string, unknown>;
    const id = clean(row.id);
    const organization = clean(row.organization);
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(id) || !organization || organization.length > 200) {
      result.invalid.push({ index, reason: "Invalid ID or organization" }); return;
    }
    const key = normalize(organization);
    if (byId.has(id)) {
      if (byId.get(id) === key) result.skipped.push(id);
      else result.conflicts.push({ id, reason: "ID belongs to another organization" });
      return;
    }
    if (byOrg.has(key)) {
      result.conflicts.push({ id, reason: "Organization already has another ID" }); return;
    }
    result.create.push({ id, organization, status: "Research" });
    byId.set(id, key);
    byOrg.set(key, id);
  });
  return result;
}

export const prospectStages = [
  "Research", "Contact verified", "Draft ready", "Awaiting approval", "Approved",
  "Sent", "Replied", "Discovery", "Pilot", "Customer",
  "Declined", "Do not contact", "Archived",
] as const;
export type ProspectStage = typeof prospectStages[number];
export type TransitionEvidence = {
  contactVerified: boolean;
  draftRevision: string | null;
  approvedRevision: string | null;
  ownerApproved: boolean;
  sendRecorded: boolean;
};

export function mayTransition(from: ProspectStage, to: ProspectStage, evidence: TransitionEvidence): boolean {
  // Validate at runtime as inputs may originate from untyped JSON or database rows.
  if (!prospectStages.includes(from) || !prospectStages.includes(to)) return false;
  if (from === "Do not contact" || from === "Archived") return false;
  if (to === "Do not contact" || to === "Archived" || to === "Declined") return from !== to;
  if (from === "Declined") return false;
  if (prospectStages.indexOf(to) !== prospectStages.indexOf(from) + 1) return false;
  if (to === "Contact verified") return evidence.contactVerified;
  if (to === "Draft ready" || to === "Awaiting approval") return evidence.contactVerified && !!evidence.draftRevision;
  if (to === "Approved" || to === "Sent") {
    return evidence.contactVerified && evidence.ownerApproved &&
      !!evidence.draftRevision && evidence.draftRevision === evidence.approvedRevision &&
      (to !== "Sent" || evidence.sendRecorded);
  }
  return true;
}
