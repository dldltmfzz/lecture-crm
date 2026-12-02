import { describe,it,expect } from "vitest";
import { parseHandoffs,handoffLabel } from "./handoffs";
import { createTaskStore,type Actor,type Rpc } from "./task-store";
const actor:Actor={auth_user_id:"00000000-0000-4000-8000-000000000001",job_role:"CEO",permission_level:"SUPER_ADMIN",account_status:"ACTIVE"};
const row={id:"a".repeat(32),taskId:"00000000-0000-4000-8000-000000000201",topic:"가상 강의",fromSlot:"3F-02",toSlot:"3F-03",sequence:2,at:"2026-01-01T00:00:00Z",confirmedAt:"2026-01-01T00:00:01Z"};
describe("verified handoff records",()=>{
  it("accepts confirmed direction and strips unrelated fields",()=>{
    const h=parseHandoffs([{...row,executionId:"not projected"}]);
    expect(h).toEqual([row]);
    expect(handoffLabel(h[0])).toBe("작성 → 독립 검수");
  });
  it("shows the reverse direction for a revision",()=>{
    const [h]=parseHandoffs([{...row,sequence:3,fromSlot:"3F-03",toSlot:"3F-02"}]);
    expect(handoffLabel(h)).toBe("검수 → 수정 작성");
  });
  it("rejects forged or unconfirmed handoffs",()=>{
    for(const payload of [[{...row,fromSlot:"B1-01"}],[{...row,sequence:3}],[{...row,confirmedAt:null}],[{...row,confirmedAt:"2025-01-01T00:00:00Z"}],[row,row],Array(51).fill(row),null])
      expect(()=>parseHandoffs(payload)).toThrow("OFFICE_HANDOFF_RESPONSE");
  });
  it("limits retrieval to verified representatives",async()=>{
    const calls:unknown[]=[];
    const rpc:Rpc=async(name,args)=>{calls.push({name,args});return {data:[row],error:null};};
    const store=createTaskStore(rpc,async()=>actor);
    expect(await store.handoffs(10)).toEqual([row]);
    expect(calls).toEqual([{name:"office_handoff_list",args:{p_actor:actor.auth_user_id,p_limit:10}}]);
    await expect(store.handoffs(51)).rejects.toThrow("OFFICE_INVALID_LIMIT");
    await expect(createTaskStore(rpc,async()=>({...actor,job_role:"SALES"})).handoffs()).rejects.toThrow("OFFICE_FORBIDDEN");
    expect(calls).toHaveLength(1);
  });
});
