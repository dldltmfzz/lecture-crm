"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ClipboardList, Clock3, FileCheck2, FlaskConical, ShieldCheck, Sparkles } from "lucide-react";

type DemoTask = {
  id: string;
  topic: string;
  audience: string;
  level: string;
  objective: string;
  outcome: string;
  topics: string;
  exercise: boolean;
  notes: string;
};

const steps = [
  ["업무 접수", "대표가 강의 조건을 입력합니다."],
  ["담당 AI 배정", "강의기획팀 테스트 직원에게 배정합니다."],
  ["강의안 초안", "60분 구성과 실습안을 작성합니다."],
  ["별도 AI 검수", "시간·목표·난이도·실습을 교차 검토합니다."],
  ["대표 최종 확인", "승인·수정 요청·보류를 결정합니다."],
] as const;

export default function NewOfficeTaskPage() {
  const [topic, setTopic] = useState("AI 입문 특강");
  const [audience, setAudience] = useState("AI를 처음 접하는 성인 학습자");
  const [level, setLevel] = useState("완전 초보");
  const [objective, setObjective] = useState("AI의 기본 개념을 이해하고 일상 업무에 활용할 수 있다.");
  const [outcome, setOutcome] = useState("수강생이 직접 프롬프트를 작성하고 결과물을 완성한다.");
  const [topics, setTopics] = useState("생성형 AI 이해, 좋은 질문 작성법, 문서 요약, 실습");
  const [exercise, setExercise] = useState(true);
  const [notes, setNotes] = useState("");
  const [task, setTask] = useState<DemoTask | null>(null);

  const taskId = useMemo(() => task?.id ?? "생성 전", [task]);

  function createDemoTask(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTask({
      id: `DEMO-${new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14)}`,
      topic,
      audience,
      level,
      objective,
      outcome,
      topics,
      exercise,
      notes,
    });
  }

  return (
    <div className="mx-auto max-w-[1500px] space-y-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold tracking-[.18em] text-[#64d8ff]">
            <Sparkles size={15} /> PIXEL AI OFFICE / TASK STUDIO
          </div>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight md:text-4xl">새 업무 지시</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#A3A9B5]">
            대표의 지시를 업무 단위로 만들고, 담당 AI·검수 AI·대표 확인으로 이어지는 첫 번째 실전 워크플로입니다.
          </p>
        </div>
        <div className="rounded-xl border border-[#ffb84d]/30 bg-[#ffb84d]/10 px-4 py-3 text-xs text-[#ffd28a]">
          <div className="flex items-center gap-2 font-semibold"><FlaskConical size={15} /> DEMO ONLY</div>
          <p className="mt-1 max-w-xs leading-5">현재는 화면 시연용입니다. 데이터 저장, AI 호출, 실제 검수는 연결되지 않았습니다.</p>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.1fr_.9fr]">
        <form onSubmit={createDemoTask} className="rounded-2xl border border-white/10 bg-[#111318] p-5 md:p-7">
          <div className="flex items-center gap-3 border-b border-white/10 pb-5">
            <div className="rounded-xl bg-[#64d8ff]/10 p-3 text-[#64d8ff]"><ClipboardList size={21} /></div>
            <div>
              <h2 className="font-semibold">대표 업무 지시</h2>
              <p className="mt-1 text-xs text-[#7f8795]">강의기획팀 · 60분 강의안 초안 작성</p>
            </div>
          </div>

          <div className="mt-6 grid gap-5">
            <label className="grid gap-2 text-sm">
              <span className="font-medium">강의 주제</span>
              <input required value={topic} onChange={(e) => setTopic(e.target.value)} className="rounded-xl border border-white/10 bg-[#0b0d11] px-4 py-3 outline-none focus:border-[#64d8ff]/70" />
            </label>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="grid gap-2 text-sm">
                <span className="font-medium">대상 수강생</span>
                <input required value={audience} onChange={(e) => setAudience(e.target.value)} className="rounded-xl border border-white/10 bg-[#0b0d11] px-4 py-3 outline-none focus:border-[#64d8ff]/70" />
              </label>
              <label className="grid gap-2 text-sm">
                <span className="font-medium">AI 활용 수준</span>
                <select value={level} onChange={(e) => setLevel(e.target.value)} className="rounded-xl border border-white/10 bg-[#0b0d11] px-4 py-3 outline-none focus:border-[#64d8ff]/70">
                  <option>완전 초보</option><option>기초 사용자</option><option>실무 활용자</option><option>고급 사용자</option>
                </select>
              </label>
            </div>
            <label className="grid gap-2 text-sm">
              <span className="font-medium">강의 목표</span>
              <textarea required rows={2} value={objective} onChange={(e) => setObjective(e.target.value)} className="resize-y rounded-xl border border-white/10 bg-[#0b0d11] px-4 py-3 outline-none focus:border-[#64d8ff]/70" />
            </label>
            <label className="grid gap-2 text-sm">
              <span className="font-medium">원하는 교육 결과물</span>
              <textarea rows={2} value={outcome} onChange={(e) => setOutcome(e.target.value)} className="resize-y rounded-xl border border-white/10 bg-[#0b0d11] px-4 py-3 outline-none focus:border-[#64d8ff]/70" />
            </label>
            <label className="grid gap-2 text-sm">
              <span className="font-medium">포함할 내용</span>
              <textarea rows={2} value={topics} onChange={(e) => setTopics(e.target.value)} className="resize-y rounded-xl border border-white/10 bg-[#0b0d11] px-4 py-3 outline-none focus:border-[#64d8ff]/70" />
            </label>
            <label className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#0b0d11] p-4 text-sm">
              <input type="checkbox" checked={exercise} onChange={(e) => setExercise(e.target.checked)} className="h-4 w-4 accent-[#64d8ff]" />
              실습 포함
            </label>
            <label className="grid gap-2 text-sm">
              <span className="font-medium">특별 요청 사항</span>
              <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="예: 휴대폰만으로 가능한 실습, 특정 도구 사용 등" className="resize-y rounded-xl border border-white/10 bg-[#0b0d11] px-4 py-3 outline-none focus:border-[#64d8ff]/70" />
            </label>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5">
            <div className="flex items-center gap-2 text-sm text-[#A3A9B5]"><Clock3 size={16} /> 강의 시간 <strong className="text-white">60분 고정</strong></div>
            <button type="submit" className="rounded-xl bg-[#64d8ff] px-5 py-3 text-sm font-semibold text-[#071018] transition hover:bg-[#8ce3ff]">데모 업무 생성</button>
          </div>
        </form>

        <div className="space-y-5">
          <section className="rounded-2xl border border-white/10 bg-[#111318] p-5 md:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-semibold">업무 진행 흐름</h2>
              <span className="text-[11px] text-[#7f8795]">WORKFLOW PREVIEW</span>
            </div>
            <div className="mt-5 space-y-4">
              {steps.map(([title, description], index) => (
                <div key={title} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <div className={`flex h-8 w-8 items-center justify-center rounded-full border ${task && index === 0 ? "border-[#64d8ff] bg-[#64d8ff]/15 text-[#64d8ff]" : "border-white/10 bg-[#0b0d11] text-[#7f8795]"}`}>{index + 1}</div>
                    {index < steps.length - 1 && <div className="mt-1 h-7 w-px bg-white/10" />}
                  </div>
                  <div className="pt-1">
                    <div className="text-sm font-medium">{title}</div>
                    <p className="mt-1 text-xs leading-5 text-[#7f8795]">{description}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-[#64d8ff]/20 bg-[linear-gradient(145deg,rgba(100,216,255,.08),rgba(17,19,24,.95)_50%)] p-5 md:p-6">
            <div className="flex items-center gap-2 text-[#64d8ff]"><FileCheck2 size={18} /><h2 className="font-semibold text-white">업무 카드 미리보기</h2></div>
            {task ? (
              <div className="mt-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs text-[#64d8ff]">{task.id}</span>
                  <span className="rounded-full bg-[#ffb84d]/10 px-3 py-1 text-[11px] text-[#ffd28a]">데모 접수 완료 · DB 저장 안 됨</span>
                </div>
                <h3 className="text-xl font-semibold">{task.topic}</h3>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg bg-black/20 p-3"><div className="text-[#7f8795]">담당 팀</div><div className="mt-1">강의기획팀</div></div>
                  <div className="rounded-lg bg-black/20 p-3"><div className="text-[#7f8795]">담당자</div><div className="mt-1">테스트 AI 직원</div></div>
                  <div className="rounded-lg bg-black/20 p-3"><div className="text-[#7f8795]">강의 시간</div><div className="mt-1">60분</div></div>
                  <div className="rounded-lg bg-black/20 p-3"><div className="text-[#7f8795]">현재 상태</div><div className="mt-1">DEMO_CREATED</div></div>
                </div>
                <div className="rounded-lg bg-black/20 p-3 text-xs leading-5 text-[#A3A9B5]">
                  <strong className="text-white">목표:</strong> {task.objective}
                  <br /><strong className="text-white">대상:</strong> {task.audience} · {task.level}
                  <br /><strong className="text-white">포함 내용:</strong> {task.topics}
                  <br /><strong className="text-white">실습:</strong> {task.exercise ? "포함" : "미포함"}
                </div>
                <p className="text-xs text-[#ffd28a]">다음 단계인 AI 초안 작성·독립 검수·대표 승인은 아직 연결되지 않았습니다.</p>\n                <Link href={`/office/tasks/${task.id}`} className="inline-flex rounded-lg border border-[#64d8ff]/30 px-4 py-2 text-xs font-semibold text-[#64d8ff] hover:bg-[#64d8ff]/10">업무 상세 미리보기 열기</Link>
              </div>
            ) : (
              <div className="mt-5 rounded-xl border border-dashed border-white/15 p-8 text-center">
                <ClipboardList className="mx-auto text-[#7f8795]" size={28} />
                <p className="mt-3 text-sm font-medium">아직 생성된 업무가 없습니다.</p>
                <p className="mt-1 text-xs text-[#7f8795]">왼쪽에서 강의 조건을 입력하고 데모 업무를 생성하세요.</p>
              </div>
            )}
          </section>

          <div className="flex gap-3 rounded-xl border border-white/10 bg-[#111318] p-4 text-xs leading-5 text-[#A3A9B5]">
            <ShieldCheck className="mt-0.5 shrink-0 text-[#48c78e]" size={18} />
            <p>이 시연 화면은 실제 수강생 정보나 운영 데이터를 사용하지 않습니다. 실제 업무 저장과 AI 실행은 별도 백엔드·권한·비용 통제를 연결한 뒤 활성화합니다.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
