import { LECTURE_ASSIGNMENT } from "./organization";
export type ExecutionEvidence={taskId:string;topic:string;version:number;claimedAt:string;slot:string|null;stage:"draft"|"review"|null;sequence:number|null;state:"claimed"|"reserved"|"completed"|"unknown";observedAt:string};
export type ExecutionResult={kind:"disabled"|"unavailable"}|{kind:"ready";rows:ExecutionEvidence[]};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function validTime(v:unknown):v is string{return typeof v==="string"&&Number.isFinite(Date.parse(v));}
function int(v:unknown,min:number,max:number):v is number{return typeof v==="number"&&Number.isSafeInteger(v)&&v>=min&&v<=max;}
export function parseExecutionEvidence(value:unknown):ExecutionEvidence[]{
  if(!Array.isArray(value)||value.length>50)throw Error("OFFICE_EXECUTION_RESPONSE");
  const seen=new Set<string>();
  return value.map(v=>{
    if(!v||typeof v!=="object"||Array.isArray(v))throw Error("OFFICE_EXECUTION_RESPONSE");
    const r=v as Record<string,unknown>;
    if(typeof r.taskId!=="string"||!uuid.test(r.taskId)||seen.has(r.taskId)||typeof r.topic!=="string"||r.topic.length>160||!int(r.version,1,Number.MAX_SAFE_INTEGER)||!validTime(r.claimedAt)||!validTime(r.observedAt)||Date.parse(r.observedAt)<Date.parse(r.claimedAt))throw Error("OFFICE_EXECUTION_RESPONSE");
    if(r.state==="claimed"){
      if(r.slot!==null||r.stage!==null||r.sequence!==null)throw Error("OFFICE_EXECUTION_RESPONSE");
    }else{
      if(typeof r.state!=="string"||!["reserved","completed","unknown"].includes(r.state)||!int(r.sequence,1,8))throw Error("OFFICE_EXECUTION_RESPONSE");
      const draft=r.sequence%2===1;
      if(r.stage!==(draft?"draft":"review")||r.slot!==(draft?LECTURE_ASSIGNMENT.drafterSlot:LECTURE_ASSIGNMENT.reviewerSlot))throw Error("OFFICE_EXECUTION_RESPONSE");
    }
    seen.add(r.taskId);
    return {taskId:r.taskId,topic:r.topic,version:r.version,claimedAt:r.claimedAt,slot:r.slot as ExecutionEvidence["slot"],stage:r.stage as ExecutionEvidence["stage"],sequence:r.sequence as ExecutionEvidence["sequence"],state:r.state as ExecutionEvidence["state"],observedAt:r.observedAt};
  });
}
export function executionLabel(row:ExecutionEvidence):string{
  if(row.state==="claimed")return "실행 잠금 · 호출 기록 없음";
  const stage=row.stage==="draft"?"작성":"검수";
  if(row.state==="reserved")return stage+" 요청 예약 · 응답 미확인";
  if(row.state==="unknown")return stage+" 응답 불확실 · 재실행 금지";
  return stage+" 응답 확인 · 최종 결과 저장 전";
}
export function evidenceColor(row:ExecutionEvidence):string{
  return row.state==="unknown"?"#f39d9c":row.state==="completed"?"#69d9ef":"#eac57b";
}
