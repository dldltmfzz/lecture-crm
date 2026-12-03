"use client";
import { useEffect,useState } from "react";
import Link from "next/link";
import { OFFICE_STAFF,OFFICE_FLOORS,type StaffSlot } from "./organization";
import { ACTIVITY_COLORS,projectStaffActivity,staffHandoffs,REHEARSAL_ACTIONS,type RehearsalAction } from "./staff-activity";
import { MEETING_SCOPES,meetingLabel,type MeetingScope } from "./meeting-planner";
import { startScene,advanceScene,type Rehearsal,type Scene } from "./activity-rehearsal";
import type { BoardResult } from "./task-board";
import type { HandoffResult } from "./handoffs";

const button="rounded-lg border border-[#69d9ef]/30 px-3 py-2 text-xs text-[#cce9fa] hover:bg-[#69d9ef]/10 disabled:opacity-40";
function Person({s,x,y,active}:{s:StaffSlot;x:number;y:number;active:boolean}){
  const color=OFFICE_FLOORS.find(f=>f.id===s.floor)!.color;
  return <g transform={"translate("+x+" "+y+")"} style={{transition:"transform 1s ease-in-out"}} aria-label={s.id}>
    <ellipse cy="12" rx="10" ry="3" fill="#07101a"/>
    <g className={active?"office-scene-actor":""}>
      <rect x="-6" y="-20" width="12" height="12" rx="1" fill="#d8b49a"/><path d="M-7 -21H7V-15H4V-18H-7Z" fill="#213447"/>
      <path d="M-8 -7H8V6H-8Z" fill="#3c566d"/><rect x="-1" y="-7" width="2" height="9" fill={color}/>
      <rect x="-6" y="6" width="5" height="7" fill="#273e54"/><rect x="1" y="6" width="5" height="7" fill="#273e54"/>
    </g><text y="23" fontSize="8" textAnchor="middle" fill="#c6d9eb">{s.id}</text>
  </g>;
}
export function OfficeStaffActivity({board,handoffs}:{board:BoardResult;handoffs:HandoffResult}){
  const [slotId,setSlotId]=useState("3F-02");
  const [scope,setScope]=useState<MeetingScope>("3F");
  const [scene,setScene]=useState<Rehearsal|null>(null);
  const [notice,setNotice]=useState("장면 선택 후 재생하세요.");
  const activity=projectStaffActivity(board);
  const selected=activity[slotId];
  const recent=staffHandoffs(slotId,handoffs);
  const phase=scene?.phases[scene.index];
  useEffect(()=>{
    if(!scene)return;
    const timer=window.setTimeout(()=>{
      const next=advanceScene(scene);
      setScene(next);
      if(!next)setNotice("시연 종료 · 직원 원래 위치로 복귀");
    },scene.phases[scene.index].duration);
    return ()=>window.clearTimeout(timer);
  },[scene]);
  function play(next:Scene){
    if(scene)return;
    try{setScene(startScene(null,next));setNotice("시연 재생 중 · 실제 업무 실행 없음");}catch{setNotice("시연을 시작할 수 없습니다.");}
  }
  const focus=scene?.participants??[slotId];
  const people=OFFICE_STAFF.filter(s=>focus.includes(s.id));
  const inMeeting=scene?.scene.kind==="meeting";
  const moved=!!scene&&scene.index>0&&scene.index<scene.phases.length-1;
  const showDestination=!!scene&&phase?.location!=="자리"&&!phase?.label.includes("복귀")&&(inMeeting?moved:scene.scene.kind==="staff"&&["coffee","report"].includes(scene.scene.action));
  return <section className="rounded-2xl border border-[#69d9ef]/30 bg-[linear-gradient(135deg,#10263a,#0b1422_55%,#141a2a)] p-4 md:p-6">
    <header className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-xs tracking-widest text-[#69d9ef]">PERSONNEL / ACTIVITY CONTROL</p><h2 className="mt-2 text-xl font-semibold">AI 직원 행동 관제</h2><p className="mt-2 text-xs leading-5 text-[#9aaec4]">업무 기록과 행동 시연을 분리합니다. 기록의 잠금은 실제 가동이나 회의 출석을 뜻하지 않습니다.</p></div><span className="rounded border border-[#eac57b]/30 px-2 py-1 text-xs text-[#eac57b]">시연 전용</span></header>
    <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_1.25fr]">
      <div className="space-y-3">
        <label className="block text-xs text-[#a3b6c9]">직원 선택<select value={slotId} disabled={!!scene} onChange={e=>setSlotId(e.target.value)} className="mt-1 w-full rounded-lg border border-white/15 bg-[#0b1422] p-2 text-sm">{OFFICE_STAFF.map(s=><option key={s.id} value={s.id}>{s.id} · {s.role}</option>)}</select></label>
        <div className="rounded-lg border border-white/10 bg-[#0b1422] p-3"><p className="text-xs text-[#9aaec4]">실제 업무 기록 기반 상태</p><p className="mt-2 font-semibold" style={{color:ACTIVITY_COLORS[selected.kind]}}>{selected.label}{selected.count!==null?" · 조회 "+selected.count+"건":""}</p><p className="mt-2 text-xs leading-5 text-[#9aaec4]">{selected.detail}</p>{selected.taskId&&<Link className="mt-2 inline-block text-xs text-[#69d9ef]" href={"/office/tasks/trial?task="+encodeURIComponent(selected.taskId)}>관련 업무 기록 확인</Link>}</div>
        <div className="flex flex-wrap gap-2">{REHEARSAL_ACTIONS.map(a=><button key={a.id} className={button} disabled={!!scene} type="button" onClick={()=>play({kind:"staff",slotId,action:a.id as RehearsalAction})}>{a.label}</button>)}</div>
        <label className="block text-xs text-[#9aaec4]">회의 장면<select value={scope} disabled={!!scene} onChange={e=>setScope(e.target.value as MeetingScope)} className="mt-1 w-full rounded-lg border border-white/15 bg-[#0b1422] p-2 text-sm">{MEETING_SCOPES.map(s=><option key={s} value={s}>{meetingLabel(s)}</option>)}</select></label>
        <div className="flex flex-wrap gap-2"><button type="button" className={button} disabled={!!scene} onClick={()=>play({kind:"meeting",scope})}>회의 이동 시연</button><button type="button" className={button} disabled={!scene} onClick={()=>{setScene(null);setNotice("시연 중지 · 자리 복귀 상태로 초기화");}}>시연 중지</button></div>
        <p className="text-xs text-[#9aaec4]" role="status">{notice}</p>
      </div>
      <div className="space-y-3">
        <div className="overflow-hidden rounded-xl border border-[#69d9ef]/25 bg-[#07121e] p-3">
          <div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold text-[#69d9ef]">{phase?.label??"동작 대기"}</span><span className="text-xs text-[#9aaec4]">{scene?scene.participants.length+"명 · "+phase?.location:"선택 직원 · 실제 위치 아님"}</span></div>
          <svg viewBox="0 0 400 250" className="mt-2 w-full" role="img" aria-label="직원 위치와 동작 시연">
            <defs><linearGradient id="activity-floor" x2="0" y2="1"><stop stopColor="#244357"/><stop offset="1" stopColor="#0d1d2b"/></linearGradient></defs>
            <rect x="4" y="18" width="392" height="222" rx="8" fill="url(#activity-floor)" stroke="#365c72"/>
            <path d="M200 20V240M12 75H388M12 150H388" stroke="#375366" strokeDasharray="3 6"/>
            <text x="20" y="34" fill="#8cb5cc" fontSize="10">WORKSTATIONS</text><text x="218" y="34" fill="#8cb5cc" fontSize="10">{inMeeting?"MEETING ROOM":"TEAM / LOUNGE"}</text>
            <rect x="220" y="54" width="160" height="160" rx="12" fill="#103247" fillOpacity=".5" stroke="#69d9ef" strokeOpacity=".35"/>
            {people.map((s,i)=>{
              const cols=5,homeX=26+(i%cols)*34,homeY=65+Math.floor(i/cols)*48;
              const destX=236+(i%cols)*32,destY=78+Math.floor(i/cols)*39;
              return <Person key={s.id} s={s} x={showDestination?destX:homeX} y={showDestination?destY:homeY} active={!!scene}/>;
            })}
          </svg>
          <style>{`@keyframes officeSceneActor{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}@media(prefers-reduced-motion:no-preference){.office-scene-actor{animation:officeSceneActor .65s ease-in-out infinite}}@media(prefers-reduced-motion:reduce){svg g{transition:none!important}}`}</style>
        </div>
        <div className="rounded-lg border border-white/10 p-3"><h3 className="text-xs font-semibold">확인된 인수인계 기록 · 최근 5건</h3>{handoffs.kind!=="ready"?<p className="mt-2 text-xs text-[#9aaec4]">인수인계 기록 조회 전 또는 조회 불가</p>:recent.length===0?<p className="mt-2 text-xs text-[#9aaec4]">조회 범위 내 해당 역할의 확인 기록 없음</p>:recent.map(h=><Link key={h.id} className="mt-2 block text-xs text-[#69d9ef]" href={"/office/tasks/trial?task="+encodeURIComponent(h.taskId)}>{h.fromSlot} → {h.toSlot} · {h.topic||"제목 없음"}</Link>)}</div>
      </div>
    </div>
    <p className="mt-3 text-xs text-[#9aaec4]">회의·업무·휴식·보고 시연은 하나씩만 재생됩니다. 회의 일정과 실제 운영 자동 실행은 별도 연결이 필요합니다.</p>
  </section>;
}
