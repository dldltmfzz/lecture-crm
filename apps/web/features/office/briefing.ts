import { boardStatus, summarizeBoard, type BoardResult, type BoardRow } from "./task-board";
import { type HandoffResult } from "./handoffs";
export type BriefingMode="overview"|"approval"|"attention"|"handoffs";
export type BriefingItem={id:string;topic:string;detail:string};
export type Briefing={text:string;items:BriefingItem[]};
const scope="조회된 최근 최대 50건 기준입니다. 전체 사업 실적이나 실시간 직원 상태는 포함하지 않습니다.";
function describe(rows:readonly BoardRow[]):BriefingItem[]{
  return rows.slice(0,8).map(row=>({id:row.id,topic:row.topic,detail:boardStatus(row)+" · 버전 "+row.version}));
}
export function makeBriefing(mode:BriefingMode,board:BoardResult,handoffs:HandoffResult):Briefing {
  if(mode==="handoffs"){
    if(handoffs.kind!=="ready")return {text:handoffs.kind==="disabled"?"대표님, 업무 저장 기능이 꺼져 있어 인수인계 기록을 조회하지 않았습니다.":"대표님, 인수인계 기록 조회에 실패했습니다. 기록이 없다고 판단할 수 없습니다.",items:[]};
    return {text:"대표님, 조회된 최근 인수인계 기록은 "+handoffs.rows.length+"건입니다. 동일 실행의 연속 두 응답 완료 기록이며 품질 통과 또는 대표 승인을 뜻하지 않습니다. 최대 50건 기준입니다.",items:handoffs.rows.slice(0,8).map(h=>({id:h.taskId,topic:h.topic,detail:h.fromSlot+" → "+h.toSlot+" · 응답 확인"}))};
  }
  if(board.kind!=="ready")return {text:board.kind==="disabled"?"대표님, 운영 업무 저장 기능이 비활성화되어 있습니다. 업무 건수와 승인 현황은 확인할 수 없습니다.":"대표님, 업무 현황 조회에 실패했습니다. 0건 또는 정상 상태로 판단하지 마시고 연결을 확인해 주세요.",items:[]};
  const rows=board.rows;
  const counts=summarizeBoard(rows);
  const approval=rows.filter(r=>!r.running&&r.status==="READY_FOR_APPROVAL");
  const attention=rows.filter(r=>r.running||["NEEDS_REPRESENTATIVE_REVIEW","FAILED","HELD"].includes(r.status));
  if(mode==="approval")return {text:"대표님, 조회된 업무 중 최종 승인 대기는 "+approval.length+"건입니다. 추가 검토가 필요한 업무와 실행 잠금 업무는 승인 대기에서 제외했습니다. "+scope,items:describe(approval)};
  if(mode==="attention")return {text:"대표님, 확인이 필요한 업무는 "+attention.length+"건입니다. 실행 잠금은 "+counts.locked+"건이며 실제 가동 중이라는 뜻은 아닙니다. 실패·보류·추가 검토는 업무 상세에서 확인해 주세요. "+scope,items:describe(attention)};
  return {text:"대표님, 조회된 업무는 "+counts.total+"건입니다. 실행 대기 "+counts.waiting+"건, 최종 승인 대기 "+approval.length+"건, 승인 완료 "+counts.approved+"건, 확인 필요 "+attention.length+"건입니다. "+scope,items:describe([...attention,...approval])};
}
