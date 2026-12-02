-- REVIEW DRAFT ONLY. NOT an applied migration.
-- Run on an isolated database only after restoring canonical baseline and confirming backup.
-- The production role model is a verified server session plus service-only RPC access.
-- Never expose service credentials or RPC actor parameters to a browser.
begin;

create table public.office_tasks (
  id uuid primary key,
  owner_auth_user_id uuid not null,
  state jsonb not null check (jsonb_typeof(state) = 'object'),
  -- Fixed, immutable assignment for the first supported workflow.
  workflow_key text not null default 'lecture_v1' check (workflow_key = 'lecture_v1'),
  drafter_slot text not null default '3F-02' check (drafter_slot = '3F-02'),
  reviewer_slot text not null default '3F-03' check (reviewer_slot = '3F-03'),
  version bigint not null default 1 check (version >= 1),
  run_token uuid,
  claimed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((run_token is null) = (claimed_at is null))
);
create table public.office_task_history (
  task_id uuid not null references public.office_tasks(id),
  version bigint not null,
  actor_auth_user_id uuid not null,
  operation text not null check (operation in ('CREATE','EXECUTE','APPROVE','REQUEST_CHANGES','HOLD')),
  state jsonb not null,
  recorded_at timestamptz not null default now(),
  primary key (task_id, version)
);
alter table public.office_tasks enable row level security;
alter table public.office_task_history enable row level security;
revoke all on public.office_tasks, public.office_task_history from public, anon, authenticated, service_role;
grant select, insert on public.office_tasks to service_role;
grant update(state,version,run_token,claimed_at,updated_at) on public.office_tasks to service_role;
create index office_tasks_owner_updated_idx on public.office_tasks(owner_auth_user_id,updated_at desc,id desc);
grant select, insert on public.office_task_history to service_role;

-- Existing role/profile columns must be reconciled with live schema before application.
create function public.office_task_actor_allowed(p_actor uuid) returns boolean
language sql stable security invoker set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.auth_user_id = p_actor
      and p.job_role::text = 'CEO'
      and p.permission_level::text = 'SUPER_ADMIN'
      and p.account_status::text = 'ACTIVE'
  );
$$;

create function public.office_task_create(p_actor uuid, p_id uuid, p_state jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare r public.office_tasks%rowtype;
begin
  if not public.office_task_actor_allowed(p_actor) then raise exception 'office_forbidden'; end if;
  if p_id is null or p_state is null or jsonb_typeof(p_state) is distinct from 'object'
    or octet_length(p_state::text) > 1048576
    or p_state->>'id' is distinct from p_id::text
    or p_state->>'status' is distinct from 'RECEIVED'
    or p_state->'cycle' is distinct from '0'::jsonb
    or jsonb_typeof(p_state->'input') is distinct from 'object'
    or p_state->'attempts' is distinct from '[]'::jsonb
    or jsonb_typeof(p_state->'events') is distinct from 'array'
    or p_state->>'feedback' is distinct from ''
  then raise exception 'office_invalid_state'; end if;
  insert into public.office_tasks(id, owner_auth_user_id, state) values (p_id, p_actor, p_state)
    on conflict (id) do nothing returning * into r;
  if found then
    insert into public.office_task_history(task_id,version,actor_auth_user_id,operation,state)
      values (r.id,r.version,p_actor,'CREATE',r.state);
  else
    select * into r from public.office_tasks t where t.id=p_id for update;
    if not found or r.owner_auth_user_id is distinct from p_actor
       or r.state->'input' is distinct from p_state->'input'
    then raise exception 'office_conflict'; end if;
  end if;
  return jsonb_build_object('task',r.state,'version',r.version,'running',r.run_token is not null);
end;
$$;

create function public.office_task_read(p_actor uuid, p_id uuid) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare r public.office_tasks%rowtype;
begin
  if not public.office_task_actor_allowed(p_actor) then raise exception 'office_forbidden'; end if;
  select * into r from public.office_tasks t where t.id=p_id and t.owner_auth_user_id=p_actor;
  if not found then raise exception 'office_not_found'; end if;
  return jsonb_build_object('task',r.state,'version',r.version,'running',r.run_token is not null);
end;
$$;

-- Exclusive claim before any billable action. No automatic lease expiry/retry:
-- reconcile an uncertain provider outcome manually before permitting another run.
create function public.office_task_claim(p_actor uuid, p_id uuid, p_expected bigint, p_token uuid) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  if not public.office_task_actor_allowed(p_actor) then raise exception 'office_forbidden'; end if;
  if p_token is null then return false; end if;
  update public.office_tasks t set run_token=p_token, claimed_at=now(), updated_at=now()
  where t.id=p_id and t.owner_auth_user_id=p_actor and t.version=p_expected
    and t.run_token is null and t.state->>'status' in ('RECEIVED','CHANGES_REQUESTED');
  return found;
end;
$$;

-- The trusted server computes transitions from stored snapshots. It never accepts a
-- client-supplied next state. The database rechecks owner, lock, version and transition.
create function public.office_task_commit(p_actor uuid, p_id uuid, p_expected bigint, p_operation text, p_token uuid, p_state jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare r public.office_tasks%rowtype; old_status text; next_status text; last_attempt jsonb;
begin
  if not public.office_task_actor_allowed(p_actor) then raise exception 'office_forbidden'; end if;
  select * into r from public.office_tasks t where t.id=p_id and t.owner_auth_user_id=p_actor for update;
  if not found or r.version is distinct from p_expected then raise exception 'office_conflict'; end if;
  if p_state is null or jsonb_typeof(p_state) is distinct from 'object' or octet_length(p_state::text)>1048576
    or p_state->>'id' is distinct from p_id::text
    or p_state->'input' is distinct from r.state->'input'
    or jsonb_typeof(p_state->'attempts') is distinct from 'array'
    or jsonb_typeof(p_state->'events') is distinct from 'array'
  then raise exception 'office_invalid_state'; end if;
  -- Preserve the previous history exactly (append-only).
  if jsonb_array_length(p_state->'attempts') < jsonb_array_length(r.state->'attempts')
    or jsonb_array_length(p_state->'events') <= jsonb_array_length(r.state->'events')
    or exists (select 1 from jsonb_array_elements(r.state->'attempts') with ordinality e(value,n)
       where p_state->'attempts'->((e.n-1)::int) is distinct from e.value)
    or exists (select 1 from jsonb_array_elements(r.state->'events') with ordinality e(value,n)
       where p_state->'events'->((e.n-1)::int) is distinct from e.value)
  then raise exception 'office_history_conflict'; end if;
  old_status:=r.state->>'status'; next_status:=p_state->>'status';
  if p_operation='EXECUTE' then
    if p_token is null or r.run_token is distinct from p_token
       or old_status not in ('RECEIVED','CHANGES_REQUESTED')
       or next_status is null or next_status not in ('READY_FOR_APPROVAL','NEEDS_REPRESENTATIVE_REVIEW','FAILED')
       or p_state->'cycle' is distinct from to_jsonb((r.state->>'cycle')::integer+1)
       or jsonb_array_length(p_state->'attempts')-jsonb_array_length(r.state->'attempts')>4
       or (next_status<>'FAILED' and jsonb_array_length(p_state->'attempts')=jsonb_array_length(r.state->'attempts'))
    then raise exception 'office_invalid_transition'; end if;
  else
    if r.run_token is not null or p_token is not null
       or old_status not in ('READY_FOR_APPROVAL','NEEDS_REPRESENTATIVE_REVIEW','FAILED','HELD')
       or p_state-'status'-'events'-'feedback' is distinct from r.state-'status'-'events'-'feedback'
       or jsonb_array_length(p_state->'events')<>jsonb_array_length(r.state->'events')+1
    then raise exception 'office_invalid_decision'; end if;
    if p_operation='APPROVE' then
      last_attempt:=r.state->'attempts'->-1;
      if old_status<>'READY_FOR_APPROVAL' or next_status is distinct from 'APPROVED'
        or last_attempt->'checks' is distinct from '[]'::jsonb
        or last_attempt->'review'->'passed' is distinct from 'true'::jsonb
      then raise exception 'office_approval_blocked'; end if;
    elsif p_operation='REQUEST_CHANGES' then
      if next_status is distinct from 'CHANGES_REQUESTED' or coalesce(length(btrim(p_state->>'feedback')),0) not between 1 and 1500
      then raise exception 'office_invalid_decision'; end if;
    elsif p_operation='HOLD' then
      if next_status is distinct from 'HELD' then raise exception 'office_invalid_decision'; end if;
    else raise exception 'office_invalid_operation';
    end if;
  end if;
  update public.office_tasks set state=p_state, version=version+1,
    run_token=null, claimed_at=null, updated_at=now() where id=p_id returning * into r;
  insert into public.office_task_history(task_id,version,actor_auth_user_id,operation,state)
    values(r.id,r.version,p_actor,p_operation,r.state);
  return jsonb_build_object('task',r.state,'version',r.version,'running',false);
end;
$$;

revoke all on function public.office_task_actor_allowed(uuid) from public, anon, authenticated, service_role;
revoke all on function public.office_task_create(uuid,uuid,jsonb) from public, anon, authenticated, service_role;
revoke all on function public.office_task_read(uuid,uuid) from public, anon, authenticated, service_role;
revoke all on function public.office_task_claim(uuid,uuid,bigint,uuid) from public, anon, authenticated, service_role;
revoke all on function public.office_task_commit(uuid,uuid,bigint,text,uuid,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.office_task_actor_allowed(uuid) to service_role;
grant execute on function public.office_task_create(uuid,uuid,jsonb) to service_role;
grant execute on function public.office_task_read(uuid,uuid) to service_role;
grant execute on function public.office_task_claim(uuid,uuid,bigint,uuid) to service_role;
grant execute on function public.office_task_commit(uuid,uuid,bigint,text,uuid,jsonb) to service_role;

-- A bounded, minimal work list: no brief, result content, provider IDs, or lock token.
-- A lock indicates an outstanding execution, NOT proof that a worker is alive.
create function public.office_task_list(p_actor uuid,p_limit integer) returns jsonb
language plpgsql stable security invoker set search_path = '' as $office_list$
declare rows jsonb;
begin
  if not public.office_task_actor_allowed(p_actor) then raise exception 'office_forbidden'; end if;
  if p_limit is null or p_limit not between 1 and 50 then raise exception 'office_invalid_limit'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',t.id,'topic',left(t.state->'input'->>'topic',160),
    'status',t.state->>'status','version',t.version,'cycle',t.state->'cycle',
    'attemptCount',jsonb_array_length(t.state->'attempts'),
    'workflow',t.workflow_key,'drafterSlot',t.drafter_slot,'reviewerSlot',t.reviewer_slot,
    'running',t.run_token is not null,'claimedAt',t.claimed_at,'updatedAt',t.updated_at
  ) order by t.updated_at desc,t.id desc),'[]'::jsonb) into rows
  from (select * from public.office_tasks where owner_auth_user_id=p_actor order by updated_at desc,id desc limit p_limit) t;
  return rows;
end;
$office_list$;
revoke all on function public.office_task_list(uuid,integer) from public, anon, authenticated, service_role;
grant execute on function public.office_task_list(uuid,integer) to service_role;

commit;

-- Release gates: isolate and test permissions, auth/profile lookup, concurrent claims,
-- exact-version approvals, storage rollback, provider spend ledger, lock reconciliation,
-- backup/restore, and existing app regression. Do not execute this draft in production.
