/** Proposed staff slots; these are not named appointments or authenticated users. */
export type FloorId = "5F" | "4F" | "3F" | "2F" | "1F" | "B1";
export type Readiness = "NOT_CONNECTED" | "ENGINE_TESTED";
export type StaffSlot = { id: string; floor: FloorId; role: string; responsibility: string; lead: boolean; readiness: Readiness };
export type OfficeFloor = { id: FloorId; team: string; english: string; color: string; staff: StaffSlot[] };
const floor = (id: FloorId, team: string, english: string, color: string, roles: readonly (readonly [string,string,Readiness?])[]): OfficeFloor => ({
  id, team, english, color,
  staff: roles.map(([role,responsibility,readiness],i)=>({id:id+"-"+String(i+1).padStart(2,"0"),floor:id,role,responsibility,lead:i===0,readiness:readiness??"NOT_CONNECTED"})),
});
export const OFFICE_FLOORS: readonly OfficeFloor[] = [
  floor("5F","마케팅팀","MARKETING","#86adff",[
    ["마케팅 팀장","전략 조정 및 결과 검토"],["시장분석 담당","공개 시장 정보 및 성과 분석"],["콘텐츠 전략 담당","홍보 기획 및 카피 초안"],["채널 운영 담당","게시 계획·성과 분석 초안"],
  ]),
  floor("4F","디자인팀","DESIGN","#bf9cff",[
    ["디자인 팀장","디자인 브리프 및 품질 관리"],["브랜드 디자인 담당","포스터·브랜드 시안"],["프레젠테이션 담당","강의 PPT 디자인 초안"],["영상 제작 담당","영상 구성 및 제작 초안"],
  ]),
  floor("3F","강의기획팀","CURRICULUM","#65d6c3",[
    ["강의기획 팀장","업무 배정 및 교육 품질 관리"],["강의안 작성 담당","60분 강의안·실습 초안 작성","ENGINE_TESTED"],["교육 검수 담당","별도 검수·시간표·난이도 점검","ENGINE_TESTED"],["교육 운영 담당","일정·준비물·체크리스트 초안"],
  ]),
  floor("2F","회계팀","ACCOUNTING","#eac57b",[
    ["회계 팀장","정산 검토 및 보고"],["입금 대사 담당","입금·신청 내역 대조 지원"],["강의료 정산 담당","강사료·공제 내역 검토 초안"],["재무 분석 담당","매출·미수금·비용 보고 초안"],
  ]),
  floor("1F","고객관리팀","CUSTOMER CARE","#79cafa",[
    ["고객관리 팀장","상담 업무 배정 및 품질 관리"],["문의 상담 담당","고객 문의 답변 초안"],["신청 관리 담당","수강 신청 및 등록 점검"],["수강생 지원 담당","출석·수료·후기 지원 초안"],
  ]),
  floor("B1","보안관제센터","SECURITY OPERATIONS","#f39d9c",[
    ["보안관제 팀장","보안 사건 분류 및 보고"],["접근권한 담당","권한·접근 정책 점검"],["보안 모니터링 담당","이상 징후 탐지 및 경보 검토"],["백업 담당","백업 및 복원 검증 계획"],["장애 복구 담당","장애 분류 및 복구 계획"],["비용 감시 담당","비용 한도 및 사용 기록 점검"],["감사기록 담당","업무·승인·변경 기록 검토"],
  ]),
];
export const OFFICE_STAFF = OFFICE_FLOORS.flatMap(f=>f.staff);
export const EXECUTIVE_ASSISTANT = {role:"대표 보조 AI",note:"27명 조직과 별도 · 연결 전"} as const;
export function findStaff(id: string): StaffSlot | undefined { return OFFICE_STAFF.find(s=>s.id===id); }
export function filterStaff(floorId: FloorId | "ALL", query: string): StaffSlot[] {
  const q=query.trim().toLocaleLowerCase("ko-KR");
  return OFFICE_STAFF.filter(s=>(floorId==="ALL"||s.floor===floorId)&&(!q||[s.id,s.role,s.responsibility,OFFICE_FLOORS.find(f=>f.id===s.floor)?.team??""].join(" ").toLocaleLowerCase("ko-KR").includes(q)));
}
export function summarizeOrganization() {
  return {total:OFFICE_STAFF.length,business:OFFICE_STAFF.filter(s=>s.floor!=="B1").length,security:OFFICE_STAFF.filter(s=>s.floor==="B1").length,engineTested:OFFICE_STAFF.filter(s=>s.readiness==="ENGINE_TESTED").length};
}

// Fixed, server-verified workflow route. This does not confer account privileges.
// Only the tested first workflow is routable; all other slots remain disconnected.
export const LECTURE_ASSIGNMENT = Object.freeze({
  drafterSlot:"3F-02",reviewerSlot:"3F-03",
  drafterPort:"OFFICE_LECTURE_DRAFTER",reviewerPort:"OFFICE_INDEPENDENT_REVIEWER",
});
export function canRouteLectureFrom(slotId: string): boolean {
  return slotId===LECTURE_ASSIGNMENT.drafterSlot || slotId===LECTURE_ASSIGNMENT.reviewerSlot;
}
export function assertLectureRoute(ports: {drafterId:string;reviewerId:string}): void {
  const writer=findStaff(LECTURE_ASSIGNMENT.drafterSlot),reviewer=findStaff(LECTURE_ASSIGNMENT.reviewerSlot);
  if (!writer || !reviewer || writer.id===reviewer.id || writer.readiness!=="ENGINE_TESTED" || reviewer.readiness!=="ENGINE_TESTED" ||
      ports.drafterId!==LECTURE_ASSIGNMENT.drafterPort || ports.reviewerId!==LECTURE_ASSIGNMENT.reviewerPort) {
    throw Error("OFFICE_ASSIGNMENT_NOT_ALLOWED");
  }
}
