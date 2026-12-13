const STATES = new Set([
  "processing",
  "provider_outcome_unknown",
  "settlement_pending",
  "release_pending",
  "completed",
  "failed_retryable",
  "failed_final",
  "quota_denied"
]);

const PROVIDER_FAILURES = new Set(["failed_terminal", "cancelled_confirmed"]);
const ZERO_RELEASE_TERMINALS = new Set(["failed_terminal", "cancelled_confirmed", "not_dispatched"]);

function decision(action, status, options = {}) {
  return Object.freeze({
    action,
    status,
    invokeProvider: options.invokeProvider === true,
    settleNeurons: options.settleNeurons ?? null,
    reason: options.reason || action
  });
}

/**
 * Pure reference model for Cloudlet's durable request lifecycle.
 *
 * This module performs no I/O and is not wired into the Worker route. Callers
 * must only emit dispatch_marker_committed after the database confirms that
 * provider_dispatched_at was durably stored under the active fencing token.
 * Provider terminal events must come from a trusted provider response/status
 * contract, never from client input or a local timeout.
 */
export function planCloudletLifecycle(request, event) {
  if (!request || typeof request !== "object" || !STATES.has(request.status)) {
    return decision("reject_invalid_state", "failed_final", { reason: "Unknown request state." });
  }

  const dispatched = request.providerDispatched === true;
  const leaseValid = request.leaseValid === true;
  const terminal = request.providerTerminalState ?? null;
  const hasCandidate = request.candidateResponseAvailable === true;
  const usageKnown = request.actualNeuronsKnown === true;
  const reservationSettled = request.reservationSettled === true;

  if (event === "request_received") {
    switch (request.status) {
      case "completed":
        return decision("replay_completed_response", "completed");
      case "quota_denied":
      case "failed_final":
        return decision("replay_terminal_outcome", request.status);
      case "settlement_pending":
        if (!hasCandidate || !usageKnown) return decision("block_missing_candidate", "settlement_pending");
        return leaseValid
          ? decision("resume_actual_settlement", "settlement_pending", { settleNeurons: "stored_actual" })
          : decision("claim_settlement_recovery", "settlement_pending");
      case "release_pending":
        if (!ZERO_RELEASE_TERMINALS.has(terminal)) return decision("block_unconfirmed_release", "release_pending");
        return leaseValid
          ? decision("resume_zero_settlement", "release_pending", { settleNeurons: 0 })
          : decision("claim_release_recovery", "release_pending");
      case "provider_outcome_unknown":
        return leaseValid
          ? decision("reconcile_existing_provider_operation", "provider_outcome_unknown")
          : decision("claim_provider_reconciliation", "provider_outcome_unknown");
      case "failed_retryable":
        return reservationSettled && ZERO_RELEASE_TERMINALS.has(terminal)
          ? decision("claim_next_attempt", "failed_retryable")
          : decision("block_retry_until_zero_settlement", "failed_retryable");
      case "processing":
        if (leaseValid) return decision("return_in_progress", "processing");
        if (!dispatched) {
          return decision("record_confirmed_non_dispatch", "release_pending", { settleNeurons: 0 });
        }
        return decision("mark_provider_outcome_unknown", "provider_outcome_unknown");
    }
  }

  if (event === "dispatch_marker_committed") {
    if (request.status !== "processing" || !leaseValid || dispatched) {
      return decision("deny_provider_dispatch", request.status, {
        reason: "Provider dispatch requires a valid lease and a newly committed dispatch marker."
      });
    }
    return decision("invoke_provider_once", "processing", { invokeProvider: true });
  }

  if (event === "provider_timeout") {
    if (request.status === "processing" && leaseValid && dispatched) {
      return decision("mark_provider_outcome_unknown", "provider_outcome_unknown");
    }
    return decision("ignore_unproven_timeout", request.status, {
      reason: "A local timeout cannot prove provider termination or authorize zero settlement."
    });
  }

  if (event === "provider_result_persisted") {
    if ((request.status === "processing" || request.status === "provider_outcome_unknown")
      && leaseValid && dispatched && hasCandidate && usageKnown) {
      return decision("settle_stored_actual_usage", "settlement_pending", { settleNeurons: "stored_actual" });
    }
    return decision("reject_unverified_provider_result", request.status);
  }

  if (event === "provider_terminal_failure_confirmed") {
    if ((request.status === "processing" || request.status === "provider_outcome_unknown")
      && leaseValid && dispatched && PROVIDER_FAILURES.has(terminal)) {
      return decision("record_release_pending", "release_pending", { settleNeurons: 0 });
    }
    return decision("reject_unconfirmed_provider_failure", request.status);
  }

  if (event === "provider_nonexecution_confirmed") {
    if (request.status === "processing" && leaseValid && !dispatched && terminal === "not_dispatched") {
      return decision("record_release_pending", "release_pending", { settleNeurons: 0 });
    }
    return decision("reject_unproven_nonexecution", request.status);
  }

  if (event === "settlement_failed") {
    if (request.status === "settlement_pending" && leaseValid && hasCandidate && usageKnown) {
      return decision("retry_actual_settlement", "settlement_pending", { settleNeurons: "stored_actual" });
    }
    if (request.status === "release_pending" && leaseValid && ZERO_RELEASE_TERMINALS.has(terminal)) {
      return decision("retry_zero_settlement", "release_pending", { settleNeurons: 0 });
    }
    return decision("reject_unexpected_settlement_failure", request.status);
  }

  if (event === "settlement_confirmed") {
    if (request.status === "settlement_pending" && leaseValid && hasCandidate && usageKnown) {
      return decision("persist_completed_response", "completed");
    }
    if (request.status === "release_pending" && leaseValid && ZERO_RELEASE_TERMINALS.has(terminal)) {
      return decision(
        request.retryableFailure === true ? "mark_failed_retryable" : "mark_failed_final",
        request.retryableFailure === true ? "failed_retryable" : "failed_final"
      );
    }
    return decision("reject_unexpected_settlement_confirmation", request.status);
  }

  return decision("reject_unknown_event", request.status);
}

export const cloudletLifecycleStates = Object.freeze([...STATES]);
