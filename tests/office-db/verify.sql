\set ON_ERROR_STOP on
-- Synthetic integration tests. Execute only in a disposable office_ci database.
do $$
begin
  if current_database() <> 'office_ci' then
    raise exception 'Refusing to run against a non-test database';
  end if;
  if to_regclass('public.profiles') is not null then
    raise exception 'Refusing to run against a database containing existing profiles';
  end if;
end $$;

create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant usage on schema public to anon, authenticated, service_role;
create table public.profiles (
  auth_user_id uuid primary key,
  job_role text not null,
  permission_level text not null,
  account_status text not null
);
alter table public.profiles enable row level security;
grant select on public.profiles to service_role;
insert into public.profiles values
 ('00000000-0000-4000-8000-000000000001','CEO','SUPER_ADMIN','ACTIVE'),
 ('00000000-0000-4000-8000-000000000002','CEO','SUPER_ADMIN','ACTIVE'),
 ('00000000-0000-4000-8000-000000000003','OPERATIONS','ADMIN','ACTIVE'),
 ('00000000-0000-4000-8000-000000000004','CEO','SUPER_ADMIN','SUSPENDED');
\ir ../../docs/office-task-storage-review.sql
\ir ../../docs/office-ai-budget-review.sql

-- All values are synthetic; these budgets are not connected to a provider.
insert into public.office_ai_budgets
  (id,approved_by,approval_reference,enabled,expires_at,cap_micros,draft_model,review_model,draft_reserve_micros,review_reserve_micros,max_input_bytes)
values
  ('00000000-0000-4000-8000-000000000101','00000000-0000-4000-8000-000000000001','synthetic fixture',true,now()+interval '1 day',30,'mock-draft','mock-review',20,10,1000),
  ('00000000-0000-4000-8000-000000000102','00000000-0000-4000-8000-000000000001','synthetic fixture',true,now()+interval '1 day',100,'mock-draft','mock-review',20,10,1000),
  ('00000000-0000-4000-8000-000000000103','00000000-0000-4000-8000-000000000001','synthetic fixture',false,now()+interval '1 day',100,'mock-draft','mock-review',20,10,1000);

set plpgsql.check_asserts=on;
do $$
declare n text; f record; role_name text;
begin
  foreach n in array array['office_tasks','office_task_history','office_ai_budgets','office_ai_calls','office_collaborations'] loop
    assert (select c.relrowsecurity from pg_class c where c.oid=to_regclass('public.'||n)), 'RLS not enabled: '||n;
    foreach role_name in array array['anon','authenticated'] loop
      assert not has_table_privilege(role_name,'public.'||n,'SELECT,INSERT,UPDATE,DELETE'), 'Browser table grant: '||n;
    end loop;
  end loop;
  for f in select p.oid,p.proname,p.prosecdef from pg_proc p join pg_namespace n on p.pronamespace=n.oid
           where n.nspname='public' and p.proname like 'office_%' loop
    assert not f.prosecdef, 'Unexpected SECURITY DEFINER: '||f.proname;
    assert not has_function_privilege('anon',f.oid,'EXECUTE'), 'Anonymous RPC';
    assert not has_function_privilege('authenticated',f.oid,'EXECUTE'), 'Authenticated RPC';
    assert has_function_privilege('service_role',f.oid,'EXECUTE'), 'Missing service RPC';
  end loop;
  raise notice 'PASS: table RLS and service-only RPC grants';
end $$;

set role service_role;
do $$
declare
  ceo constant uuid:='00000000-0000-4000-8000-000000000001';
  other_ceo constant uuid:='00000000-0000-4000-8000-000000000002';
  staff constant uuid:='00000000-0000-4000-8000-000000000003';
  suspended constant uuid:='00000000-0000-4000-8000-000000000004';
  t constant uuid:='00000000-0000-4000-8000-000000000201';
  t2 constant uuid:='00000000-0000-4000-8000-000000000202';
  t3 constant uuid:='00000000-0000-4000-8000-000000000203';
  ex constant uuid:='00000000-0000-4000-8000-000000000301';
  ex2 constant uuid:='00000000-0000-4000-8000-000000000302';
  b constant uuid:='00000000-0000-4000-8000-000000000101';
  b2 constant uuid:='00000000-0000-4000-8000-000000000102';
  b3 constant uuid:='00000000-0000-4000-8000-000000000103';
  initial jsonb;
  reviewed jsonb;
  approved jsonb;
  r jsonb;
begin
  assert public.office_task_actor_allowed(ceo);
  assert not public.office_task_actor_allowed(staff);
  assert not public.office_task_actor_allowed(suspended);
  assert not public.office_task_actor_allowed(null);
  initial:=jsonb_build_object('id',t::text,'input',jsonb_build_object('topic','Synthetic lecture'),'status','RECEIVED','cycle',0,'attempts','[]'::jsonb,'events',jsonb_build_array(jsonb_build_object('status','RECEIVED')),'feedback','');
  r:=public.office_task_create(ceo,t,initial);
  assert r->>'version'='1';
  assert public.office_task_create(ceo,t,initial)->>'version'='1';
  assert (select count(*) from public.office_task_history where task_id=t)=1;
  begin
    perform public.office_task_create(ceo,t,jsonb_set(initial,'{input,topic}','"different"'::jsonb));
    raise exception 'unexpected duplicate accepted';
  exception when raise_exception then
    if sqlerrm<>'office_conflict' then raise; end if;
  end;
  begin
    perform public.office_task_read(other_ceo,t);
    raise exception 'cross-owner read accepted';
  exception when raise_exception then
    if sqlerrm<>'office_not_found' then raise; end if;
  end;
  begin
    perform public.office_task_read(staff,t);
    raise exception 'staff read accepted';
  exception when raise_exception then
    if sqlerrm<>'office_forbidden' then raise; end if;
  end;
  assert not public.office_task_claim(ceo,t,2,ex);
  assert public.office_task_claim(ceo,t,1,ex);
  assert not public.office_task_claim(ceo,t,1,ex2);
  raise notice 'PASS: actor authorization, owner isolation, idempotent create and exclusive claim';

  assert not public.office_budget_reserve(ceo,t,ex,b3,1,'draft','mock-draft',100,2500);
  assert not public.office_budget_reserve(ceo,t,ex,b,1,'draft','wrong-model',100,2500);
  assert not public.office_budget_reserve(ceo,t,ex,b,1,'draft','mock-draft',1001,2500);
  assert not public.office_budget_reserve(ceo,t,ex,b,2,'review','mock-review',100,1800);
  assert public.office_budget_reserve(ceo,t,ex,b,1,'draft','mock-draft',100,2500);
  assert not public.office_budget_reserve(ceo,t,ex,b,1,'draft','mock-draft',100,2500);
  assert not public.office_budget_settle(ceo,t,ex,b,1,'draft','mock-draft',101,2500,'completed','fixture-1',50,100);
  assert public.office_budget_settle(ceo,t,ex,b,1,'draft','mock-draft',100,2500,'completed','fixture-1',50,100);
  assert not public.office_budget_settle(ceo,t,ex,b,1,'draft','mock-draft',100,2500,'completed','fixture-1',50,100);
  assert public.office_budget_reserve(ceo,t,ex,b,2,'review','mock-review',100,1800);
  assert public.office_budget_settle(ceo,t,ex,b,2,'review','mock-review',100,1800,'completed','fixture-2',50,100);
  assert not public.office_budget_reserve(ceo,t,ex,b,3,'draft','mock-draft',100,2500);
  assert (select reserved_micros from public.office_ai_budgets where id=b)=30;
  raise notice 'PASS: approved model, sequence, reservation, duplicate settlement and budget cap';

  reviewed:=initial||jsonb_build_object('status','READY_FOR_APPROVAL','cycle',1,'attempts',jsonb_build_array(jsonb_build_object('checks','[]'::jsonb,'review',jsonb_build_object('passed',true),'draft',jsonb_build_object('title','Synthetic lecture','audience','Synthetic audience','objective','Synthetic objective','outcome','Synthetic outcome'))),'events',initial->'events'||jsonb_build_array(jsonb_build_object('status','READY_FOR_APPROVAL')));
  begin
    perform public.office_task_commit(ceo,t,1,'EXECUTE',ex2,reviewed);
    raise exception 'incorrect lock token accepted';
  exception when raise_exception then
    if sqlerrm<>'office_invalid_transition' then raise; end if;
  end;
  r:=public.office_task_commit(ceo,t,1,'EXECUTE',ex,reviewed);
  assert r->>'version'='2' and r->>'running'='false';
  approved:=reviewed||jsonb_build_object('status','APPROVED','events',reviewed->'events'||jsonb_build_array(jsonb_build_object('status','APPROVED')));
  begin
    perform public.office_task_commit(ceo,t,1,'APPROVE',null,approved);
    raise exception 'stale version accepted';
  exception when raise_exception then
    if sqlerrm<>'office_conflict' then raise; end if;
  end;
  r:=public.office_task_commit(ceo,t,2,'APPROVE',null,approved);
  assert r->>'version'='3' and r->'task'->>'status'='APPROVED';
  assert (select count(*) from public.office_task_history where task_id=t)=3;
  raise notice 'PASS: atomic task commit, stale approval denial and versioned audit history';

  perform public.office_task_create(ceo,t2,jsonb_set(initial,'{id}',to_jsonb(t2::text)));
  assert public.office_task_claim(ceo,t2,1,ex2);
  assert public.office_budget_reserve(ceo,t2,ex2,b2,1,'draft','mock-draft',100,2500);
  assert public.office_budget_settle(ceo,t2,ex2,b2,1,'draft','mock-draft',100,2500,'unknown',null,null,null);
  assert not public.office_budget_reserve(ceo,t2,ex2,b2,2,'review','mock-review',100,1800);
  assert (select reserved_micros from public.office_ai_budgets where id=b2)=20;
  raise notice 'PASS: uncertain provider outcome blocks subsequent calls';

  -- A third task stays unclaimed for the separate parallel-session test.
  perform public.office_task_create(ceo,t3,jsonb_set(initial,'{id}',to_jsonb(t3::text)));
end $$;
reset role;

-- Verify assignment persistence and list isolation without exposing full task content.
do $$
begin
  assert not has_column_privilege('service_role','public.office_tasks','drafter_slot','UPDATE');
  assert not has_column_privilege('service_role','public.office_tasks','reviewer_slot','UPDATE');
  assert not has_column_privilege('service_role','public.office_tasks','owner_auth_user_id','UPDATE');
  assert not has_function_privilege('authenticated','public.office_task_list(uuid,integer)','EXECUTE');
end $$;
set role service_role;
do $$
declare
  ceo constant uuid:='00000000-0000-4000-8000-000000000001';
  other_ceo constant uuid:='00000000-0000-4000-8000-000000000002';
  staff constant uuid:='00000000-0000-4000-8000-000000000003';
  t2 constant uuid:='00000000-0000-4000-8000-000000000202';
  rows jsonb;
begin
  rows:=public.office_task_list(ceo,50);
  assert jsonb_array_length(rows)=3;
  assert jsonb_array_length(public.office_task_list(ceo,1))=1;
  assert public.office_task_list(other_ceo,50)='[]'::jsonb;
  assert not exists(select 1 from jsonb_array_elements(rows) r
     where r->>'drafterSlot' is distinct from '3F-02' or r->>'reviewerSlot' is distinct from '3F-03'
       or r->>'workflow' is distinct from 'lecture_v1'
       or r ? 'state' or r ? 'run_token' or r ? 'input' or r ? 'owner_auth_user_id');
  assert exists(select 1 from jsonb_array_elements(rows) r where r->>'id'=t2::text and r->'running'='true'::jsonb and r->>'claimedAt' is not null);
  begin
    perform public.office_task_list(staff,50);
    raise exception 'unexpected staff list access';
  exception when raise_exception then
    if sqlerrm<>'office_forbidden' then raise; end if;
  end;
  begin
    perform public.office_task_list(ceo,51);
    raise exception 'unexpected unbounded list';
  exception when raise_exception then
    if sqlerrm<>'office_invalid_limit' then raise; end if;
  end;
  raise notice 'PASS: immutable role assignment, owner isolation, bounded summaries and truthful lock projection';
end $$;
reset role;

-- Confirm that handoff replay is evidence-based, bounded and owner-only.
set role service_role;
do $handoff_test$
declare
  ceo constant uuid:='00000000-0000-4000-8000-000000000001';
  other_ceo constant uuid:='00000000-0000-4000-8000-000000000002';
  staff constant uuid:='00000000-0000-4000-8000-000000000003';
  rows jsonb;
begin
  rows:=public.office_handoff_list(ceo,50);
  assert jsonb_array_length(rows)=1;
  assert rows->0->>'taskId'='00000000-0000-4000-8000-000000000201';
  assert rows->0->>'fromSlot'='3F-02';
  assert rows->0->>'toSlot'='3F-03';
  assert rows->0->'sequence'='2'::jsonb;
  assert not ((rows->0) ?| array['execution_id','executionId','response_id','budget_id','input','state']);
  assert public.office_handoff_list(other_ceo,50)='[]'::jsonb;
  begin
    perform public.office_handoff_list(staff,50);
    raise exception 'unexpected staff access';
  exception when raise_exception then
    if sqlerrm<>'office_forbidden' then raise; end if;
  end;
  begin
    perform public.office_handoff_list(ceo,51);
    raise exception 'unexpected unbounded access';
  exception when raise_exception then
    if sqlerrm<>'office_invalid_limit' then raise; end if;
  end;
  raise notice 'PASS: handoffs require adjacent completed calls and authorized owner';
end $handoff_test$;
reset role;

-- Current-execution projection checks; rollback the extra test records so
-- the existing separate concurrency test can still claim task 203.
begin;
insert into public.office_ai_budgets
 (id,approved_by,approval_reference,enabled,expires_at,cap_micros,draft_model,review_model,draft_reserve_micros,review_reserve_micros,max_input_bytes)
 values('00000000-0000-4000-8000-000000000104','00000000-0000-4000-8000-000000000001','synthetic execution evidence',true,now()+interval '1 day',100,'mock-draft','mock-review',20,10,60000);
set role service_role;
do $execution_test$
declare
  ceo constant uuid:='00000000-0000-4000-8000-000000000001';
  other_ceo constant uuid:='00000000-0000-4000-8000-000000000002';
  staff constant uuid:='00000000-0000-4000-8000-000000000003';
  t constant uuid:='00000000-0000-4000-8000-000000000203';
  ex constant uuid:='00000000-0000-4000-8000-000000000399';
  b constant uuid:='00000000-0000-4000-8000-000000000104';
  rows jsonb;
  item jsonb;
begin
  rows:=public.office_execution_list(ceo,50);
  assert jsonb_array_length(rows)=1;
  assert rows->0->>'taskId'='00000000-0000-4000-8000-000000000202';
  assert rows->0->>'state'='unknown';
  assert rows->0->>'slot'='3F-02';
  assert public.office_execution_list(other_ceo,50)='[]'::jsonb;
  assert public.office_task_claim(ceo,t,1,ex);
  select value into item from jsonb_array_elements(public.office_execution_list(ceo,50)) where value->>'taskId'=t::text;
  assert item->>'state'='claimed' and item->'slot'='null'::jsonb and item->'sequence'='null'::jsonb;
  assert public.office_budget_reserve(ceo,t,ex,b,1,'draft','mock-draft',100,2500);
  select value into item from jsonb_array_elements(public.office_execution_list(ceo,50)) where value->>'taskId'=t::text;
  assert item->>'state'='reserved' and item->>'slot'='3F-02' and item->>'stage'='draft';
  assert public.office_budget_settle(ceo,t,ex,b,1,'draft','mock-draft',100,2500,'completed','synthetic-1',50,50);
  select value into item from jsonb_array_elements(public.office_execution_list(ceo,50)) where value->>'taskId'=t::text;
  assert item->>'state'='completed' and item->>'slot'='3F-02';
  assert public.office_budget_reserve(ceo,t,ex,b,2,'review','mock-review',100,1800);
  select value into item from jsonb_array_elements(public.office_execution_list(ceo,50)) where value->>'taskId'=t::text;
  assert item->>'state'='reserved' and item->>'slot'='3F-03' and item->'sequence'='2'::jsonb;
  assert public.office_budget_settle(ceo,t,ex,b,2,'review','mock-review',100,1800,'unknown',null,null,null);
  select value into item from jsonb_array_elements(public.office_execution_list(ceo,50)) where value->>'taskId'=t::text;
  assert item->>'state'='unknown' and item->>'slot'='3F-03';
  assert not (item ?| array['run_token','runToken','execution_id','executionId','budget_id','response_id','model','input','state_json']);
  assert jsonb_array_length(public.office_execution_list(ceo,1))=1;
  begin
    perform public.office_execution_list(staff,50);
    raise exception 'unexpected staff access';
  exception when raise_exception then
    if sqlerrm<>'office_forbidden' then raise; end if;
  end;
  begin
    perform public.office_execution_list(ceo,51);
    raise exception 'unexpected unbounded access';
  exception when raise_exception then
    if sqlerrm<>'office_invalid_limit' then raise; end if;
  end;
  raise notice 'PASS: current execution projection separates claim, reservation, confirmed response and unknown outcome';
end $execution_test$;
reset role;
rollback;

-- Cross-department approvals retain the exact approved source and file digest.
set role service_role;
do $collaboration_test$
declare
  ceo constant uuid:='00000000-0000-4000-8000-000000000001';
  other_ceo constant uuid:='00000000-0000-4000-8000-000000000002';
  staff constant uuid:='00000000-0000-4000-8000-000000000003';
  t constant uuid:='00000000-0000-4000-8000-000000000201';
  unapproved constant uuid:='00000000-0000-4000-8000-000000000203';
  sha constant text:=repeat('a',64);
  facts jsonb:=jsonb_build_object('title','Synthetic lecture','audience','Synthetic audience','objective','Synthetic objective','outcome','Synthetic outcome','durationMinutes',60,'designSha256',sha);
  result jsonb;
begin
  assert public.office_collaboration_read(ceo,t,3) is null;
  begin
    perform public.office_collaboration_prepare(ceo,unapproved,1,sha,1000,10);
    raise exception 'unexpected unapproved source';
  exception when raise_exception then if sqlerrm<>'office_conflict' then raise; end if; end;
  result:=public.office_collaboration_prepare(ceo,t,3,sha,1000,10);
  assert result->>'stage'='DESIGN_READY' and result->'version'='1'::jsonb;
  assert not (result ? 'owner_auth_user_id');
  assert public.office_collaboration_prepare(ceo,t,3,sha,1000,10)=result;
  begin
    perform public.office_collaboration_prepare(ceo,t,3,repeat('b',64),1000,10);
    raise exception 'unexpected changed artifact';
  exception when raise_exception then if sqlerrm<>'office_artifact_conflict' then raise; end if; end;
  begin
    perform public.office_collaboration_step(ceo,t,3,1,'PREPARE_MARKETING',sha,facts);
    raise exception 'unexpected early marketing';
  exception when raise_exception then if sqlerrm<>'office_invalid_transition' then raise; end if; end;
  begin
    perform public.office_collaboration_read(other_ceo,t,3);
    raise exception 'unexpected cross owner read';
  exception when raise_exception then if sqlerrm<>'office_conflict' then raise; end if; end;
  begin
    perform public.office_collaboration_read(staff,t,3);
    raise exception 'unexpected staff read';
  exception when raise_exception then if sqlerrm<>'office_forbidden' then raise; end if; end;
  result:=public.office_collaboration_step(ceo,t,3,1,'APPROVE_DESIGN',sha,null);
  assert result->>'stage'='DESIGN_APPROVED';
  begin
    perform public.office_collaboration_step(ceo,t,3,1,'PREPARE_MARKETING',sha,facts);
    raise exception 'unexpected stale action';
  exception when raise_exception then if sqlerrm<>'office_conflict' then raise; end if; end;
  begin
    perform public.office_collaboration_step(ceo,t,3,2,'PREPARE_MARKETING',sha,facts||jsonb_build_object('price',100));
    raise exception 'unexpected invented marketing fact';
  exception when raise_exception then if sqlerrm<>'office_invalid_marketing' then raise; end if; end;
  result:=public.office_collaboration_step(ceo,t,3,2,'PREPARE_MARKETING',sha,facts);
  assert result->>'stage'='MARKETING_READY' and result->'marketing'=facts;
  result:=public.office_collaboration_step(ceo,t,3,3,'APPROVE_MARKETING',sha,null);
  assert result->>'stage'='MARKETING_APPROVED' and result->'version'='4'::jsonb;
  assert public.office_collaboration_read(ceo,t,3)=result;
  begin
    perform public.office_collaboration_step(ceo,t,3,4,'PUBLISH',sha,null);
    raise exception 'unexpected publishing';
  exception when raise_exception then if sqlerrm<>'office_invalid_transition' then raise; end if; end;
  raise notice 'PASS: cross-department artifact identity, ordered approval, source facts and no publish action';
end $collaboration_test$;
reset role;
