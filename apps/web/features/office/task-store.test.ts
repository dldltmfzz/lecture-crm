import { describe, expect, it } from "vitest";
import { createTaskStore, type Actor, type Rpc, type Snapshot } from "./task-store";
import { demoPorts, type LectureInput, type Task } from "./workflow";
const id="00000000-0000-4000-8000-000000000001", actorId="00000000-0000-4000-8000-000000000002", token="00000000-0000-4000-8000-000000000003";
const actor: Actor={job_role:"CEO",permission_level:"SUPER_ADMIN",account_status:"ACTIVE",auth_user_id:actorId};
const input: LectureInput={topic:"AI 입문",audience:"초보자",level:"입문",objective:"프롬프트 작성",outcome:"샘플",topics:"문서 요약",exercise:true,notes:""};
function fixture(a=actor) {
  let row: Snapshot | undefined, lock: unknown=null;
  const history: Snapshot[]=[];
  const rpc: Rpc=async(name,p)=>{
    expect(p.p_actor).toBe(actorId);
    let data: unknown;
    if(name==="office_task_create") {
      const state=p.p_state as Task;
      if(row&&JSON.stringify(row.task.input)!==JSON.stringify(state.input))return {data:null,error:true};
      if(!row){row={task:state,version:1,running:false};history.push(structuredClone(row));}
      data=row;
    }else if(name==="office_task_read")data=row;
    else if(name==="office_task_claim"){
      if(!row||lock||row.version!==p.p_expected)data=false;
      else{lock=p.p_token;row.running=true;data=true;}
    }else if(name==="office_task_commit"){
      if(!row||row.version!==p.p_expected||lock!==p.p_token)return {data:null,error:true};
      row={task:p.p_state as Task,version:row.version+1,running:false};
      lock=null;history.push(structuredClone(row));data=row;
    }else throw Error("unexpected RPC");
    return {data:structuredClone(data),error:null};
  };
  return {store:createTaskStore(rpc,async()=>a),history};
}
describe("office task store: mocked RPC only",()=>{
  it("creates, executes, saves and approves exact versions",async()=>{
    const f=fixture(); expect((await f.store.create(input,id)).version).toBe(1);
    const t=await f.store.execute(id,1,token,()=>demoPorts);expect(t.task.status).toBe("READY_FOR_APPROVAL");
    expect(t.version).toBe(2);const v=await f.store.decide(id,2,"APPROVE");
    expect(v.task.status).toBe("APPROVED");expect(v.version).toBe(3);expect(f.history).toHaveLength(3);
  });
  it("rejects duplicate request with different input",async()=>{
    const f=fixture();await f.store.create(input,id);expect((await f.store.create(input,id)).version).toBe(1);
    await expect(f.store.create({...input,topic:"different"},id)).rejects.toThrow("STORAGE_FAILED");
  });
  it("blocks non-CEO",async()=>{await expect(fixture({...actor,job_role:"SALES"}).store.create(input,id)).rejects.toThrow("FORBIDDEN");});
  it("blocks stale approval",async()=>{const f=fixture();await f.store.create(input,id);await f.store.execute(id,1,token,()=>demoPorts);await expect(f.store.decide(id,1,"APPROVE")).rejects.toThrow("STALE_VERSION");});
  it("claims a concurrent run only once",async()=>{const f=fixture();await f.store.create(input,id);let n=0;const run=()=>f.store.execute(id,1,token,()=>{n++;return demoPorts;});const r=await Promise.allSettled([run(),run()]);expect(n).toBe(1);expect(r.filter(x=>x.status==="fulfilled")).toHaveLength(1);});
  it("retains lock after uncertain start",async()=>{const f=fixture();await f.store.create(input,id);await expect(f.store.execute(id,1,token,()=>{throw Error("disabled");})).rejects.toThrow();expect((await f.store.get(id)).running).toBe(true);await expect(f.store.execute(id,1,token,()=>demoPorts)).rejects.toThrow("CONFLICT");});
  it("rejects invalid identifiers",async()=>{await expect(fixture().store.create(input,"bad")).rejects.toThrow("INVALID_ID");});
  it("rejects malformed storage response",async()=>{const s=createTaskStore(async()=>({data:{},error:null}),async()=>actor);await expect(s.get(id)).rejects.toThrow("STORAGE_RESPONSE");});
});
