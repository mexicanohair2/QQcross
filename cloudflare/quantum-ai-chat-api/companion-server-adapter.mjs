import { prepareCompanionRequest } from "./companion-core.mjs";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Maps a Supabase Auth user returned by the server-side /auth/v1/user check
 * into the pure Companion Core contract.
 *
 * SECURITY: call only with the user object returned by authenticatePlayer()
 * after Supabase Auth has accepted the incoming Bearer token. Never pass a
 * user object, verified marker, or identity derived from request JSON.
 */
export function prepareAuthenticatedCompanionRequest(verifiedUser, body, options = {}) {
  if (!verifiedUser
    || typeof verifiedUser.id !== "string"
    || !UUID_PATTERN.test(verifiedUser.id)
    || verifiedUser.is_anonymous === true
    || !(verifiedUser.email_confirmed_at || verifiedUser.confirmed_at)) {
    return Object.freeze({
      ok: false,
      status: 401,
      error: Object.freeze({
        code: "AUTH_REQUIRED",
        message: "Требуется подтверждённая авторизация."
      })
    });
  }

  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  return prepareCompanionRequest({
    auth: { verified: true, userId: verifiedUser.id },
    message: input.message,
    conversationId: input.conversationId,
    locale: input.locale,
    attachments: input.attachments
  }, options);
}
