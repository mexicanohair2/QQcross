# QQCross neuron quota — settlement idempotency review

Date: 2026-12-13  
Scope: source-level review of the existing quota migration on `main`; no database calls or mutations.

## Finding Q-01 — repeated settlement can report a value different from the amount charged

**Severity:** medium (accounting/reporting correctness; not evidence of duplicate charging).

In `supabase/migrations/20261122010722_fix_qqcross_ai_neuron_balance_and_settlement.sql`, the first settlement computes:

```sql
v_charge := least(p_actual_neurons, v_reservation.reserved_neurons);
```

It updates the usage ledger using `v_charge`, but stores the raw `p_actual_neurons` in `qqcross_ai_neuron_reservations.actual_neurons`.

When the same reservation is settled again, the idempotent branch returns:

```sql
coalesce(v_reservation.actual_neurons, 0)
```

as `charged_neurons`. If actual usage exceeded the reservation, this returns the raw actual amount rather than the capped amount that was added to the ledger. Thus the repeated response can disagree with the original charge.

The worker retries settlement after a transient 503 because the database function is intended to be idempotent. The worker currently uses the returned quota balance and does not use `chargedNeurons` for another charge, so this finding is about the settlement response/accounting contract, not proof of duplicate billing.

## Existing concurrency protections observed in source

- Reservation inserts or finds the per-user/per-day usage row, then locks it with `FOR UPDATE` before checking and incrementing the reserved amount.
- Settlement locks the reservation row with `FOR UPDATE`, then locks the matching usage row before updating balances.
- Repeated settlement detects `status = 'settled'` and avoids applying the ledger update again.
- The quota Edge Function derives the user ID from a verified Supabase user and supplies it to the service-role RPC.

These are source-level observations only. They have not been exercised against a live database in this workstream.

## Proposed minimal correction — not applied

Keep `actual_neurons` as the raw observed usage for audit purposes, but return the actual capped charge in the repeated-settlement branch:

```sql
select true,
       least(coalesce(v_reservation.actual_neurons, 0),
             v_reservation.reserved_neurons),
       v_used,
       v_reserved,
       greatest(0, 10000 - v_used - v_reserved),
       10000,
       v_reset;
```

This preserves the existing ledger and reservation schema. It changes only the repeated-settlement response so it agrees with the first settlement.

## Required regression cases before applying

1. First settlement where actual usage is below reservation: charge equals actual usage.
2. First settlement where actual usage equals reservation: charge equals reservation.
3. First settlement where actual usage exceeds reservation: ledger charge equals reservation; raw usage remains recorded.
4. Repeated settlement for each case returns the same charged amount as the first call.
5. Concurrent repeated settlement of the same reservation updates the ledger exactly once.
6. Cross-user reservation IDs are rejected.
7. Settlement of an unknown reservation is rejected.

Prefer a database-level test in a disposable active development project. A mocked Worker test cannot establish SQL row-lock behavior.

## Environment and change control

The connected Supabase project was previously observed as `INACTIVE`. No project restoration, schema inspection, migration, or RPC call was attempted. The correction above is a proposal only. Do not apply it until the intended development environment is active, migration history is inspected, and the user authorizes database changes.
