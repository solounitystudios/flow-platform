import { describe, expect, it } from "vitest";
import { mayTransition, planProspectImport, type TransitionEvidence } from "../../lib/splitproof/commercial-workflow";

describe("SplitProof import staging", () => {
  it("forces new records to Research, ignoring supplied approval state", () => {
    expect(planProspectImport([{ id: "SP-1", organization: "Example", status: "Approved" }], []).create)
      .toEqual([{ id: "SP-1", organization: "Example", status: "Research" }]);
  });
  it("preserves existing records and detects both kinds of conflict", () => {
    const plan = planProspectImport([
      { id: "SP-1", organization: " example " },
      { id: "SP-1", organization: "Other" },
      { id: "SP-2", organization: "EXAMPLE" },
      null,
    ], [{ id: "SP-1", organization: "Example" }]);
    expect(plan.create).toEqual([]);
    expect(plan.skipped).toEqual(["SP-1"]);
    expect(plan.conflicts).toHaveLength(2);
    expect(plan.invalid).toHaveLength(1);
  });
  it("deduplicates within a batch", () => {
    const plan = planProspectImport([
      { id: "SP-1", organization: "Example" },
      { id: "SP-1", organization: "Example" },
    ], []);
    expect(plan.create).toHaveLength(1);
    expect(plan.skipped).toEqual(["SP-1"]);
  });
  it("rejects malformed and excessive batches", () => {
    expect(() => planProspectImport({}, [])).toThrow();
    expect(() => planProspectImport(Array(501).fill({}), [])).toThrow();
  });
});
describe("SplitProof outreach gates", () => {
  const verified: TransitionEvidence = {
    contactVerified: true, draftRevision: "v1", approvedRevision: "v1",
    ownerApproved: true, sendRecorded: true,
  };
  it("requires owner approval and the current approved revision", () => {
    expect(mayTransition("Awaiting approval", "Approved", verified)).toBe(true);
    expect(mayTransition("Awaiting approval", "Approved", { ...verified, ownerApproved: false })).toBe(false);
    expect(mayTransition("Approved", "Sent", { ...verified, draftRevision: "v2" })).toBe(false);
    expect(mayTransition("Approved", "Sent", { ...verified, sendRecorded: false })).toBe(false);
    expect(mayTransition("Approved", "Sent", verified)).toBe(true);
  });
  it("blocks skipped stages, unverified contacts, and opted-out records", () => {
    expect(mayTransition("Research", "Approved", verified)).toBe(false);
    expect(mayTransition("Unknown" as never, "Research", verified)).toBe(false);
    expect(mayTransition("Research", "Unknown" as never, verified)).toBe(false);
    expect(mayTransition("Research", "Contact verified", { ...verified, contactVerified: false })).toBe(false);
    expect(mayTransition("Do not contact", "Research", verified)).toBe(false);
  });
});
