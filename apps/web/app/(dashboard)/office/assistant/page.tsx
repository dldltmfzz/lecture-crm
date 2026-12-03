import Link from "next/link";
import { redirect } from "next/navigation";
import { requireActiveProfile } from "@/lib/auth/profile";
import { isRepresentative } from "@/features/office/workflow";
import { readOfficeProjects,trialStorageEnabled,trialAiEnabled } from "@/features/office/trial-service";
import { projectAction,projectHref,projectSummary,sortProjects,type ProjectRow } from "@/features/office/project-console";
import { OfficeIntakeForm } from "@/features/office/office-intake-form";
export const dynamic="force-dynamic";
const button="inline-block rounded-lg border border-[#69d9ef]/40 px-3 py-2 text-xs font-semibold text-[#69d9ef] hover:bg-[#69d9ef]/10";
const labels={attention:"확인 필요",approval:"대표 승인",work:"다음 작업",complete:"내부 승인 완료"};
const colors={attention:"#f39d9c",approval:"#eac57b",work:"#69d9ef",complete:"#65d6c3"};
function ProjectCard({row,selected}:{row:ProjectRow;selected:boolean}){
  const next=projectAction(row);
  const approved=!row.running&&row.status==="APPROVED";
  const c=row.collaboration?.version??0;
  const phases=[{floor:"3F",team:"강의기획",label:approved?"강의안 승인 완료":row.running?"실행 잠금":"강의안 승인 전",done:approved},{floor:"4F",team:"디자인",label:c>=2?"디자인 승인":c===1?"PPT 검토 대기":"미생성",done:c>=2},{floor:"5F",team:"마케팅",label:c===4?"내부 승인 완료":c===3?"홍보 초안 승인 대기":"미생성",done:c===4}];
  return <article className={"rounded-xl border bg-[#0b1422] p-4 "+(selected?"border-[#69d9ef]":"border-[#456078]/50")}>
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="min-w-0 break-words text-base font-semibold">{row.topic||"제목 없음"}</h3><span className="text-xs font-medium" style={{color:colors[next.kind]}}>{labels[next.kind]}</span></div>
    <p className="mt-1 text-xs text-[#9aaec4]">강의안 v{row.version}{row.collaboration?" · 협업 v"+row.collaboration.version:""} · 최근 기록 {new Date(row.updatedAt).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"})}</p>
    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">{phases.map(p=><div key={p.floor} className={"rounded-lg border px-3 py-2 "+(p.done?"border-[#65d6c3]/35 bg-[#15323c]":"border-white/10 bg-white/5")}><p className="text-xs text-[#9aaec4]">{p.floor} · {p.team}</p><p className="mt-1 text-xs font-semibold" style={{color:p.done?"#65d6c3":"#c1d2e1"}}>{p.label}</p></div>)}</div>
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><p className="text-sm"><span className="text-[#9aaec4]">다음 단계 · </span>{next.team}: {next.label}</p><Link href={projectHref(row)} className={button}>{next.kind==="complete"?"결과물 확인":"다음 업무 열기"}</Link></div>
    {row.collaboration&&<p className="mt-2 text-xs text-[#9aaec4]">PPT 생성 기록: {row.collaboration.slideCount}장 · 파일 동일성은 다운로드 시 다시 검증</p>}
  </article>;
}
export default async function AssistantPage({searchParams}:{searchParams:Promise<{task?:string|string[]}>}){
  const profile=await requireActiveProfile();if(!isRepresentative(profile))redirect("/home");
  const q=await searchParams;
  const selected=typeof q.task==="string"&&/^[0-9a-f-]{36}$/i.test(q.task)?q.task.toLowerCase():"";
  const enabled=trialStorageEnabled(),result=await readOfficeProjects();
  const rows=result.kind==="ready"?sortProjects(result.rows):[];
  const counts=projectSummary(rows);
  return <main className="mx-auto max-w-[1250px] space-y-5">
    <header className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs tracking-[.2em] text-[#69d9ef]">EXECUTIVE / PROJECT COMMAND</p><h1 className="mt-2 text-3xl font-semibold">대표 비서 · 통합 업무 지시</h1><p className="mt-2 text-sm text-[#9aaec4]">강의기획, 디자인, 마케팅의 저장 기록과 다음 승인 단계를 한곳에서 확인합니다.</p></div><Link className={button} href="/office">사옥 관제실</Link></header>
    <section id="projects" className="scroll-mt-4 rounded-2xl border border-[#69d9ef]/30 bg-[linear-gradient(130deg,#13293d,#101a29_60%,#101a29)] p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-xs tracking-widest text-[#69d9ef]">PROJECT QUEUE</p><h2 className="mt-2 text-xl font-semibold">업무 및 승인 현황</h2><p className="mt-2 text-xs leading-5 text-[#9aaec4]">최근 등록·갱신된 최대 50건 조회. 우선 표시 순서는 확인 필요 → 대표 승인 → 다음 작업 → 내부 승인 완료입니다. 자동 우선순위 배정이나 실시간 직원 활동을 뜻하지 않습니다.</p></div><Link href="/office/assistant#projects" className={button}>현황 새로고침</Link></div>
      {result.kind!=="ready"?<p role="status" className="mt-4 rounded-lg border border-[#eac57b]/30 p-3 text-sm text-[#eac57b]">{result.kind==="disabled"?"운영 저장 기능 비활성화 · 업무 현황 조회 전":"업무 현황 조회 불가 · 비어 있거나 정상이라고 판단할 수 없습니다."}</p>:<>
        <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4">{(["attention","approval","work","complete"] as const).map(key=><div key={key} className="rounded-xl border border-white/10 bg-[#0b1422] p-3"><p className="text-xs text-[#9aaec4]">{labels[key]}</p><p className="mt-1 text-2xl font-semibold" style={{color:colors[key]}}>{counts[key]}건</p></div>)}</div>
        {selected&&!rows.some(r=>r.id===selected)&&<p className="mt-3 text-sm text-[#eac57b]">현재 목록에서 접수 ID를 확인하지 못했습니다. <Link className="text-[#69d9ef]" href={"/office/tasks/trial?task="+encodeURIComponent(selected)}>ID로 상세 조회</Link></p>}
        <div className="mt-4 space-y-3">{rows.length?rows.map(row=><ProjectCard row={row} key={row.id} selected={row.id===selected}/>):<p className="text-sm text-[#9aaec4]">조회 범위 내 등록된 업무가 없습니다.</p>}</div>
      </>}
      <p className="mt-4 text-xs text-[#9aaec4]">실제 모델 실행 설정: {trialAiEnabled()?"활성화됨 · 비용 실행은 별도 명시 승인":"잠금"} · 내부 승인과 외부 게시 승인은 구분합니다.</p>
    </section>
    <OfficeIntakeForm requestId={crypto.randomUUID()} enabled={enabled}/>
  </main>;
}
