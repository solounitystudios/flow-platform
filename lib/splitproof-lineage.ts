// SCCS-500 revision 0.1. No stored assets, signatures, or ownership inference.
export const dispositions = ["retained","source-only","discarded","unknown"] as const;
export const origins = ["human","conventional-digital","ai-technical-assistance","ai-creative-assistance","ai-transformation","ai-generated","mixed","unknown"] as const;
export type LineageEntry = {
  subject: string;
  stage: "composition" | "recording" | "source";
  origin: typeof origins[number];
  disposition: typeof dispositions[number];
  reference: string;
  basis: "declaration" | "reference-present";
};
const stages = ["composition","recording","source"] as const;
const allowed = <T extends string>(xs:readonly T[], v:unknown):v is T => typeof v==="string" && (xs as readonly string[]).includes(v);
export function createLineageDraft(raw:unknown) {
  if (!Array.isArray(raw)||!raw.length||raw.length>40) throw new Error("Enter between 1 and 40 evidence rows.");
  const entries:LineageEntry[]=raw.map((row:unknown) => {
    if(!row || typeof row!=="object" || Object.keys(row).length!==5) throw new Error("Invalid evidence row.");
    const {subject, stage, origin, disposition, reference} = row as Record<string,unknown>;
    if(typeof subject!=="string" || !subject.trim() || subject.length>100 || /[\x00-\x1f<>]/.test(subject) ||
      typeof reference!=="string" || (reference!=="" && !/^[a-z][a-z0-9]{0,11}-[0-9]{1,12}$/i.test(reference)) ||
      !allowed(stages,stage) || !allowed(origins,origin) || !allowed(dispositions,disposition)) throw new Error("Use a short component label and an optional opaque reference, not a URL or secret.");
    return {subject:subject.trim(),stage,origin,disposition,reference,basis:reference ? "reference-present" : "declaration"};
  });
  const sections = {
    retained: entries.filter(e=>e.disposition==="retained"),
    notInMaster: entries.filter(e=>e.disposition==="source-only"||e.disposition==="discarded"),
    unresolved: entries.filter(e=>e.disposition==="unknown"),
  };
  return {format:"splitproof/private-lineage/1",methodology:"SCCS-500/0.1",
    status:"unsigned private draft", evidenceAuthentication:"not performed", permission:"not assessed",
    ownership:"not assessed", contributionPercentage:null, sections} as const;
}
