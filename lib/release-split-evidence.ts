export type SplitLine = { party: string; share: string; reference: string };
export type SplitInput = Record<"composition" | "master", SplitLine[]>;

function basisPoints(raw: string) {
  if (!/^(?:0|[1-9]\d?|100)(?:\.\d{1,2})?$/.test(raw)) return null;
  const [whole, fraction = ""] = raw.split(".");
  const share = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return share <= 10000 ? share : null;
}

export function reviewSplits(input: SplitInput) {
  return (["composition", "master"] as const).map(lane => {
    const issues: string[] = [];
    const seen = new Set<string>();
    const rows = input[lane].filter(r => [r.party, r.share, r.reference].some(x => x.trim())).map((r, i) => {
      const party = r.party.trim();
      const reference = r.reference.trim();
      const bp = basisPoints(r.share.trim());
      const key = party.normalize("NFKC").toLocaleLowerCase("en-US").replace(/\s+/g, " ");
      if (!party) issues.push(`Row ${i + 1}: missing party`);
      else if (seen.has(key)) issues.push(`Row ${i + 1}: duplicate party`);
      if (party) seen.add(key);
      if (bp === null || bp === 0) issues.push(`Row ${i + 1}: enter a share above 0% and at most 100%, with up to 2 decimals`);
      if (!reference) issues.push(`Row ${i + 1}: missing evidence reference`);
      return { party, basisPoints: bp, reference, confirmation: "not verified" as const };
    });
    const totalBasisPoints = rows.reduce((sum, r) => sum + (r.basisPoints ?? 0), 0);
    if (!rows.length) issues.push("No allocations entered");
    else if (totalBasisPoints !== 10000) issues.push("This ledger must total exactly 100%");
    return { lane, totalBasisPoints, issues, rows };
  });
}

export function splitReviewPacket(input: SplitInput) {
  return {
    format: "flow-split-review/1",
    status: "unsigned private draft",
    rightsClearance: "not assessed",
    ledgers: reviewSplits(input),
  };
}
