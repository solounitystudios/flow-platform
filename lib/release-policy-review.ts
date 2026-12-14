export type Check = "unknown" | "documented" | "missing";
export type Creation = "unknown" | "wholly-generated" | "documented-human-only" | "documented-mixed";
export type Inputs = { creation: Creation; distribution: Check; impersonation: Check; integrity: Check };
export const POLICY_SET = "release-policy/2026-12-14/1";
export const SOURCES = {
  tidal: { label: "TIDAL AI Policy", checked: "2026-12-14", effective: "2026-12-09", url: "https://tidal.com/ai-policy" },
  distrokid: { label: "DistroKid AI upload guidance", checked: "2026-12-14", effective: null, url: "https://support.distrokid.com/hc/en-us/articles/41182362733715-Can-I-Upload-Music-Made-With-AI-Tools-to-DistroKid" },
} as const;
export function evaluateReleasePolicy(inputs: Inputs) {
  const { creation, distribution, impersonation, integrity } = inputs;
  const gaps = [
    [distribution, "Verify distribution rights covering the exact audio, lyrics, samples and AI-tool outputs."],
    [impersonation, "Verify voice, likeness and identity permissions or document why they are not needed."],
    [integrity, "Review infringement, misleading metadata and artificial or spam-like releases."],
  ].filter(([state]) => state !== "documented").map(([, instruction]) => instruction);
  const distributor = { status: gaps.length ? "Hold for evidence" : "Manual store review", gaps };
  const tidal = creation === "wholly-generated"
    ? { status: "Do not select TIDAL for this declared version", gaps: ["TIDAL rejects or removes music it determines is wholly AI-generated. Preserve truthful metadata."] }
    : creation === "unknown"
      ? { status: "Hold for evidence", gaps: ["Document the creation history of this exact delivered recording.", ...gaps] }
      : { status: distributor.status, gaps };
  return { format: POLICY_SET, status: "Private self-declared review; not clearance", inputs, sources: SOURCES, distributor, tidal, platformAcceptance: "not verified" } as const;
}
