import { describe, expect, it } from "vitest";
import { reviewSplits, splitReviewPacket } from "@/lib/release-split-evidence";
const row = (party: string, share: string, reference = "draft A") => ({ party, share, reference });
describe("separate split review", () => {
 it("keeps the ledgers independent and accounts for decimals exactly", () => {
   const [composition, master] = reviewSplits({ composition: [row("A","66.67"),row("B","33.33")], master: [row("A","99.99")] });
   expect(composition.totalBasisPoints).toBe(10000);
   expect(composition.issues).toEqual([]);
   expect(master.issues).toContain("This ledger must total exactly 100%");
 });
 it("holds duplicates, bad shares and absent evidence", () => {
   const [composition] = reviewSplits({ composition: [row("Ａ","100"),row("a","1e2","")], master: [] });
   expect(composition.issues.join(" ")).toMatch(/duplicate party.*enter a share.*missing evidence/);
 });
 it("never exports verified confirmations or clearance", () => {
   const p = splitReviewPacket({ composition: [row("A","100")], master: [row("B","100")] });
   expect(p.status).toBe("unsigned private draft");
   expect(p.rightsClearance).toBe("not assessed");
   expect(p.ledgers.every(l => l.rows.every(r => r.confirmation === "not verified"))).toBe(true);
 });
});
