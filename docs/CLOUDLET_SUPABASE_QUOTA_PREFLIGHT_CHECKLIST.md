# Cloudlet Supabase quota preflight and implementation review checklist

Status: read-only preparation; queries not executed  
Date: 2026-12-13  
Branch: cloudlet/p0-audit-baseline

## 1. Authorization and environment gate

Do not run any query until all are true:

- The intended Supabase development project is identified by the owner.
- The project is ACTIVE and reachable.
- The owner explicitly authorizes read-only inspection.
- The operator confirms the project reference/URL is the development project, not production.
- No recovery, reactivation, migration, SQL mutation, Edge Function deployment, or secret change is included in this authorization.

Record project ref, project status, region, PostgreSQL version, inspection date, and the identity/role used. Never include service-role keys, JWTs, passwords, or connection strings in the report.

If the project is inactive or its identity is ambiguous, stop before connecting.

## 2. Read-only preflight queries

Run these in the Supabase SQL editor using a read-only role where available. Do not use a service-role credential merely to perform catalog inspection.

### 2.1 Confirm database identity and version

~~~sql
select
  current_database() as database_name,
  current_user as inspection_role,
  current_setting('server_version') as postgres_version,
  current_setting('TimeZone') as session_timezone,
  now() as inspected_at;
~~~

Compare the project identity outside SQL with the intended development project reference. A successful SQL connection alone does not prove that the correct environment was selected.

### 2.2 Confirm migration history table

~~~sql
select table_schema, table_name
from information_schema.tables
where table_name = 'schema_migrations'
order by table_schema;
~~~

After locating the actual migration history table, inspect only version/name metadata. Do not assume a repository migration is applied because its file exists in GitHub.

Example query if the standard Supabase history table is present:

~~~sql
select version, name
from supabase_migrations.schema_migrations
order by version;
~~~

If the table or columns differ, inspect its column metadata first and adapt the query without changing the table.

### 2.3 Inspect quota tables and columns

~~~sql
select
  table_schema, table_name, ordinal_position, column_name,
  data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public'
  and table_name in (
    'qqcross_ai_neuron_usage',
    'qqcross_ai_neuron_reservations',
    'qqcross_cloudlet_requests'
  )
order by table_name, ordinal_position;
~~~

The Cloudlet lifecycle table may not exist yet. Its absence is an observation, not an error to fix during preflight.

### 2.4 Inspect constraints and indexes

~~~sql
select
  n.nspname as schema_name,
  t.relname as table_name,
  c.conname as constraint_name,
  c.contype as constraint_type,
  pg_get_constraintdef(c.oid) as definition
from pg_constraint c
join pg_class t on t.oid = c.conrelid
join pg_namespace n on n.oid = t.relnamespace
where n.nspname = 'public'
  and t.relname in (
    'qqcross_ai_neuron_usage',
    'qqcross_ai_neuron_reservations',
    'qqcross_cloudlet_requests'
  )
order by t.relname, c.conname;

select schemaname, tablename, indexname, indexdef
from pg_indexes
where schemaname = 'public'
  and tablename in (
    'qqcross_ai_neuron_usage',
    'qqcross_ai_neuron_reservations',
    'qqcross_cloudlet_requests'
  )
order by tablename, indexname;
~~~

### 2.5 Inspect RLS, policies, and table grants

~~~sql
select
  n.nspname as schema_name,
  c.relname as table_name,
  c.relrowsecurity as rls_enabled,
  c.relforcerowsecurity as rls_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in (
    'qqcross_ai_neuron_usage',
    'qqcross_ai_neuron_reservations',
    'qqcross_cloudlet_requests'
  )
order by c.relname;

select schemaname, tablename, policyname, permissive,
       roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename in (
    'qqcross_ai_neuron_usage',
    'qqcross_ai_neuron_reservations',
    'qqcross_cloudlet_requests'
  )
order by tablename, policyname;

select table_schema, table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name in (
    'qqcross_ai_neuron_usage',
    'qqcross_ai_neuron_reservations',
    'qqcross_cloudlet_requests'
  )
order by table_name, grantee, privilege_type;
~~~

### 2.6 Inspect relevant RPC signatures, owners, security mode, and definitions

~~~sql
select
  n.nspname as schema_name,
  p.proname as function_name,
  pg_get_function_identity_arguments(p.oid) as identity_arguments,
  pg_get_function_result(p.oid) as result_type,
  pg_get_userbyid(p.proowner) as owner_name,
  p.prosecdef as security_definer,
  p.proconfig as function_settings,
  pg_get_functiondef(p.oid) as definition
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'reserve_qqcross_ai_neurons',
    'settle_qqcross_ai_neurons',
    'get_qqcross_ai_neuron_balance',
    'release_stale_qqcross_ai_neuron_reservations'
  )
order by p.proname, identity_arguments;
~~~

Inspect function execute privileges separately:

~~~sql
select
  n.nspname as schema_name,
  p.proname as function_name,
  pg_get_function_identity_arguments(p.oid) as identity_arguments,
  coalesce(
    array_agg(
      case
        when a.grantee = 0 then 'PUBLIC'
        else pg_get_userbyid(a.grantee)
      end || ':' || a.privilege_type
    ) filter (where a.grantee is not null),
    array[]::text[]
  ) as privileges
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
left join lateral aclexplode(
  coalesce(p.proacl, acldefault('f', p.proowner))
) a on true
where n.nspname = 'public'
  and p.proname in (
    'reserve_qqcross_ai_neurons',
    'settle_qqcross_ai_neurons',
    'get_qqcross_ai_neuron_balance',
    'release_stale_qqcross_ai_neuron_reservations'
  )
group by n.nspname, p.proname, p.oid
order by p.proname, identity_arguments;
~~~

### 2.7 Inspect triggers on quota tables

~~~sql
select
  event_object_table as table_name,
  trigger_name,
  action_timing,
  event_manipulation,
  action_statement
from information_schema.triggers
where event_object_schema = 'public'
  and event_object_table in (
    'qqcross_ai_neuron_usage',
    'qqcross_ai_neuron_reservations',
    'qqcross_cloudlet_requests'
  )
order by event_object_table, trigger_name;
~~~

### 2.8 Inspect aggregate state only, without user content

Run only after confirming the table exists and the inspection role is authorized. Do not export user IDs or response bodies.

~~~sql
select status, count(*) as row_count
from public.qqcross_ai_neuron_reservations
group by status
order by status;

select
  count(*) filter (where cloudlet_request_id is null) as legacy_rows,
  count(*) filter (where cloudlet_request_id is not null) as cloudlet_linked_rows
from public.qqcross_ai_neuron_reservations;
~~~

The second query applies only after the new association column exists. Before then, inspect the current columns and skip it.

For duplicate checks after an association exists:

~~~sql
select cloudlet_request_id, cloudlet_attempt, count(*) as row_count
from public.qqcross_ai_neuron_reservations
where cloudlet_request_id is not null
group by cloudlet_request_id, cloudlet_attempt
having count(*) > 1;
~~~

Do not select message content, candidate_response, final_response, tokens, or raw user identifiers during routine preflight.

## 3. Repository-to-database reconciliation

Before writing executable SQL:

- Compare every applied migration version with repository migration files.
- Identify migrations applied out of order, edited after application, or missing from the connected environment.
- Compare exact RPC signatures and definitions, not only function names.
- Confirm actual table owners, function owners, grants, RLS, policies, triggers, constraints, and indexes.
- Check whether any existing schema objects already use proposed Cloudlet names.
- Confirm no production data or existing application path depends on undocumented quota behavior.
- Record any drift and stop for review before attempting to repair it.

## 4. Implementation review checklist

An implementation PR is not ready unless all are true:

- [ ] New migration is additive and has a reviewed rollback/forward-recovery strategy.
- [ ] Legacy quota RPC signatures and response contracts remain compatible.
- [ ] Cloudlet request key is unique per authenticated user.
- [ ] Request hash is computed server-side and binds normalized semantic input.
- [ ] One reservation is unique per user/request/attempt.
- [ ] Claim and reserve are one transaction.
- [ ] Candidate response and settlement_pending transition are atomic.
- [ ] Settlement retry reuses the same reservation and never reruns the provider.
- [ ] Retryable failure can advance the attempt only after zero settlement is confirmed.
- [ ] Lease fencing rejects stale Worker writes.
- [ ] No lease is stolen while the prior provider execution may still be active.
- [ ] Legacy cleanup is limited to reservations without Cloudlet linkage.
- [ ] Cloudlet recovery never releases settlement_pending or completed reservations.
- [ ] UTC rollover behavior is explicit and tested.
- [ ] Lock order is consistent and deadlock tests pass.
- [ ] RLS and function grants deny direct client access.
- [ ] Cross-user isolation tests pass.
- [ ] Daily cap remains correct under mixed legacy/Cloudlet concurrency.
- [ ] Disposable-database tests pass before any staging integration.
- [ ] Staging verification and production approval are separate gates.

## 5. Stop conditions

Stop without changing anything if:

- project status is inactive or project identity is uncertain;
- read-only authorization is absent;
- migration history cannot be reconciled;
- the actual quota functions differ materially from repository source;
- unexpected tables, constraints, policies, or triggers conflict with the proposal;
- the inspection role cannot establish the relevant grants/RLS state;
- any required test would touch production or non-disposable user data.

## 6. Current state

This checklist is a prepared inspection aid. None of its SQL queries have been run. No Supabase project has been activated, recovered, or modified. No migration or database object has been created.
