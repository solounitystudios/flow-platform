import {describe,expect,it} from "vitest";
import {parseSplitDraft,splitReviewPacket} from "@/lib/release-split-evidence";

describe("private split draft validation",()=>{
  const incomplete={composition:[{party:" Writer ",share:"50",reference:" E-01 "}],master:[]};
  const parse=(value:unknown)=>parseSplitDraft(JSON.stringify(value));
  it("round-trips an incomplete draft without granting rights",()=>{
    const v=parse(incomplete);
    expect(v.composition[0]).toEqual({party:"Writer",share:"50",reference:"E-01"});
    expect(splitReviewPacket(v).rightsClearance).toBe("not assessed");
    expect(splitReviewPacket(v).ledgers[0].rows[0].confirmation).toBe("not verified");
  });
  it("rejects spoofed claims, malformed payloads, and excessive rows",()=>{
    expect(()=>parse({...incomplete,roles:["admin"]})).toThrow();
    expect(()=>parse({...incomplete,master:[{...incomplete.composition[0],confirmation:true}]})).toThrow();
    expect(()=>parse({...incomplete,master:Array(21).fill(incomplete.composition[0])})).toThrow();
    expect(()=>parse({composition:[],master:[]})).toThrow();
    expect(()=>parseSplitDraft("x".repeat(18001))).toThrow();
  });
  it("rejects URLs and hidden control characters in evidence references",()=>{
    for (const reference of ["https://private.test/a","WWW.private.test","foo\nbar","file:secret","unstructured token"]) {
      expect(()=>parse({composition:[{...incomplete.composition[0],reference}],master:[]})).toThrow();
    }
  });
});
