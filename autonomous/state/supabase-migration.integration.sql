-- Runs against a disposable PostgreSQL 16 instance in GitHub Actions.
do $$
declare
  v_created jsonb;
  v_duplicate jsonb;
  v_status jsonb;
  v_read jsonb;
  v_event jsonb;
  v_error text;
begin
  if has_table_privilege('anon', 'private.qqcross_autonomous_events', 'SELECT')
     or has_table_privilege('authenticated', 'private.qqcross_autonomous_events', 'SELECT')
     or has_table_privilege('service_role', 'private.qqcross_autonomous_events', 'SELECT') then
    raise exception 'event table must not be directly readable by API roles';
  end if;
  if has_table_privilege('service_role', 'private.qqcross_autonomous_task_projection', 'INSERT')
     or has_table_privilege('service_role', 'private.qqcross_autonomous_task_projection', 'UPDATE') then
    raise exception 'task projection must not allow direct DML';
  end if;
  if has_function_privilege('anon', 'public.qqcross_autonomous_append_event(jsonb)', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.qqcross_autonomous_append_event(jsonb)', 'EXECUTE') then
    raise exception 'anonymous and authenticated roles must not execute append RPC';
  end if;
  if not has_function_privilege('service_role', 'public.qqcross_autonomous_append_event(jsonb)', 'EXECUTE')
     or not has_function_privilege('service_role', 'public.qqcross_autonomous_read_state(bigint,integer)', 'EXECUTE') then
    raise exception 'service_role must execute both RPCs';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'private.qqcross_autonomous_events'::regclass)
     or not (select relrowsecurity from pg_class where oid = 'private.qqcross_autonomous_task_projection'::regclass) then
    raise exception 'RLS must be enabled on both private tables';
  end if;

  v_event := jsonb_build_object(
    'schema_version', 1,
    'event_id', 'event-0001',
    'task_id', 'task-0001',
    'event_type', 'task.created',
    'actor', 'github-actions',
    'occurred_at', '2026-12-17T12:00:00Z',
    'idempotency_key', 'task-0001-created',
    'payload', jsonb_build_object('title', 'Persistent task', 'status', 'queued')
  );
  v_created := public.qqcross_autonomous_append_event(v_event);
  if (v_created->>'inserted')::boolean is not true or (v_created->>'sequence_no')::bigint <> 1 then
    raise exception 'task.created append did not insert sequence 1: %', v_created;
  end if;

  v_duplicate := public.qqcross_autonomous_append_event(v_event);
  if (v_duplicate->>'inserted')::boolean is not false or (v_duplicate->>'duplicate')::boolean is not true then
    raise exception 'identical idempotent retry was not safely deduplicated: %', v_duplicate;
  end if;

  begin
    perform public.qqcross_autonomous_append_event(
      jsonb_set(v_event, '{event_id}', '"event-0002"'::jsonb)
    );
    raise exception 'conflicting idempotency key unexpectedly succeeded';
  exception when unique_violation then
    null;
  end;

  begin
    perform public.qqcross_autonomous_append_event(
      jsonb_set(jsonb_set(v_event, '{event_id}', '"event-0001"'::jsonb),
        '{idempotency_key}', '"task-0001-event-id-conflict"'::jsonb)
    );
    raise exception 'duplicate event_id unexpectedly succeeded';
  exception when unique_violation then
    null;
  end;

  v_status := public.qqcross_autonomous_append_event(jsonb_build_object(
    'schema_version', 1,
    'event_id', 'event-0003',
    'task_id', 'task-0001',
    'event_type', 'task.status_changed',
    'actor', 'github-actions',
    'occurred_at', '2026-12-17T12:01:00Z',
    'idempotency_key', 'task-0001-status',
    'payload', jsonb_build_object('status', 'in_progress')
  ));
  if (v_status->>'inserted')::boolean is not true then
    raise exception 'status event was not appended: %', v_status;
  end if;

  begin
    perform public.qqcross_autonomous_append_event(jsonb_build_object(
      'schema_version', 1,
      'event_id', 'event-0004',
      'task_id', 'task-0001',
      'event_type', 'task.checkpoint_saved',
      'actor', 'github-actions',
      'occurred_at', '2026-12-17T11:59:00Z',
      'idempotency_key', 'task-0001-old-checkpoint',
      'payload', jsonb_build_object('sha', 'abc123')
    ));
    raise exception 'backwards event timestamp unexpectedly succeeded';
  exception when sqlstate '22007' then
    null;
  end;

  begin
    perform public.qqcross_autonomous_append_event(
      jsonb_set(v_event, '{schema_version}', 'null'::jsonb)
    );
    raise exception 'null schema_version unexpectedly succeeded';
  exception when invalid_parameter_value then
    null;
  end;

  v_read := public.qqcross_autonomous_read_state(0, 20);
  if jsonb_array_length(v_read->'events') <> 2 then
    raise exception 'expected exactly two persisted events, got %', jsonb_array_length(v_read->'events');
  end if;
  if jsonb_array_length(v_read->'tasks') <> 1 then
    raise exception 'expected one task projection';
  end if;
  if v_read->'tasks'->0->'state'->>'status' <> 'in_progress' then
    raise exception 'task projection did not reflect latest status: %', v_read->'tasks'->0->'state';
  end if;
  if (v_read->'tasks'->0->>'event_count')::integer <> 2 then
    raise exception 'idempotent retry incorrectly changed event count';
  end if;
  if (v_read->>'next_sequence')::bigint <> 2 or (v_read->>'has_more')::boolean then
    raise exception 'read pagination metadata is incorrect: %', v_read;
  end if;

  raise notice 'Autonomous state migration integration checks passed';
end;
$$;
