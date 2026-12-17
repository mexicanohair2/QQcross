import { validateAuditEvent } from "./event-store.mjs";

function normalizeBaseUrl(value) {
  let url;
  try { url = new URL(value); } catch { throw new TypeError("supabaseUrl must be a valid HTTPS URL"); }
  if (url.protocol !== "https:" && url.hostname !== "localhost" && url.hostname !== "127.0.0.1") {
    throw new TypeError("supabaseUrl must use HTTPS");
  }
  return url.origin;
}

export function createSupabaseEventStore({ supabaseUrl, serviceRoleKey, fetchImpl = globalThis.fetch } = {}) {
  const baseUrl = normalizeBaseUrl(supabaseUrl);
  if (typeof serviceRoleKey !== "string" || serviceRoleKey.trim().length < 20) {
    throw new TypeError("serviceRoleKey must be supplied by a trusted server-side secret");
  }
  if (typeof fetchImpl !== "function") throw new TypeError("fetchImpl must be a function");

  async function rpc(name, args) {
    const response = await fetchImpl(`${baseUrl}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      body: JSON.stringify(args)
    });
    const body = await response.text();
    let data = null;
    if (body) {
      try { data = JSON.parse(body); } catch { throw new Error(`Supabase RPC ${name} returned invalid JSON (HTTP ${response.status})`); }
    }
    if (!response.ok) {
      const message = typeof data?.message === "string" ? data.message : `HTTP ${response.status}`;
      const error = new Error(`Supabase RPC ${name} failed: ${message.slice(0, 500)}`);
      error.status = response.status;
      error.code = typeof data?.code === "string" ? data.code : null;
      throw error;
    }
    return data;
  }

  return Object.freeze({
    async append(event) {
      const errors = validateAuditEvent(event);
      if (errors.length) {
        const error = new TypeError(`Invalid audit event: ${errors.join("; ")}`);
        error.validationErrors = errors;
        throw error;
      }
      return rpc("qqcross_autonomous_append_event", { p_event: event });
    },
    async read({ afterSequence = 0, limit = 200 } = {}) {
      if (!Number.isSafeInteger(afterSequence) || afterSequence < 0) throw new RangeError("afterSequence must be a non-negative safe integer");
      if (!Number.isInteger(limit) || limit < 1 || limit > 500) throw new RangeError("limit must be an integer from 1 to 500");
      return rpc("qqcross_autonomous_read_state", { p_after_sequence: afterSequence, p_limit: limit });
    }
  });
}
