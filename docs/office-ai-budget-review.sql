-- REVIEW ONLY: depends on reviewed office-task-storage-review.sql.
-- Do not apply in production before backup/restore, isolated SQL tests and approval.
-- USD micros are integer millionths of a dollar. Reservations are conservative,
-- manually approved ceilings, NOT inferred from the model response or client input.
-- No budgets are created/enabled by this DDL.
begin;

create table public.office_ai_budgets (
  id uuid primary key,
  approved_by uuid not null,
  approval_reference text not null check (length(btrim(approval_reference)) between 1 and 300),
  enabled boolean not null default false,
  expires_at timestamptz not null,
  cap_micros bigint not null check (cap_micros between 1 and 1000000000),
  reserved_micros bigint not null default 0 check (reserved_micros >= 0 and reserved_micros <= cap_micros),
  draft_model text not null check (length(btrim(draft_model)) between 1 and 200),
  review_model text not null check (length(btrim(review_model)) between 1 and 200),
  draft_reserve_micros bigint not null check (draft_reserve_micros > 0 and draft_reserve_micros <= cap_micros),
  review_reserve_micros bigint not null check (review_reserve_micros > 0 and review_reserve_micros <= cap_micros),
  max_input_bytes integer not null check (max_input_bytes between 1 and 60000),
  created_at timestamptz not null default now()
);
create table public.office_ai_calls (
  budget_id uuid not null references public.office_ai_budgets(id),
  task_id uuid not null references public.office_tasks(id),
  actor_id uuid not null,
  execution_id uuid not null,
  sequence integer not null check (sequence between 1 and 8),
  stage text not null check (stage in ('draft','review')),
  model text not null,
  input_bytes integer not null check (input_bytes between 1 and 60000),
  max_output_tokens integer not null,
  reserved_micros bigint not null check (reserved_micros > 0),
  status text not null default 'reserved' check (status in ('reserved','completed','unknown')),
  response_id text,
  input_tokens integer check (input_tokens >= 0),
  output_tokens integer check (output_tokens >= 0),
  created_at timestamptz not null default now(),
  settled_at timestamptz,
  primary key (execution_id,sequence),
  check ((sequence % 2 = 1 and stage='draft' and max_output_tokens=2500)
      or (sequence % 2 = 0 and stage='review' and max_output_tokens=1800))
);
create index office_ai_calls_budget_status_idx on public.office_ai_calls(budget_id,status);
alter table public.office_ai_budgets enable row level security;
alter table public.office_ai_calls enable row level security;
revoke all on public.office_ai_budgets, public.office_ai_calls from public, anon, authenticated, service_role;
grant select, update(reserved_micros) on public.office_ai_budgets to service_role;
grant select, insert, update(status,response_id,input_tokens,output_tokens,settled_at) on public.office_ai_calls to service_role;

-- Lock ordering: task, budget, then call. Every reservation checks current
-- representative role, task ownership, active execution token and approved budget.
create function public.office_budget_reserve(
  p_actor uuid,p_task uuid,p_execution uuid,p_budget uuid,p_sequence integer,
  p_stage text,p_model text,p_input_bytes integer,p_max_output integer
) returns boolean language plpgsql security invoker set search_path='' as $$
declare b public.office_ai_budgets%rowtype; charge bigint; previous_count integer;
begin
  if not public.office_task_actor_allowed(p_actor) then return false; end if;
  if p_sequence is null or p_sequence not between 1 and 8
    or p_stage is distinct from (case when p_sequence%2=1 then 'draft' else 'review' end)
    or p_max_output is distinct from (case when p_stage='draft' then 2500 else 1800 end)
    or p_input_bytes is null or p_input_bytes not between 1 and 60000
    or p_model is null or p_execution is null then return false; end if;
  perform 1 from public.office_tasks t where t.id=p_task and t.owner_auth_user_id=p_actor
    and t.run_token=p_execution and t.state->>'status' in ('RECEIVED','CHANGES_REQUESTED') for update;
  if not found then return false; end if;
  select * into b from public.office_ai_budgets where id=p_budget for update;
  if not found or b.approved_by is distinct from p_actor or not b.enabled or b.expires_at<=now()
    or p_input_bytes>b.max_input_bytes then return false; end if;
  if p_stage='draft' then
    if p_model is distinct from b.draft_model then return false; end if;
    charge:=b.draft_reserve_micros;
  else
    if p_model is distinct from b.review_model then return false; end if;
    charge:=b.review_reserve_micros;
  end if;
  -- Unknown calls block new calls in the same budget until separately reconciled.
  if exists(select 1 from public.office_ai_calls c where c.budget_id=p_budget and c.status in ('reserved','unknown'))
    or exists(select 1 from public.office_ai_calls c where c.execution_id=p_execution and (c.budget_id<>p_budget or c.task_id<>p_task or c.actor_id<>p_actor))
    or exists(select 1 from public.office_ai_calls c where c.execution_id=p_execution and c.sequence=p_sequence)
    or b.reserved_micros+charge>b.cap_micros then return false; end if;
  select count(*)::integer into previous_count from public.office_ai_calls c where c.execution_id=p_execution and c.status='completed';
  if previous_count<>p_sequence-1 then return false; end if;
  insert into public.office_ai_calls(budget_id,task_id,actor_id,execution_id,sequence,stage,model,input_bytes,max_output_tokens,reserved_micros)
    values(p_budget,p_task,p_actor,p_execution,p_sequence,p_stage,p_model,p_input_bytes,p_max_output,charge);
  update public.office_ai_budgets set reserved_micros=reserved_micros+charge where id=p_budget;
  return true;
end;
$$;

create function public.office_budget_settle(
  p_actor uuid,p_task uuid,p_execution uuid,p_budget uuid,p_sequence integer,
  p_stage text,p_model text,p_input_bytes integer,p_max_output integer,
  p_outcome text,p_response_id text,p_input_tokens integer,p_output_tokens integer
) returns boolean language plpgsql security invoker set search_path='' as $$
begin
  if not public.office_task_actor_allowed(p_actor) then return false; end if;
  if p_outcome is null or p_outcome not in ('completed','unknown') then return false; end if;
  if p_outcome='completed' and (p_response_id is null or length(btrim(p_response_id)) not between 1 and 200
    or p_input_tokens is null or p_input_tokens not between 0 and 10000000
    or p_output_tokens is null or p_output_tokens not between 0 and 10000000) then return false; end if;
  perform 1 from public.office_tasks t where t.id=p_task and t.owner_auth_user_id=p_actor and t.run_token=p_execution for update;
  if not found then return false; end if;
  perform 1 from public.office_ai_budgets b where b.id=p_budget and b.approved_by=p_actor for update;
  if not found then return false; end if;
  -- No budget credits are released, even after successful settlement. Actual
  -- usage is recorded for a future verified reconciliation and invoice review.
  update public.office_ai_calls c set status=p_outcome, settled_at=now(),
    response_id=case when p_outcome='completed' then p_response_id else null end,
    input_tokens=case when p_outcome='completed' then p_input_tokens else null end,
    output_tokens=case when p_outcome='completed' then p_output_tokens else null end
  where c.budget_id=p_budget and c.task_id=p_task and c.actor_id=p_actor
    and c.execution_id=p_execution and c.sequence=p_sequence and c.status='reserved'
    and c.stage=p_stage and c.model=p_model and c.input_bytes=p_input_bytes and c.max_output_tokens=p_max_output;
  return found;
end;
$$;

revoke all on function public.office_budget_reserve(uuid,uuid,uuid,uuid,integer,text,text,integer,integer) from public, anon, authenticated, service_role;
revoke all on function public.office_budget_settle(uuid,uuid,uuid,uuid,integer,text,text,integer,integer,text,text,integer,integer) from public, anon, authenticated, service_role;
grant execute on function public.office_budget_reserve(uuid,uuid,uuid,uuid,integer,text,text,integer,integer) to service_role;
grant execute on function public.office_budget_settle(uuid,uuid,uuid,uuid,integer,text,text,integer,integer,text,text,integer,integer) to service_role;
-- A handoff is projected only when adjacent calls in the SAME execution
-- have both settled successfully. It is historical evidence, not a live heartbeat.
-- Never return execution tokens, model IDs, response IDs, budgets or content.
create index office_ai_calls_task_actor_created_idx on public.office_ai_calls(task_id,actor_id,created_at desc);
create function public.office_handoff_list(p_actor uuid,p_limit integer) returns jsonb
language plpgsql stable security invoker set search_path='' as $handoff$
declare result jsonb;
begin
  if not public.office_task_actor_allowed(p_actor) then raise exception 'office_forbidden'; end if;
  if p_limit is null or p_limit not between 1 and 50 then raise exception 'office_invalid_limit'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',q.handoff_id,'taskId',q.task_id,'topic',q.topic,
    'fromSlot',q.from_slot,'toSlot',q.to_slot,'sequence',q.sequence,
    'at',q.created_at,'confirmedAt',q.settled_at
  ) order by q.created_at desc,q.handoff_id desc),'[]'::jsonb) into result
  from (
    select md5(n.execution_id::text || ':' || n.sequence::text) as handoff_id,
      n.task_id,left(t.state->'input'->>'topic',160) as topic,
      case when p.stage='draft' then t.drafter_slot else t.reviewer_slot end as from_slot,
      case when n.stage='draft' then t.drafter_slot else t.reviewer_slot end as to_slot,
      n.sequence,n.created_at,n.settled_at
    from public.office_tasks t
    join public.office_ai_calls n on n.task_id=t.id and n.actor_id=p_actor
    join public.office_ai_calls p on p.execution_id=n.execution_id and p.sequence=n.sequence-1
      and p.task_id=n.task_id and p.actor_id=n.actor_id and p.budget_id=n.budget_id
    where t.owner_auth_user_id=p_actor and t.workflow_key='lecture_v1'
      and p.status='completed' and n.status='completed'
      and p.stage<>n.stage and p.settled_at is not null and n.settled_at is not null
      and p.settled_at<=n.created_at and n.created_at<=n.settled_at
    order by n.created_at desc,handoff_id desc limit p_limit
  ) q;
  return result;
end;
$handoff$;
revoke all on function public.office_handoff_list(uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.office_handoff_list(uuid,integer) to service_role;

-- Current execution evidence only. An outstanding reservation is not proof
-- that a provider received the request or that a worker remains alive.
create function public.office_execution_list(p_actor uuid,p_limit integer) returns jsonb
language plpgsql stable security invoker set search_path='' as $execution_list$
declare result jsonb;
begin
  if not public.office_task_actor_allowed(p_actor) then raise exception 'office_forbidden'; end if;
  if p_limit is null or p_limit not between 1 and 50 then raise exception 'office_invalid_limit'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'taskId',q.id,'topic',q.topic,'version',q.version,'claimedAt',q.claimed_at,
    'slot',q.slot,'stage',q.stage,'sequence',q.sequence,'state',q.evidence_state,
    'observedAt',q.observed_at
  ) order by q.claimed_at desc,q.id desc),'[]'::jsonb) into result
  from (
    select t.id,left(t.state->'input'->>'topic',160) as topic,t.version,t.claimed_at,
      case c.stage when 'draft' then t.drafter_slot when 'review' then t.reviewer_slot else null end as slot,
      c.stage,c.sequence,coalesce(c.status,'claimed') as evidence_state,
      coalesce(c.settled_at,c.created_at,t.claimed_at) as observed_at
    from public.office_tasks t
    left join lateral (
      select a.stage,a.sequence,a.status,a.created_at,a.settled_at
      from public.office_ai_calls a
      where a.task_id=t.id and a.actor_id=p_actor and a.execution_id=t.run_token
      order by a.sequence desc limit 1
    ) c on true
    where t.owner_auth_user_id=p_actor and t.workflow_key='lecture_v1'
      and t.run_token is not null and t.claimed_at is not null
    order by t.claimed_at desc,t.id desc limit p_limit
  ) q;
  return result;
end;
$execution_list$;
revoke all on function public.office_execution_list(uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.office_execution_list(uuid,integer) to service_role;

commit;

-- Required release gates:
-- 1. Verify conservative worst-case prices for exact model versions, including input
--    context/token overhead and output/reasoning limits; provider invoices remain authoritative.
-- 2. Representative approves trial cap and expiry; trusted admin creates budget row separately.
-- 3. Prove role denial, atomic concurrency, uniqueness, cap exhaustion, unknown settlement,
--    and grant/RLS behavior in an isolated database. No automatic reconciliation or retries.
-- 4. Maintain both feature flags false until deployment, backup and runtime tests pass.
