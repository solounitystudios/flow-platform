import {describe,expect,it} from "vitest";
import {calculate,parseForm,readiness,ROLES,CHECKS} from "@/lib/release-workspace";
const form=()=>{const f=new FormData();f.set("project","11111111-1111-4111-8111-111111111111");f.set("consent","yes");for(const [k] of ROLES)f.set(k,"");for(const [k] of CHECKS)f.set("check-"+k,"unknown");return f;};
describe("Release Workspace",()=>{
 it("keeps unknown distinct from human",()=>{const c=calculate(Array(8).fill(null),0,2);expect(c).toEqual({min:0,max:100,point:null,human:0,unknown:100});});
 it("matches exact AAM example",()=>{const known=[50,50,0,100,50,0,50,0];expect(calculate(known,0,2).point).toBe(50);expect(calculate(known,2).point).toBeCloseTo(38.46153846,8);expect(calculate(known).point).toBe(42.5);});
 it("accepts a custom contribution without inventing other evidence",()=>{const f=form();f.set("composer","12.3456");const d=parseForm(f);expect(d.packet.roles[0]).toEqual({id:"composer",aiParticipationPercent:12.3456,evidenceNoted:false});expect(d.packet.roles[1].aiParticipationPercent).toBeNull();});
 it("ignores extra client claims",()=>{const f=form();f.set("owner_id","wrong");f.set("rights","cleared");expect(JSON.stringify(parseForm(f))).not.toMatch(/wrong|cleared/);});
 it("rejects missing consent and duplicate fields",()=>{const f=form();f.delete("consent");expect(()=>parseForm(f)).toThrow();const d=form();d.append("composer","0");expect(()=>parseForm(d)).toThrow();});
 it("rejects percentages out of bounds",()=>{const f=form();for(const n of ["Infinity","100.1","-0.1","1e2","NaN"]){f.set("master",n);expect(()=>parseForm(f)).toThrow();}});
 it("never labels checklist as rights clearance",()=>{expect(readiness(["pass"])).toContain("not clearance");expect(readiness(["fail","pass"])).toBe("Action needed");});
});
