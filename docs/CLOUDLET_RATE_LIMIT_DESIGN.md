# Cloudlet request-frequency limiter — design proposal

Status: design only; no SQL migration or database changes.  
Purpose: protect Cloudlet from request bursts independently of game AI limits and daily neuron accounting.

## 1. Separation of concerns

Cloudlet must have three distinct controls:

1. **Request-frequency limiter** — controls how often a user can start requests in a short time window.
2. **Neuron quota ledger** — controls the daily compute budget and reservation/settlement.
3. **Game AI turn limiter** — remains exclusive to game AI turns and in-game ask mode.

Do not reuse `consume_qqcross_ai_turn_limit` for Cloudlet. It couples two products' allowances and makes abuse/usage reporting ambiguous.

## 2. Recommended first policy

Start with an authenticated per-user sliding-window limiter. Do not select numeric thresholds in code or migrations until product/security owners agree on normal usage and abuse tolerance.

The policy should support:
- configurable request maximum;
- configurable window duration;
- optional short cooldown after repeated denials;
- separate limits for text and expensive attachment-bearing requests if measured usage justifies it;
- a clear retry-after value;
- server-side enforcement before model or search provider calls.

Do not rely on browser-only throttling.

## 3. Atomic database contract

Proposed RPC shape:

```text
consume_cloudlet_request_limit(
  p_user_id uuid,
  p_request_id uuid,
  p_window_seconds integer,
  p_max_requests integer
) -> {
  allowed boolean,
  already_counted boolean,
  retry_after_seconds integer,
  window_count integer
}
```

Requirements:
- derive `p_user_id` only from a verified JWT in the Edge Function;
- validate all policy parameters against server-side configuration, not client JSON;
- serialize concurrent attempts per user using a row lock or transaction-scoped advisory lock;
- enforce uniqueness on `(user_id, request_id)` so a retry with the same request ID does not consume another slot;
- do not expose raw IP addresses or store them as a primary identity;
- if an IP abuse signal is later required, use a keyed hash with a short retention period and a documented privacy review;
- expire old request events through bounded cleanup.

A duplicate request ID must not increment the limiter twice. This alone does not provide full response idempotency: the API must separately define how in-progress and completed request results are replayed.

## 4. Request idempotency

Use a separate request lifecycle record, keyed by `(user_id, request_id)`, with states such as:
- `processing`
- `completed`
- `failed_retryable`
- `failed_final`

The API should:
1. validate the request ID and bind it to the authenticated user;
2. atomically create or load the lifecycle record;
3. return the stored result for a completed duplicate;
4. reject or wait on a duplicate still processing;
5. permit a retry only for a retryable failure, with explicit attempt limits;
6. persist the final response reference before returning success.

Avoid storing duplicate message bodies in both the request ledger and message history. Prefer a reference to the persisted assistant message once the history schema is approved.

## 5. Error contract

When denied, return a stable machine-readable response:
- `code: "CLOUDLET_RATE_LIMITED"`
- `retryAfterSeconds`
- a concise user-safe message.

The UI should preserve the unsent draft and avoid automatic rapid retries. Do not tell the user the daily neuron budget is exhausted when the short-window limiter is the reason.

## 6. Required tests before rollout

Database integration tests in a disposable active development project:
1. first request in a window is allowed;
2. requests below the configured maximum are allowed;
3. the next request is denied with a correct retry-after;
4. request is allowed after the window expires;
5. concurrent requests cannot exceed the maximum;
6. duplicate `request_id` does not increment twice;
7. one user's events cannot affect another user;
8. unauthenticated callers cannot invoke the RPC;
9. client-supplied policy thresholds are ignored;
10. cleanup removes only expired events.

API tests:
- denial occurs before model/search invocation;
- retry-after is propagated;
- duplicate completed request returns the stored result;
- duplicate processing request does not start a second model call.

## 7. Unresolved product decisions

- Numeric request limit and window duration.
- Whether image/vision requests consume a separate request class.
- Whether a short cooldown is needed.
- Whether a privacy-reviewed hashed-IP abuse guard is justified.

These values must be decided from expected usage and measured abuse patterns, not guessed.

## 8. Environment gate

The connected Supabase project was previously observed as `INACTIVE`. No project restoration, schema inspection, migration, or RPC call was attempted. Implement the RPC only after the intended development project is active, schema/migration history is inspected, and database changes are explicitly authorized.
