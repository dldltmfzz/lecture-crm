import { meetingParticipants, meetingRoom, type MeetingScope } from "./meeting-planner";
import { rehearsalRoute, type RehearsalAction } from "./staff-activity";
export type Scene={kind:"staff";slotId:string;action:RehearsalAction}|{kind:"meeting";scope:MeetingScope};
export type Phase={label:string;location:string;duration:number};
export type Rehearsal={scene:Scene;participants:string[];phases:Phase[];index:number};
export function startScene(active:Rehearsal|null,scene:Scene):Rehearsal{
  if(active)throw Error("OFFICE_REHEARSAL_BUSY");
  if(scene.kind==="meeting"){
    const room=meetingRoom(scene.scope);
    return {scene,participants:meetingParticipants(scene.scope).map(s=>s.id),index:0,phases:[
      {label:"회의 소집",location:"자리",duration:900},{label:"회의실 이동",location:room,duration:1600},
      {label:"모의 회의 진행",location:room,duration:2600},{label:"자리 복귀",location:"자리",duration:1600}
    ]};
  }
  const r=rehearsalRoute(scene.slotId,scene.action);
  const phases:Phase[]=scene.action==="coffee"?[
    {label:"휴게공간 이동",location:r.target,duration:1200},{label:"커피 휴식 시연",location:r.target,duration:2000},{label:"자리 복귀",location:r.slotId,duration:1200}
  ]:scene.action==="report"?[
    {label:"팀장 자리 이동",location:r.target,duration:1200},{label:"보고 장면 시연",location:r.target,duration:2000},{label:"자리 복귀",location:r.slotId,duration:1200}
  ]:scene.action==="desk"?[{label:"업무 장면 시연",location:r.slotId,duration:2200}]:[{label:"자리 복귀",location:r.slotId,duration:1000}];
  return {scene,participants:[scene.slotId],phases,index:0};
}
export function advanceScene(current:Rehearsal|null):Rehearsal|null{
  if(!current||current.index+1>=current.phases.length)return null;
  return {...current,index:current.index+1};
}
