import Link from "next/link";
import { boardStatus, summarizeBoard, type BoardResult } from "./task-board";
const summaryLabels:Record<string,string>={total:"조회 업무",locked:"실행 잠금",waiting:"실행 대기",review:"대표 확인",approved:"승인 완료",attention:"실패·보류"};
const panel="rounded-2xl border border-white/10 bg-[#111a29] p-4 md:p-6";

export function OfficeWorkBoard({result}:{result:BoardResult}){
  return <section className={panel}>
    <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs tracking-widest text-[#69d9ef]">ASSIGNMENT / WORK QUEUE</p><h2 className="mt-2 text-xl font-semibold">직원별 업무 현황</h2><p className="mt-2 text-xs text-[#9aaec4]">저장된 최근 50건 기준 · 새로고침 시 확인 · 실시간 활동이나 가상 건수 표시 없음</p></div><div className="flex flex-wrap gap-2"><Link href="/office" className="rounded-lg border border-white/15 px-3 py-2 text-xs">현황 새로고침</Link><Link href="/office/tasks/trial" className="rounded-lg border border-[#69d9ef]/40 px-3 py-2 text-xs text-[#69d9ef]">업무 등록</Link></div></div>
    {result.kind!=="ready"?<div className="mt-4 rounded-lg border border-[#e9c27e]/25 p-4 text-sm text-[#e9c27e]" role="status">{result.kind==="disabled"?"운영 저장 기능이 비활성화되어 업무 현황을 조회하지 않습니다.":"업무 현황 조회 불가 · 연결 또는 권한을 확인하세요. 데이터 없음으로 표시하지 않습니다."}</div>:<>
      <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-6">{Object.entries(summarizeBoard(result.rows)).map(([key,value])=><div key={key} className="rounded-lg bg-white/5 p-3"><p className="text-xs text-[#9aaec4]">{summaryLabels[key]}</p><p className="mt-1 text-xl font-semibold">{value}건</p></div>)}</div>
      {result.rows.length===0?<p className="mt-4 text-sm text-[#9aaec4]">조회된 업무가 없습니다.</p>:<div className="mt-4 space-y-2">{result.rows.map(r=><div key={r.id} className="rounded-lg border border-white/10 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><Link href={"/office/tasks/trial?task="+encodeURIComponent(r.id)} className="min-w-0 break-all font-medium text-[#69d9ef]">{r.topic||"제목 없음"}</Link><span className="rounded bg-white/5 px-2 py-1 text-xs">{boardStatus(r)}</span></div><div className="mt-2 text-xs leading-5 text-[#9aaec4]">작성 {r.drafterSlot} → 검수 {r.reviewerSlot} → 대표 승인 · 버전 {r.version} · 검수 시도 {r.attemptCount}회</div><div className="mt-1 text-xs text-[#9aaec4]">갱신 {new Date(r.updatedAt).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"})}{r.claimedAt?" · 잠금 "+new Date(r.claimedAt).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"}):""}</div></div>)}</div>}
      <p className="mt-3 text-xs text-[#9aaec4]">작성·검수 배정은 현재 강의안 업무에 한정됩니다. 잠금은 미확정 실행 기록이며, 직원의 실제 가동 여부를 보장하지 않습니다.</p>
    </>}
  </section>;
}
