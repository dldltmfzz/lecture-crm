import { describe,it,expect } from "vitest";
import { parseExecutionEvidence,executionLabel,evidenceColor } from "./execution-evidence";
import { createTaskStore,type Actor,type Rpc } from "./task-store";

const actor:Actor={auth_user_id:"00000000-0000-4000-8000-000000000001",job_role:"CEO",permission_level:"SUPER_ADMIN",account_status:"ACTIVE"};
const base={taskId:"00000000-0000-4000-8000-000000000201",topic:"가상 강의",version:1,claimedAt:"2026-01-01T00:00:00Z",observedAt:"2026-01-01T00:00:01Z",slot:"3F-02",stage:"draft",sequence:1,state:"reserved"};
describe("current execution evidence",()=>{
  it("preserves only safe metadata and does not invent live activity",()=>{
    const [row]=parseExecutionEvidence([{...base,runToken:"never returned",model:"never returned"}]);
    expect(row).toEqual(base);
    expect(executionLabel(row)).toBe("작성 요청 예약 · 응답 미확인");
  });
  it("distinguishes confirmed response from final approval",()=>{
    const [row]=parseExecutionEvidence([{...base,slot:"3F-03",stage:"review",sequence:2,state:"completed"}]);
    expect(executionLabel(row)).toBe("검수 응답 확인 · 최종 결과 저장 전");
    expect(evidenceColor(row)).toBe("#69d9ef");
  });
  it("separates unknown response and claim without a call",()=>{
    expect(executionLabel(parseExecutionEvidence([{...base,state:"unknown"}])[0])).toContain("재실행 금지");
    expect(executionLabel(parseExecutionEvidence([{...base,state:"claimed",slot:null,stage:null,sequence:null}])[0])).toContain("호출 기록 없음");
  });
  it("rejects incorrect role, sequence, status, time and duplicate tasks",()=>{
    for(const data of [[{...base,slot:"B1-01"}],[{...base,stage:"review"}],[{...base,sequence:9}],[{...base,state:["reserved"]}],[{...base,state:"claimed"}],[{...base,observedAt:"2025-12-31T00:00:00Z"}],[base,base],Array(51).fill(base),null])expect(()=>parseExecutionEvidence(data)).toThrow("OFFICE_EXECUTION_RESPONSE");
  });
  it("allows only the authenticated representative to read a bounded projection",async()=>{
    const calls:unknown[]=[];
    const rpc:Rpc=async(name,args)=>{calls.push({name,args});return {data:[base],error:null};};
    const store=createTaskStore(rpc,async()=>actor);
    expect(await store.executions(5)).toEqual([base]);
    expect(calls).toEqual([{name:"office_execution_list",args:{p_actor:actor.auth_user_id,p_limit:5}}]);
    await expect(store.executions(51)).rejects.toThrow("OFFICE_INVALID_LIMIT");
    await expect(createTaskStore(rpc,async()=>({...actor,job_role:"SALES"})).executions()).rejects.toThrow("OFFICE_FORBIDDEN");
    expect(calls).toHaveLength(1);
  });
});
