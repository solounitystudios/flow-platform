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

export const splitLanes = ["composition", "master"] as const;
export function parseSplitDraft(raw: string): SplitInput {
  if (raw.length > 18000) throw new Error("Split draft too large");
  const data: unknown = JSON.parse(raw);
  if (!data || typeof data !== "object" || Array.isArray(data) || Object.keys(data).length !== 2) throw new Error("Invalid split draft");
  const lanes = data as Record<string,unknown>;
  function parseLane(lane: typeof splitLanes[number]) {
    const list = lanes[lane];
    if (!Array.isArray(list) || list.length > 20) throw new Error("Invalid split lane");
    return list.map((row:unknown) => {
      if (!row || typeof row !== "object" || Array.isArray(row) || Object.keys(row).length !== 3) throw new Error("Invalid row");
      const {party,share,reference} = row as Record<string,unknown>;
      if (typeof party !== "string" || party.length > 120 ||
          typeof share !== "string" || share.length > 6 ||
          typeof reference !== "string" || reference.length > 120 ||
          (reference.trim()!=="" && !/^[a-z][a-z0-9]{0,11}-[0-9]{1,12}$/i.test(reference.trim())) ||
          /[\u0000-\u001f]/.test(party) || !/^[0-9.]*$/.test(share)) throw new Error("Invalid split fields");
      return {party:party.trim(),share,reference:reference.trim()};
    }).filter(x => x.party || x.share || x.reference);
  }
  const result = {composition:parseLane("composition"),master:parseLane("master")};
  if (!result.composition.length && !result.master.length) throw new Error("No allocations entered");
  return result;
}
