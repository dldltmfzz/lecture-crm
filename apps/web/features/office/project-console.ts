import { parseBoardRows,boardStatus,type BoardRow } from "./task-board";
import { COLLAB_STAGES,type CollaborationStage } from "./collaboration";
export type ProjectRow=BoardRow&{collaboration:{lectureVersion:number;version:number;stage:CollaborationStage;slideCount:number}|null};
export type ProjectResult={kind:"disabled"|"unavailable"}|{kind:"ready";rows:ProjectRow[]};
export type ProjectAction={label:string;team:string;path:"lecture"|"collaboration";kind:"attention"|"approval"|"work"|"complete"};
export function parseProjectRows(value:unknown):ProjectRow[]{
  const rows=parseBoardRows(value);
  if(!Array.isArray(value))throw Error("OFFICE_PROJECT_RESPONSE");
  return rows.map((r,i)=>{
    const c=(value[i] as Record<string,unknown>).collaboration;
    if(c===null)return {...r,collaboration:null};
    if(!c||typeof c!=="object"||Array.isArray(c)||r.running||r.status!=="APPROVED")throw Error("OFFICE_PROJECT_RESPONSE");
    const v=c as Record<string,unknown>;
    if(v.lectureVersion!==r.version||typeof v.version!=="number"||!Number.isInteger(v.version)||v.version<1||v.version>4||v.stage!==COLLAB_STAGES[v.version-1]||typeof v.slideCount!=="number"||!Number.isInteger(v.slideCount)||v.slideCount<1||v.slideCount>120)throw Error("OFFICE_PROJECT_RESPONSE");
    return {...r,collaboration:{lectureVersion:r.version,version:v.version,stage:COLLAB_STAGES[v.version-1],slideCount:v.slideCount}};
  });
}
export function projectAction(row:ProjectRow):ProjectAction{
  if(row.running)return {label:"실행 잠금 및 결과 확인",team:"3F 강의기획",path:"lecture",kind:"attention"};
  if(row.status==="READY_FOR_APPROVAL")return {label:"강의안 검토 및 승인",team:"대표",path:"lecture",kind:"approval"};
  if(row.status==="RECEIVED"||row.status==="CHANGES_REQUESTED")return {label:"작성·검수 실행 승인",team:"3F 강의기획",path:"lecture",kind:"work"};
  if(row.status!=="APPROVED")return {label:boardStatus(row),team:"대표 · 강의기획",path:"lecture",kind:"attention"};
  switch(row.collaboration?.stage){
    case "DESIGN_READY":return {label:"PPT 확인 및 승인",team:"대표 · 4F",path:"collaboration",kind:"approval"};
    case "DESIGN_APPROVED":return {label:"홍보 초안 생성",team:"5F 마케팅",path:"collaboration",kind:"work"};
    case "MARKETING_READY":return {label:"홍보 초안 검토 및 승인",team:"대표 · 5F",path:"collaboration",kind:"approval"};
    case "MARKETING_APPROVED":return {label:"내부 협업 승인 완료",team:"3F · 4F · 5F",path:"collaboration",kind:"complete"};
    default:return {label:"PPT 생성 및 기록",team:"4F 디자인",path:"collaboration",kind:"work"};
  }
}
export function projectHref(row:ProjectRow):string{
  const base="/office/tasks/trial";
  return projectAction(row).path==="lecture"?base+"?task="+encodeURIComponent(row.id):base+"/collaboration?task="+encodeURIComponent(row.id)+"&version="+row.version;
}
export function projectSummary(rows:readonly ProjectRow[]){
  const counts={attention:0,approval:0,work:0,complete:0};
  for(const r of rows)counts[projectAction(r).kind]++;
  return counts;
}
export function sortProjects(rows:readonly ProjectRow[]):ProjectRow[]{
  const order={attention:0,approval:1,work:2,complete:3};
  return [...rows].sort((a,b)=>order[projectAction(a).kind]-order[projectAction(b).kind]||Date.parse(b.updatedAt)-Date.parse(a.updatedAt)||a.id.localeCompare(b.id));
}
