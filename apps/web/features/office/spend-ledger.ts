import type { Reservation, Settlement, SpendLedger } from "./model-provider";
import type { Rpc } from "./task-store";

export type BudgetScope = { actorId: string; taskId: string; executionId: string; budgetId: string };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const integer = (x: unknown, min: number, max: number): x is number => typeof x === "number" && Number.isSafeInteger(x) && x >= min && x <= max;

// Only a trusted server may instantiate this adapter; no prices or budget limits
// are accepted from a browser. The database atomically enforces the approved cap.
export function createRpcSpendLedger(rpc: Rpc, scope: BudgetScope): SpendLedger {
  if (typeof window !== "undefined") throw Error("OFFICE_SERVER_ONLY");
  if (!Object.values(scope).every(value => typeof value === "string" && uuid.test(value))) throw Error("OFFICE_INVALID_BUDGET_SCOPE");
  const bound = { ...scope };
  function args(r: Reservation) {
    if (r.executionId !== bound.executionId || !integer(r.sequence, 1, 8) || !["draft", "review"].includes(r.stage) || r.stage !== (r.sequence % 2 ? "draft" : "review") || typeof r.model !== "string" || !r.model.trim() || r.model.length > 200 || !integer(r.inputBytes, 1, 60000) || r.maxOutputTokens !== (r.stage === "draft" ? 2500 : 1800)) throw Error("OFFICE_INVALID_RESERVATION");
    return { p_actor: bound.actorId, p_task: bound.taskId, p_execution: bound.executionId, p_budget: bound.budgetId, p_sequence: r.sequence, p_stage: r.stage, p_model: r.model, p_input_bytes: r.inputBytes, p_max_output: r.maxOutputTokens };
  }
  async function call(name: string, payload: Record<string, unknown>): Promise<boolean> {
    const result = await rpc(name, payload);
    if (result.error || typeof result.data !== "boolean") throw Error("OFFICE_LEDGER_UNAVAILABLE");
    return result.data;
  }
  return {
    async reserve(request: Reservation) { return call("office_budget_reserve", args(request)); },
    async settle(request: Reservation, result: Settlement) {
      const base = args(request);
      if (result.outcome !== "completed" && result.outcome !== "unknown") throw Error("OFFICE_INVALID_SETTLEMENT");
      if (result.outcome === "completed" && (typeof result.responseId !== "string" || !result.responseId.trim() || result.responseId.length > 200 || !integer(result.inputTokens, 0, 10000000) || !integer(result.outputTokens, 0, 10000000))) throw Error("OFFICE_INVALID_SETTLEMENT");
      const done = await call("office_budget_settle", { ...base, p_outcome: result.outcome, p_response_id: result.outcome === "completed" ? result.responseId : null, p_input_tokens: result.outcome === "completed" ? result.inputTokens : null, p_output_tokens: result.outcome === "completed" ? result.outputTokens : null });
      if (!done) throw Error("OFFICE_SETTLEMENT_REJECTED");
    },
  };
}
