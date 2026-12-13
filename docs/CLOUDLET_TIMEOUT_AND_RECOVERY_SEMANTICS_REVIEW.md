# Cloudlet timeout and recovery semantics — source review

Status: source-backed design review; no runtime changes
Date: 2026-12-13
Branch: cloudlet/p0-audit-baseline

## 1. Finding Q-03 — a caller timeout does not prove operation cancellation

Severity: high for safe retry and quota settlement.

The current Worker source has two independent timeout races.

### 1.1 Worker to quota Edge Function

The fetchWithTimeout helper in worker.mjs aborts the Worker's fetch after its timeout. The quota Edge Function is a separate server execution. Aborting the caller's HTTP request does not establish that the Edge Function stopped before or after its privileged reserve/settle RPC committed.

Consequences:

- A Worker can observe a timeout while the quota Edge Function continues and commits a reservation.
- Retrying the current legacy reserve action creates another reservation because the RPC has no request key.
- The current settlePlayerNeurons retry uses the same reservation ID, which is the correct pattern for settlement, but it does not solve reserve idempotency.

This is direct source-level support for Q-02.

### 1.2 Worker to model provider

The runModel helper wraps env.AI.run(...) in Promise.race against a timer. The model call is not passed an AbortSignal and there is no provider cancellation acknowledgement in this code path.

Consequences:

- The Worker may return a timeout error while the underlying inference is still running.
- The catch path may then settle the reservation with zero actual neurons, even though provider execution may not have terminated.
- A client retry can begin another inference while the earlier provider call may still be active.
- A database lease expiring is not evidence that the earlier provider execution stopped.

Do not infer provider cancellation from a rejected Promise.race or a disconnected client.

## 2. Required request state distinction

A single failed_retryable state is insufficient if it can mean both "provider definitely did not execute" and "provider outcome is unknown".

The lifecycle needs an explicit unknown-outcome state, for example:

- processing: provider execution is owned by a valid lease and may be active;
- provider_outcome_unknown: caller/Worker timed out or disconnected, but provider termination/result is not confirmed;
- settlement_pending: a durable candidate response and actual usage are stored; provider must not be called again;
- completed: settlement confirmed and final response persisted;
- failed_retryable: provider is confirmed terminated without a usable result and the reservation has been released at zero;
- failed_final: terminal failure after confirmed cleanup;
- quota_denied: no reservation/provider execution was started.

Do not release the reservation or advance current_attempt from provider_outcome_unknown until a recovery policy resolves the uncertainty.

If the provider supports a stable operation ID and status lookup, persist it and reconcile the existing operation. If the provider offers no cancellation acknowledgement or status lookup, the safest behavior is to keep the request in an explicit unknown/in-progress state and avoid a duplicate model invocation. This may require manual/automated later reconciliation and can temporarily retain a quota reservation; that is preferable to silently duplicating execution or misreporting usage.

## 3. Provider execution contract required before retry

A retry may invoke the provider again only when one of the following is proven:

1. Provider returned a terminal failure response confirming no usable result and no continuing execution.
2. Provider cancellation was acknowledged and the provider contract defines that acknowledgement as terminal.
3. Provider operation status lookup reports terminal failure/cancelled.
4. The provider has a documented idempotency key and guarantees that repeating the same operation key does not start a second execution.

A local timeout, Worker isolate termination, client disconnect, or lease expiration alone is not proof.

If the provider returns a result after the Worker has lost its lease, the stale Worker must not persist it. A recovery owner may only use the result if it can retrieve it through a provider operation ID/status mechanism and still validates the current fencing token.

## 4. Lease model correction

A lease is an ownership/fencing mechanism, not a distributed cancellation mechanism.

- Lease expiry can make a request eligible for inspection/reconciliation; it must not by itself authorize a second provider call.
- Lease rotation invalidates stale database writes but cannot stop a provider call already in flight.
- Recovery must distinguish lease_expired from provider_terminated.
- If provider termination cannot be established, retain provider_outcome_unknown; do not transition to failed_retryable.
- A provider timeout budget and Worker execution ceiling must be measured against the actual platform contract before setting lease durations.

## 5. Quota settlement implications

- Do not settle zero solely because the Worker stopped waiting.
- If actual usage is unknown, retain the reservation and mark outcome unknown; do not fabricate an actual usage number.
- If provider usage can be retrieved later, save it as the candidate outcome and settle the same reservation.
- If provider execution is confirmed not to have occurred, settle the same reservation at zero.
- If the provider completed but the response was lost, reconcile the original operation and persist its result; do not run the model again.
- Settlement retry must always use the same reservation ID and the same trusted actual usage value.

## 6. Required tests

Add tests to the eventual disposable integration matrix:

1. Quota Edge Function commits reservation after Worker-side fetch timeout; retry returns the same reservation for same request/attempt.
2. Provider execution remains pending after local Worker timeout; request enters provider_outcome_unknown and no second provider call occurs.
3. Provider terminal failure is confirmed; zero settlement completes and a later attempt can advance once.
4. Provider result becomes available after Worker timeout; recovery stores result and settles original reservation.
5. Old Worker returns after lease rotation; stale fencing token cannot persist candidate response or settle.
6. Lease expiry without provider status confirmation does not trigger a second inference.
7. Unknown actual usage is not converted to zero or charged as a guessed amount.
8. Client disconnect after candidate persistence resumes settlement without provider re-execution.
9. Quota settlement response timeout followed by retry uses same reservation ID and does not change ledger twice.
10. Duplicate HTTP deliveries during provider_outcome_unknown return in-progress/unknown status without model execution.

## 7. Required spec changes before implementation

- Add provider_outcome_unknown to the lifecycle state model.
- Separate lease expiry, provider termination, response persistence, and quota settlement as distinct facts.
- Define how the selected model provider exposes operation IDs, cancellation acknowledgement, usage lookup, and idempotency. If it exposes none, document the no-automatic-retry behavior for uncertain outcomes.
- Revise fail_cloudlet_request_and_release: it may run only after provider non-execution/termination is confirmed.
- Do not implement retry recovery based only on timestamps.
- Keep the existing legacy /api/chat unchanged in this design phase; any change to its timeout/refund semantics requires a separate compatibility review.

## 8. Source evidence and scope

Reviewed repository source:

- cloudflare/quantum-ai-chat-api/worker.mjs: fetchWithTimeout, quota Edge Function calls, runModel, and Promise.race around env.AI.run.
- supabase/functions/qqcross-ai-neuron-quota/index.ts: reserve RPC call occurs in a separate Edge Function execution after auth and stale cleanup.
- supabase/migrations/20261122010550_qqcross_ai_per_player_neuron_quotas.sql: legacy reserve creates a new reservation per successful call.
- supabase/migrations/20261123003600_release_stale_qqcross_ai_neuron_reservations.sql: stale cleanup releases pending reservations based on age.

This is source inspection only. No live provider behavior was queried, no Supabase schema was inspected, no SQL was run, and no runtime code or deployment was changed.

## 9. Cloudflare provider-contract documentation check (2026-12-13)

Reviewed current official Cloudflare documentation:

- Workers AI / AI Gateway binding: https://developers.cloudflare.com/ai-gateway/usage/worker-binding-methods/
- Workers AI asynchronous Batch API binding: https://developers.cloudflare.com/workers-ai/features/batch-api/workers-binding/
- Workers service-binding cancellation lifecycle: https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/

Findings:

- The documented standard env.AI.run() binding supports synchronous inference and the AI Gateway options documented on that page. The page exposes aiGatewayLogId and gateway.getLog() for log retrieval, but does not document a general synchronous inference operation ID, cancellation acknowledgement, or a status-polling contract for the ordinary env.AI.run() call.
- Cloudflare does document a separate asynchronous Batch API path. It returns a request_id when queueRequest is used and allows polling queued/running/completed status. The documented example is a batch embedding request; this does not establish that the current conversational Qwen call can be moved to that API without model/API compatibility testing.
- Service-binding documentation describes cancellation propagation between Workers, but it does not establish that cancellation of an ordinary env.AI.run() inference means provider execution has been cancelled or that usage has stopped.
- AI Gateway log IDs are observability identifiers in the cited binding documentation. Do not treat them as durable inference operation IDs or assume getLog() can replay a model result unless the actual response schema and behavior are verified.

Conclusion: for the current ordinary env.AI.run() integration, this research did not establish a safe provider-side cancellation/status-reconciliation contract. The Cloudlet default must therefore remain conservative: if a request times out after dispatch and there is no authoritative terminal provider result, mark provider_outcome_unknown, retain the reservation, and prohibit a duplicate model invocation. A Batch API experiment may be evaluated separately, but it is not an approved replacement for interactive chat.

These findings are based on public documentation, not a live Cloudflare account test or deployed Worker test.

## 10. State-machine consistency finding Q-04 — failure release needs its own durable state

A final consistency pass found that the earlier design used settlement_pending for both successful candidate-response settlement and failure-side zero release. Those are different recovery operations and must not share a state with different invariants.

The quota proposal now adds release_pending:

- provider_outcome_unknown remains reserved while provider completion/termination is uncertain;
- a confirmed terminal provider failure, or a request proven not dispatched because provider_dispatched_at is NULL, transitions to release_pending;
- release_pending retries only zero settlement of the original reservation and never invoke the provider;
- only after zero settlement is confirmed may the request become failed_retryable or failed_final;
- a new attempt is claimable only after the previous reservation is settled at zero.

The claim/recovery rules now distinguish expired requests with no dispatch marker from requests with a dispatch marker. A missing dispatch marker is safe evidence that the provider call was not made only because the contract requires the marker to commit before the call. A dispatch marker with no terminal result remains unknown and cannot be released or retried.

This also makes the failure recovery path explicit across Worker crash windows: durable failure classification first, zero settlement second, retry eligibility last. Generic stale cleanup must never release release_pending, provider_outcome_unknown, or settlement_pending reservations.

This is a documentation-level correction only. No SQL, Worker implementation, tests, database, or deployment were changed.
