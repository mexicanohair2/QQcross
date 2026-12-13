/**
 * QQCross Companion Dialogue Manager.
 *
 * Orchestrates trusted server-loaded context/history and the configured model
 * adapter. This module has no database or HTTP access; callers must authorize
 * and load every input before invoking it.
 */

import {
  buildCompanionMessages,
  validateModelResult,
} from "./companion-core.mjs";

export function createDialogueManager({
  adapter,
  maxOutputTokens = 500,
  timeoutMs = 25_000,
} = {}) {
  if (!adapter || typeof adapter.generate !== "function") {
    throw new TypeError("A Companion model adapter is required.");
  }

  return Object.freeze({
    async reply({ request, history = [], context = {} }) {
      if (!request || typeof request.message !== "string") {
        throw new TypeError("A validated Companion request is required.");
      }
      const prompt = buildCompanionMessages({
        message: request.message,
        history,
        context,
        surface: request.surface,
        hintLevel: request.hint_level,
      });
      const result = await adapter.generate({
        ...prompt,
        context,
        outputSchemaVersion: 1,
        maxOutputTokens,
        timeoutMs,
      });
      return validateModelResult(result);
    },
  });
}
