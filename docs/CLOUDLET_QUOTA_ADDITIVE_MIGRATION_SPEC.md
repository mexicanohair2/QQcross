# Cloudlet quota additive migration and recovery specification

Status: design proposal only; do not apply  
Date: 2026-12-13  
Branch: cloudlet/p0-audit-baseline

## 1. Purpose and compatibility rule

Specify the database-side design required for request-idempotent Cloudlet quota reservations and safe recovery, based on the current quota SQL and Edge Function source.

This is not an executable migration. Names, constraints, RPC signatures, and lock order must be reconciled with the live development schema and full migration history before implementation.

Hard compatibility requirement: preserve the existing reserve_qqcross_ai_neurons(uuid, integer), settle_qqcross_ai_neurons(uuid, uuid, integer), get_qqcross_ai_neuron_balance(uuid), and legacy /api/chat behavior during the first Cloudlet rollout. Add versioned Cloudlet primitives rather than changing the semantics of the existing reserve RPC.

## 2. Source facts that constrain the design

- The existing reservation table has a UUID primary key, user_id, usage_date, reserved_neurons, actual_neurons, status, created_at, and settled_at.
- The existing reserve RPC locks the per-user/day usage row and creates a new reservation UUID on every successful call.
- The current Edge Function reserve action accepts only a neuron amount and calls the legacy RPC. It does not accept requestId.
- The existing stale cleanup releases every pending reservation older than three minutes, without awareness of Cloudlet request state.
- Ledger tables are protected from direct anon/authenticated access; privileged operations run through service-role RPCs.
- Existing legacy reservations have no Cloudlet request association and must continue to be supported.

These are repository-source observations, not live database facts.

## 3. Additive data model

### 3.1 Request lifecycle table

Proposed table: public.qqcross_cloudlet_requests.

Logical columns:

- user_id uuid not null, FK to auth.users(id) on delete cascade;
- request_id uuid not null;
- request_hash text not null, fixed-format server-computed digest;
- status text not null, constrained to processing, provider_outcome_unknown, settlement_pending, release_pending, completed, failed_retryable, failed_final, quota_denied;
- current_attempt integer not null default 1, check current_attempt >= 1;
- lease_token uuid null;
- lease_expires_at timestamptz null;
- provider_dispatched_at timestamptz null (durable marker written before starting external inference);
- provider_operation_id text null (only when the selected provider exposes a stable operation ID);
- provider_terminal_at timestamptz null;
- provider_terminal_state text null, constrained to succeeded, failed_terminal, cancelled_confirmed, not_dispatched;
- candidate_response jsonb null;
- final_response jsonb null;
- actual_neurons integer null, check actual_neurons >= 0 when present;
- failure_code text null, restricted to stable internal codes, never provider exception text;
- created_at timestamptz not null default now();
- updated_at timestamptz not null default now();
- completed_at timestamptz null.

Primary key / uniqueness: (user_id, request_id).

Do not store raw bearer tokens, prompts, provider credentials, uploaded image bytes, or unnecessary personal data in this table. Conversation messages belong in a separately designed owner-scoped conversation store. Candidate/final response retention and deletion must have a defined policy before rollout.

### 3.2 Link quota reservations to Cloudlet requests

Add nullable cloudlet_request_id uuid and cloudlet_attempt integer to public.qqcross_ai_neuron_reservations. Legacy rows keep both fields null.

Recommended constraints:

- A composite FK from (user_id, cloudlet_request_id) to qqcross_cloudlet_requests(user_id, request_id), with null cloudlet_request_id permitted for legacy rows.
- A check requiring cloudlet_attempt >= 1 when cloudlet_request_id is non-null, and cloudlet_attempt IS NULL when cloudlet_request_id is null.
- A partial unique index on (user_id, cloudlet_request_id, cloudlet_attempt) where cloudlet_request_id is not null.
- A supporting index for (user_id, cloudlet_request_id, cloudlet_attempt, status).

This permits legacy rows with no request association and exactly one reservation per Cloudlet request attempt. It prevents duplicate reserves for a retry of the same attempt while allowing a new attempt only after the previous attempt has been definitively released and the lifecycle row advances current_attempt. Do not add a NOT NULL constraint to either new field.

The request table should not also store a second authoritative reservation ID unless there is a specific query-performance need and a consistency mechanism. The reservation link is the source of truth; request and reservation are created in the same transaction.

### 3.3 RLS and grants

- Enable RLS on the new request table.
- Revoke all direct table privileges from public, anon, and authenticated.
- Grant only the minimum required privileges to service_role.
- Do not add client-facing policies that expose request records or stored responses.
- All SECURITY DEFINER functions must set a fixed search_path, validate arguments, and have execute revoked from public/anon/authenticated and granted only to service_role.
- Verify the actual function owner and role grants in the live database before rollout.

## 4. Atomic request claim and reservation

Proposed RPC: public.claim_cloudlet_request_and_reserve(...).

Inputs:

- p_user_id uuid — derived only from Supabase Auth on the server;
- p_request_id uuid — validated UUID idempotency key;
- p_request_hash text — server-generated digest of normalized semantic input plus contract version;
- p_estimated_neurons integer — validated positive bounded estimate;
- p_lease_seconds integer — server-configured bounded lease duration, not client-controlled.

The RPC must perform lifecycle claim and reservation creation in one database transaction. A separate reserve call followed by saving reservationId is explicitly rejected because it retains the crash window.

### 4.1 Required transaction sequence

1. Validate all inputs and reject null/invalid values.
2. Insert a lifecycle row for (user_id, request_id) with request_hash and initial state processing, using conflict-safe insertion.
3. Select that lifecycle row FOR UPDATE.
4. If the stored hash differs, return an idempotency conflict without changing quota.
5. If status is completed, return the stored final response and final quota snapshot; do not reserve or invoke a provider.
6. If status is settlement_pending, return a resume-settlement disposition and the linked reservation; do not create a new reservation or invoke a provider.
7. If status is processing and the lease is still valid, return processing; do not reserve or invoke a provider.
8. If status is processing, the lease expired, and provider_dispatched_at IS NULL, the durable dispatch boundary proves the provider was not called. A dedicated recovery transition records provider_terminal_state=not_dispatched and moves to release_pending; the next request must resume zero settlement and may not claim a new attempt yet.
9. If status is processing, the lease expired, and provider_dispatched_at IS NOT NULL with no durable terminal result, move to provider_outcome_unknown, retain the reservation, and do not invoke the provider.
10. If status is provider_outcome_unknown, return unknown/in-progress; do not reserve or invoke a provider. Reconcile only through a documented provider operation/status contract.
11. If status is settlement_pending, return resume-settlement; do not invoke a provider.
12. If status is release_pending, return resume-release; do not invoke a provider.
13. If status is failed_final or quota_denied, return the stable stored outcome; do not silently create another reservation for the same key.
14. If status is failed_retryable, permit a new attempt only when the previous attempt's reservation is confirmed settled with zero charge and its durable provider_terminal_state is failed_terminal, cancelled_confirmed, or not_dispatched. Atomically increment current_attempt, acquire a new lease token, reset current-attempt dispatch/terminal/candidate fields, and create one reservation for that attempt. Preserve the same request key and hash.
15. Ensure the per-user/day usage row exists and lock it FOR UPDATE.
16. Enforce the existing daily limit using used + reserved + estimate.
17. If quota is insufficient, persist quota_denied and return the quota view without creating a reservation.
18. Otherwise increment neurons_reserved, insert exactly one reservation linked to this request and current_attempt, and return the reservation ID, lease token, attempt number, and quota view.
14. Commit the lifecycle claim and reservation together.

Concurrent identical calls must serialize on the lifecycle row and return one reservation ID. Concurrent calls with the same key but a different hash must return conflict. Concurrent different request IDs must still serialize on the usage row to preserve the daily cap.

### 4.2 Lease ownership and fencing

The lease token is a server-generated fencing token. Every state-changing RPC after claim must require the current user_id, request_id, and lease_token. A stale Worker holding an older token must not be able to persist a candidate response, settle, or complete after another recovery attempt has taken ownership.

A lease is not permission to start duplicate provider work. Do not reclaim an ordinary processing request merely because a short timer elapsed. A caller timeout, Worker isolate termination, client disconnect, or lease expiry does not prove that the underlying provider execution stopped. The current Worker wraps env.AI.run in Promise.race without an AbortSignal/cancellation acknowledgement, so a timeout can leave inference running. The lease duration must exceed the enforced maximum provider execution window plus settlement/persistence safety margin. If the platform cannot prove that the prior execution has ended, recovery must remain in a safe processing/in-progress state rather than start a second model call.

If a future recovery worker can prove that the old execution has expired or been cancelled, it may atomically rotate the lease token and increment attempt. The previous token must immediately become invalid. If provider termination/result cannot be established, transition to provider_outcome_unknown, retain the reservation, and prohibit a second provider call until reconciliation. Lease fencing prevents stale writes but does not cancel external work.


## 4.3 Explicit provider-dispatch boundary

The database lifecycle must distinguish a request that has not started external inference from one whose provider outcome may be unknown.

Before calling the model, the Worker must persist provider_dispatched_at under the current lease token. Only after that transaction commits may it invoke the provider. This intentionally creates a conservative false-positive window: if the Worker crashes after recording dispatch but before the provider receives the call, recovery may still classify the result as unknown. That is safer than incorrectly assuming no provider execution occurred.

After a provider response is received, the Worker must persist provider_terminal_at and provider_terminal_state together with either candidate response/actual usage or a confirmed terminal failure. A successful response is persisted as settlement_pending before quota settlement. A definitive terminal failure may release the existing reservation at zero.

If the Worker loses the result after provider_dispatched_at is committed and no provider terminal state was durably stored, recovery must set/retain provider_outcome_unknown. It may query the provider only if a documented operation ID/status contract exists. The currently reviewed ordinary Cloudflare env.AI.run path does not provide a verified durable operation ID/status contract in the reviewed docs.

Do not use a client-supplied provider operation ID or terminal state. These fields are written only by trusted server code after validating the provider response/status.

## 4.4 Request lifecycle decision matrix

| Durable request state | Provider dispatch marker | Duplicate request behavior | May invoke provider? | May release/advance? |
|---|---|---|---|---|
| No row | N/A | Atomically claim and reserve | Yes, after durable dispatch marker | No |
| processing | Not dispatched | Return in-progress while lease valid; expired lease transitions to release_pending/not_dispatched | Only current lease owner, after dispatch marker commit | Zero settlement through release_pending, then failed_retryable |
| processing | Dispatched, no terminal result | Return in-progress/unknown; recovery changes to provider_outcome_unknown | No second call | No |
| provider_outcome_unknown | Dispatched, no terminal result | Return unknown/in-progress; reconcile existing operation if supported | No | No, until provider terminal state is proven |
| provider_outcome_unknown | Terminal succeeded, result recoverable | Persist recovered candidate, transition settlement_pending | No | Settle original reservation |
| provider_outcome_unknown | Terminal failed/cancelled confirmed | Persist release_pending with confirmed provider terminal state | No | Resume zero settlement; then failed_retryable or failed_final |
| release_pending | Terminal failure confirmed, zero settlement not yet confirmed | Resume zero settlement using same reservation ID | Never | Mark failed_retryable/failed_final only after settlement confirmed |
| settlement_pending | Terminal succeeded and candidate stored | Resume settlement with same reservation ID and actual usage | Never | Complete only after settlement confirmed |
| completed | Terminal succeeded | Replay stored final response | Never | No |
| failed_retryable | Terminal failure confirmed and zero settlement complete | Atomically claim next attempt | Yes, only after new dispatch marker | New attempt only |
| failed_final / quota_denied | No active provider execution | Replay stable terminal outcome | No | No |

This matrix is authoritative over timestamp-only heuristics. Lease expiry alone never authorizes provider re-execution.


## 5. Lifecycle RPCs

Use narrow state-transition functions rather than granting direct table updates.

### 5.1 Save candidate response

Proposed RPC: save_cloudlet_candidate_response.

Requirements:

- Require the current lease token and state processing.
- Require an existing linked pending reservation.
- Validate response JSON shape and maximum serialized size.
- Persist candidate_response and trusted actual_neurons.
- Transition to settlement_pending in the same transaction.
- Do not expose provider diagnostics or untrusted internal traces.
- Once settlement_pending, candidate_response and actual_neurons are immutable except through a separately audited administrative recovery process.

This is the durable point after which a retry must never invoke the model again.

### 5.2 Complete after settlement

Proposed RPC: complete_cloudlet_request_after_settlement.

Requirements:

- Require the current lease token and settlement_pending state.
- Lock request and linked reservation.
- Verify the reservation is settled.
- Build/store the final response and quota snapshot, then mark completed atomically.
- Repeated calls return the same completed response without changing ledger balances.

### 5.3 Record provider failure and release

Use a two-stage, idempotent failure-release flow so a confirmed provider failure is not lost if quota settlement is temporarily unavailable.

First RPC: record_cloudlet_provider_failure (or record confirmed non-execution).

- Require the current lease/fencing token. If recovery is taking over an expired lease, it must first atomically acquire a new recovery token under the lifecycle row; the old token becomes invalid.
- Require durable provider_terminal_at and provider_terminal_state IN (failed_terminal, cancelled_confirmed), or require provider_dispatched_at IS NULL and set provider_terminal_state=not_dispatched.
- A local timeout or lease expiry with provider_dispatched_at set is not sufficient.
- Persist a stable failure classification and transition to release_pending.
- Do not invoke the provider again while release_pending.

Second RPC: complete_cloudlet_failure_release.

- Require current lease token and release_pending state.
- Settle the linked reservation with zero actual neurons using the same reservation ID.
- If settlement is unavailable, leave release_pending intact; retries resume release and never invoke the provider.
- Only after zero settlement is confirmed may the request transition to failed_retryable or failed_final.
- A subsequent attempt is claimable only after failed_retryable is durable and the previous reservation is confirmed settled at zero.

### 5.4 Resume settlement

A request in settlement_pending must return the existing reservation and stored candidate response. The retry path calls settlement with the exact same reservation ID and actual usage, then completes the request. It must not call the dialogue provider.

The existing settlement function is idempotent by reservation ID at source level, but its exact behavior and response contract must be verified against the live database before reuse.

## 6. Stale reservation cleanup compatibility

The existing cleanup function must not release active Cloudlet reservations based only on created_at age.

Required compatibility behavior:

- Narrow the legacy cleanup query to reservations where cloudlet_request_id IS NULL, retaining the current legacy age rule until separately reviewed. This small predicate change is necessary: otherwise the existing function would continue releasing Cloudlet-linked pending reservations based only on age.
- For Cloudlet-linked reservations, join the request lifecycle table and release only when the request is in an explicitly recoverable abandoned state, its lease is expired, it has no candidate response awaiting settlement, and the cleanup successfully acquires the required row locks.
- Never release a reservation linked to settlement_pending, release_pending, provider_outcome_unknown, or completed through generic stale cleanup.
- A dedicated release_pending recovery path may settle zero only when a durable provider_terminal_state confirms failed_terminal, cancelled_confirmed, or not_dispatched; not_dispatched is valid only when provider_dispatched_at IS NULL.
- Do not infer provider termination from lease expiry alone.
- Use deterministic lock ordering across request, reservation, and usage rows to reduce deadlock risk.
- Update request lifecycle and reservation/usage accounting atomically when releasing an abandoned Cloudlet reservation.
- Use FOR UPDATE SKIP LOCKED only as part of a complete transaction that marks the request and reservation consistently.

Do not silently replace the existing cleanup function before compatibility tests prove the legacy /api/chat path remains correct. Prefer a new versioned Cloudlet recovery RPC and a narrowly scoped legacy cleanup predicate.

## 7. UTC day rollover

The reservation's usage_date is fixed at creation time. A retry after midnight UTC must locate the existing reservation by (user_id, request_id) and continue against its original usage_date; it must not create a second reservation under the new day.

The RPC must return the quota snapshot for the reservation's original usage_date when resuming settlement, and the current-day balance separately if the client requires both. Define the response fields explicitly; do not mislabel yesterday's reservation quota as today's available balance.

## 8. Edge Function compatibility plan

Do not change the legacy reserve action in the first implementation.

Add a separate authenticated action or a dedicated internal endpoint for Cloudlet reservation lifecycle operations. It must:

- derive user identity from auth.getUser(token);
- reject client-supplied user IDs;
- validate UUID requestId and a bounded request hash;
- calculate request hash server-side in the Worker, not trust a client hash;
- never accept a reservation ID for the reserve operation;
- use only service-role RPC calls from server code;
- return stable statuses: claimed, processing, provider_outcome_unknown, completed, settlement_pending, release_pending, failed_retryable, failed_final, conflict, quota_denied;
- use no-store responses and avoid logging message text, tokens, or provider data.

The client must not call the privileged RPC directly.

## 9. Database test and concurrency matrix

Run in a disposable, active, authorized development database only:

1. First claim creates one lifecycle row and one reservation.
2. Repeating same user/key/hash returns same reservation and no second balance increment.
3. Same user/key with different hash returns conflict and no quota change.
4. Many concurrent identical claims for the same attempt produce one reservation ID.
5. Same request key cannot create a second reservation within the same attempt.
6. A confirmed retryable failure increments the attempt once and creates one new reservation; concurrent retry deliveries converge on that same attempt/reservation.
7. Concurrent different requests cannot exceed daily cap.
8. Failure between RPC commit and Worker response is recovered by same request key.
9. A live processing lease prevents a duplicate provider execution.
10. Expired lease recovery rotates fencing token only after the previous execution is proven terminated; old token cannot save response or settle.
11. Candidate response and actual usage persist atomically before settlement.
12. Settlement outage leaves settlement_pending and retry never invokes provider.
13. Successful settlement followed by Worker crash before complete is recovered idempotently.
14. Failure path releases the current attempt's original reservation once, but only after provider termination is confirmed.
15. Confirmed retryable failure permits exactly one next attempt; duplicate retry deliveries share one reservation.
16. Provider dispatch marker is committed before inference; no provider call occurs if that write fails.
17. Crash after dispatch marker but before the provider call is conservatively classified as provider_outcome_unknown.
18. Expired processing request with no dispatch marker enters release_pending with not_dispatched; zero settlement must complete before failed_retryable.
19. Expired processing request with a dispatch marker cannot be released or retried without provider terminal proof.
20. Provider outcome unknown after local timeout retains reservation and prohibits second inference.
21. Confirmed provider failure enters release_pending; settlement retry completes zero release without invoking provider.
22. Provider operation status reconciliation can recover a late result without rerunning inference.
23. Active Cloudlet reservation is not released by legacy stale cleanup.
24. provider_outcome_unknown, release_pending, and settlement_pending Cloudlet reservations are protected from generic stale cleanup.
25. Expired abandoned Cloudlet request is recovered/released once only after provider termination is proven.
26. Legacy reservation without Cloudlet link still settles and cleans up as before.
27. UTC midnight retry reuses the original attempt reservation and usage_date; a genuinely new attempt uses the explicitly defined current-day policy.
28. Cross-user request IDs/reservation IDs cannot be read or changed.
29. RLS and function grants deny direct client access.
30. Lock ordering and concurrent settlement/recovery do not deadlock or double-adjust balances.
31. Daily cap remains enforced during concurrent mixed legacy and Cloudlet reservations.

## 10. Rollout gates

### Gate 0 — environment and migration reconciliation

- Confirm the intended development Supabase project is active and explicitly authorized for inspection.
- Fetch live migration history and schema; compare with repository migrations.
- Inspect actual function definitions, owners, grants, RLS, indexes, and existing data constraints.
- Do not infer deployed state from the presence of migration files in GitHub.

### Gate 1 — disposable database proof

- Implement the migration in a disposable database only after Gate 0.
- Execute the full test matrix, including concurrency and UTC rollover.
- Verify legacy quota RPC signatures and behavior remain unchanged.
- Verify rollback strategy and backup/restore expectations.

### Gate 2 — staging integration

- Update the quota Edge Function with a versioned Cloudlet path only after DB proof.
- Add mocked Worker tests and integration tests against the disposable/staging DB.
- Verify request hash canonicalization and body limits.
- Verify settlement-pending replay and failure release behavior.

### Gate 3 — production approval

- Separate explicit approval is required before production migration, Worker deployment, or client rollout.
- Do not merge this branch into main or change production automatically.


## 12. Transaction lock order and unresolved design checks

### 12.1 Lock order

Use one documented lock order for Cloudlet state transitions:

1. lifecycle row;
2. linked reservation row(s), ordered by reservation ID if more than one can ever be touched;
3. per-user/usage-date quota row.

The claim-and-reserve RPC follows lifecycle -> usage -> insert linked reservation; because no reservation row exists yet, it must not take a reservation lock before insertion. State-transition and Cloudlet recovery RPCs that touch an existing reservation should follow lifecycle -> reservation -> usage.

The legacy settlement RPC currently locks reservation -> usage and does not lock a Cloudlet lifecycle row. Keep it out of any transaction that later attempts to acquire a lifecycle lock. Do not create a transaction path that locks usage first and then waits for a lifecycle row. Review actual function call nesting and PostgreSQL FK lock behavior against the live schema before implementing.

The legacy stale cleanup path remains limited to unlinked reservations and must not acquire Cloudlet lifecycle locks. Cloudlet recovery uses a separate function with lifecycle -> reservation -> usage order.

### 12.2 Important transaction boundaries

- A single claim-and-reserve RPC must commit both the lifecycle claim and reservation, or commit neither.
- Candidate response persistence and transition to settlement_pending must be one transaction.
- Settlement and completion may be separate transactions only because settlement by reservation ID is idempotent and settlement_pending is durable. A retry must always resume from the stored candidate response.
- Provider failure classification and transition to release_pending must be durable before zero settlement. Zero settlement and transition from release_pending to failed_retryable/failed_final may be atomic; if settlement fails, release_pending remains and retries never invoke the provider.
- A completed response must be persisted with the final quota view before returning success to the client.

### 12.3 Remaining decisions before executable SQL

- Exact request-hash canonicalization and versioning. The hash must be computed server-side over normalized message, conversation identity, locale, and contract version; never include bearer tokens.
- Retention and deletion periods for candidate_response/final_response, including user deletion behavior.
- Whether retryable provider failures are narrowly classified and which failures are final. Ambiguous provider timeouts must not automatically trigger a second provider call unless the provider's execution is known to have terminated.
- A bounded provider execution deadline and lease duration plus safety margin. Do not select numeric values until Worker and provider timeout behavior is verified.
- Whether current quota reserve estimates are sufficiently conservative for Cloudlet and how trusted actual usage is measured.
- Whether quota-denied requests remain terminal for that requestId; this proposal treats them as terminal and expects a fresh requestId for a later user retry.
- Whether an atomic internal settlement helper should be factored out so Cloudlet lifecycle and quota updates can share a transaction without changing the legacy RPC contract.

No decision above should be silently guessed during migration authoring.

## 13. Current status and next action

No SQL migration, RPC, table, Edge Function, Worker route, or frontend change has been made from this specification. No database tests have been run. The connected Supabase project was previously observed as INACTIVE; no recovery or reactivation has been attempted.

Next safe action: reconcile this proposal with the full migration history and test the state-transition model in an isolated disposable PostgreSQL instance once one is available. The attempt-number model, lease fencing, and legacy-cleanup predicate must be reviewed together. Live-schema reconciliation remains blocked until the intended development project is active and authorized for read-only inspection.
