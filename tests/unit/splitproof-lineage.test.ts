import {describe,expect,it} from "vitest";
import {createLineageDraft} from "@/lib/splitproof-lineage";
const source={subject:"Vocal reference",stage:"source",origin:"human",disposition:"source-only",reference:"E-01"};
const lyric={subject:"Original lyric",stage:"composition",origin:"human",disposition:"retained",reference:""};
describe("SCCS-500 lineage",()=>{
 it("excludes discarded and source-only work from retained work and preserves uncertainty",()=>{
  const p=createLineageDraft([source,lyric,{...source,disposition:"discarded"},{...lyric,disposition:"unknown"}]);
  expect(p.sections.retained.map(x=>x.subject)).toEqual(["Original lyric"]);
  expect(p.sections.notInMaster).toHaveLength(2);
  expect(p.sections.unresolved).toHaveLength(1);
  expect(p.contributionPercentage).toBeNull();
 });
 it("cannot infer source permission or auth from an evidence reference",()=>{
  const p=createLineageDraft([source]);
  expect(p.sections.notInMaster[0].basis).toBe("reference-present");
  expect(p.permission).toBe("not assessed");
  expect(p.evidenceAuthentication).toBe("not performed");
  expect(p.ownership).toBe("not assessed");
  expect(()=>createLineageDraft([{...source,signature:"forged"}])).toThrow();
 });
 it("rejects secrets-shaped URLs, invalid categories, blank and unbounded inputs",()=>{
  for(const r of [{...source,reference:"https://private.test"},{...source,subject:" "},{...source,origin:"certified"},{...source,stage:"billing"}]) expect(()=>createLineageDraft([r])).toThrow();
  expect(()=>createLineageDraft([])).toThrow();
  expect(()=>createLineageDraft(Array(41).fill(source))).toThrow();
 });
});
