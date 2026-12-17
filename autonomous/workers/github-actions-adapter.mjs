const SAFE_REF = /^[A-Za-z0-9._/-]{1,255}$/;
const SAFE_INPUT_KEY = /^[A-Za-z_][A-Za-z0-9_-]{0,63}$/;
const PROTECTED_REFS = new Set(["main", "master", "production", "prod"]);

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validateInputs(inputs) {
  if (!isRecord(inputs)) throw new TypeError("inputs must be a plain object");
  const entries = Object.entries(inputs);
  if (entries.length > 10) throw new RangeError("GitHub workflow_dispatch accepts at most 10 inputs");
  for (const [key, value] of entries) {
    if (!SAFE_INPUT_KEY.test(key)) throw new TypeError(`invalid workflow input name: ${key}`);
    if (typeof value !== "string" || value.length > 256) throw new TypeError(`workflow input ${key} must be a string up to 256 characters`);
  }
  return inputs;
}

export function createGitHubActionsAdapter({ owner, repo, token, allowedWorkflows, fetchImpl = globalThis.fetch } = {}) {
  if (typeof owner !== "string" || !/^[A-Za-z0-9_.-]+$/.test(owner)) throw new TypeError("owner is invalid");
  if (typeof repo !== "string" || !/^[A-Za-z0-9_.-]+$/.test(repo)) throw new TypeError("repo is invalid");
  if (typeof token !== "string" || token.trim().length < 20) throw new TypeError("token must be provided by a trusted server-side secret");
  if (!Array.isArray(allowedWorkflows) || allowedWorkflows.length === 0 || allowedWorkflows.some(x => typeof x !== "string" || !x.trim())) {
    throw new TypeError("allowedWorkflows must be a non-empty allowlist");
  }
  if (typeof fetchImpl !== "function") throw new TypeError("fetchImpl must be a function");
  const allowlist = new Set(allowedWorkflows);

  return Object.freeze({
    async dispatch({ workflowId, ref, inputs = {} } = {}) {
      const id = String(workflowId ?? "");
      if (!allowlist.has(id)) throw new Error("workflow is not in the configured allowlist");
      if (typeof ref !== "string" || !SAFE_REF.test(ref) || ref.startsWith("/") || ref.endsWith("/") || ref.includes("..") || ref.includes("//")) {
        throw new TypeError("ref must be a valid branch or tag name");
      }
      if (PROTECTED_REFS.has(ref.toLowerCase())) {
        throw new Error("dispatch to protected production refs is prohibited");
      }
      const safeInputs = validateInputs(inputs);
      const response = await fetchImpl(
        `https://api.github.com/repos/${owner}/${repo}/actions/workflows/${encodeURIComponent(id)}/dispatches`,
        {
          method: "POST",
          headers: {
            Accept: "application/vnd.github+json",
            Authorization: `Bearer ${token}`,
            "X-GitHub-Api-Version": "2022-11-28",
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ ref, inputs: safeInputs })
        }
      );
      if (!response.ok) {
        let message = "";
        try {
          const body = await response.json();
          if (typeof body?.message === "string") message = body.message.slice(0, 300);
        } catch { /* Do not echo arbitrary response bodies or credentials. */ }
        const error = new Error(`GitHub workflow dispatch failed (HTTP ${response.status})${message ? `: ${message}` : ""}`);
        error.status = response.status;
        throw error;
      }
      return Object.freeze({ accepted: true, status: response.status, workflowId: id, ref });
    }
  });
}
