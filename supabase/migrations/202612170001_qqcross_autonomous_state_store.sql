-- QQCross Autonomous Development System: durable event log and task projection.
-- Additive migration. Prepared for staging review only; do not apply to production without approval.
begin;

create schema if not exists private;

create table if not exists private.qqcross_autonomous_events (
  sequence_no bigint generated always as identity primary key,
  event_id text not null unique
    check (event_id ~ '^[a-z0-9][a-z0-9._-]{2,99}$'),
  task_id text not null
    check (task_id ~ '^[a-z0-9][a-z0-9._-]{2,99}$'),
  event_type text not null
    check (event_type in (
      'task.created', 'task.assigned', 'task.started', 'task.status_changed',
      'task.result_recorded', 'task.error_recorded', 'task.checkpoint_saved', 'task.qa_recorded'
    )),
  actor text not null check (char_length(btrim(actor)) between 1 and 120),
  occurred_at timestamptz not null,
  idempotency_key text not null unique
    check (char_length(idempotency_key) between 8 and 160),
  payload jsonb not null
    check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 65536),
  stored_at timestamptz not null default now()
);

create index if not exists qqcross_autonomous_events_task_sequence_idx
  on private.qqcross_autonomous_events(task_id, sequence_no);

create table if not exists private.qqcross_autonomous_task_projection (
  task_id text primary key
    check (task_id ~ '^[a-z0-9][a-z0-9._-]{2,99}$'),
  state jsonb not null default '{}'::jsonb
    check (jsonb_typeof(state) = 'object'),
  event_count bigint not null default 0 check (event_count >= 0),
  last_sequence_no bigint not null,
  last_event_id text not null,
  last_event_type text not null,
  last_event_at timestamptz not null,
  updated_at timestamptz not null default now()
);

alter table private.qqcross_autonomous_events enable row level security;
alter table private.qqcross_autonomous_task_projection enable row level security;

revoke all on table private.qqcross_autonomous_events from public, anon, authenticated, service_role;
revoke all on table private.qqcross_autonomous_task_projection from public, anon, authenticated, service_role;

create or replace function public.qqcross_autonomous_append_event(p_event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, private
as $$
declare
  v_event_id text;
  v_task_id text;
  v_event_type text;
  v_actor text;
  v_occurred_at timestamptz;
  v_idempotency_key text;
  v_payload jsonb;
  v_existing private.qqcross_autonomous_events%rowtype;
  v_last_at timestamptz;
  v_sequence_no bigint;
  v_status text;
  v_current_status text;
begin
  if p_event is null or jsonb_typeof(p_event) <> 'object' or (p_event - array['schema_version','event_id','task_id','event_type','actor','occurred_at','idempotency_key','payload']) <> '{}'::jsonb
     or not (p_event ?& array['schema_version','event_id','task_id','event_type','actor','occurred_at','idempotency_key','payload']) then
    raise exception 'invalid autonomous event object' using errcode = '22023';
  end if;
  if p_event->>'schema_version' is distinct from '1' then
    raise exception 'unsupported autonomous event schema_version' using errcode = '22023';
  end if;

  v_event_id := p_event->>'event_id';
  v_task_id := p_event->>'task_id';
  v_event_type := p_event->>'event_type';
  v_actor := p_event->>'actor';
  v_idempotency_key := p_event->>'idempotency_key';
  v_payload := p_event->'payload';

  if v_event_id is null or v_event_id !~ '^[a-z0-9][a-z0-9._-]{2,99}$'
     or v_task_id is null or v_task_id !~ '^[a-z0-9][a-z0-9._-]{2,99}$'
     or v_event_type is null or v_event_type not in (
       'task.created','task.assigned','task.started','task.status_changed',
       'task.result_recorded','task.error_recorded','task.checkpoint_saved','task.qa_recorded'
     )
     or v_actor is null or char_length(btrim(v_actor)) not between 1 and 120
     or v_idempotency_key is null or char_length(v_idempotency_key) not between 8 and 160
     or v_payload is null or jsonb_typeof(v_payload) <> 'object'
     or octet_length(v_payload::text) > 65536 then
    raise exception 'autonomous event failed field validation' using errcode = '22023';
  end if;

  begin
    v_occurred_at := (p_event->>'occurred_at')::timestamptz;
  exception when others then
    raise exception 'occurred_at must be a valid ISO date-time' using errcode = '22007';
  end;

  if v_event_type = 'task.created' and v_payload->>'status' is distinct from 'queued' then
    raise exception 'new tasks must start queued' using errcode = '22023';
  end if;
  if v_event_type = 'task.assigned' and nullif(btrim(v_payload->>'worker_id'), '') is null then
    raise exception 'task.assigned requires worker_id' using errcode = '22023';
  end if;
  if v_event_type = 'task.started' and nullif(btrim(v_payload->>'run_id'), '') is null then
    raise exception 'task.started requires run_id' using errcode = '22023';
  end if;

  if v_event_type = 'task.status_changed' then
    v_status := v_payload->>'status';
    if v_status is null or v_status not in ('queued','assigned','in_progress','blocked','needs_review','failed','completed','cancelled') then
      raise exception 'unsupported task status' using errcode = '22023';
    end if;
  end if;

  -- Serialize events for one task; independent tasks can append concurrently.
  perform pg_advisory_xact_lock(hashtextextended(v_task_id, 0));

  select * into v_existing
    from private.qqcross_autonomous_events
    where idempotency_key = v_idempotency_key;
  if found then
    if v_existing.event_id = v_event_id
       and v_existing.task_id = v_task_id
       and v_existing.event_type = v_event_type
       and v_existing.actor = v_actor
       and v_existing.occurred_at = v_occurred_at
       and v_existing.payload = v_payload then
      return jsonb_build_object('inserted', false, 'duplicate', true, 'sequence_no', v_existing.sequence_no);
    end if;
    raise exception 'idempotency key already used for a different event' using errcode = '23505';
  end if;

  if exists (select 1 from private.qqcross_autonomous_events where event_id = v_event_id) then
    raise exception 'duplicate event_id' using errcode = '23505';
  end if;

  if v_event_type = 'task.created' then
    if exists (select 1 from private.qqcross_autonomous_task_projection where task_id = v_task_id) then
      raise exception 'task already exists' using errcode = '23505';
    end if;
  else
    select state->>'status' into v_current_status
      from private.qqcross_autonomous_task_projection
      where task_id = v_task_id
      for update;
    if not found then
      raise exception 'task event occurred before task.created' using errcode = '23503';
    end if;

    if v_event_type = 'task.assigned' and v_current_status is distinct from 'queued' then
      raise exception 'task.assigned requires queued status' using errcode = '55000';
    end if;
    if v_event_type = 'task.started' and v_current_status is distinct from 'assigned' then
      raise exception 'task.started requires assigned status' using errcode = '55000';
    end if;
    if v_event_type = 'task.status_changed' then
      if not (
        (v_current_status = 'queued' and v_status in ('blocked','cancelled')) or
        (v_current_status = 'assigned' and v_status in ('queued','blocked','failed','cancelled')) or
        (v_current_status = 'in_progress' and v_status in ('needs_review','blocked','failed','cancelled')) or
        (v_current_status = 'needs_review' and v_status in ('completed','queued','failed','blocked','cancelled')) or
        (v_current_status = 'blocked' and v_status in ('queued','cancelled')) or
        (v_current_status = 'failed' and v_status in ('queued','cancelled'))
      ) then
        raise exception 'invalid task status transition: % -> %', v_current_status, v_status using errcode = '55000';
      end if;
    end if;
    if v_event_type in ('task.result_recorded','task.checkpoint_saved') and v_current_status is distinct from 'in_progress' then
      raise exception '% requires in_progress status', v_event_type using errcode = '55000';
    end if;
    if v_event_type = 'task.qa_recorded' and v_current_status is distinct from 'needs_review' then
      raise exception 'task.qa_recorded requires needs_review status' using errcode = '55000';
    end if;
  end if;

  select occurred_at into v_last_at
    from private.qqcross_autonomous_events
    where task_id = v_task_id
    order by sequence_no desc
    limit 1;
  if v_occurred_at is null then
    raise exception 'occurred_at is required' using errcode = '22007';
  end if;
  if v_last_at is not null and v_occurred_at < v_last_at then
    raise exception 'event timestamp moved backwards' using errcode = '22007';
  end if;

  insert into private.qqcross_autonomous_events
    (event_id, task_id, event_type, actor, occurred_at, idempotency_key, payload)
  values
    (v_event_id, v_task_id, v_event_type, v_actor, v_occurred_at, v_idempotency_key, v_payload)
  returning sequence_no into v_sequence_no;

  if v_event_type = 'task.created' then
    insert into private.qqcross_autonomous_task_projection
      (task_id, state, event_count, last_sequence_no, last_event_id, last_event_type, last_event_at)
    values
      (v_task_id, v_payload, 1, v_sequence_no, v_event_id, v_event_type, v_occurred_at);
  else
    update private.qqcross_autonomous_task_projection
    set state = case
          when v_event_type = 'task.status_changed'
            then jsonb_set(state, '{status}', to_jsonb(v_status), true)
          when v_event_type = 'task.assigned'
            then jsonb_set(jsonb_set(state, '{status}', to_jsonb('assigned'::text), true), '{assignment}', v_payload, true)
          when v_event_type = 'task.started'
            then jsonb_set(state, '{status}', to_jsonb('in_progress'::text), true)
          when v_event_type = 'task.result_recorded'
            then jsonb_set(state, '{result}', v_payload, true)
          when v_event_type = 'task.error_recorded'
            then jsonb_set(state, '{last_error}', v_payload, true)
          when v_event_type = 'task.checkpoint_saved'
            then jsonb_set(state, '{checkpoint}', v_payload, true)
          when v_event_type = 'task.qa_recorded'
            then jsonb_set(state, '{qa}', v_payload, true)
          else state
        end,
        event_count = event_count + 1,
        last_sequence_no = v_sequence_no,
        last_event_id = v_event_id,
        last_event_type = v_event_type,
        last_event_at = v_occurred_at,
        updated_at = now()
    where task_id = v_task_id;
  end if;

  return jsonb_build_object('inserted', true, 'duplicate', false, 'sequence_no', v_sequence_no);
end;
$$;

create or replace function public.qqcross_autonomous_read_state(
  p_after_sequence bigint default 0,
  p_limit integer default 200
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, private
as $$
declare
  v_after bigint := coalesce(p_after_sequence, 0);
  v_limit integer := coalesce(p_limit, 200);
begin
  if v_after < 0 or v_limit < 1 or v_limit > 500 then
    raise exception 'invalid pagination bounds' using errcode = '22023';
  end if;

  return (
    with page as (
      select sequence_no, event_id, task_id, event_type, actor, occurred_at, idempotency_key, payload, stored_at
      from private.qqcross_autonomous_events
      where sequence_no > v_after
      order by sequence_no
      limit v_limit
    )
    select jsonb_build_object(
      'events', coalesce((select jsonb_agg(to_jsonb(page) order by sequence_no) from page), '[]'::jsonb),
      'tasks', coalesce((
        select jsonb_agg(jsonb_build_object(
          'task_id', task_id, 'state', state, 'event_count', event_count,
          'last_sequence_no', last_sequence_no, 'last_event_id', last_event_id,
          'last_event_type', last_event_type, 'last_event_at', last_event_at, 'updated_at', updated_at
        ) order by task_id)
        from private.qqcross_autonomous_task_projection
      ), '[]'::jsonb),
      'next_sequence', coalesce((select max(sequence_no) from page), v_after),
      'has_more', (select count(*) > v_limit from private.qqcross_autonomous_events where sequence_no > v_after)
    )
  );
end;
$$;

revoke all on function public.qqcross_autonomous_append_event(jsonb) from public, anon, authenticated;
revoke all on function public.qqcross_autonomous_read_state(bigint, integer) from public, anon, authenticated;
grant execute on function public.qqcross_autonomous_append_event(jsonb) to service_role;
grant execute on function public.qqcross_autonomous_read_state(bigint, integer) to service_role;

commit;
