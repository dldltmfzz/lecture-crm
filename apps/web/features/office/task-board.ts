import { LECTURE_ASSIGNMENT } from "./organization";
import type { Status } from "./workflow";
export type BoardRow = {
  id:string; topic:string; status:Status; version:number; cycle:number; attemptCount:number;
  workflow:"lecture_v1"; drafterSlot:string; reviewerSlot:string; running:boolean;
  claimedAt:string|null; updatedAt:string;
};
export type BoardResult = {kind:"disabled"|"unavailable"} | {kind:"ready";rows:BoardRow[]};
const statuses:readonly Status[]=["RECEIVED","DRAFTING","REVIEWING","REVISING","READY_FOR_APPROVAL","NEEDS_REPRESENTATIVE_REVIEW","FAILED","APPROVED","CHANGES_REQUESTED","HELD"];
const idPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function validTime(v:unknown):v is string {return typeof v==="string"&&Number.isFinite(Date.parse(v));}
function integer(v:unknown,min:number):v is number{return typeof v==="number"&&Number.isSafeInteger(v)&&v>=min;}
export function parseBoardRows(value:unknown):BoardRow[]{
  if(!Array.isArray(value)||value.length>50)throw Error("OFFICE_BOARD_RESPONSE");
  const seen=new Set<string>();
  return value.map(v=>{
    if(!v||typeof v!=="object"||Array.isArray(v))throw Error("OFFICE_BOARD_RESPONSE");
    const r=v as Record<string,unknown>;
    if(typeof r.id!=="string"||!idPattern.test(r.id)||seen.has(r.id)||typeof r.topic!=="string"||r.topic.length>160||
      typeof r.status!=="string"||!statuses.includes(r.status as Status)||!integer(r.version,1)||!integer(r.cycle,0)||!integer(r.attemptCount,0)||
      r.workflow!=="lecture_v1"||r.drafterSlot!==LECTURE_ASSIGNMENT.drafterSlot||r.reviewerSlot!==LECTURE_ASSIGNMENT.reviewerSlot||
      typeof r.running!=="boolean"||!validTime(r.updatedAt)||(r.running?!validTime(r.claimedAt):r.claimedAt!==null))throw Error("OFFICE_BOARD_RESPONSE");
    seen.add(r.id);
    return {id:r.id,topic:r.topic,status:r.status as Status,version:r.version,cycle:r.cycle,attemptCount:r.attemptCount,workflow:"lecture_v1",drafterSlot:r.drafterSlot,reviewerSlot:r.reviewerSlot,running:r.running,claimedAt:r.claimedAt as string|null,updatedAt:r.updatedAt};
  });
}
export function summarizeBoard(rows:readonly BoardRow[]){
  return {total:rows.length,locked:rows.filter(r=>r.running).length,
    waiting:rows.filter(r=>!r.running&&["RECEIVED","CHANGES_REQUESTED"].includes(r.status)).length,
    review:rows.filter(r=>!r.running&&["READY_FOR_APPROVAL","NEEDS_REPRESENTATIVE_REVIEW"].includes(r.status)).length,
    approved:rows.filter(r=>!r.running&&r.status==="APPROVED").length,
    attention:rows.filter(r=>!r.running&&["FAILED","HELD"].includes(r.status)).length};
}
export function boardStatus(row:BoardRow):string {
  if(row.running)return "실행 잠금 · 결과 확인 필요";
  const labels:Record<Status,string>={RECEIVED:"실행 대기",DRAFTING:"작성 기록",REVIEWING:"검수 기록",REVISING:"수정 기록",READY_FOR_APPROVAL:"대표 승인 대기",NEEDS_REPRESENTATIVE_REVIEW:"추가 검토 필요",FAILED:"실패 · 확인 필요",APPROVED:"대표 승인 완료",CHANGES_REQUESTED:"수정 실행 대기",HELD:"보류"};
  return labels[row.status];
}
