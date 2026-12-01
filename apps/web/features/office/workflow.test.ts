import { describe, expect, it } from "vitest";
import { createTask, runLectureWorkflow, decideTask, demoPorts, type LectureInput } from "./workflow";
const input: LectureInput = { topic: "테스트 주제", audience: "초보자", level: "기초", objective: "개념 이해", outcome: "샘플 결과", topics: "기본 기능", exercise: true, notes: "가상 데이터만" };
const ceo = { job_role: "CEO", permission_level: "SUPER_ADMIN", account_status: "ACTIVE" };
describe("lecture workflow (synthetic adapters only)", () => {
  it("rejects missing required input", () => expect(() => createTask({ ...input, topic: "  " }, "test")).toThrow());
  it("bounds input length", () => expect(() => createTask({ ...input, notes: "a".repeat(1501) }, "test")).toThrow());
  it("requires distinct reviewer identity", async () => { await expect(runLectureWorkflow(createTask(input, "a"), { ...demoPorts, reviewerId: demoPorts.drafterId })).rejects.toThrow(); });
  it("uses input and requires explicit representative approval", async () => {
    const t = await runLectureWorkflow(createTask(input, "a"), demoPorts);
    expect(t.status).toBe("READY_FOR_APPROVAL");
    expect(t.attempts[0].draft.agenda.reduce((s, a) => s + a.minutes, 0)).toBe(60);
    expect(t.attempts[0].draft.title).toBe(input.topic);
    expect(decideTask(t, "APPROVE", ceo).status).toBe("APPROVED");
    expect(() => decideTask(t, "APPROVE", { ...ceo, permission_level: "ADMIN" })).toThrow();
    expect(() => decideTask(decideTask(t, "APPROVE", ceo), "APPROVE", ceo)).toThrow();
  });
  it("does not accept a 59-minute draft even if reviewer passes; caps revisions", async () => {
    const t = await runLectureWorkflow(createTask(input, "b"), { ...demoPorts, draft: async (i, f) => { const d = await demoPorts.draft(i, f); d.agenda[0].minutes = 4; return d; }, review: async () => ({ passed: true, findings: [] }) });
    expect(t.status).toBe("NEEDS_REPRESENTATIVE_REVIEW");
    expect(t.attempts.length).toBe(4);
    expect(() => decideTask(t, "APPROVE", ceo)).toThrow();
  });
  it("revises after a reviewer finding", async () => {
    let calls = 0;
    const t = await runLectureWorkflow(createTask(input, "c"), { ...demoPorts, review: async () => ++calls === 1 ? { passed: false, findings: ["수정 필요"] } : { passed: true, findings: [] } });
    expect(t.attempts.length).toBe(2);
    expect(t.status).toBe("READY_FOR_APPROVAL");
  });
  it("stops on adapter failure without exposing error contents", async () => {
    const t = await runLectureWorkflow(createTask(input, "d"), { ...demoPorts, draft: async () => { throw Error("secret"); } });
    expect(t.status).toBe("FAILED");
    expect(JSON.stringify(t)).not.toContain("secret");
  });
  it("rejects malformed reviewer response", async () => {
    const t = await runLectureWorkflow(createTask(input, "e"), { ...demoPorts, review: async () => ({ passed: false, findings: [] }) });
    expect(t.status).toBe("FAILED");
  });
  it("retains history for manual changes", async () => {
    const t = await runLectureWorkflow(createTask(input, "f"), demoPorts);
    const next = await runLectureWorkflow(decideTask(t, "REQUEST_CHANGES", ceo, "예시 보강"), demoPorts);
    expect(next.cycle).toBe(2);
    expect(next.attempts.length).toBe(2);
    expect(next.attempts[1].draft.cautions).toContain("예시 보강");
  });
  it("holds without permitting approval", async () => {
    const t = await runLectureWorkflow(createTask(input, "g"), demoPorts);
    const held = decideTask(t, "HOLD", ceo);
    expect(() => decideTask(held, "APPROVE", ceo)).toThrow();
    expect(decideTask(held, "REQUEST_CHANGES", ceo, "재검토").status).toBe("CHANGES_REQUESTED");
  });
  it("honors no-exercise mode", async () => {
    const t = await runLectureWorkflow(createTask({ ...input, exercise: false }, "h"), demoPorts);
    expect(t.attempts[0].draft.exercise).toBe("미포함");
  });
  it("rejects re-execution from an approval-ready state", async () => {
    const t = await runLectureWorkflow(createTask(input, "i"), demoPorts);
    await expect(runLectureWorkflow(t, demoPorts)).rejects.toThrow();
  });
});
