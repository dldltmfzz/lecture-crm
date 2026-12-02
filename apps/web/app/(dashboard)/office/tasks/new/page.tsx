"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ClipboardList, Clock3, FlaskConical, ShieldCheck, Sparkles } from "lucide-react";
import { createTask, runLectureWorkflow, decideTask, demoPorts, type Task, type LectureInput, type Decision } from "@/features/office/workflow";

const initial: LectureInput = { topic: "AI 입문 특강", audience: "AI를 처음 접하는 성인 학습자", level: "완전 초보", objective: "AI의 기본 개념을 이해하고 업무에 활용한다.", outcome: "업무용 프롬프트와 요약 결과물", topics: "생성형 AI 이해, 프롬프트, 문서 요약", exercise: true, notes: "" };
const demoRepresentative = { job_role: "CEO", permission_level: "SUPER_ADMIN", account_status: "ACTIVE" };
const inputClass = "w-full rounded-xl border border-white/10 bg-[#0b0d11] px-3 py-3 text-sm outline-none focus:border-[#64d8ff]";
const panelClass = "rounded-2xl border border-white/10 bg-[#111318] p-5 md:p-6";
const buttonClass = "rounded-xl border border-white/15 px-4 py-2 text-sm font-semibold disabled:opacity-40";
const statusLabels: Record<Task["status"], string> = { RECEIVED: "접수", DRAFTING: "작성 중", REVIEWING: "검수 중", REVISING: "수정 중", READY_FOR_APPROVAL: "대표 확인 대기", NEEDS_REPRESENTATIVE_REVIEW: "추가 검토 필요", FAILED: "실행 실패", APPROVED: "데모 승인", CHANGES_REQUESTED: "수정 요청", HELD: "보류" };

export default function NewOfficeTaskPage() {
  const [form, setForm] = useState<LectureInput>(initial);
  const [task, setTask] = useState<Task | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const running = useRef(false);
  const last = task?.attempts.at(-1);
  const canDecide = !!task && ["READY_FOR_APPROVAL", "NEEDS_REPRESENTATIVE_REVIEW", "FAILED", "HELD"].includes(task.status);
  function update<K extends keyof LectureInput>(key: K, value: LectureInput[K]) { setForm(previous => ({ ...previous, [key]: value })); }
  async function run(next: Task) {
    if (running.current) return;
    running.current = true;
    setBusy(true); setError(""); setTask(next);
    try { setTask(await runLectureWorkflow(next, demoPorts)); }
    catch { setError("업무 실행을 시작할 수 없습니다."); }
    finally { running.current = false; setBusy(false); }
  }
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (running.current) return;
    try { setFeedback(""); void run(createTask(form, "DEMO-" + crypto.randomUUID())); }
    catch (e) { setError(e instanceof Error ? e.message : "입력 오류"); }
  }
  function decide(action: Decision) {
    if (!task || running.current) return;
    setError("");
    try {
      // Simulation only. Real approvals require server-side identity and atomic persistence.
      const next = decideTask(task, action, demoRepresentative, feedback);
      if (action === "REQUEST_CHANGES") { setFeedback(""); void run(next); }
      else setTask(next);
    } catch (e) { setError(e instanceof Error ? e.message : "결정 오류"); }
  }
  return (
    <div className="mx-auto max-w-[1500px] space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div><div className="flex items-center gap-2 text-xs font-semibold tracking-widest text-[#64d8ff]"><Sparkles size={16}/> PIXEL AI OFFICE / TASK STUDIO</div><h1 className="mt-3 text-3xl font-semibold">대표 업무 지시</h1><p className="mt-2 text-sm text-[#a3a9b5]">첫 번째 업무 · 60분 강의안 작성 및 검수</p></div>
        <div className="max-w-sm rounded-xl border border-[#ffb84d]/30 bg-[#ffb84d]/10 p-3 text-xs leading-5 text-[#ffd28a]"><strong className="flex items-center gap-2"><FlaskConical size={16}/> DEMO ONLY</strong>규칙 기반 시뮬레이션입니다. 실제 AI 호출, 서버 저장, 승인 실행은 없습니다. 가상 정보만 입력하세요. 페이지를 닫으면 기록이 사라집니다.</div>
      </header>
      <div><Link href="/office/tasks/trial" className={buttonClass + " inline-block"}>실전 테스트 관제실 열기</Link><p className="mt-2 text-xs text-[#a3a9b5]">실전 실행은 서버 설정 및 예산 승인 전까지 잠겨 있습니다.</p></div>
      {error && <p role="alert" className="rounded-xl border border-red-400/40 p-3 text-sm text-red-300">{error}</p>}
      <div className="grid items-start gap-5 xl:grid-cols-[1fr_1.2fr]">
        <form className={panelClass + " space-y-4"} onSubmit={submit}>
          <h2 className="flex items-center gap-2 font-semibold"><ClipboardList size={18}/> 강의 지시 조건</h2>
          <fieldset disabled={busy} className="space-y-4">
            <label className="block space-y-2 text-sm">강의 주제<input className={inputClass} value={form.topic} required maxLength={160} onChange={e => update("topic", e.target.value)}/></label>
            <label className="block space-y-2 text-sm">대상 수강생<input className={inputClass} value={form.audience} required maxLength={300} onChange={e => update("audience", e.target.value)}/></label>
            <label className="block space-y-2 text-sm">AI 활용 수준<select className={inputClass} value={form.level} onChange={e => update("level", e.target.value)}><option>완전 초보</option><option>기초 사용자</option><option>실무 활용자</option><option>고급 사용자</option></select></label>
            {([["objective","강의 목표",1000],["outcome","원하는 결과물",1000],["topics","포함할 내용",1500],["notes","특별 요청 사항",1500]] as const).map(([key,label,max]) => <label key={key} className="block space-y-2 text-sm">{label}<textarea className={inputClass} rows={2} value={form[key]} required={key === "objective"} maxLength={max} onChange={e => update(key,e.target.value)}/></label>)}
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.exercise} onChange={e => update("exercise",e.target.checked)}/> 실습 포함</label>
          </fieldset>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4"><span className="flex items-center gap-2 text-sm"><Clock3 size={16}/> 60분 고정</span><button disabled={busy} type="submit" className={buttonClass + " bg-[#64d8ff] text-[#071018]"}>{busy ? "시뮬레이션 실행 중" : "데모 업무 생성 및 검수"}</button></div>
        </form>
        <div className="space-y-4">
          <section className={panelClass} aria-live="polite">
            <h2 className="flex items-center gap-2 font-semibold"><ShieldCheck size={18} className="text-[#64d8ff]"/> 업무 상태 및 결과</h2>
            {!task ? <p className="mt-4 text-sm text-[#a3a9b5]">왼쪽에서 가상 업무를 생성하세요.</p> : <>
              <p className="mt-3 break-all font-mono text-xs text-[#64d8ff]">{task.id}</p><p className="mt-2 text-sm text-[#ffd28a]">{busy ? "시뮬레이션 처리 중" : statusLabels[task.status]} · DEMO</p>
              {last && <div className="mt-5 space-y-3"><h3 className="break-words text-xl font-semibold">{last.draft.title}</h3><p className="break-words text-sm text-[#a3a9b5]">{last.draft.audience}</p><p className="break-words text-sm">목표: {last.draft.objective}</p><div className="space-y-2">{last.draft.agenda.map((a,i)=><div key={i} className="rounded-lg border border-white/10 bg-[#0b0d11] p-3"><div className="text-sm font-semibold">{a.minutes}분 · {a.title}</div><p className="mt-1 break-words text-xs text-[#a3a9b5]">{a.detail}</p></div>)}</div><p className="text-sm">시간 합계: {last.draft.agenda.reduce((s,a)=>s+a.minutes,0)}분</p><p className="break-words text-sm">실습: {last.draft.exercise}</p><p className="break-words text-sm">산출물: {last.draft.deliverable}</p><p className="break-words text-xs text-[#a3a9b5]">{last.draft.cautions}</p><div className="rounded-lg bg-white/5 p-3 text-sm"><strong>규칙 검수: {last.checks.length === 0 && last.review.passed ? "통과" : "수정 필요"}</strong>{[...new Set([...last.checks,...last.review.findings])].map(f=><p key={f} className="mt-1 break-words text-xs">{f}</p>)}<p className="mt-2 text-xs text-[#a3a9b5]">별도 AI 모델 검수가 아닌 테스트용 규칙 검수입니다.</p></div></div>}
            </>}
          </section>
          {task && <><section className={panelClass}><h2 className="font-semibold">대표 결정 시뮬레이션</h2><p className="mt-2 text-xs text-[#a3a9b5]">실제 대표 승인 기록은 생성되지 않습니다.</p><label className="mt-3 block space-y-2 text-sm">수정 요청<textarea className={inputClass} value={feedback} maxLength={1500} rows={2} onChange={e=>setFeedback(e.target.value)} disabled={busy || !canDecide}/></label><div className="mt-3 flex flex-wrap gap-2"><button type="button" className={buttonClass} disabled={busy || task.status!=="READY_FOR_APPROVAL"} onClick={()=>decide("APPROVE")}>데모 승인</button><button type="button" className={buttonClass} disabled={busy || !canDecide || !feedback.trim()} onClick={()=>decide("REQUEST_CHANGES")}>수정 요청 및 재검수</button><button type="button" className={buttonClass} disabled={busy || !canDecide || task.status==="HELD"} onClick={()=>decide("HOLD")}>보류</button></div></section>
          <section className={panelClass}><h2 className="font-semibold">시뮬레이션 이력</h2><p className="mt-2 text-xs text-[#a3a9b5]">실행 사이클 {task.cycle}회 · 저장된 시도 {task.attempts.length}회 · 브라우저 메모리 한정</p><ol className="mt-3 space-y-2">{task.events.map((event,i)=><li key={i} className="rounded-lg bg-black/20 p-3 text-xs"><span className="text-[#64d8ff]">{new Date(event.at).toLocaleTimeString("ko-KR",{timeZone:"Asia/Seoul"})}</span> · {event.message}</li>)}</ol></section></>}
        </div>
      </div>
    </div>
  );
}
