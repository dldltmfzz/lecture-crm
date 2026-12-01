export const MAX_REVISIONS = 3;
export const DURATION = 60;
export type Status = "RECEIVED" | "DRAFTING" | "REVIEWING" | "REVISING" | "READY_FOR_APPROVAL" | "NEEDS_REPRESENTATIVE_REVIEW" | "FAILED" | "APPROVED" | "CHANGES_REQUESTED" | "HELD";
export type Decision = "APPROVE" | "REQUEST_CHANGES" | "HOLD";
export type LectureInput = { topic: string; audience: string; level: string; objective: string; outcome: string; topics: string; exercise: boolean; notes: string };
export type Draft = { title: string; audience: string; objective: string; outcome: string; agenda: { minutes: number; title: string; detail: string }[]; exercise: string; tools: string; deliverable: string; wrapUp: string; cautions: string };
export type Review = { passed: boolean; findings: string[] };
export type Attempt = { cycle: number; number: number; draft: Draft; review: Review; checks: string[] };
export type Event = { status: Status; at: string; message: string };
export type Task = { id: string; input: LectureInput; status: Status; cycle: number; attempts: Attempt[]; events: Event[]; feedback: string };
export type Ports = { drafterId: string; reviewerId: string; draft: (input: LectureInput, feedback: string[]) => Promise<Draft>; review: (input: LectureInput, draft: Draft) => Promise<Review> };
export type Representative = { job_role: string; permission_level: string; account_status: string };
export function isRepresentative(profile: Representative): boolean {
  return profile.job_role === "CEO" && profile.permission_level === "SUPER_ADMIN" && profile.account_status === "ACTIVE";
}
function bounded(value: unknown, field: string, max: number, required = true): string {
  if (typeof value !== "string") throw new Error(`${field}: 문자열이 필요합니다.`);
  const text = value.trim();
  if ((required && !text) || text.length > max) throw new Error(`${field}: 입력 길이를 확인하세요.`);
  return text;
}
export function normalizeInput(raw: LectureInput): LectureInput {
  if (typeof raw.exercise !== "boolean") throw new Error("실습 여부를 확인하세요.");
  return { topic: bounded(raw.topic, "주제", 160), audience: bounded(raw.audience, "대상", 300), level: bounded(raw.level, "수준", 80), objective: bounded(raw.objective, "목표", 1000), outcome: bounded(raw.outcome, "결과", 1000, false), topics: bounded(raw.topics, "내용", 1500, false), exercise: raw.exercise, notes: bounded(raw.notes, "요청", 1500, false) };
}
function transition(task: Task, status: Status, message: string): Task {
  return { ...task, status, events: [...task.events, { status, at: new Date().toISOString(), message }] };
}
export function createTask(input: LectureInput, id: string): Task {
  const clean = normalizeInput(input);
  if (!id.trim()) throw new Error("업무 ID가 필요합니다.");
  return { id, input: clean, status: "RECEIVED", cycle: 0, attempts: [], feedback: "", events: [{ status: "RECEIVED", at: new Date().toISOString(), message: "업무 접수" }] };
}
export function checkDraft(input: LectureInput, draft: Draft): string[] {
  const issues: string[] = [];
  if (!draft || typeof draft !== "object") return ["강의안 형식 오류"];
  const fields = ["title", "audience", "objective", "outcome", "exercise", "tools", "deliverable", "wrapUp", "cautions"] as const;
  for (const key of fields) if (typeof draft[key] !== "string" || !draft[key].trim()) issues.push(`${key}: 필수 내용 누락`);
  if (!Array.isArray(draft.agenda) || draft.agenda.length === 0 || draft.agenda.length > 30 || draft.agenda.some(item => !item || !Number.isInteger(item.minutes) || item.minutes <= 0 || typeof item.title !== "string" || !item.title.trim() || typeof item.detail !== "string" || !item.detail.trim())) issues.push("시간표 형식 오류");
  else if (draft.agenda.reduce((sum, item) => sum + item.minutes, 0) !== DURATION) issues.push("시간표 합계는 60분이어야 합니다.");
  if (input.exercise && draft.exercise === "미포함") issues.push("요청한 실습이 누락되었습니다.");
  return issues;
}
export async function runLectureWorkflow(task: Task, ports: Ports): Promise<Task> {
  if (task.status !== "RECEIVED" && task.status !== "CHANGES_REQUESTED") throw new Error("현재 상태에서는 실행할 수 없습니다.");
  if (!ports.drafterId.trim() || !ports.reviewerId.trim() || ports.drafterId === ports.reviewerId) throw new Error("작성과 검수는 별도 역할이어야 합니다.");
  let current: Task = { ...task, cycle: task.cycle + 1 };
  let feedback = current.feedback ? [current.feedback] : [];
  try {
    for (let number = 1; number <= MAX_REVISIONS + 1; number++) {
      current = transition(current, number === 1 ? "DRAFTING" : "REVISING", `초안 ${number}차 작성`);
      const draft = await ports.draft(current.input, feedback);
      const checks = checkDraft(current.input, draft);
      current = transition(current, "REVIEWING", `초안 ${number}차 검수`);
      const review = await ports.review(current.input, draft);
      if (!review || typeof review.passed !== "boolean" || !Array.isArray(review.findings) || !review.findings.every(f => typeof f === "string") || (!review.passed && review.findings.length === 0)) throw new Error("검수 결과 형식 오류");
      current = { ...current, attempts: [...current.attempts, { cycle: current.cycle, number, draft, review, checks }] };
      if (checks.length === 0 && review.passed) return transition(current, "READY_FOR_APPROVAL", "검수 통과 · 대표 확인 대기");
      feedback = [...checks, ...review.findings];
    }
    return transition(current, "NEEDS_REPRESENTATIVE_REVIEW", "자동 수정 3회 한도 도달 · 자동 완료 금지");
  } catch {
    return transition(current, "FAILED", "실행 또는 검수 실패 · 담당자 확인 필요");
  }
}
// Pure transition only. In production the caller must establish the actor's identity on the server and persist the decision atomically.
export function decideTask(task: Task, decision: Decision, actor: Representative, note = ""): Task {
  if (!isRepresentative(actor)) throw new Error("대표 승인 권한이 없습니다.");
  if (!["READY_FOR_APPROVAL", "NEEDS_REPRESENTATIVE_REVIEW", "FAILED", "HELD"].includes(task.status)) throw new Error("현재 상태에서는 결정할 수 없습니다.");
  if (decision === "APPROVE") {
    if (task.status !== "READY_FOR_APPROVAL") throw new Error("검수 통과 전에는 승인할 수 없습니다.");
    return transition(task, "APPROVED", "대표 승인");
  }
  if (decision === "HOLD") return transition(task, "HELD", "대표 보류");
  if (decision !== "REQUEST_CHANGES") throw new Error("허용되지 않은 결정입니다.");
  const feedback = bounded(note, "수정 요청", 1500);
  return transition({ ...task, feedback }, "CHANGES_REQUESTED", "대표 수정 요청");
}
// Deterministic demonstration adapters, not AI calls. No database or external action.
export const demoPorts: Ports = {
  drafterId: "DEMO_DRAFTER", reviewerId: "DEMO_RULE_REVIEWER",
  async draft(input, feedback) {
    const agenda = [
      { minutes: 5, title: "오리엔테이션", detail: `${input.topic} · ${input.audience} (${input.level})` },
      { minutes: 10, title: "핵심 개념", detail: input.topics || "핵심 개념 및 사례 소개" },
      { minutes: 10, title: "시연", detail: input.objective },
      { minutes: 15, title: input.exercise ? "따라하기 실습" : "사례 분석", detail: input.exercise ? "가상 자료로 프롬프트를 작성하고 결과를 비교합니다." : "강사 시연을 통해 활용 사례를 검토합니다." },
      { minutes: 12, title: "업무 적용", detail: input.outcome || "적용 가능한 업무 사례를 정리합니다." },
      { minutes: 8, title: "정리 및 질의응답", detail: "결과 확인, 복습, 질문" },
    ];
    return { title: input.topic, audience: `${input.audience} · ${input.level}`, objective: input.objective, outcome: input.outcome || "핵심 개념과 활용 사례 이해", agenda, exercise: input.exercise ? "가상 자료 기반 프롬프트 실습" : "미포함", tools: "테스트용 브라우저 및 가상 자료", deliverable: input.outcome || "활용 사례 정리", wrapUp: "학습 목표 확인 및 질의응답", cautions: ["시연용 템플릿입니다. 실제 교육 전 별도 검토가 필요합니다.", input.notes, ...feedback].filter(Boolean).join(" / ") };
  },
  async review(input, draft) {
    const findings = checkDraft(input, draft);
    if (draft.objective !== input.objective) findings.push("교육 목표가 입력과 다릅니다.");
    return { passed: findings.length === 0, findings };
  },
};
