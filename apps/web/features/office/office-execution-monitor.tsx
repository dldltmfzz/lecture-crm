"use client";
import { useState,useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { executionLabel,evidenceColor,type ExecutionResult,type ExecutionEvidence } from "./execution-evidence";
import { LECTURE_ASSIGNMENT,findStaff } from "./organization";
const roles=[LECTURE_ASSIGNMENT.drafterSlot,LECTURE_ASSIGNMENT.reviewerSlot];
const fmt=(value:string)=>new Date(value).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"});
function EvidenceRow({row}:{row:ExecutionEvidence}){
  const [replay,setReplay]=useState(0);
  const color=evidenceColor(row);
  return <article className="rounded-xl border border-white/10 bg-[#0b1422] p-3">
    <div className="flex flex-wrap items-start justify-between gap-2"><Link href={"/office/tasks/trial?task="+encodeURIComponent(row.taskId)} className="min-w-0 break-words text-sm font-semibold text-[#c6efff]">{row.topic||"제목 없음"}</Link><span className="font-mono text-[11px] text-[#9aaec4]">v{row.version}{row.sequence===null?"":" / "+row.sequence+"차 호출"}</span></div>
    <p className="mt-2 text-xs font-semibold" style={{color}}>{executionLabel(row)}</p>
    <p className="mt-1 text-xs text-[#9aaec4]">기록 시각: {fmt(row.observedAt)}</p>
    {row.state==="completed"&&<div className="mt-3 flex flex-wrap items-center gap-2">
      <button type="button" onClick={()=>setReplay(n=>n+1)} className="rounded-lg border border-[#69d9ef]/40 px-3 py-2 text-xs text-[#69d9ef]">응답 확인 장면 재생</button>
      <span key={row.taskId+"-"+row.version+"-"+row.sequence+"-"+replay} className={"rounded border border-[#69d9ef]/40 px-2 py-1 text-xs text-[#69d9ef] "+(replay?"office-response-replay":"")}>응답 확인</span>
    </div>}
    {row.state==="unknown"&&<p className="mt-2 text-xs text-[#f39d9c]">비용 또는 응답 상태 확인 전 재실행하지 않습니다.</p>}
  </article>;
}
export function OfficeExecutionMonitor({result}:{result:ExecutionResult}){
  const router=useRouter();
  const [pending,startTransition]=useTransition();
  const rows=result.kind==="ready"?result.rows:[];
  return <section className="rounded-2xl border border-[#69d9ef]/30 bg-[linear-gradient(135deg,#112b3b,#0b1422_65%,#161c2b)] p-4 md:p-6">
    <header className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs tracking-widest text-[#69d9ef]">EXECUTION / VERIFIED SIGNALS</p><h2 className="mt-2 text-xl font-semibold">작성·검수 실행 상태 관제</h2><p className="mt-2 text-xs leading-5 text-[#9aaec4]">현재 실행 잠금과 동일한 호출 원장의 마지막 기록만 표시합니다. 응답 완료는 강의안 검수 통과나 대표 승인을 뜻하지 않습니다.</p></div><button type="button" disabled={pending} onClick={()=>startTransition(()=>router.refresh())} className="rounded-lg border border-[#69d9ef]/40 px-3 py-2 text-xs text-[#69d9ef] disabled:opacity-40">{pending?"조회 중":"실행 기록 새로고침"}</button></header>
    {result.kind!=="ready"?<p role="status" className="mt-4 rounded-lg border border-[#eac57b]/30 p-3 text-sm text-[#eac57b]">{result.kind==="disabled"?"운영 데이터 연결 전 · 실제 실행 상태 조회하지 않음":"실행 기록 조회 불가 · 정상 또는 유휴 상태라고 판단할 수 없음"}</p>:<>
      <div className="mt-4 flex flex-wrap gap-2 text-xs text-[#9aaec4]"><span>조회된 잠금 {rows.length}건 · 최근 최대 50건</span><span>· 예약은 실제 모델 접수나 가동을 보장하지 않음</span></div>
      {rows.filter(r=>r.slot===null).map(r=><div key={r.taskId} className="mt-3"><EvidenceRow row={r}/></div>)}
      <div className="mt-4 grid gap-3 lg:grid-cols-2">{roles.map(slot=><div key={slot} className="rounded-xl border border-[#69d9ef]/20 bg-[#111d2c] p-3"><p className="text-xs font-semibold text-[#69d9ef]">{slot}</p><h3 className="mt-1 font-semibold">{findStaff(slot)?.role}</h3><div className="mt-3 space-y-2">{rows.some(r=>r.slot===slot)?rows.filter(r=>r.slot===slot).map(r=><EvidenceRow key={r.taskId+"-"+r.version+"-"+r.sequence} row={r}/>):<p className="text-xs text-[#9aaec4]">현재 조회된 실행 기록 없음 · 휴식이나 유휴를 뜻하지 않음</p>}</div></div>)}</div>
    </>}
    <p className="mt-3 text-xs text-[#9aaec4]">대표가 새로고침하면 저장된 상태를 다시 확인합니다. 자동 실행·자동 재시도·자동 승인 기능은 없습니다.</p>
    <style>{`@keyframes officeResponseReplay{0%{opacity:.35;transform:scale(.92)}40%{opacity:1;transform:scale(1.06)}100%{opacity:1;transform:scale(1)}}@media(prefers-reduced-motion:no-preference){.office-response-replay{animation:officeResponseReplay .8s ease-out both}}`}</style>
  </section>;
}
