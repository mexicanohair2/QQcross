# Cloudlet quota reservation and request idempotency — design review

Status: proposal only; no SQL or database changes applied  
Date: 2026-12-13  
Branch: cloudlet/p0-audit-baseline

## 1. Scope

This review examines the repository's existing neuron quota Edge Function and migrations to determine what is required before a text-only Cloudlet endpoint can safely retry requests across Worker isolates and process crashes.

Reviewed source files:

- supabase/functions/qqcross-ai-neuron-quota/index.ts
- supabase/migrations/20261122010550_qqcross_ai_per_player_neuron_quotas.sql
- supabase/migrations/20261122010722_fix_qqcross_ai_neuron_balance_and_settlement.sql
- supabase/migrations/20261123003600_release_stale_qqcross_ai_neuron_reservations.sql
- supabase/migrations/20261122010915_deny_client_access_to_ai_neuron_ledgers.sql

This is a source-level review of repository files only. It is not a live schema inspection and does not establish that the migrations are applied to the connected Supabase project.

## 2. Current implementation facts

### Reservation RPC

The current reserve_qqcross_ai_neurons(p_user_id, p_neurons):

1. derives the current UTC usage date;
2. inserts the per-user/day usage row if absent;
3. locks that usage row with FOR UPDATE;
4. checks the daily cap;
5. increments neurons_reserved;
6. inserts a new reservation with a database-generated UUID;
7. returns the newly generated reservation ID.

It has no request_id, idempotency key, payload hash, or lookup path for a previous reservation belonging to the same logical request. Every successful call creates a new reservation. The row lock serializes the daily balance but does not deduplicate logical requests.

### Settlement RPC

The settlement function locks the reservation row and the usage row, caps the ledger charge at the reservation amount, and changes the reservation to settled. Repeated settlement of a settled reservation does not update the ledger a second time. The later migration corrected the repeated-settlement response to return the capped charge.

This gives source-level evidence of intended idempotency for settlement by reservation ID, but it does not make reservation creation idempotent by request ID.

### Edge Function

The quota Edge Function verifies the incoming Bearer token through Supabase Auth and derives user.id server-side. It accepts reserve with only neurons; no request ID is passed to the RPC. It uses a service-role client for privileged RPCs. The client cannot directly access the quota ledger tables under the supplied RLS policies.

### Stale reservation cleanup

Before every balance and reserve, the Edge Function calls release_stale_qqcross_ai_neuron_reservations(p_user_id). That function releases every pending reservation older than three minutes, without consulting a Cloudlet request lifecycle, lease, or active execution heartbeat.

This is adequate only if the maximum legitimate reservation lifetime is safely below three minutes and the cleanup's assumptions remain true. A future route with retries, queued providers, or longer processing must not rely on this fixed age alone.

## 3. Critical finding Q-02 — reservation creation is not request-idempotent

**Severity:** high for safe retry/recovery; no evidence of current duplicate charges.

Failure window:

1. A Worker successfully calls the reserve RPC.
2. The database creates reservation A and increases the reserved balance.
3. The Worker crashes before it durably writes reservation A's ID to the request lifecycle row.
4. The client retries the same logical request.
5. The current reserve RPC creates reservation B because it has no request key.
6. Both reservations can remain pending and consume the user's daily allowance until settled or stale cleanup runs.

The existing FOR UPDATE lock prevents concurrent daily-balance over-allocation, but it does not prevent duplicate reservations for one request. A Worker memory lock is not a solution because isolates do not share reliable process state.

## 4. Recommended database contract

Prefer a durable request lifecycle record as the idempotency authority, with a reservation linked to it. The exact schema must be reconciled with the actual migration history before implementation.

Minimum logical fields:

- user_id uuid
- request_id uuid
- request_hash text (server-computed hash of normalized semantic input and contract version)
- status text (at minimum processing, settlement_pending, completed, failed_retryable, failed_final)
- lease_expires_at timestamptz or equivalent recovery ownership mechanism
- attempt integer
- reservation_id uuid null
- candidate_response jsonb null
- final_response jsonb null
- actual_neurons integer null
- created_at / updated_at

Required uniqueness: (user_id, request_id).

The reservation table should carry a nullable request reference/key for new Cloudlet reservations while preserving existing legacy reservations. Add a partial unique constraint for non-null request associations, or enforce equivalent uniqueness in the single atomic RPC. Existing rows must remain valid; do not make a new field mandatory for legacy callers.

### Atomic reserve operation

A new or versioned RPC should accept:

- verified server-derived p_user_id;
- p_request_id;
- server-computed p_request_hash;
- p_neurons.

Within one transaction it must:

1. validate inputs;
2. acquire/lock the request lifecycle row for that user and request key;
3. reject a different request hash as an idempotency conflict;
4. return the existing reservation for an identical request if it is still the authoritative reservation;
5. if no reservation exists, lock the usage row, enforce the daily cap, create one reservation linked to the request, and persist the association;
6. return the same reservation ID and current quota view on every safe retry.

The reservation and lifecycle association must be atomic. A two-call pattern of reserve() followed by saveReservationId() retains the crash window and is not sufficient.

If the same request has already entered settlement or completion, the RPC must not silently create a fresh reservation. The lifecycle state decides whether to resume settlement, replay a response, or reject/recover the request.

## 5. Stale cleanup must become lifecycle-aware

The existing three-minute cleanup must be reviewed before Cloudlet uses it.

Requirements:

- Do not release a reservation merely because its creation timestamp is old while its request is still actively leased and processing.
- A recovery worker or retry path must be able to claim an expired lease atomically.
- If an abandoned request is recovered, the system must settle/release the existing reservation and update the request lifecycle consistently.
- Cleanup must not mark a reservation as released while a durable candidate response is waiting for settlement.
- Cleanup must not create a second reservation for the same request.
- Legacy reservations with no request association must retain a clearly defined cleanup rule so existing /api/chat behavior is not accidentally broken.
- Lease duration and heartbeat policy must be based on the complete request timeout budget, not guessed independently of Worker/provider timeouts.

A fixed three-minute threshold can remain for legacy reservations only if verified against the legacy maximum execution time. Cloudlet reservations need lifecycle-aware recovery.

## 6. Settlement and response persistence ordering

For a successful provider response:

1. persist candidate response, actual usage, and the linked reservation ID; transition to settlement_pending;
2. call settlement using the same reservation ID and actual usage;
3. after successful settlement, atomically transition to completed and persist the final response/quota view.

If settlement fails transiently, the next attempt resumes at step 2. It must not call the model again.

For provider failure before a candidate response exists:

1. persist failure classification and the existing reservation ID;
2. settle the reservation with zero actual neurons;
3. mark the request retryable/final only after release is confirmed, or retain an explicit settlement-pending failure state.

The quota ledger and request lifecycle are separate transactional systems unless deliberately combined in one database RPC. Their cross-system crash windows must be represented explicitly.

## 7. API compatibility and rollout

- Keep the existing reserve action behavior for legacy /api/chat unchanged during the first Cloudlet rollout.
- Prefer a versioned action or new RPC for Cloudlet request-key reservation rather than silently changing the meaning of the legacy action.
- Derive user identity from Supabase Auth exactly as today; ignore any client user ID.
- Never accept client-selected reservation IDs.
- The Edge Function must validate request IDs and hash formats, enforce body limits, and return stable conflict/in-progress/quota-denied codes.
- Keep service-role credentials server-side; never expose them to the Worker browser client or frontend.

## 8. Required database test matrix

Run only in a disposable, active, authorized development database after schema review:

1. First reservation for a request creates one reservation and increments reserved balance once.
2. Same user/request ID/hash repeated returns the same reservation ID and does not increment balance.
3. Same user/request ID with a different hash returns conflict and creates nothing.
4. Concurrent identical reserve calls return one reservation ID and one balance increment.
5. Concurrent different request IDs cannot exceed the daily cap.
6. A crash/retry after reservation creation recovers the original reservation.
7. Settlement below, equal to, and above reservation amount reports the same capped charge on retry.
8. Concurrent repeated settlement updates the ledger exactly once.
9. A settlement-pending request is never re-executed by a duplicate client request.
10. Active leased requests are not released by stale cleanup.
11. Expired abandoned requests are recovered once and their reservation is released once.
12. Legacy reservations without request IDs still settle and clean up correctly.
13. Cross-user request IDs and reservation IDs cannot be accessed or reused.
14. RLS and function grants deny anon/authenticated direct access to private lifecycle and ledger records.
15. UTC day rollover does not attach a retry to the wrong usage-date reservation.

## 9. Current decision

**Do not implement this proposal yet.**

The connected Supabase project was previously observed as INACTIVE. No recovery, activation, schema introspection, migration application, or live RPC call has been attempted. The next safe step is to inspect the intended development project's status and migration inventory only when the user authorizes access and the project is active. Until then, this document is a source-backed design proposal, not a deployed fix.
