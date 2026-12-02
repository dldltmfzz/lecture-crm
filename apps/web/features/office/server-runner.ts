import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/auth/profile";
import { isRepresentative } from "./workflow";
import { assertLectureRoute } from "./organization";
import { createModelPorts } from "./model-provider";
import { createRpcSpendLedger } from "./spend-ledger";
import { createSupabaseOfficeTaskStore } from "./server-store";

// Internal entry point only. No route, client action, scheduler, or live enablement.
// A verified budget record, SQL migration and server secrets are prerequisites.
export async function runPaidOfficeTask(taskId: string, expectedVersion: number, executionId: string) {
  if (process.env.OFFICE_STORAGE_ENABLED !== "true" || process.env.OFFICE_AI_ENABLED !== "true") throw Error("OFFICE_LIVE_DISABLED");
  const profile = await getCurrentProfile();
  if (!profile || !isRepresentative(profile)) throw Error("OFFICE_FORBIDDEN");
  const apiKey = process.env.OFFICE_AI_API_KEY ?? "";
  const draftModel = process.env.OFFICE_AI_DRAFT_MODEL ?? "";
  const reviewModel = process.env.OFFICE_AI_REVIEW_MODEL ?? "";
  const budgetId = process.env.OFFICE_AI_BUDGET_ID ?? "";
  const minimumReviewScore = Number(process.env.OFFICE_AI_MINIMUM_REVIEW_SCORE);
  const client = createAdminClient();
  const ledger = createRpcSpendLedger(async (name,args) => {
    const { data, error } = await client.rpc(name,args);
    return { data, error };
  }, { actorId: profile.auth_user_id, taskId, executionId, budgetId });
  // Construct before acquiring the lock so bad configuration cannot strand a task.
  // Constructing the provider performs no external requests.
  const ports = createModelPorts({ enabled: true, apiKey, draftModel, reviewModel, executionId, minimumReviewScore }, ledger);
  assertLectureRoute(ports);
  return createSupabaseOfficeTaskStore().execute(taskId, expectedVersion, executionId, () => ports);
}
