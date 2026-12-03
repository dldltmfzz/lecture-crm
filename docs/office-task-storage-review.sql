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


-- Collaboration manifest: the trusted server generates the actual PPTX and
-- records its digest. Binary bytes are not stored here. No publish operation.
create table public.office_collaborations (
  task_id uuid not null references public.office_tasks(id),
  lecture_version bigint not null check(lecture_version>=1),
  owner_auth_user_id uuid not null,
  version integer not null default 1 check(version between 1 and 4),
  stage text not null default 'DESIGN_READY' check(stage in ('DESIGN_READY','DESIGN_APPROVED','MARKETING_READY','MARKETING_APPROVED')),
  design_sha256 text not null check(design_sha256 ~ '^[0-9a-f]{64}$'),
  design_bytes integer not null check(design_bytes between 1 and 5000000),
  slide_count integer not null check(slide_count between 1 and 120),
  marketing jsonb,
  created_at timestamptz not null default now(),
  design_approved_at timestamptz,
  marketing_prepared_at timestamptz,
  marketing_approved_at timestamptz,
  primary key(task_id,lecture_version),
  foreign key(task_id,lecture_version) references public.office_task_history(task_id,version),
  check((stage='DESIGN_READY' and version=1 and design_approved_at is null and marketing is null and marketing_prepared_at is null and marketing_approved_at is null)
     or (stage='DESIGN_APPROVED' and version=2 and design_approved_at is not null and marketing is null and marketing_prepared_at is null and marketing_approved_at is null)
     or (stage='MARKETING_READY' and version=3 and design_approved_at is not null and marketing is not null and marketing_prepared_at is not null and marketing_approved_at is null)
     or (stage='MARKETING_APPROVED' and version=4 and design_approved_at is not null and marketing is not null and marketing_prepared_at is not null and marketing_approved_at is not null))
);
alter table public.office_collaborations enable row level security;
revoke all on public.office_collaborations from public,anon,authenticated,service_role;
grant select,insert on public.office_collaborations to service_role;
grant update(version,stage,design_approved_at,marketing,marketing_prepared_at,marketing_approved_at) on public.office_collaborations to service_role;

create function public.office_collaboration_read(p_actor uuid,p_task uuid,p_lecture_version bigint) returns jsonb
language plpgsql stable security invoker set search_path='' as $collab_read$
declare r public.office_collaborations%rowtype;
begin
  if not public.office_task_actor_allowed(p_actor) then raise exception 'office_forbidden'; end if;
  perform 1 from public.office_tasks t where t.id=p_task and t.owner_auth_user_id=p_actor and t.version=p_lecture_version and t.run_token is null and t.state->>'status'='APPROVED';
  if not found then raise exception 'office_conflict'; end if;
  select * into r from public.office_collaborations c where c.task_id=p_task and c.lecture_version=p_lecture_version and c.owner_auth_user_id=p_actor;
  if not found then return null; end if;
  return to_jsonb(r)-'owner_auth_user_id';
end $collab_read$;

create function public.office_collaboration_prepare(p_actor uuid,p_task uuid,p_lecture_version bigint,p_sha256 text,p_bytes integer,p_slides integer) returns jsonb
language plpgsql security invoker set search_path='' as $collab_prepare$
declare r public.office_collaborations%rowtype;
begin
  if not public.office_task_actor_allowed(p_actor) then raise exception 'office_forbidden'; end if;
  perform 1 from public.office_tasks t join public.office_task_history h on h.task_id=t.id and h.version=t.version
    where t.id=p_task and t.owner_auth_user_id=p_actor and t.version=p_lecture_version and t.run_token is null
    and t.state->>'status'='APPROVED' and h.operation='APPROVE' and h.state=t.state for update of t;
  if not found then raise exception 'office_conflict'; end if;
  if p_sha256 is null or p_sha256 !~ '^[0-9a-f]{64}$' or p_bytes is null or p_bytes not between 1 and 5000000 or p_slides is null or p_slides not between 1 and 120 then raise exception 'office_invalid_artifact'; end if;
  insert into public.office_collaborations(task_id,lecture_version,owner_auth_user_id,design_sha256,design_bytes,slide_count)
    values(p_task,p_lecture_version,p_actor,p_sha256,p_bytes,p_slides) on conflict(task_id,lecture_version) do nothing;
  select * into r from public.office_collaborations c where c.task_id=p_task and c.lecture_version=p_lecture_version for update;
  if r.owner_auth_user_id is distinct from p_actor or r.design_sha256 is distinct from p_sha256 or r.design_bytes is distinct from p_bytes or r.slide_count is distinct from p_slides then raise exception 'office_artifact_conflict'; end if;
  return to_jsonb(r)-'owner_auth_user_id';
end $collab_prepare$;

create function public.office_collaboration_step(p_actor uuid,p_task uuid,p_lecture_version bigint,p_expected integer,p_operation text,p_sha256 text,p_marketing jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $collab_step$
declare r public.office_collaborations%rowtype; source jsonb;
begin
  if not public.office_task_actor_allowed(p_actor) then raise exception 'office_forbidden'; end if;
  select t.state->'attempts'->-1->'draft' into source from public.office_tasks t join public.office_task_history h on h.task_id=t.id and h.version=t.version
    where t.id=p_task and t.owner_auth_user_id=p_actor and t.version=p_lecture_version and t.run_token is null and t.state->>'status'='APPROVED' and h.operation='APPROVE' and h.state=t.state for update of t;
  if not found then raise exception 'office_conflict'; end if;
  select * into r from public.office_collaborations c where c.task_id=p_task and c.lecture_version=p_lecture_version and c.owner_auth_user_id=p_actor for update;
  if not found or r.version is distinct from p_expected or r.design_sha256 is distinct from p_sha256 then raise exception 'office_conflict'; end if;
  if p_operation='APPROVE_DESIGN' and r.stage='DESIGN_READY' and p_marketing is null then
    update public.office_collaborations set stage='DESIGN_APPROVED',version=2,design_approved_at=now() where task_id=p_task and lecture_version=p_lecture_version returning * into r;
  elsif p_operation='PREPARE_MARKETING' and r.stage='DESIGN_APPROVED' then
    -- Preserve source facts verbatim. No invented dates, prices, locations, or promises.
    if jsonb_typeof(source) is distinct from 'object' or jsonb_typeof(p_marketing) is distinct from 'object'
      or octet_length(p_marketing::text)>24000
      or p_marketing is distinct from jsonb_build_object('title',source->>'title','audience',source->>'audience','objective',source->>'objective','outcome',source->>'outcome','durationMinutes',60,'designSha256',r.design_sha256)
      or coalesce(length(btrim(source->>'title')),0)=0 or coalesce(length(btrim(source->>'audience')),0)=0
      or coalesce(length(btrim(source->>'objective')),0)=0 or coalesce(length(btrim(source->>'outcome')),0)=0 then raise exception 'office_invalid_marketing'; end if;
    update public.office_collaborations set stage='MARKETING_READY',version=3,marketing=p_marketing,marketing_prepared_at=now() where task_id=p_task and lecture_version=p_lecture_version returning * into r;
  elsif p_operation='APPROVE_MARKETING' and r.stage='MARKETING_READY' and p_marketing is null then
    update public.office_collaborations set stage='MARKETING_APPROVED',version=4,marketing_approved_at=now() where task_id=p_task and lecture_version=p_lecture_version returning * into r;
  else raise exception 'office_invalid_transition';
  end if;
  return to_jsonb(r)-'owner_auth_user_id';
end $collab_step$;
revoke all on function public.office_collaboration_read(uuid,uuid,bigint),public.office_collaboration_prepare(uuid,uuid,bigint,text,integer,integer),public.office_collaboration_step(uuid,uuid,bigint,integer,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.office_collaboration_read(uuid,uuid,bigint),public.office_collaboration_prepare(uuid,uuid,bigint,text,integer,integer),public.office_collaboration_step(uuid,uuid,bigint,integer,text,text,jsonb) to service_role;

-- Executive console joins only the current approved lecture version with its
-- collaboration record. A missing record is not a completed department.
create function public.office_project_list(p_actor uuid,p_limit integer) returns jsonb
language plpgsql stable security invoker set search_path='' as $project_list$
declare rows jsonb;
begin
  if not public.office_task_actor_allowed(p_actor) then raise exception 'office_forbidden'; end if;
  if p_limit is null or p_limit not between 1 and 50 then raise exception 'office_invalid_limit'; end if;
  select coalesce(jsonb_agg(b.value||jsonb_build_object('collaboration',
    case when c.task_id is null then 'null'::jsonb else jsonb_build_object(
      'lectureVersion',c.lecture_version,'version',c.version,'stage',c.stage,'slideCount',c.slide_count
    ) end) order by b.ordinality),'[]'::jsonb) into rows
  from jsonb_array_elements(public.office_task_list(p_actor,p_limit)) with ordinality b(value,ordinality)
  left join public.office_collaborations c on c.task_id=(b.value->>'id')::uuid
    and c.owner_auth_user_id=p_actor and c.lecture_version=(b.value->>'version')::bigint
    and b.value->>'status'='APPROVED' and b.value->'running'='false'::jsonb;
  return rows;
end $project_list$;
revoke all on function public.office_project_list(uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.office_project_list(uuid,integer) to service_role;

commit;

-- Release gates: isolate and test permissions, auth/profile lookup, concurrent claims,
-- exact-version approvals, storage rollback, provider spend ledger, lock reconciliation,
-- backup/restore, and existing app regression. Do not execute this draft in production.
