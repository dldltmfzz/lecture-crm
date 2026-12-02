import { OFFICE_FLOORS, OFFICE_STAFF, type FloorId } from "./organization";

export type MeetingScope = "ALL" | FloorId;
export type MeetingPlan = { scope:MeetingScope; time:string; minutes:number; topic:string };
export type MeetingRoute = { from:FloorId; to:"1F"|"B1"; participants:string[]; elevator:boolean };
export const MEETING_SCOPES:readonly MeetingScope[]=["ALL","5F","4F","3F","2F","1F","B1"];
export const REHEARSAL_SCHEDULE:readonly MeetingPlan[]=MEETING_SCOPES.map((scope,i)=>({
  scope,time:["09:00","09:30","10:00","10:30","11:00","11:30","12:00"][i],minutes:20,
  topic:scope==="ALL"?"업무 우선순위 및 협업 개선안 검토":scope==="B1"?"보안 점검 및 복구 준비 검토":OFFICE_FLOORS.find(f=>f.id===scope)!.team+" 업무 현황 검토"
}));
export function meetingLabel(scope:MeetingScope){return scope==="ALL"?"업무팀 전체회의":(OFFICE_FLOORS.find(f=>f.id===scope)?.team??"미확인")+" 회의";}
export function meetingParticipants(scope:MeetingScope){
  if(!MEETING_SCOPES.includes(scope))throw Error("OFFICE_MEETING_SCOPE");
  return OFFICE_STAFF.filter(s=>scope==="ALL"?s.floor!=="B1":s.floor===scope);
}
export function meetingRoom(scope:MeetingScope):"1F"|"B1" {
  if(!MEETING_SCOPES.includes(scope))throw Error("OFFICE_MEETING_SCOPE");
  return scope==="B1"?"B1":"1F";
}
export function meetingRoutes(scope:MeetingScope):MeetingRoute[]{
  const people=meetingParticipants(scope),to=meetingRoom(scope);
  return OFFICE_FLOORS.flatMap(f=>{
    const participants=people.filter(s=>s.floor===f.id).map(s=>s.id);
    return participants.length?[{from:f.id,to,participants,elevator:f.id!==to}]:[];
  });
}
function minute(time:string){
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw Error("OFFICE_MEETING_TIME");
  return Number(time.slice(0,2))*60+Number(time.slice(3));
}
export function validateMeetingSchedule(plans:readonly MeetingPlan[]):MeetingPlan[]{
  if(plans.length>MEETING_SCOPES.length)throw Error("OFFICE_MEETING_LIMIT");
  const scopes=new Set<MeetingScope>();
  const clean=plans.map(p=>{
    if(!MEETING_SCOPES.includes(p.scope)||scopes.has(p.scope))throw Error("OFFICE_MEETING_SCOPE");
    scopes.add(p.scope);
    const start=minute(p.time);
    if(!Number.isInteger(p.minutes)||p.minutes<5||p.minutes>120||start+p.minutes>1440)throw Error("OFFICE_MEETING_DURATION");
    const topic=p.topic.trim();
    if(!topic||topic.length>160)throw Error("OFFICE_MEETING_TOPIC");
    return {scope:p.scope,time:p.time,minutes:p.minutes,topic};
  });
  for(let i=0;i<clean.length;i++)for(let j=i+1;j<clean.length;j++){
    const a=clean[i],b=clean[j];
    if(meetingRoom(a.scope)===meetingRoom(b.scope)&&minute(a.time)<minute(b.time)+b.minutes&&minute(b.time)<minute(a.time)+a.minutes)throw Error("OFFICE_MEETING_ROOM_CONFLICT");
  }
  return clean.sort((a,b)=>minute(a.time)-minute(b.time));
}
export type Vote="yes"|"no"|"abstain";
export function summarizeRehearsalVotes(scope:MeetingScope,votes:Readonly<Record<string,Vote>>){
  const participants=meetingParticipants(scope);
  const allowed=new Set(participants.map(p=>p.id));
  const count={yes:0,no:0,abstain:0};
  for(const [id,v] of Object.entries(votes)){
    if(!allowed.has(id)||!["yes","no","abstain"].includes(v))throw Error("OFFICE_MEETING_VOTE");
    count[v]++;
  }
  const threshold=Math.floor(participants.length/2)+1;
  const allVoted=Object.keys(votes).length===participants.length;
  return {...count,threshold,allVoted,proposalReady:allVoted&&count.yes>=threshold,requiresRepresentativeApproval:true as const};
}
