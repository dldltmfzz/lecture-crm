// Integration test for the real TypeScript engine and disposable PostgreSQL.
// Never run against production. The provider transport is deliberately fake.
"use strict";
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const path = require("node:path");
const [container, dist] = process.argv.slice(2);
if (!/^office-engine-ci-[0-9]+-[0-9]+$/.test(container || "") || !dist) throw Error("Synthetic CI container and compiled module directory required");
globalThis.fetch = async () => { throw Error("Live network calls are forbidden in this test"); };
const { createTaskStore } = require(path.resolve(dist, "task-store.js"));
const { createModelPorts, RUBRIC } = require(path.resolve(dist, "model-provider.js"));
const { createRpcSpendLedger } = require(path.resolve(dist, "spend-ledger.js"));
const ceo = {auth_user_id:"00000000-0000-4000-8000-000000000001",job_role:"CEO",permission_level:"SUPER_ADMIN",account_status:"ACTIVE"};
const other = {...ceo,auth_user_id:"00000000-0000-4000-8000-000000000002"};
const staff = {...ceo,auth_user_id:"00000000-0000-4000-8000-000000000003",job_role:"OPERATIONS",permission_level:"ADMIN"};
const fixture = n => "00000000-0000-4000-8000-" + String(n).padStart(12,"0");
const signatures = {
  office_task_create:{p_actor:"uuid",p_id:"uuid",p_state:"jsonb"},
  office_task_read:{p_actor:"uuid",p_id:"uuid"},
  office_task_list:{p_actor:"uuid",p_limit:"integer"},
  office_handoff_list:{p_actor:"uuid",p_limit:"integer"},
  office_execution_list:{p_actor:"uuid",p_limit:"integer"},
  office_collaboration_read:{p_actor:"uuid",p_task:"uuid",p_lecture_version:"bigint"},
  office_collaboration_prepare:{p_actor:"uuid",p_task:"uuid",p_lecture_version:"bigint",p_sha256:"text",p_bytes:"integer",p_slides:"integer"},
  office_collaboration_step:{p_actor:"uuid",p_task:"uuid",p_lecture_version:"bigint",p_expected:"integer",p_operation:"text",p_sha256:"text",p_marketing:"jsonb"},
  office_task_claim:{p_actor:"uuid",p_id:"uuid",p_expected:"bigint",p_token:"uuid"},
  office_task_commit:{p_actor:"uuid",p_id:"uuid",p_expected:"bigint",p_operation:"text",p_token:"uuid",p_state:"jsonb"},
  office_budget_reserve:{p_actor:"uuid",p_task:"uuid",p_execution:"uuid",p_budget:"uuid",p_sequence:"integer",p_stage:"text",p_model:"text",p_input_bytes:"integer",p_max_output:"integer"},
  office_budget_settle:{p_actor:"uuid",p_task:"uuid",p_execution:"uuid",p_budget:"uuid",p_sequence:"integer",p_stage:"text",p_model:"text",p_input_bytes:"integer",p_max_output:"integer",p_outcome:"text",p_response_id:"text",p_input_tokens:"integer",p_output_tokens:"integer"}
};
function sql(q, role = true) {
  return execFileSync("docker",["exec",container,"psql","-X","-qAt","-v","ON_ERROR_STOP=1","-U","postgres","-d","office_ci","-c",(role ? "SET ROLE service_role; " : "")+q],{encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
}
function literal(value,type) {
  if(value===null)return "NULL::"+type;
  if(value===undefined)throw Error("Missing test RPC parameter");
  const encoded=Buffer.from(type==="jsonb" ? JSON.stringify(value) : String(value),"utf8").toString("base64");
  return "(convert_from(decode('"+encoded+"','base64'),'UTF8'))::"+type;
}
async function rpc(name,args) {
  assert.ok(Object.hasOwn(signatures,name));
  const spec=signatures[name];
  assert.deepEqual(Object.keys(args).sort(),Object.keys(spec).sort());
  try {
    const params=Object.entries(spec).map(([key,type])=>key+" => "+literal(args[key],type)).join(",");
    return {data:JSON.parse(sql("SELECT coalesce(to_jsonb(public."+name+"("+params+")),'null'::jsonb)::text;")),error:null};
  } catch(error) { return {data:null,error}; }
}
function budget(id,cap,enabled=true) {
  sql("INSERT INTO public.office_ai_budgets (id,approved_by,approval_reference,enabled,expires_at,cap_micros,draft_model,review_model,draft_reserve_micros,review_reserve_micros,max_input_bytes) VALUES ("+
    [literal(id,"uuid"),literal(ceo.auth_user_id,"uuid"),literal("synthetic engine test","text"),enabled?"true":"false","now()+interval '1 day'",String(cap),"'mock-draft'","'mock-review'","20","10","60000"].join(",")+");",false);
}
const input={topic:"가상 강의",audience:"초보 성인",level:"완전 초보",objective:"프롬프트 작성",outcome:"예시 결과물",topics:"프롬프트",exercise:true,notes:"가상 정보만"};
const draft={title:"가상 강의안",audience:input.audience,objective:input.objective,outcome:input.outcome,exercise:"가상 사례 실습",tools:"가상 도구",deliverable:"예시 문서",wrapUp:"복습",cautions:"개인정보 금지",agenda:[{minutes:15,title:"개념",detail:"기본 개념"},{minutes:35,title:"실습",detail:"가상 사례"},{minutes:10,title:"정리",detail:"복습"}]};
const passing={criteria:RUBRIC.map(criterion=>({criterion,score:2,finding:"기준 충족"})),findings:[]};
const failing={criteria:RUBRIC.map(criterion=>({criterion,score:criterion==="clarity"?0:2,finding:criterion==="clarity"?"설명 보강 필요":"기준 충족"})),findings:["설명 보강 필요"]};
function ports(taskId,executionId,budgetId,outputs) {
  let calls=0;
  const transport=async (url,init)=>{
    assert.equal(url,"https://api.openai.com/v1/responses");
    const body=JSON.parse(init.body);
    assert.equal(body.store,false);
    assert.ok(calls<outputs.length,"Unexpected extra provider call");
    const current=outputs[calls++];
    const evidence=(await store.executions(50)).find(r=>r.taskId===taskId);
    assert.ok(evidence,"Current execution reservation must be visible before transport");
    assert.equal(evidence.sequence,calls);
    assert.equal(evidence.slot,calls%2?"3F-02":"3F-03");
    assert.equal(evidence.state,"reserved");
    assert.equal(Object.hasOwn(evidence,"executionId"),false);
    if(current instanceof Error)throw current;
    assert.equal(body.model,calls%2?"mock-draft":"mock-review");
    return new Response(JSON.stringify({status:"completed",id:"synthetic-response-"+calls,usage:{input_tokens:100,output_tokens:80},output:[{type:"message",content:[{type:"output_text",text:JSON.stringify(current)}]}]}));
  };
  const ledger=createRpcSpendLedger(rpc,{actorId:ceo.auth_user_id,taskId,executionId,budgetId});
  return {ports:createModelPorts({enabled:true,apiKey:"synthetic-not-a-key",executionId,draftModel:"mock-draft",reviewModel:"mock-review",minimumReviewScore:80},ledger,transport),calls:()=>calls};
}
const store=createTaskStore(rpc,async()=>ceo);
async function run() {
  assert.equal(sql("SELECT current_database();",false),"office_ci");
  // Happy path: a genuine database claim, ledger reservation, provider parsing,
  // deterministic duration check, independent review, commit and human approval.
  const id=fixture(501), ex=fixture(601), b=fixture(701);
  budget(b,200);
  const created=await store.create(input,id);
  assert.equal(created.version,1);
  assert.equal((await store.create(input,id)).version,1);
  const p=ports(id,ex,b,[draft,passing]);
  const result=await store.execute(id,1,ex,()=>p.ports);
  assert.equal(result.task.status,"READY_FOR_APPROVAL");
  assert.equal(result.task.attempts[0].review.score,100);
  assert.equal(result.task.attempts[0].draft.agenda.reduce((s,a)=>s+a.minutes,0),60);
  assert.equal(p.calls(),2);
  assert.equal(result.version,2);
  assert.equal((await store.get(id)).task.status,"READY_FOR_APPROVAL");
  await assert.rejects(()=>store.decide(id,1,"APPROVE"),/STALE_VERSION/);
  await assert.rejects(()=>createTaskStore(rpc,async()=>other).get(id),/STORAGE_FAILED/);
  await assert.rejects(()=>createTaskStore(rpc,async()=>staff).get(id),/FORBIDDEN/);
  const approved=await store.decide(id,2,"APPROVE");
  assert.equal(approved.task.status,"APPROVED");
  assert.equal(approved.version,3);
  assert.equal(sql("SELECT count(*) FROM public.office_task_history WHERE task_id="+literal(id,"uuid")+";"),"3");
  assert.equal(sql("SELECT count(*) FROM public.office_ai_calls WHERE task_id="+literal(id,"uuid")+" AND status='completed';"),"2");
  assert.equal(sql("SELECT reserved_micros FROM public.office_ai_budgets WHERE id="+literal(b,"uuid")+";"),"30");
  console.log("PASS: TypeScript engine + actual PostgreSQL RPC + simulated provider + versioned approval");

  // Real PPT bytes + source version + ordered approval through actual PostgreSQL.
  assert.equal(await store.collaboration(id,3),null);
  await assert.rejects(()=>store.prepareCollaboration(id,2),/NOT_APPROVED/);
  const design=await store.prepareCollaboration(id,3);
  assert.equal(design.stage,"DESIGN_READY");
  assert.equal(design.version,1);
  assert.equal((await store.prepareCollaboration(id,3)).design_sha256,design.design_sha256);
  const artifact=await store.downloadCollaboration(id,3);
  assert.equal(Buffer.from(artifact.bytes).readUInt32LE(0),0x04034b50);
  assert.equal(require("node:crypto").createHash("sha256").update(artifact.bytes).digest("hex"),design.design_sha256);
  assert.equal(artifact.bytes.length,design.design_bytes);
  await assert.rejects(()=>store.advanceCollaboration(id,3,1,"PREPARE_MARKETING"),/COLLAB_CONFLICT/);
  await assert.rejects(()=>createTaskStore(rpc,async()=>other).downloadCollaboration(id,3),/STORAGE_FAILED/);
  await assert.rejects(()=>createTaskStore(rpc,async()=>staff).prepareCollaboration(id,3),/FORBIDDEN/);
  assert.equal((await store.advanceCollaboration(id,3,1,"APPROVE_DESIGN")).stage,"DESIGN_APPROVED");
  await assert.rejects(()=>store.advanceCollaboration(id,3,1,"APPROVE_DESIGN"),/COLLAB_CONFLICT/);
  const marketing=await store.advanceCollaboration(id,3,2,"PREPARE_MARKETING");
  assert.equal(marketing.marketing.title,draft.title);
  assert.equal(marketing.marketing.audience,draft.audience);
  assert.equal(marketing.marketing.durationMinutes,60);
  assert.equal(marketing.marketing.designSha256,design.design_sha256);
  assert.equal(Object.hasOwn(marketing.marketing,"price"),false);
  assert.equal((await store.advanceCollaboration(id,3,3,"APPROVE_MARKETING")).stage,"MARKETING_APPROVED");
  assert.equal((await store.collaboration(id,3)).version,4);
  assert.equal(p.calls(),2);
  console.log("PASS: actual PPTX bytes + persisted design identity + ordered marketing approval without another provider call");

  const summaries=await store.list(50);
  const summary=summaries.find(r=>r.id===id);
  assert.ok(summary);
  assert.equal(summary.status,"APPROVED");
  assert.equal(summary.version,3);
  assert.equal(summary.drafterSlot,"3F-02");
  assert.equal(summary.reviewerSlot,"3F-03");
  assert.equal(summary.running,false);
  assert.equal(summary.attemptCount,1);
  assert.equal(Object.hasOwn(summary,"task"),false);
  assert.equal((await createTaskStore(rpc,async()=>other).list()).length,0);
  await assert.rejects(()=>createTaskStore(rpc,async()=>staff).list(),/FORBIDDEN/);
  console.log("PASS: persisted assignment and versioned work board through real RPC");

  // Revision is a fresh independent request, not an automatic approval.
  const id2=fixture(502), ex2=fixture(602), b2=fixture(702);
  budget(b2,100);
  await store.create(input,id2);
  const p2=ports(id2,ex2,b2,[draft,failing,draft,passing]);
  const revised=await store.execute(id2,1,ex2,()=>p2.ports);
  assert.equal(revised.task.status,"READY_FOR_APPROVAL");
  assert.equal(revised.task.attempts.length,2);
  assert.equal(p2.calls(),4);
  assert.equal(sql("SELECT reserved_micros FROM public.office_ai_budgets WHERE id="+literal(b2,"uuid")+";"),"60");
  console.log("PASS: independent review rejection and bounded revision persisted");

  // A disabled budget must stop before the provider is invoked.
  const id3=fixture(503), ex3=fixture(603), b3=fixture(703);
  budget(b3,30,false);
  await store.create(input,id3);
  const p3=ports(id3,ex3,b3,[]);
  const blocked=await store.execute(id3,1,ex3,()=>p3.ports);
  assert.equal(blocked.task.status,"FAILED");
  assert.equal(p3.calls(),0);
  assert.equal(sql("SELECT reserved_micros FROM public.office_ai_budgets WHERE id="+literal(b3,"uuid")+";"),"0");
  console.log("PASS: disabled budget blocks transport before any model call");

  // A valid cap sufficient for the draft but not for review must stop at one call.
  const id6=fixture(506), ex6=fixture(606), b6=fixture(706);
  budget(b6,20);
  await store.create(input,id6);
  const p6=ports(id6,ex6,b6,[draft]);
  const exhausted=await store.execute(id6,1,ex6,()=>p6.ports);
  assert.equal(exhausted.task.status,"FAILED");
  assert.equal(p6.calls(),1);
  assert.equal(sql("SELECT reserved_micros FROM public.office_ai_budgets WHERE id="+literal(b6,"uuid")+";"),"20");
  console.log("PASS: budget exhaustion blocks the next model call");

  // An uncertain response remains reserved and prevents later spending.
  const id4=fixture(504), ex4=fixture(604), b4=fixture(704);
  budget(b4,200);
  await store.create(input,id4);
  const p4=ports(id4,ex4,b4,[Error("synthetic network interruption")]);
  const failed=await store.execute(id4,1,ex4,()=>p4.ports);
  assert.equal(failed.task.status,"FAILED");
  assert.equal(p4.calls(),1);
  assert.equal(sql("SELECT status FROM public.office_ai_calls WHERE execution_id="+literal(ex4,"uuid")+";"),"unknown");
  const requested=await store.decide(id4,2,"REQUEST_CHANGES","가상 재검토");
  const p5=ports(id4,fixture(605),b4,[]);
  const stopped=await store.execute(id4,requested.version,fixture(605),()=>p5.ports);
  assert.equal(stopped.task.status,"FAILED");
  assert.equal(p5.calls(),0);
  assert.equal(sql("SELECT reserved_micros FROM public.office_ai_budgets WHERE id="+literal(b4,"uuid")+";"),"20");
  console.log("PASS: unknown provider outcome retains reservation and blocks subsequent spending");
  const handoffs=await store.handoffs(50);
  const normal=handoffs.filter(h=>h.taskId===id);
  assert.equal(normal.length,1);
  assert.equal(normal[0].sequence,2);
  assert.equal(normal[0].fromSlot,"3F-02");
  assert.equal(normal[0].toSlot,"3F-03");
  const revisions=handoffs.filter(h=>h.taskId===id2).sort((a,b)=>a.sequence-b.sequence);
  assert.deepEqual(revisions.map(h=>h.sequence),[2,3,4]);
  assert.equal(revisions[1].fromSlot,"3F-03");
  assert.equal(revisions[1].toSlot,"3F-02");
  assert.ok(!handoffs.some(h=>[id3,id4,id6].includes(h.taskId)));
  assert.equal((await createTaskStore(rpc,async()=>other).handoffs()).length,0);
  await assert.rejects(()=>createTaskStore(rpc,async()=>staff).handoffs(),/FORBIDDEN/);
  console.log("PASS: real RPC handoff projection, revisions and exclusion of uncertain calls");
  const active=await store.executions(50);
  assert.ok(!active.some(e=>[id,id2,id3,id4,id6].includes(e.taskId)));
  assert.ok(active.some(e=>e.taskId===fixture(202)&&e.state==="unknown"));
  assert.equal((await createTaskStore(rpc,async()=>other).executions()).length,0);
  await assert.rejects(()=>createTaskStore(rpc,async()=>staff).executions(),/FORBIDDEN/);
  console.log("PASS: real RPC execution evidence follows reservations and excludes committed tasks");
}
run().catch(error=>{console.error(error.message);process.exitCode=1;});
