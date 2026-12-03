import { createTask, decideTask, isRepresentative, runLectureWorkflow, type Decision, type LectureInput, type Ports, type Representative, type Task } from "./workflow";

import { parseBoardRows, type BoardRow } from "./task-board";
import { parseHandoffs, type Handoff } from "./handoffs";
import { parseExecutionEvidence, type ExecutionEvidence } from "./execution-evidence";
import { approvedLectureDraft } from "./lecture-pptx";
import { parseProjectRows,type ProjectRow } from "./project-console";
import { parseCollaboration,requireCollaboration,buildDesignArtifact,assertDesignArtifact,marketingFacts,nextCollaborationOperation,type CollaborationOperation } from "./collaboration";

export type Snapshot = { task: Task; version: number; running: boolean };
export type Actor = Representative & { auth_user_id: string };
export type Rpc = (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function requireId(id: string): string { if (!uuid.test(id)) throw Error("OFFICE_INVALID_ID"); return id; }
function object(x: unknown): Record<string, unknown> { if (!x || typeof x !== "object" || Array.isArray(x)) throw Error("OFFICE_STORAGE_RESPONSE"); return x as Record<string, unknown>; }
function snapshot(x: unknown, id: string): Snapshot {
  const v = object(x), t = object(v.task);
  if (t.id !== id || !Number.isSafeInteger(v.version) || Number(v.version) < 1 || typeof v.running !== "boolean" || !Array.isArray(t.attempts) || !Array.isArray(t.events) || typeof t.status !== "string") throw Error("OFFICE_STORAGE_RESPONSE");
  return { task: t as unknown as Task, version: Number(v.version), running: v.running };
}
// Internal server module. The caller must obtain the actor from a verified session,
// not request JSON. No browser endpoint or credentials are defined here.
export function createTaskStore(rpc: Rpc, getActor: () => Promise<Actor | null>) {
  if (typeof window !== "undefined") throw Error("OFFICE_SERVER_ONLY");
  async function actor(): Promise<Actor> {
    const a = await getActor();
    if (!a || !isRepresentative(a)) throw Error("OFFICE_FORBIDDEN");
    requireId(a.auth_user_id);
    return a;
  }
  async function call(name: string, args: Record<string, unknown>): Promise<unknown> {
    const result = await rpc(name, args);
    if (result.error) throw Error("OFFICE_STORAGE_FAILED");
    return result.data;
  }
  async function read(a: Actor, id: string) {
    return snapshot(await call("office_task_read", { p_actor: a.auth_user_id, p_id: requireId(id) }), id);
  }
  async function commit(a: Actor, old: Snapshot, next: Task, operation: string, token: string | null) {
    return snapshot(await call("office_task_commit", { p_actor: a.auth_user_id, p_id: old.task.id, p_expected: old.version, p_operation: operation, p_token: token, p_state: next }), old.task.id);
  }
  async function collaboration(a:Actor,id:string,sourceVersion:number){
    const source=await read(a,id);
    approvedLectureDraft(source,sourceVersion);
    const args={p_actor:a.auth_user_id,p_task:id,p_lecture_version:sourceVersion};
    return {source,args,record:parseCollaboration(await call("office_collaboration_read",args),id,sourceVersion)};
  }
  return {
    async collaboration(id:string,sourceVersion:number){
      return (await collaboration(await actor(),id,sourceVersion)).record;
    },
    async prepareCollaboration(id:string,sourceVersion:number){
      const a=await actor(),source=await read(a,id);
      const artifact=await buildDesignArtifact(source,sourceVersion);
      const value=await call("office_collaboration_prepare",{p_actor:a.auth_user_id,p_task:id,p_lecture_version:sourceVersion,p_sha256:artifact.sha256,p_bytes:artifact.size,p_slides:artifact.slideCount});
      const record=requireCollaboration(value,id,sourceVersion);
      assertDesignArtifact(record,artifact);
      return record;
    },
    async advanceCollaboration(id:string,sourceVersion:number,expected:number,operation:CollaborationOperation){
      const {source,args,record}=await collaboration(await actor(),id,sourceVersion);
      if(!record||record.version!==expected||nextCollaborationOperation(record)!==operation)throw Error("OFFICE_COLLAB_CONFLICT");
      const artifact=await buildDesignArtifact(source,sourceVersion);
      assertDesignArtifact(record,artifact);
      const marketing=operation==="PREPARE_MARKETING"?marketingFacts(source,sourceVersion,artifact.sha256):null;
      const updated=requireCollaboration(await call("office_collaboration_step",{...args,p_expected:expected,p_operation:operation,p_sha256:artifact.sha256,p_marketing:marketing}),id,sourceVersion);
      assertDesignArtifact(updated,artifact);
      if(updated.version!==expected+1)throw Error("OFFICE_COLLAB_RESPONSE");
      return updated;
    },
    async downloadCollaboration(id:string,sourceVersion:number){
      const {source,record}=await collaboration(await actor(),id,sourceVersion);
      if(!record)throw Error("OFFICE_COLLAB_NOT_FOUND");
      const artifact=await buildDesignArtifact(source,sourceVersion);
      assertDesignArtifact(record,artifact);
      return artifact;
    },
    async create(input: LectureInput, requestId: string): Promise<Snapshot> {
      const a = await actor(), id = requireId(requestId);
      const task = createTask(input, id);
      return snapshot(await call("office_task_create", { p_actor: a.auth_user_id, p_id: id, p_state: task }), id);
    },
    async executions(limit = 50): Promise<ExecutionEvidence[]> {
      const a = await actor();
      if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw Error("OFFICE_INVALID_LIMIT");
      return parseExecutionEvidence(await call("office_execution_list", { p_actor: a.auth_user_id, p_limit: limit }));
    },
    async handoffs(limit = 50): Promise<Handoff[]> {
      const a = await actor();
      if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw Error("OFFICE_INVALID_LIMIT");
      return parseHandoffs(await call("office_handoff_list", { p_actor: a.auth_user_id, p_limit: limit }));
    },
    async projects(limit=50):Promise<ProjectRow[]> {
      const a=await actor();
      if(!Number.isInteger(limit)||limit<1||limit>50)throw Error("OFFICE_INVALID_LIMIT");
      return parseProjectRows(await call("office_project_list",{p_actor:a.auth_user_id,p_limit:limit}));
    },
    async list(limit = 50): Promise<BoardRow[]> {
      const a = await actor();
      if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw Error("OFFICE_INVALID_LIMIT");
      return parseBoardRows(await call("office_task_list", { p_actor: a.auth_user_id, p_limit: limit }));
    },
    async get(id: string): Promise<Snapshot> { return read(await actor(), id); },
    async execute(id: string, expectedVersion: number, executionId: string, makePorts: () => Ports): Promise<Snapshot> {
      const a = await actor(), old = await read(a, id), token = requireId(executionId);
      if (old.version !== expectedVersion || old.running || !["RECEIVED", "CHANGES_REQUESTED"].includes(old.task.status)) throw Error("OFFICE_EXECUTION_CONFLICT");
      // No provider may execute before exclusive claim. A lost/uncertain claim must not be retried automatically.
      const claimed = await call("office_task_claim", { p_actor: a.auth_user_id, p_id: id, p_expected: old.version, p_token: token });
      if (claimed !== true) throw Error("OFFICE_EXECUTION_CONFLICT");
      const next = await runLectureWorkflow(old.task, makePorts());
      // If execution or commit fails, leave lock for manual reconciliation. Never retry paid work automatically.
      return commit(a, old, next, "EXECUTE", token);
    },
    async decide(id: string, expectedVersion: number, decision: Decision, note = ""): Promise<Snapshot> {
      const a = await actor(), old = await read(a, id);
      if (old.version !== expectedVersion || old.running) throw Error("OFFICE_STALE_VERSION");
      const next = decideTask(old.task, decision, a, note);
      return commit(a, old, next, decision, null);
    }
  };
}
