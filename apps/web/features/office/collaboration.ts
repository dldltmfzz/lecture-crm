import { approvedLectureDraft,buildLecturePptx,makeLectureSlides } from "./lecture-pptx";
import type { Snapshot } from "./task-store";

export const COLLAB_STAGES=["DESIGN_READY","DESIGN_APPROVED","MARKETING_READY","MARKETING_APPROVED"] as const;
export type CollaborationStage=(typeof COLLAB_STAGES)[number];
export const COLLAB_OPERATIONS=["APPROVE_DESIGN","PREPARE_MARKETING","APPROVE_MARKETING"] as const;
export type CollaborationOperation=(typeof COLLAB_OPERATIONS)[number];
export type MarketingFacts={title:string;audience:string;objective:string;outcome:string;durationMinutes:60;designSha256:string};
export type Collaboration={task_id:string;lecture_version:number;version:number;stage:CollaborationStage;design_sha256:string;design_bytes:number;slide_count:number;marketing:MarketingFacts|null;created_at:string;design_approved_at:string|null;marketing_prepared_at:string|null;marketing_approved_at:string|null};
export type DesignArtifact={bytes:Uint8Array;sha256:string;size:number;slideCount:number};

const hash=/^[a-f0-9]{64}$/;
const validTime=(x:unknown):x is string=>typeof x==="string"&&Number.isFinite(Date.parse(x));
const bounded=(x:unknown,max:number):x is string=>typeof x==="string"&&x.trim().length>0&&x.length<=max;
const int=(x:unknown,min:number,max:number):x is number=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=min&&x<=max;
function obj(x:unknown):Record<string,unknown>{
  if(!x||typeof x!=="object"||Array.isArray(x))throw Error("OFFICE_COLLAB_RESPONSE");
  return x as Record<string,unknown>;
}
function parseMarketing(value:unknown,sha:string):MarketingFacts{
  const m=obj(value);
  if(Object.keys(m).length!==6||!bounded(m.title,160)||!bounded(m.audience,4000)||!bounded(m.objective,4000)||!bounded(m.outcome,4000)||m.durationMinutes!==60||m.designSha256!==sha)throw Error("OFFICE_COLLAB_RESPONSE");
  return {title:m.title,audience:m.audience,objective:m.objective,outcome:m.outcome,durationMinutes:60,designSha256:sha};
}
export function parseCollaboration(value:unknown,id:string,sourceVersion:number):Collaboration|null{
  if(value===null)return null;
  const r=obj(value);
  if(r.task_id!==id||r.lecture_version!==sourceVersion||!int(r.version,1,4)||r.stage!==COLLAB_STAGES[r.version-1]||typeof r.design_sha256!=="string"||!hash.test(r.design_sha256)||!int(r.design_bytes,1,5000000)||!int(r.slide_count,1,120)||!validTime(r.created_at))throw Error("OFFICE_COLLAB_RESPONSE");
  const version=r.version;
  if((version>=2?!validTime(r.design_approved_at):r.design_approved_at!==null)||(version>=3?!validTime(r.marketing_prepared_at):r.marketing_prepared_at!==null)||(version===4?!validTime(r.marketing_approved_at):r.marketing_approved_at!==null)||(version<3&&r.marketing!==null))throw Error("OFFICE_COLLAB_RESPONSE");
  return {task_id:id,lecture_version:sourceVersion,version,stage:COLLAB_STAGES[version-1],design_sha256:r.design_sha256,design_bytes:r.design_bytes,slide_count:r.slide_count,marketing:version>=3?parseMarketing(r.marketing,r.design_sha256):null,created_at:r.created_at,design_approved_at:r.design_approved_at as string|null,marketing_prepared_at:r.marketing_prepared_at as string|null,marketing_approved_at:r.marketing_approved_at as string|null};
}
export function requireCollaboration(value:unknown,id:string,sourceVersion:number):Collaboration{
  const row=parseCollaboration(value,id,sourceVersion);
  if(!row)throw Error("OFFICE_COLLAB_NOT_FOUND");
  return row;
}
export async function buildDesignArtifact(snapshot:Snapshot,sourceVersion:number):Promise<DesignArtifact>{
  const draft=approvedLectureDraft(snapshot,sourceVersion);
  const bytes=buildLecturePptx(draft),slideCount=makeLectureSlides(draft).length;
  if(bytes.length>5000000)throw Error("OFFICE_DECK_SIZE_LIMIT");
  const digest=await crypto.subtle.digest("SHA-256",Uint8Array.from(bytes).buffer);
  const sha256=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,"0")).join("");
  return {bytes,sha256,size:bytes.length,slideCount};
}
export function assertDesignArtifact(record:Collaboration,artifact:DesignArtifact){
  if(record.design_sha256!==artifact.sha256||record.design_bytes!==artifact.size||record.slide_count!==artifact.slideCount)throw Error("OFFICE_ARTIFACT_CHANGED");
}
export function marketingFacts(snapshot:Snapshot,sourceVersion:number,sha256:string):MarketingFacts{
  const d=approvedLectureDraft(snapshot,sourceVersion);
  if(!hash.test(sha256))throw Error("OFFICE_ARTIFACT_CHANGED");
  return parseMarketing({title:d.title,audience:d.audience,objective:d.objective,outcome:d.outcome,durationMinutes:60,designSha256:sha256},sha256);
}
export function marketingText(m:MarketingFacts):string{
  return [m.title,"60분 교육 과정","교육 대상: "+m.audience,"학습 목표: "+m.objective,"완성할 학습 결과: "+m.outcome,"일정·장소·수강료: 별도 확인"].join("\n\n");
}
export function nextCollaborationOperation(record:Collaboration):CollaborationOperation|null{
  return COLLAB_OPERATIONS[record.version-1]??null;
}
