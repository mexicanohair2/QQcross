/**
 * QQCross Companion Memory Manager policy.
 *
 * Pure validation only. Persistence, consent checks, ownership checks and
 * deletion must be enforced by the authenticated server endpoint + database RLS.
 * This module never extracts or auto-saves facts from conversation text.
 */

import { CompanionError } from "./companion-core.mjs";

export const MEMORY_CATEGORIES = Object.freeze([
  "communication_preference",
  "game_preference",
  "learning_preference",
  "companion_preference",
]);

const MEMORY_RULES = Object.freeze({
  communication_preference: {
    response_detail: new Set(["concise", "balanced", "detailed"]),
    preferred_hint_level: new Set(["nudge", "direction", "explanation"]),
  },
  game_preference: {
    preferred_surface: new Set(["scanword", "match", "onboarding", "general"]),
  },
  learning_preference: {
    explanation_style: new Set(["example_first", "step_by_step", "short_summary"]),
  },
  companion_preference: {
    tone: new Set(["calm", "neutral", "light"]),
  },
});

const ALLOWED_ACTIONS = new Set(["upsert", "delete", "delete_all"]);

export function validateMemoryCommand(command, { memoryEnabled = false } = {}) {
  if (!command || typeof command !== "object" || Array.isArray(command)) {
    throw new CompanionError("invalid_memory_command", "Некорректная команда памяти.");
  }
  if (!ALLOWED_ACTIONS.has(command.action)) {
    throw new CompanionError("invalid_memory_action", "Неизвестное действие с памятью.");
  }
  if (command.action === "delete_all") {
    return Object.freeze({ action: "delete_all" });
  }
  if (command.action === "delete") {
    if (typeof command.id !== "string" || !isUuid(command.id)) {
      throw new CompanionError("invalid_memory_id", "Некорректный идентификатор записи памяти.");
    }
    return Object.freeze({ action: "delete", id: command.id });
  }
  if (!memoryEnabled) {
    throw new CompanionError("memory_disabled", "Сначала включи память в настройках компаньона.", 403);
  }
  const { category, key, value } = command;
  const rules = MEMORY_RULES[category];
  if (!rules || !Object.hasOwn(rules, key) || typeof value !== "string" || !rules[key].has(value)) {
    throw new CompanionError("memory_value_not_allowed", "Такое значение нельзя сохранить в памяти.");
  }
  return Object.freeze({
    action: "upsert",
    category,
    key,
    value,
    source: "user_explicit",
  });
}

export function canReadMemory({ memoryEnabled = false } = {}) {
  return memoryEnabled === true;
}

export function filterMemoryForPrompt(rows, { memoryEnabled = false } = {}) {
  if (!memoryEnabled || !Array.isArray(rows)) return [];
  return rows.slice(0, 20).flatMap((row) => {
    try {
      const normalized = validateMemoryCommand({
        action: "upsert",
        category: row?.category,
        key: row?.memory_key,
        value: row?.memory_value,
      }, { memoryEnabled: true });
      if (row?.source !== "user_explicit") return [];
      return [{
        category: normalized.category,
        key: normalized.key,
        value: normalized.value,
      }];
    } catch {
      return [];
    }
  });
}

function isUuid(value) {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
