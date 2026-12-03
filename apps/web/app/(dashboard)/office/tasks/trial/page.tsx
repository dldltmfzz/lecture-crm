import Link from "next/link";
import { redirect } from "next/navigation";
import { requireActiveProfile } from "@/lib/auth/profile";
import { isRepresentative } from "@/features/office/workflow";
import { createOfficeTrial, readOfficeTrial, executeOfficeTrial, decideOfficeTrial, trialStorageEnabled, trialAiEnabled } from "@/features/office/trial-service";
import type { Snapshot } from "@/features/office/task-store";
import type { Status } from "@/features/office/workflow";
import { approvedLectureDraft } from "@/features/office/lecture-pptx";

export const dynamic = "force-dynamic";
const path = "/office/tasks/trial";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const panel = "rounded-2xl border border-white/10 bg-[#111318] p-5 md:p-7";
const field = "mt-2 block w-full rounded-lg border border-white/10 bg-[#0b0d11] px-3 py-3 text-sm";
const button = "rounded-lg border border-white/15 px-4 py-3 text-sm font-medium disabled:opacity-40";
const labels: Record<Status, string> = {
  RECEIVED:"접수", DRAFTING:"작성 중", REVIEWING:"검수 중", REVISING:"수정 중",
  READY_FOR_APPROVAL:"대표 확인 대기", NEEDS_REPRESENTATIVE_REVIEW:"추가 검토 필요",
  FAILED:"실행 실패", APPROVED:"대표 승인 완료", CHANGES_REQUESTED:"수정 요청", HELD:"보류"
};
function scalar(value: string | string[] | undefined) { return typeof value === "string" ? value : ""; }
function safeId(value: unknown) { return typeof value === "string" && uuid.test(value) ? value.toLowerCase() : ""; }
function destination(id: unknown, notice = "") {
  const params = new URLSearchParams();
  const valid = safeId(id);
  if (valid) params.set("task", valid);
  if (notice) params.set("notice", notice);
  return path + (params.size ? "?" + params.toString() : "");
}
function taskFields(data: FormData) {
  return {
    topic:data.get("topic"), audience:data.get("audience"), level:data.get("level"),
    objective:data.get("objective"), outcome:data.get("outcome"), topics:data.get("topics"),
    exercise:data.get("exercise")==="yes", notes:data.get("notes")
  };
}

export default async function OfficeTrialPage({searchParams}: {searchParams: Promise<{task?: string|string[]; notice?: string|string[]}>}) {
  const profile = await requireActiveProfile();
  if (!isRepresentative(profile)) redirect("/home");

  // These actions always re-authorize in the service. A stale page cannot bypass
  // server feature flags or the exclusive database claim and spend ledger.
  async function createAction(data: FormData) {
    "use server";
    const id = safeId(data.get("requestId"));
    let ok = false;
    try { await createOfficeTrial(id, taskFields(data)); ok = true; } catch { /* no raw errors or data in URL */ }
    redirect(destination(id, ok ? "created" : "create_failed"));
  }
  async function runAction(data: FormData) {
    "use server";
    const id = safeId(data.get("taskId"));
    let ok = false;
    try { await executeOfficeTrial(id, data.get("version"), data.get("confirmed")); ok = true; } catch { /* uncertain calls are never auto-retried */ }
    redirect(destination(id, ok ? "executed" : "run_failed"));
  }
  async function decideAction(data: FormData) {
    "use server";
    const id = safeId(data.get("taskId"));
    let ok = false;
    try { await decideOfficeTrial(id, data.get("version"), data.get("decision"), data.get("note") ?? ""); ok = true; } catch { /* stale or forbidden decisions fail closed */ }
    redirect(destination(id, ok ? "decided" : "decision_failed"));
  }

  const query = await searchParams;
  const id = safeId(scalar(query.task));
  const storage = trialStorageEnabled();
  const ai = trialAiEnabled();
  let snapshot: Snapshot | null = null;
  let unavailable = false;
  if (storage && id) {
    try { snapshot = await readOfficeTrial(id); } catch { unavailable = true; }
  }
  const task = snapshot?.task;
  const latest = task?.attempts.at(-1);
  let canExport = false;
  if (snapshot) {
    try { approvedLectureDraft(snapshot,snapshot.version); canExport = true; } catch { /* exact approved snapshot only */ }
  }
  const notice = scalar(query.notice);
  const errors: Record<string,string> = {
    create_failed:"업무 등록을 확인하지 못했습니다. 같은 업무 ID로 조회한 후 다시 판단하세요.",
    run_failed:"실행을 확인하지 못했습니다. 먼저 새로고침해 상태와 잠금을 확인하세요. 자동 재실행하지 않습니다.",
    decision_failed:"결정을 저장하지 못했습니다. 최신 업무 버전과 권한을 확인하세요."
  };
  return (
    <main className="mx-auto max-w-[1200px] space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="text-xs tracking-widest text-[#64d8ff]">PIXEL AI OFFICE / FIRST WORKFLOW</p><h1 className="mt-2 text-3xl font-semibold">강의기획 AI 실전 테스트</h1><p className="mt-2 text-sm text-[#a3a9b5]">대표 지시 → 독립 검수 → 대표 승인 · 외부 발송 없음</p></div>
        <Link className={button} href="/office/tasks/new">데모 화면</Link>
      </header>
      <section className={panel}>
        <p className="font-semibold">{storage ? (ai ? "실전 실행 설정 활성화" : "저장 전용 · AI 호출 비활성화") : "실전 실행 잠금"}</p>
        <p className="mt-2 text-sm leading-6 text-[#a3a9b5]">운영 백업·복원 검증, 데이터베이스 적용, 비용 한도와 서버 키 설정이 완료되기 전에는 실행하지 않습니다. AI 호출 전 승인된 예산을 원장에 예약하며, 중복 또는 불확실한 요청은 자동 재시도하지 않습니다.</p>
        <p className="mt-2 text-xs text-[#ffd28a]">초기 테스트에는 가상의 강의 조건만 입력하세요. 고객·수강생 개인정보를 입력하지 마세요.</p>
      </section>
      {Object.hasOwn(errors,notice) && <p role="alert" className="rounded-lg border border-red-400/30 p-3 text-sm text-red-300">{errors[notice]}</p>}
      {!storage ? <section className={panel}><h2 className="font-semibold">실제 업무 준비 중</h2><p className="mt-3 text-sm text-[#a3a9b5]">서버 실행이 잠겨 있어 데이터 저장과 AI 호출을 할 수 없습니다.</p></section> : <>
        <form action={path} className={panel + " flex flex-wrap items-end gap-3"}><label className="min-w-0 flex-1 text-sm">기존 업무 ID 조회<input name="task" defaultValue={id} className={field} maxLength={36} required/></label><button className={button} type="submit">조회</button></form>
        {unavailable && <p role="alert" className="text-sm text-red-300">업무를 조회할 수 없습니다. 업무 ID와 서버 설정을 확인하세요.</p>}
        {!task ? <form action={createAction} className={panel + " space-y-4"}>
          <h2 className="font-semibold">새 업무 지시</h2>
          <input type="hidden" name="requestId" value={notice==="create_failed" && id ? id : crypto.randomUUID()}/>
          <label className="block text-sm">주제<input name="topic" className={field} maxLength={160} required defaultValue="생성형 AI 입문"/></label>
          <label className="block text-sm">대상<input name="audience" className={field} maxLength={300} required defaultValue="AI 초보 성인 학습자"/></label>
          <label className="block text-sm">수준<select name="level" className={field}><option>완전 초보</option><option>기초 사용자</option><option>실무 활용자</option><option>고급 사용자</option></select></label>
          {([["objective","강의 목표",1000,"생성형 AI의 기본 개념을 이해하고 프롬프트를 작성한다."],["outcome","산출물",1000,"업무용 프롬프트와 요약문"],["topics","포함할 내용",1500,"기초 개념, 프롬프트 작성, 문서 요약"],["notes","특별 요청",1500,""]] as const).map(([name,label,max,value])=><label className="block text-sm" key={name}>{label}<textarea name={name} rows={2} className={field} maxLength={max} required={name==="objective"} defaultValue={value}/></label>)}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="exercise" value="yes" defaultChecked/> 실습 포함 (60분)</label>
          <button type="submit" className={button + " bg-[#64d8ff] text-[#071018]"}>업무 저장 (AI 호출 없음)</button>
        </form> : snapshot && <>
          <section className={panel}>
            <div className="flex flex-wrap justify-between gap-2"><h2 className="text-xl font-semibold">{task.input.topic}</h2><Link href={destination(id)} className={button}>상태 새로고침</Link></div>
            <p className="mt-2 break-all font-mono text-xs text-[#a3a9b5]">{task.id} · 버전 {snapshot.version}</p>
            <p className="mt-3 font-semibold text-[#64d8ff]">{labels[task.status]}{snapshot.running ? " · 실행 잠금 활성" : ""}</p>
            {snapshot.running && <p className="mt-3 text-sm text-[#ffd28a]">실행 중 또는 확인되지 않은 요청입니다. 완료 여부 확인 전 재실행하지 않습니다.</p>}
            {!snapshot.running && ["RECEIVED","CHANGES_REQUESTED"].includes(task.status) && <form action={runAction} className="mt-4 space-y-3">
              <input type="hidden" name="taskId" value={task.id}/><input type="hidden" name="version" value={snapshot.version}/>
              <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="confirmed" value="yes" required disabled={!ai}/> 비용이 발생할 수 있는 AI 작성·검수 실행을 명시적으로 승인합니다.</label>
              <button type="submit" disabled={!ai} className={button + " bg-[#64d8ff] text-[#071018]"}>AI 업무 실행</button>
            </form>}
          </section>
          {latest && <section className={panel + " space-y-3"}>
            <h2 className="text-lg font-semibold">{latest.draft.title}</h2>
            {([["대상",latest.draft.audience],["목표",latest.draft.objective],["학습 결과",latest.draft.outcome],["사용 도구",latest.draft.tools],["실습",latest.draft.exercise],["산출물",latest.draft.deliverable],["마무리",latest.draft.wrapUp],["주의사항",latest.draft.cautions]] as const).map(([k,v])=><p key={k} className="break-words text-sm"><strong>{k}</strong> · {v}</p>)}
            <p className="text-sm font-semibold">시간표 합계 {latest.draft.agenda.reduce((sum,a)=>sum+a.minutes,0)}분</p>
            {latest.draft.agenda.map((a,i)=><div key={i} className="rounded-lg bg-white/5 p-3"><p className="text-sm font-medium">{a.minutes}분 · {a.title}</p><p className="mt-1 break-words text-sm text-[#a3a9b5]">{a.detail}</p></div>)}
            <p className="text-sm font-semibold">독립 검수: {latest.review.passed && latest.checks.length===0 ? "통과" : "수정 필요"}</p>
            {[...new Set([...latest.checks,...latest.review.findings])].map(v=><p key={v} className="break-words text-sm text-[#ffd28a]">{v}</p>)}
            <p className="text-xs text-[#a3a9b5]">작성 시도 {task.attempts.length}회 · 검수 통과가 대표 승인을 대체하지 않습니다.</p>
          </section>}
          {!snapshot.running && ["READY_FOR_APPROVAL","NEEDS_REPRESENTATIVE_REVIEW","FAILED","HELD"].includes(task.status) && <form action={decideAction} className={panel + " space-y-3"}>
            <h2 className="font-semibold">대표 최종 결정</h2><input type="hidden" name="taskId" value={task.id}/><input type="hidden" name="version" value={snapshot.version}/>
            <label className="block text-sm">수정 요청 사항<textarea name="note" maxLength={1500} rows={3} className={field}/></label>
            <div className="flex flex-wrap gap-2"><button className={button} name="decision" value="APPROVE" disabled={task.status!=="READY_FOR_APPROVAL"}>승인</button><button className={button} name="decision" value="REQUEST_CHANGES">수정 요청</button><button className={button} name="decision" value="HOLD" disabled={task.status==="HELD"}>보류</button></div>
            <p className="text-xs text-[#a3a9b5]">수정 요청은 비용을 발생시키지 않으며, 다음 AI 실행은 별도 승인해야 합니다.</p>
          </form>}
          {canExport && <section className={panel+" space-y-3"}><h2 className="font-semibold">4F 디자인팀 · PPT 제작</h2><p className="text-sm text-[#a3a9b5]">승인된 강의안 버전에서 편집 가능한 16:9 PowerPoint 초안 파일을 생성합니다. 추가 모델 호출, 외부 업로드 또는 게시를 하지 않습니다. 실제 교육 전 디자인과 내용을 확인하세요.</p><a href={path+"/pptx?task="+encodeURIComponent(task.id)+"&version="+snapshot.version} className={button+" inline-block bg-[#64d8ff] text-[#071018]"}>승인 강의안 PPTX 미리보기</a><Link href={path+"/collaboration?task="+encodeURIComponent(task.id)+"&version="+snapshot.version} className={button+" inline-block"}>4F 디자인·5F 마케팅 협업 시작</Link></section>}
          <section className={panel}><h2 className="font-semibold">업무 감사 이력</h2><ol className="mt-3 space-y-2">{task.events.map((e,i)=><li key={i} className="rounded-lg bg-white/5 p-3 text-sm">{new Date(e.at).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"})} · {e.message}</li>)}</ol></section>
          <Link href={path} className={button}>새 업무</Link>
        </>}
      </>}
    </main>
  );
}
