import "server-only";
import { z } from "zod";
import { getCurrentProfile } from "@/lib/auth/profile";
import { isRepresentative } from "./workflow";
import { createSupabaseOfficeTaskStore } from "./server-store";
import { runPaidOfficeTask } from "./server-runner";
import type { BoardResult } from "./task-board";
import type { HandoffResult } from "./handoffs";
import type { ExecutionResult } from "./execution-evidence";
import type { ProjectResult } from "./project-console";

const idSchema = z.string().uuid().transform(x => x.toLowerCase());
const versionSchema = z.coerce.number().int().min(1).max(Number.MAX_SAFE_INTEGER);
const briefSchema = z.object({
  topic: z.string().trim().min(1).max(160),
  audience: z.string().trim().min(1).max(300),
  level: z.enum(["완전 초보", "기초 사용자", "실무 활용자", "고급 사용자"]),
  objective: z.string().trim().min(1).max(1000),
  outcome: z.string().trim().max(1000),
  topics: z.string().trim().max(1500),
  exercise: z.boolean(),
  notes: z.string().trim().max(1500)
});
const decisionSchema = z.enum(["APPROVE", "REQUEST_CHANGES", "HOLD"]);

export function trialStorageEnabled(): boolean {
  return process.env.OFFICE_TRIAL_ENABLED === "true" && process.env.OFFICE_STORAGE_ENABLED === "true";
}
export function trialAiEnabled(): boolean {
  return trialStorageEnabled() && process.env.OFFICE_AI_ENABLED === "true";
}
async function authorize(paid = false) {
  if (!(paid ? trialAiEnabled() : trialStorageEnabled())) throw Error("OFFICE_TRIAL_DISABLED");
  const profile = await getCurrentProfile();
  if (!profile || !isRepresentative(profile)) throw Error("OFFICE_FORBIDDEN");
}

// Actor, provider, budget and execution token never come from the browser.
export async function createOfficeTrial(requestId: unknown, brief: unknown) {
  await authorize();
  return createSupabaseOfficeTaskStore().create(briefSchema.parse(brief), idSchema.parse(requestId));
}
export async function readOfficeTrial(id: unknown) {
  await authorize();
  return createSupabaseOfficeTaskStore().get(idSchema.parse(id));
}
export async function executeOfficeTrial(id: unknown, version: unknown, confirmed: unknown) {
  await authorize(true);
  if (confirmed !== "yes") throw Error("OFFICE_EXPLICIT_EXECUTION_REQUIRED");
  return runPaidOfficeTask(idSchema.parse(id), versionSchema.parse(version), crypto.randomUUID());
}
export async function decideOfficeTrial(id: unknown, version: unknown, decision: unknown, note: unknown) {
  await authorize();
  return createSupabaseOfficeTaskStore().decide(
    idSchema.parse(id), versionSchema.parse(version), decisionSchema.parse(decision),
    z.string().trim().max(1500).parse(note)
  );
}

export async function readOfficeBoard(): Promise<BoardResult> {
  if (!trialStorageEnabled()) return {kind:"disabled"};
  try {
    await authorize();
    return {kind:"ready",rows:await createSupabaseOfficeTaskStore().list(50)};
  } catch {
    return {kind:"unavailable"};
  }
}

export async function readOfficeHandoffs(): Promise<HandoffResult> {
  if (!trialStorageEnabled()) return {kind:"disabled"};
  try {
    await authorize();
    return {kind:"ready",rows:await createSupabaseOfficeTaskStore().handoffs(50)};
  } catch {
    return {kind:"unavailable"};
  }
}

export async function readOfficeExecutions(): Promise<ExecutionResult> {
  if (!trialStorageEnabled()) return {kind:"disabled"};
  try {
    await authorize();
    return {kind:"ready",rows:await createSupabaseOfficeTaskStore().executions(50)};
  } catch {
    return {kind:"unavailable"};
  }
}

export async function readOfficeCollaboration(id:unknown,version:unknown){
  await authorize();
  return createSupabaseOfficeTaskStore().collaboration(idSchema.parse(id),versionSchema.parse(version));
}
export async function prepareOfficeCollaboration(id:unknown,version:unknown){
  await authorize();
  return createSupabaseOfficeTaskStore().prepareCollaboration(idSchema.parse(id),versionSchema.parse(version));
}
export async function advanceOfficeCollaboration(id:unknown,version:unknown,expected:unknown,operation:unknown,confirmed:unknown){
  await authorize();
  const op=z.enum(["APPROVE_DESIGN","PREPARE_MARKETING","APPROVE_MARKETING"]).parse(operation);
  if(op!=="PREPARE_MARKETING"&&confirmed!=="yes")throw Error("OFFICE_EXPLICIT_APPROVAL_REQUIRED");
  return createSupabaseOfficeTaskStore().advanceCollaboration(idSchema.parse(id),versionSchema.parse(version),z.coerce.number().int().min(1).max(3).parse(expected),op);
}
export async function downloadOfficeCollaboration(id:unknown,version:unknown){
  await authorize();
  return createSupabaseOfficeTaskStore().downloadCollaboration(idSchema.parse(id),versionSchema.parse(version));
}

export async function readOfficeProjects():Promise<ProjectResult>{
  if(!trialStorageEnabled())return {kind:"disabled"};
  try{
    await authorize();
    return {kind:"ready",rows:await createSupabaseOfficeTaskStore().projects(50)};
  }catch{return {kind:"unavailable"};}
}
