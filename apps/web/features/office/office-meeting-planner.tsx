"use client";
import { useState } from "react";
import { MEETING_SCOPES,REHEARSAL_SCHEDULE,meetingLabel,meetingRoom,meetingParticipants,meetingRoutes,validateMeetingSchedule,type MeetingScope,type MeetingPlan } from "./meeting-planner";
export function OfficeMeetingPlanner(){
  const [schedule,setSchedule]=useState<MeetingPlan[]>(()=>validateMeetingSchedule(REHEARSAL_SCHEDULE));
  const [scope,setScope]=useState<MeetingScope>("ALL");
  const [time,setTime]=useState("09:00");
  const [duration,setDuration]=useState("20");
  const [topic,setTopic]=useState(REHEARSAL_SCHEDULE[0].topic);
  const [notice,setNotice]=useState("");
  function choose(next:MeetingScope){
    const plan=schedule.find(p=>p.scope===next)!;
    setScope(next);setTime(plan.time);setDuration(String(plan.minutes));setTopic(plan.topic);setNotice("");
  }
  function save(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();
    try{
      const next=validateMeetingSchedule(schedule.map(p=>p.scope===scope?{scope,time,minutes:Number(duration),topic}:p));
      setSchedule(next);setNotice("시연 일정 수정 완료 · 실제 회의 예약 아님");
    }catch(e){setNotice(e instanceof Error&&e.message==="OFFICE_MEETING_ROOM_CONFLICT"?"공용 회의실 시간이 겹칩니다. 다른 시간을 선택하세요.":"회의 시각, 시간 및 안건을 확인하세요.");}
  }
  const routes=meetingRoutes(scope);
  return <section className="rounded-2xl border border-[#69d9ef]/30 bg-[#111a29] p-4 md:p-6">
    <header><p className="text-xs tracking-widest text-[#69d9ef]">CONFERENCE / REHEARSAL</p><h2 className="mt-2 text-xl font-semibold">회의 일정 및 참석자 계획</h2><p className="mt-2 text-xs text-[#9aaec4]">시연 일정 · 실제 자동 회의 미연결 · 현재 화면에서만 변경됩니다.</p></header>
    <div className="mt-4 grid gap-4 xl:grid-cols-2">
      <form onSubmit={save} className="space-y-3 rounded-xl border border-white/10 bg-[#0b1422] p-4">
        <label className="block text-xs text-[#a3b6c9]">회의 종류<select className="mt-1 w-full rounded-lg border border-white/15 bg-[#111a29] p-2 text-sm text-white" value={scope} onChange={e=>choose(e.target.value as MeetingScope)}>{MEETING_SCOPES.map(s=><option key={s} value={s}>{meetingLabel(s)}</option>)}</select></label>
        <div className="grid grid-cols-2 gap-2"><label className="min-w-0 text-xs text-[#a3b6c9]">시각 (KST)<input type="time" required value={time} onChange={e=>setTime(e.target.value)} className="mt-1 w-full rounded-lg border border-white/15 bg-[#111a29] p-2 text-sm"/></label><label className="min-w-0 text-xs text-[#a3b6c9]">회의 시간(분)<input type="number" required min={5} max={120} value={duration} onChange={e=>setDuration(e.target.value)} className="mt-1 w-full rounded-lg border border-white/15 bg-[#111a29] p-2 text-sm"/></label></div>
        <label className="block text-xs text-[#a3b6c9]">안건<textarea required maxLength={160} value={topic} onChange={e=>setTopic(e.target.value)} className="mt-1 w-full rounded-lg border border-white/15 bg-[#111a29] p-2 text-sm" rows={2}/></label>
        <button type="submit" className="rounded-lg border border-[#69d9ef]/40 px-3 py-2 text-sm text-[#69d9ef]">시연 일정 수정</button>
        {notice&&<p role="status" className="text-xs text-[#e9c27e]">{notice}</p>}
      </form>
      <div className="space-y-2"><h3 className="font-medium">오늘의 시연 일정</h3>{schedule.map(p=><button type="button" key={p.scope} aria-pressed={scope===p.scope} onClick={()=>choose(p.scope)} className={"flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs "+(scope===p.scope?"border-[#69d9ef] bg-[#20354b]":"border-white/10 hover:bg-white/5")}><span>{p.time} · {meetingLabel(p.scope)}</span><span className="text-[#9aaec4]">{p.minutes}분 · {meetingParticipants(p.scope).length}명 · {meetingRoom(p.scope)}</span></button>)}</div>
    </div>
    <div className="mt-4 rounded-xl border border-[#69d9ef]/20 bg-[#0b1422] p-4">
      <h3 className="font-medium">{meetingRoom(scope)} 회의실 · 참석 대상 {meetingParticipants(scope).length}명</h3>
      <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">{routes.map(r=><div key={r.from} className="rounded-lg bg-white/5 p-3"><p className="text-sm font-semibold text-[#69d9ef]">{r.from} → {r.to}</p><p className="mt-1 text-xs text-[#9aaec4]">{r.participants.length}명 · {r.elevator?"엘리베이터":"같은 층 이동"}</p><p className="mt-1 break-words text-xs text-[#9aaec4]">{r.participants.join(", ")}</p></div>)}</div>
      <p className="mt-3 text-xs leading-5 text-[#9aaec4]">B1 보안회의는 업무팀과 분리됩니다. 시연 계획은 실제 출석·투표·정책 승인 기록을 생성하지 않습니다.</p>
    </div>
  </section>;
}
