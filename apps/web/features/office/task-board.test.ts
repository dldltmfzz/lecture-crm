import { describe, it, expect } from "vitest";
import { parseBoardRows, boardStatus, summarizeBoard } from "./task-board";
import { createTaskStore, type Actor, type Rpc } from "./task-store";
const actor:Actor={auth_user_id:"00000000-0000-4000-8000-000000000001",job_role:"CEO",permission_level:"SUPER_ADMIN",account_status:"ACTIVE"};
const row={id:"00000000-0000-4000-8000-000000000201",topic:"가상 강의",status:"RECEIVED",version:1,cycle:0,attemptCount:0,workflow:"lecture_v1",drafterSlot:"3F-02",reviewerSlot:"3F-03",running:false,claimedAt:null,updatedAt:"2026-01-01T00:00:00Z"};
describe("office work board",()=>{
  it("reads valid minimal rows without copying unknown fields",()=>{
    const rows=parseBoardRows([{...row,run_token:"ignored"}]);
    expect(rows).toEqual([row]);
    expect(summarizeBoard(rows)).toEqual({total:1,locked:0,waiting:1,review:0,approved:0,attention:0});
  });
  it("shows locks instead of inventing active workers",()=>{
    const locked=parseBoardRows([{...row,running:true,claimedAt:row.updatedAt}])[0];
    expect(boardStatus(locked)).toBe("실행 잠금 · 결과 확인 필요");
    expect(summarizeBoard([locked]).locked).toBe(1);
    expect(summarizeBoard([locked]).waiting).toBe(0);
  });
  it("rejects malformed, forged, duplicated and unbounded rows",()=>{
    for(const payload of [[{...row,drafterSlot:"B1-01"}],[{...row,running:true}],[{...row,version:0}],[{...row,status:"COMPLETE"}],[row,row],Array(51).fill(row),null])
      expect(()=>parseBoardRows(payload)).toThrow("OFFICE_BOARD_RESPONSE");
  });
  it("distinguishes approval from review readiness",()=>{
    const rows=parseBoardRows([{...row,status:"READY_FOR_APPROVAL"},{...row,id:"00000000-0000-4000-8000-000000000202",status:"APPROVED"}]);
    expect(summarizeBoard(rows).review).toBe(1);
    expect(summarizeBoard(rows).approved).toBe(1);
  });
  it("scopes list RPC to verified representative",async()=>{
    const calls:unknown[]=[];
    const rpc:Rpc=async(name,args)=>{calls.push({name,args});return {data:[row],error:null};};
    const store=createTaskStore(rpc,async()=>actor);
    expect(await store.list(12)).toEqual([row]);
    expect(calls).toEqual([{name:"office_task_list",args:{p_actor:actor.auth_user_id,p_limit:12}}]);
    await expect(store.list(51)).rejects.toThrow("OFFICE_INVALID_LIMIT");
    await expect(createTaskStore(rpc,async()=>({...actor,job_role:"SALES"})).list()).rejects.toThrow("OFFICE_FORBIDDEN");
    expect(calls).toHaveLength(1);
  });
  it("fails closed when storage is unavailable",async()=>{
    const store=createTaskStore(async()=>({data:null,error:"fixture failure"}),async()=>actor);
    await expect(store.list()).rejects.toThrow("OFFICE_STORAGE_FAILED");
  });
});
