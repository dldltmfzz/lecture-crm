import Link from "next/link";
import { ArrowLeft, CheckCircle2, Clock3, FileText, FlaskConical, ShieldCheck, Sparkles } from "lucide-react";

const agenda = [
  { time: "00–05분", title: "오리엔테이션", detail: "오늘의 목표와 생성형 AI 학습 흐름 소개" },
  { time: "05–15분", title: "생성형 AI 이해", detail: "AI가 잘하는 일과 주의해야 할 한계 구분" },
  { time: "15–25분", title: "좋은 질문 작성법", detail: "역할·목표·맥락·출력 형식으로 프롬프트 구성" },
  { time: "25–40분", title: "문서 요약 실습", detail: "짧은 자료를 입력하고 핵심 요약과 실행 항목 도출" },
  { time: "40–52분", title: "개인 업무 적용", detail: "수강생 자신의 업무에 맞는 프롬프트 만들기" },
  { time: "52–60분", title: "정리 및 질의응답", detail: "결과 확인, 안전한 사용 원칙, 복습" },
];

export default async function OfficeTaskDetailPage({ params }: { params: Promise<{ taskId: string }> }) {
  const { taskId } = await params;
  const isDemo = taskId.startsWith("DEMO-") || taskId === "sample";
  return (
    <div className="mx-auto max-w-[1400px] space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/office/tasks/new" className="mb-4 inline-flex items-center gap-2 text-sm text-[#A3A9B5] hover:text-white"><ArrowLeft size={15}/> 업무 지시 화면</Link>
          <div className="flex items-center gap-2 text-xs font-semibold tracking-[.16em] text-[#64d8ff]"><Sparkles size={15}/> PIXEL AI OFFICE / TASK DETAIL</div>
          <h1 className="mt-3 text-3xl font-semibold">AI 입문 특강 60분 강의안</h1>
          <p className="mt-2 text-sm text-[#A3A9B5]">강의기획팀 · 테스트 업무 · 업무 ID {taskId}</p>
        </div>
        <div className="rounded-xl border border-[#ffb84d]/30 bg-[#ffb84d]/10 px-4 py-3 text-xs text-[#ffd28a]"><div className="flex items-center gap-2 font-semibold"><FlaskConical size={15}/> {isDemo ? "DEMO / SAMPLE" : "PREVIEW ONLY"}</div><p className="mt-1">실제 AI 실행·DB 저장 결과가 아닙니다.</p></div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.4fr_.8fr]">
        <section className="rounded-2xl border border-white/10 bg-[#111318] p-5 md:p-7">
          <div className="flex items-center justify-between border-b border-white/10 pb-4"><h2 className="font-semibold">강의안 초안 미리보기</h2><span className="text-xs text-[#7f8795]">샘플 콘텐츠</span></div>
          <div className="mt-5 rounded-xl bg-[#0b0d11] p-4">
            <p className="text-xs text-[#64d8ff]">교육 목표</p>
            <p className="mt-2 text-sm leading-6">수강생이 생성형 AI의 기본 개념을 이해하고, 역할·목표·맥락·출력 형식을 포함한 프롬프트를 작성해 간단한 업무 결과물을 완성한다.</p>
          </div>
          <div className="mt-6 flex items-center gap-2"><Clock3 size={16} className="text-[#64d8ff]"/><h3 className="font-semibold">60분 진행 시간표</h3></div>
          <div className="mt-4 space-y-3">
            {agenda.map((item) => <div key={item.time} className="grid gap-2 rounded-xl border border-white/8 bg-[#0b0d11] p-4 sm:grid-cols-[90px_1fr]"><div className="text-xs font-semibold text-[#64d8ff]">{item.time}</div><div><div className="text-sm font-medium">{item.title}</div><p className="mt-1 text-xs leading-5 text-[#A3A9B5]">{item.detail}</p></div></div>)}
          </div>
          <div className="mt-5 rounded-xl border border-white/10 p-4"><div className="flex items-center gap-2 text-sm font-semibold"><FileText size={16} className="text-[#64d8ff]"/> 실습 산출물</div><p className="mt-2 text-sm text-[#A3A9B5]">개인 업무에 적용할 수 있는 프롬프트 1개와 AI가 생성한 요약 결과물 1개.</p></div>
        </section>

        <aside className="space-y-5">
          <section className="rounded-2xl border border-white/10 bg-[#111318] p-5">
            <h2 className="font-semibold">업무 파이프라인</h2>
            <div className="mt-4 space-y-4">
              {["대표 업무 접수","강의기획 테스트 직원 배정","강의안 초안 작성","별도 검수 AI 확인","대표 최종 승인"].map((label,i)=><div key={label} className="flex items-center gap-3"><div className={`flex h-8 w-8 items-center justify-center rounded-full ${i===0?"bg-[#48c78e]/15 text-[#48c78e]":"bg-white/5 text-[#7f8795]"}`}>{i===0?<CheckCircle2 size={17}/>:i+1}</div><div><p className="text-sm">{label}</p><p className="text-[11px] text-[#7f8795]">{i===0?"데모 화면에서 입력된 것으로 가정":"아직 실제 실행되지 않음"}</p></div></div>)}
            </div>
          </section>
          <section className="rounded-2xl border border-[#64d8ff]/20 bg-[#111318] p-5">
            <div className="flex items-center gap-2"><ShieldCheck className="text-[#64d8ff]" size={18}/><h2 className="font-semibold">검수 기준</h2></div>
            <ul className="mt-4 space-y-3 text-xs text-[#A3A9B5]">
              <li>• 시간표 합계가 정확히 60분</li><li>• 교육 목표와 내용의 일치</li><li>• 초보자 수준에 적합한 설명</li><li>• 실습의 실행 가능성과 충분한 시간</li><li>• 내용의 누락·중복 및 흐름</li>
            </ul>
            <div className="mt-4 rounded-lg bg-[#ffb84d]/10 p-3 text-xs leading-5 text-[#ffd28a]">현재 검수 점수는 표시하지 않습니다. 검수 AI가 실제 실행되지 않았기 때문입니다.</div>
          </section>
          <section className="rounded-2xl border border-white/10 bg-[#111318] p-5">
            <h2 className="font-semibold">대표 확인</h2>
            <p className="mt-2 text-xs leading-5 text-[#A3A9B5]">실제 승인 버튼은 서버 저장·권한 검증과 승인 이력이 연결된 후 활성화합니다.</p>
            <div className="mt-4 grid grid-cols-2 gap-2"><button disabled className="rounded-lg bg-[#48c78e]/15 px-3 py-3 text-xs text-[#48c78e] opacity-60">완료 승인</button><button disabled className="rounded-lg border border-white/10 px-3 py-3 text-xs text-[#A3A9B5] opacity-60">수정 요청</button></div>
            <p className="mt-2 text-[11px] text-[#7f8795]">데모 상태에서는 비활성화되어 있습니다.</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
