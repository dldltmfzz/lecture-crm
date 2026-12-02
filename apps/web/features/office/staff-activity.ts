import { OFFICE_STAFF, canRouteLectureFrom } from "./organization";
import { boardStatus, type BoardResult } from "./task-board";
import type { Handoff, HandoffResult } from "./handoffs";

// This is an evidence projection, not a worker heartbeat, utilization estimate,
// or attendance tracker. Only the first lecture workflow has stored assignments.
export type ActivityKind="DISCONNECTED"|"UNAVAILABLE"|"NO_RECORD"|"LOCKED"|"ATTENTION"|"APPROVAL"|"WAITING"|"RECORDED";
export type StaffActivity={slotId:string;kind:ActivityKind;label:string;count:number|null;taskId?:string;detail:string};
export const ACTIVITY_COLORS:Record<ActivityKind,string>={
  DISCONNECTED:"#64748b",UNAVAILABLE:"#64748b",NO_RECORD:"#64748b",LOCKED:"#eac57b",
  ATTENTION:"#f39d9c",APPROVAL:"#86adff",WAITING:"#65d6c3",RECORDED:"#65d6c3"
};
export function projectStaffActivity(board:BoardResult):Record<string,StaffActivity>{
  return Object.fromEntries(OFFICE_STAFF.map(s=>{
    const slotId=s.id;
    let result:StaffActivity;
    if(!canRouteLectureFrom(slotId))result={slotId,kind:"DISCONNECTED",label:"미연결",count:null,detail:"이 역할의 실행 엔진과 업무 기록은 연결되지 않았습니다."};
    else if(board.kind!=="ready")result={slotId,kind:"UNAVAILABLE",label:"조회 전",count:null,detail:board.kind==="disabled"?"업무 저장 기능이 비활성화되어 있습니다.":"업무 기록 조회에 실패했습니다."};
    else {
      const rows=board.rows.filter(r=>r.drafterSlot===slotId||r.reviewerSlot===slotId);
      const locked=rows.find(r=>r.running);
      const attention=rows.find(r=>!r.running&&["FAILED","HELD","NEEDS_REPRESENTATIVE_REVIEW"].includes(r.status));
      const approval=rows.find(r=>!r.running&&r.status==="READY_FOR_APPROVAL");
      const waiting=rows.find(r=>!r.running&&["RECEIVED","CHANGES_REQUESTED"].includes(r.status));
      const chosen=locked??attention??approval??waiting??rows[0];
      const kind:ActivityKind=locked?"LOCKED":attention?"ATTENTION":approval?"APPROVAL":waiting?"WAITING":chosen?"RECORDED":"NO_RECORD";
      const label=kind==="LOCKED"?"실행 확인 필요":kind==="ATTENTION"?"검토 필요":kind==="APPROVAL"?"대표 승인 대기":kind==="WAITING"?"배정 기록":kind==="RECORDED"?"업무 기록":"조회 기록 없음";
      result={slotId,kind,label,count:rows.length,taskId:chosen?.id,detail:chosen?boardStatus(chosen)+" · 버전 "+chosen.version+" · 최근 최대 50건 기준. 실제 가동 여부는 확인되지 않았습니다.":"조회 범위에 배정된 업무가 없습니다. 휴식 또는 유휴 상태를 뜻하지 않습니다."};
    }
    return [slotId,result];
  }));
}
export function staffHandoffs(slotId:string,result:HandoffResult):Handoff[]{
  if(result.kind!=="ready"||!canRouteLectureFrom(slotId))return [];
  return result.rows.filter(h=>h.fromSlot===slotId||h.toSlot===slotId).slice().sort((a,b)=>Date.parse(b.confirmedAt)-Date.parse(a.confirmedAt)||b.id.localeCompare(a.id)).slice(0,5);
}
export type RehearsalAction="desk"|"coffee"|"report"|"return";
export const REHEARSAL_ACTIONS:readonly {id:RehearsalAction;label:string;detail:string}[]=[
  {id:"desk",label:"자리에서 업무",detail:"작업 장면을 시연합니다."},
  {id:"coffee",label:"커피 휴식",detail:"휴식 공간으로 이동하는 가상 장면입니다."},
  {id:"report",label:"팀장에게 보고",detail:"같은 층 팀장 자리로 이동하는 가상 장면입니다."},
  {id:"return",label:"자리로 복귀",detail:"자기 자리로 돌아오는 가상 장면입니다."}
];
export function rehearsalRoute(slotId:string,action:RehearsalAction){
  const staff=OFFICE_STAFF.find(s=>s.id===slotId);
  if(!staff||!REHEARSAL_ACTIONS.some(a=>a.id===action))throw Error("OFFICE_ACTIVITY_REHEARSAL");
  const leader=OFFICE_STAFF.find(s=>s.floor===staff.floor&&s.lead)!;
  // Security team never leaves its own restricted floor for a rehearsal.
  const home=staff.id;
  const target=action==="coffee"?staff.floor+"-휴게공간":action==="report"?leader.id:home;
  return {slotId:home,floor:staff.floor,action,target,simulated:true as const};
}
