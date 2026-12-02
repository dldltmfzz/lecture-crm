import { LECTURE_ASSIGNMENT } from "./organization";
export type Handoff = {id:string;taskId:string;topic:string;fromSlot:string;toSlot:string;sequence:number;at:string;confirmedAt:string};
export type HandoffResult = {kind:"disabled"|"unavailable"} | {kind:"ready";rows:Handoff[]};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const key=/^[0-9a-f]{32}$/;
function time(x:unknown):x is string{return typeof x==="string"&&Number.isFinite(Date.parse(x));}
export function parseHandoffs(value:unknown):Handoff[]{
  if(!Array.isArray(value)||value.length>50)throw Error("OFFICE_HANDOFF_RESPONSE");
  const seen=new Set<string>();
  return value.map(v=>{
    if(!v||typeof v!=="object"||Array.isArray(v))throw Error("OFFICE_HANDOFF_RESPONSE");
    const r=v as Record<string,unknown>;
    if(typeof r.id!=="string"||!key.test(r.id)||seen.has(r.id)||typeof r.taskId!=="string"||!uuid.test(r.taskId)||
      typeof r.topic!=="string"||r.topic.length>160||typeof r.sequence!=="number"||!Number.isInteger(r.sequence)||r.sequence<2||r.sequence>8||
      !time(r.at)||!time(r.confirmedAt)||Date.parse(r.confirmedAt)<Date.parse(r.at))throw Error("OFFICE_HANDOFF_RESPONSE");
    const from=r.sequence%2===0?LECTURE_ASSIGNMENT.drafterSlot:LECTURE_ASSIGNMENT.reviewerSlot;
    const to=r.sequence%2===0?LECTURE_ASSIGNMENT.reviewerSlot:LECTURE_ASSIGNMENT.drafterSlot;
    if(r.fromSlot!==from||r.toSlot!==to)throw Error("OFFICE_HANDOFF_RESPONSE");
    seen.add(r.id);
    return {id:r.id,taskId:r.taskId,topic:r.topic,fromSlot:from,toSlot:to,sequence:r.sequence,at:r.at,confirmedAt:r.confirmedAt};
  });
}
export function handoffLabel(h:Handoff):string{return h.sequence%2===0?"작성 → 독립 검수":"검수 → 수정 작성";}
