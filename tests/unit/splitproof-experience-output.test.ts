import { describe, expect, it } from "vitest";
import { projectRecipient, planPassportHandoff, type WorkSnapshot, type RecipientGrant } from "../../lib/splitproof/experience-output";

const work: WorkSnapshot = {
  id: "work-1", title: "Example", version: 2, state: "current",
  contributions: [
    { id: "c-1", profileId: "person-1", displayName: "Example Artist", role: "Vocals", state: "confirmed", workId: "work-1", workVersion: 2, evidenceIds: ["PRIVATE-STEM"] },
    { id: "c-2", profileId: "person-2", displayName: "Example Producer", role: "Production", state: "disputed", workId: "work-1", workVersion: 2, evidenceIds: ["PRIVATE-NOTES"] }
  ]
};
const grant: RecipientGrant = { workId: "work-1", workVersion: 2, recipientId: "recipient-1", scopes: ["work_summary", "credits"], expiresAtMs: 5000, revoked: false };

describe("SplitProof recipient output", () => {
  it("returns only explicitly allowed fields and current confirmed credits", () => {
    const result = projectRecipient(work, grant, "recipient-1", 1000);
    expect(result).toEqual({ ok: true, work: { id: "work-1", title: "Example", version: 2 },
      credits: [{ displayName: "Example Artist", role: "Vocals", status: "collaborator-confirmed" }] });
    expect(JSON.stringify(result)).not.toContain("PRIVATE");
    expect(JSON.stringify(result)).not.toContain("person-1");
  });
  it("omits credits if scope not granted", () => {
    expect(projectRecipient(work, { ...grant, scopes: ["work_summary"] }, "recipient-1", 1000))
      .toEqual({ ok: true, work: { id: "work-1", title: "Example", version: 2 } });
  });
  it("rejects wrong recipient, wrong work, old grant, expiry, revocation, missing scope", () => {
    for (const g of [{ ...grant, recipientId: "other" }, { ...grant, workId: "other" },
      { ...grant, workVersion: 1 }, { ...grant, expiresAtMs: 1000 }, { ...grant, revoked: true },
      { ...grant, scopes: [] }]) {
      expect(projectRecipient(work, g, "recipient-1", 1000)).toEqual({ ok: false, reason: "unavailable" });
    }
  });
  it("rejects noncurrent work and invalid time", () => {
    for (const state of ["superseded", "revoked"] as const)
      expect(projectRecipient({ ...work, state }, grant, "recipient-1", 1000).ok).toBe(false);
    expect(projectRecipient(work, grant, "recipient-1", NaN).ok).toBe(false);
  });
  it("excludes stale, foreign or duplicated claims", () => {
    const c = work.contributions[0];
    for (const contributions of [[{ ...c, workVersion: 1 }], [{ ...c, workId: "other" }], [c, c]]) {
      expect(projectRecipient({ ...work, contributions }, grant, "recipient-1", 1000))
        .toMatchObject({ ok: true, credits: [] });
    }
  });
});
describe("SplitProof Passport handoff", () => {
  it("plans a deterministic candidate, never issues a credential", () => {
    const a = planPassportHandoff(work, "c-1", "person-1", true);
    expect(a).toMatchObject({ eligible: true, kind: "verification_request_candidate", profileId: "person-1", workVersion: 2 });
    expect(a).toEqual(planPassportHandoff(work, "c-1", "person-1", true));
    expect(JSON.stringify(a)).not.toContain("PRIVATE");
  });
  it("requires consent and exact subject", () => {
    expect(planPassportHandoff(work, "c-1", "person-1", false)).toEqual({ eligible: false, reason: "consent_required" });
    expect(planPassportHandoff(work, "c-1", "person-2", true).eligible).toBe(false);
  });
  it("blocks disputed, withdrawn, unconfirmed, outdated and duplicate contributions", () => {
    expect(planPassportHandoff(work, "c-2", "person-2", true).eligible).toBe(false);
    const c = work.contributions[0];
    for (const state of ["declared", "disputed", "withdrawn"] as const)
      expect(planPassportHandoff({ ...work, contributions: [{ ...c, state }] }, "c-1", "person-1", true).eligible).toBe(false);
    expect(planPassportHandoff({ ...work, version: 3 }, "c-1", "person-1", true).eligible).toBe(false);
    expect(planPassportHandoff({ ...work, contributions: [c,c] }, "c-1", "person-1", true).eligible).toBe(false);
    expect(planPassportHandoff({ ...work, state: "revoked" }, "c-1", "person-1", true).eligible).toBe(false);
  });
});
