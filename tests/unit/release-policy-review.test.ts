import { describe, expect, it } from "vitest";
import { evaluateReleasePolicy } from "@/lib/release-policy-review";
const documented = { distribution: "documented", impersonation: "documented", integrity: "documented" } as const;
describe("platform policy snapshot", () => {
 it("separates TIDAL restriction from DistroKid review", () => {
  const p = evaluateReleasePolicy({ ...documented, creation: "wholly-generated" });
  expect(p.tidal.status).toContain("Do not select TIDAL");
  expect(p.distributor.status).toBe("Manual store review");
  expect(p.sources.tidal.effective).toBe("2026-12-09");
 });
 it("does not treat unknown creation as eligible", () => {
  expect(evaluateReleasePolicy({ ...documented, creation: "unknown" }).tidal.status).toBe("Hold for evidence");
 });
 it("does not elevate a documented mixed recording over an evidence gap", () => {
  const p = evaluateReleasePolicy({ ...documented, creation: "documented-mixed", distribution: "missing" });
  expect(p.tidal.status).toBe("Hold for evidence");
  expect(p.platformAcceptance).toBe("not verified");
 });
 it("does not mark even complete human-only inputs as cleared", () => {
  const p = evaluateReleasePolicy({ ...documented, creation: "documented-human-only" });
  expect(p.tidal.status).toBe("Manual store review");
  expect(p.status).toContain("not clearance");
 });
});
