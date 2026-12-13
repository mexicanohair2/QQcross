import assert from "node:assert/strict";
import { test } from "node:test";
import {
  planCloudletLifecycle,
  cloudletLifecycleStates
} from "./cloudlet-lifecycle.mjs";

function request(overrides = {}) {
  return {
    status: "processing",
    providerDispatched: false,
    providerTerminalState: null,
    leaseValid: true,
    candidateResponseAvailable: false,
    actualNeuronsKnown: false,
    reservationSettled: false,
    retryableFailure: false,
    ...overrides
  };
}

test("exports the complete durable lifecycle state set", () => {
  assert.deepEqual(new Set(cloudletLifecycleStates), new Set([
    "processing",
    "provider_outcome_unknown",
    "settlement_pending",
    "release_pending",
    "completed",
    "failed_retryable",
    "failed_final",
    "quota_denied"
  ]));
});

test("a duplicate request during a valid processing lease never invokes the provider", () => {
  const result = planCloudletLifecycle(request(), "request_received");
  assert.equal(result.action, "return_in_progress");
  assert.equal(result.invokeProvider, false);
  assert.equal(result.settleNeurons, null);
});

test("provider dispatch is permitted only after a new durable marker and valid lease", () => {
  const result = planCloudletLifecycle(request(), "dispatch_marker_committed");
  assert.equal(result.action, "invoke_provider_once");
  assert.equal(result.invokeProvider, true);

  const duplicate = planCloudletLifecycle(request({ providerDispatched: true }), "dispatch_marker_committed");
  assert.equal(duplicate.invokeProvider, false);
  assert.equal(duplicate.action, "deny_provider_dispatch");

  const stale = planCloudletLifecycle(request({ leaseValid: false }), "dispatch_marker_committed");
  assert.equal(stale.invokeProvider, false);
});

test("expired request with no dispatch marker enters release_pending, not a provider call", () => {
  const result = planCloudletLifecycle(request({ leaseValid: false }), "request_received");
  assert.equal(result.status, "release_pending");
  assert.equal(result.settleNeurons, 0);
  assert.equal(result.invokeProvider, false);
});

test("expired request with a dispatch marker becomes provider_outcome_unknown", () => {
  const result = planCloudletLifecycle(request({
    leaseValid: false,
    providerDispatched: true
  }), "request_received");
  assert.equal(result.status, "provider_outcome_unknown");
  assert.equal(result.settleNeurons, null);
  assert.equal(result.invokeProvider, false);
});

test("local provider timeout never authorizes zero settlement or a retry", () => {
  const result = planCloudletLifecycle(request({ providerDispatched: true }), "provider_timeout");
  assert.equal(result.status, "provider_outcome_unknown");
  assert.equal(result.settleNeurons, null);
  assert.equal(result.invokeProvider, false);
});

test("unknown provider outcome can resume actual settlement only after candidate and usage are durable", () => {
  const missing = planCloudletLifecycle(request({
    status: "provider_outcome_unknown",
    providerDispatched: true
  }), "provider_result_persisted");
  assert.equal(missing.status, "provider_outcome_unknown");
  assert.equal(missing.action, "reject_unverified_provider_result");

  const recovered = planCloudletLifecycle(request({
    status: "provider_outcome_unknown",
    providerDispatched: true,
    candidateResponseAvailable: true,
    actualNeuronsKnown: true
  }), "provider_result_persisted");
  assert.equal(recovered.status, "settlement_pending");
  assert.equal(recovered.settleNeurons, "stored_actual");
});

test("confirmed provider failure enters release_pending and retries only zero settlement", () => {
  const failure = planCloudletLifecycle(request({
    providerDispatched: true,
    providerTerminalState: "failed_terminal"
  }), "provider_terminal_failure_confirmed");
  assert.equal(failure.status, "release_pending");
  assert.equal(failure.settleNeurons, 0);
  assert.equal(failure.invokeProvider, false);

  const retry = planCloudletLifecycle(request({
    status: "release_pending",
    providerTerminalState: "cancelled_confirmed"
  }), "settlement_failed");
  assert.equal(retry.action, "retry_zero_settlement");
  assert.equal(retry.settleNeurons, 0);
  assert.equal(retry.invokeProvider, false);
});

test("confirmed non-dispatch requires absent marker and not_dispatched terminal evidence", () => {
  const valid = planCloudletLifecycle(request({
    providerTerminalState: "not_dispatched"
  }), "provider_nonexecution_confirmed");
  assert.equal(valid.status, "release_pending");
  assert.equal(valid.settleNeurons, 0);

  const invalid = planCloudletLifecycle(request({
    providerDispatched: true,
    providerTerminalState: "not_dispatched"
  }), "provider_nonexecution_confirmed");
  assert.equal(invalid.action, "reject_unproven_nonexecution");
});

test("settlement retry never invokes provider and completion requires durable candidate", () => {
  const retry = planCloudletLifecycle(request({
    status: "settlement_pending",
    candidateResponseAvailable: true,
    actualNeuronsKnown: true
  }), "settlement_failed");
  assert.equal(retry.action, "retry_actual_settlement");
  assert.equal(retry.invokeProvider, false);

  const completed = planCloudletLifecycle(request({
    status: "settlement_pending",
    candidateResponseAvailable: true,
    actualNeuronsKnown: true
  }), "settlement_confirmed");
  assert.equal(completed.status, "completed");
  assert.equal(completed.invokeProvider, false);
});

test("failed_retryable is claimable only after zero settlement and terminal proof", () => {
  const blocked = planCloudletLifecycle(request({
    status: "failed_retryable",
    providerTerminalState: "failed_terminal",
    reservationSettled: false
  }), "request_received");
  assert.equal(blocked.action, "block_retry_until_zero_settlement");

  const allowed = planCloudletLifecycle(request({
    status: "failed_retryable",
    providerTerminalState: "not_dispatched",
    reservationSettled: true
  }), "request_received");
  assert.equal(allowed.action, "claim_next_attempt");
  assert.equal(allowed.invokeProvider, false);
});

test("completed and terminal requests replay without model execution", () => {
  const completed = planCloudletLifecycle(request({ status: "completed" }), "request_received");
  const denied = planCloudletLifecycle(request({ status: "quota_denied" }), "request_received");
  assert.equal(completed.action, "replay_completed_response");
  assert.equal(denied.action, "replay_terminal_outcome");
  assert.equal(completed.invokeProvider, false);
  assert.equal(denied.invokeProvider, false);
});

test("stale lease holders cannot persist late provider results or settle", () => {
  const staleResult = planCloudletLifecycle(request({
    leaseValid: false,
    providerDispatched: true,
    candidateResponseAvailable: true,
    actualNeuronsKnown: true
  }), "provider_result_persisted");
  assert.equal(staleResult.action, "reject_unverified_provider_result");
  assert.equal(staleResult.status, "processing");
  assert.equal(staleResult.invokeProvider, false);

  const staleSettlement = planCloudletLifecycle(request({
    status: "settlement_pending",
    leaseValid: false,
    candidateResponseAvailable: true,
    actualNeuronsKnown: true
  }), "settlement_confirmed");
  assert.equal(staleSettlement.action, "reject_unexpected_settlement_confirmation");
  assert.equal(staleSettlement.status, "settlement_pending");
});
