"use client";
import { useState } from "react";
import Link from "next/link";
import { handoffLabel, type HandoffResult, type Handoff } from "./handoffs";
import { LECTURE_ASSIGNMENT, findStaff } from "./organization";

function Clock({value}:{value:string}){
  return <time dateTime={value}>{new Date(value).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"})}</time>;
}
function PixelPerson({x,color,role}:{x:number;color:string;role:string}){
  return <g transform={"translate("+x+" 32)"} aria-label={role}>
    <rect x="-16" y="52" width="32" height="4" fill="#0a1320"/>
    <rect x="-10" y="0" width="20" height="20" fill="#e8b995"/>
    <path d="M-13 0H-8V-5H9V-1H13V8H8V4H-8V10H-13Z" fill="#273247"/>
    <rect x="-6" y="8" width="3" height="3" fill="#182333"/><rect x="4" y="8" width="3" height="3" fill="#182333"/>
    <path d="M-15 24H-7V20H7V24H15V43H-15Z" fill="#38516a"/>
    <rect x="-2" y="25" width="4" height="15" fill={color}/>
    <rect x="-12" y="43" width="10" height="9" fill="#203044"/><rect x="2" y="43" width="10" height="9" fill="#203044"/>
  </g>;
}
function Replay({event,play}:{event:Handoff;play:number}){
  const forward=event.fromSlot===LECTURE_ASSIGNMENT.drafterSlot;
  const start=forward?56:244,end=forward?244:56;
  return <div className="overflow-hidden rounded-xl border border-[#43637b] bg-[#0b1422] p-3">
    <svg viewBox="0 0 300 122" className="w-full [shape-rendering:crispEdges]" role="img" aria-label={handoffLabel(event)+" 기록 재생"}>
      <rect x="0" y="0" width="300" height="122" fill="#101e2e"/>
      <path d="M0 15H300M0 105H300M100 15V105M200 15V105" stroke="#274057" strokeWidth="1"/>
      <rect x="12" y="79" width="85" height="18" fill="#263b4f"/><rect x="203" y="79" width="85" height="18" fill="#263b4f"/>
      <rect x="25" y="74" width="22" height="9" fill="#69d9ef"/><rect x="252" y="74" width="22" height="9" fill="#b7a5f1"/>
      <PixelPerson x={56} color="#69d9ef" role="작성 담당"/><PixelPerson x={244} color="#b7a5f1" role="검수 담당"/>
      <path d={forward?"M84 55H216L209 48M216 55L209 62":"M216 55H84L91 48M84 55L91 62"} fill="none" stroke="#526e83" strokeWidth="2" strokeDasharray="5 4"/>
      <g key={event.id+"-"+play} className={play>0?"office-handoff-motion":""} style={{"--office-start":"translateX("+start+"px)","--office-end":"translateX("+end+"px)",transform:"translateX("+end+"px)"} as React.CSSProperties}>
        <rect x="-9" y="45" width="18" height="13" rx="1" fill="#e9c27e"/><path d="M-5 49H5M-5 53H3" stroke="#5a4932" strokeWidth="1"/>
      </g>
      <text x="56" y="112" textAnchor="middle" fontSize="9" fill="#c9d8e6">3F-02</text>
      <text x="244" y="112" textAnchor="middle" fontSize="9" fill="#c9d8e6">3F-03</text>
    </svg>
    <style>{`@keyframes officeHandoffTransfer{0%{transform:var(--office-start)} 100%{transform:var(--office-end)}} @media (prefers-reduced-motion:no-preference){.office-handoff-motion{animation:officeHandoffTransfer 1.35s ease-in-out both}}`}</style>
    <div className="flex justify-between gap-2 text-xs text-[#a3b6c9]"><span>강의안 작성</span><span>교육 검수</span></div>
  </div>;
}
export function OfficeHandoffPanel({result}:{result:HandoffResult}){
  const [selectedId,setSelectedId]=useState<string|null>(null);
  const [play,setPlay]=useState(0);
  const rows=result.kind==="ready"?result.rows:[];
  const selected=rows.find(r=>r.id===selectedId)??rows[0];
  const button="rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold hover:bg-white/5";
  return <section className="rounded-2xl border border-white/10 bg-[#111a29] p-4 md:p-6">
    <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-xs tracking-widest text-[#69d9ef]">3F / VERIFIED HANDOFFS</p><h2 className="mt-2 text-xl font-semibold">직원 간 업무 인수인계</h2><p className="mt-2 text-xs leading-5 text-[#9aaec4]">실제 호출 원장에서 같은 실행의 연속 두 응답 완료가 확인된 기록만 조회합니다. 기록 재생은 실시간 직원 움직임이 아닙니다.</p></div><Link href="/office" className={button}>기록 새로고침</Link></div>
    {result.kind!=="ready"?<p className="mt-4 rounded-lg border border-[#e9c27e]/25 p-4 text-sm text-[#e9c27e]" role="status">{result.kind==="disabled"?"운영 저장 기능 비활성화 · 인수인계 기록을 조회하지 않습니다.":"인수인계 기록 조회 불가 · 연결 또는 권한 확인 필요"}</p>:!selected?<p className="mt-4 text-sm text-[#9aaec4]">확인된 인수인계 기록이 없습니다. 미완료·불확실한 호출은 재생하지 않습니다.</p>:<div className="mt-4 grid gap-4 xl:grid-cols-[1fr_1.2fr]">
      <div className="space-y-2"><p className="text-xs text-[#9aaec4]">최근 확인된 {rows.length}건 · 최대 50건</p><div className="max-h-96 space-y-2 overflow-y-auto">{rows.map(r=><button type="button" key={r.id} aria-pressed={selected.id===r.id} onClick={()=>{setSelectedId(r.id);setPlay(0)}} className={"block w-full rounded-lg border p-3 text-left "+(selected.id===r.id?"border-[#69d9ef] bg-[#20354b]":"border-white/10 hover:bg-white/5")}><p className="break-words text-sm font-semibold">{r.topic||"제목 없음"}</p><p className="mt-1 text-xs text-[#69d9ef]">{handoffLabel(r)} · {r.sequence}번째 호출</p><p className="mt-1 text-[11px] text-[#9aaec4]"><Clock value={r.confirmedAt}/></p></button>)}</div></div>
      <div className="space-y-3"><Replay event={selected} play={play}/><p className="text-sm font-semibold">{findStaff(selected.fromSlot)?.role} → {findStaff(selected.toSlot)?.role}</p><p className="text-xs text-[#9aaec4]">후속 호출 예약: <Clock value={selected.at}/> · 응답 확인: <Clock value={selected.confirmedAt}/></p><div className="flex flex-wrap gap-2"><button type="button" className={button+" border-[#69d9ef]/40 text-[#69d9ef]"} onClick={()=>setPlay(n=>n+1)}>인수인계 기록 재생</button><Link className={button} href={"/office/tasks/trial?task="+encodeURIComponent(selected.taskId)}>업무 결과 확인</Link></div><p className="text-xs text-[#9aaec4]">확인된 호출 순서를 시각화합니다. 강의안 품질 통과·대표 승인 여부는 업무 상세에서 확인하세요.</p></div>
    </div>}
  </section>;
}
