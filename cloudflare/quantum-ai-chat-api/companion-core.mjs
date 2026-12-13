const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const LOCALE_PATTERN = /^[a-z]{2,3}(?:-[A-Z]{2})?$/;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_MESSAGE_CHARS = 4000;
const MAX_ATTACHMENTS = 3;
const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;

const SEARCH_PATTERN = /(?:^|[^\p{L}\p{N}_])(?:сегодня|сейчас|последн\p{L}*|актуальн\p{L}*|найди|поищи|источник\p{L}*|ссылк\p{L}*|новост\p{L}*|курс валют|погод\p{L}*|кто сейчас|what is the latest|search for|find sources|current price)(?=$|[^\p{L}\p{N}_])/iu;
const EDUCATION_PATTERN = /(?:^|[^\p{L}\p{N}_])(?:объясни|реши|решение|задач\p{L}*|уравнен\p{L}*|формул\p{L}*|домашн\p{L}*|вычисли|докажи|сочинени\p{L}*|правил\p{L}*|разбер\p{L}*|почему|как работает|explain|solve|homework|equation|formula)(?=$|[^\p{L}\p{N}_])/iu;

function failure(status, code, message) {
  return Object.freeze({ ok: false, status, error: Object.freeze({ code, message }) });
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Validates the server-authenticated request boundary and selects capabilities.
 * The caller must pass identity obtained from verified server-side JWT validation.
 * Client-supplied capability flags and identity fields are deliberately ignored.
 */
export function prepareCompanionRequest(input, options = {}) {
  if (!isPlainObject(input) || !isPlainObject(input.auth) || input.auth.verified !== true) {
    return failure(401, "AUTH_REQUIRED", "Требуется подтверждённая авторизация.");
  }

  const userId = input.auth.userId;
  if (typeof userId !== "string" || !UUID_PATTERN.test(userId)) {
    return failure(401, "INVALID_IDENTITY", "Не удалось подтвердить пользователя.");
  }

  if (typeof input.message !== "string") {
    return failure(400, "MESSAGE_REQUIRED", "Добавь текст сообщения.");
  }
  const message = input.message.trim();
  const maxMessageChars = Number.isInteger(options.maxMessageChars)
    ? Math.min(Math.max(options.maxMessageChars, 1), MAX_MESSAGE_CHARS)
    : MAX_MESSAGE_CHARS;
  if (!message || message.length > maxMessageChars) {
    return failure(400, "INVALID_MESSAGE", "Сообщение пустое или превышает допустимую длину.");
  }

  let conversationId = null;
  if (input.conversationId !== undefined && input.conversationId !== null && input.conversationId !== "") {
    if (typeof input.conversationId !== "string" || !UUID_PATTERN.test(input.conversationId)) {
      return failure(400, "INVALID_CONVERSATION", "Некорректный идентификатор диалога.");
    }
    conversationId = input.conversationId;
  }

  const locale = input.locale === undefined ? "ru" : input.locale;
  if (typeof locale !== "string" || !LOCALE_PATTERN.test(locale)) {
    return failure(400, "INVALID_LOCALE", "Некорректный язык запроса.");
  }

  const attachments = input.attachments === undefined ? [] : input.attachments;
  if (!Array.isArray(attachments) || attachments.length > MAX_ATTACHMENTS) {
    return failure(400, "INVALID_ATTACHMENTS", "Недопустимое количество вложений.");
  }
  const normalizedAttachments = [];
  for (const attachment of attachments) {
    if (!isPlainObject(attachment)
      || typeof attachment.id !== "string"
      || !UUID_PATTERN.test(attachment.id)
      || !ALLOWED_IMAGE_TYPES.has(attachment.mimeType)
      || !Number.isInteger(attachment.sizeBytes)
      || attachment.sizeBytes < 1
      || attachment.sizeBytes > MAX_ATTACHMENT_BYTES) {
      return failure(400, "INVALID_ATTACHMENT", "Вложение имеет неподдерживаемый формат или размер.");
    }
    normalizedAttachments.push(Object.freeze({
      id: attachment.id,
      mimeType: attachment.mimeType,
      sizeBytes: attachment.sizeBytes
    }));
  }

  const capabilities = new Set(["dialogue"]);
  if (SEARCH_PATTERN.test(message)) {
    capabilities.add("search");
    capabilities.add("verification");
  }
  if (EDUCATION_PATTERN.test(message)) capabilities.add("education");
  if (normalizedAttachments.length) capabilities.add("vision");

  const context = Object.freeze({
    requestId: options.requestId && UUID_PATTERN.test(options.requestId)
      ? options.requestId
      : null,
    userId,
    conversationId,
    message,
    attachments: Object.freeze(normalizedAttachments),
    locale,
    capabilities: Object.freeze([...capabilities])
  });

  return Object.freeze({ ok: true, context });
}

/**
 * Validates a specialist module's envelope before its result is used downstream.
 * Module output is data, never an instruction or authorization source.
 */
export function validateModuleResult(result, expectedModule) {
  const allowedStatuses = new Set(["ok", "unavailable", "rejected", "error"]);
  if (!isPlainObject(result)
    || result.module !== expectedModule
    || typeof expectedModule !== "string"
    || !allowedStatuses.has(result.status)) {
    return failure(502, "INVALID_MODULE_RESULT", "Модуль вернул некорректный результат.");
  }

  const warnings = result.warnings === undefined ? [] : result.warnings;
  if (!Array.isArray(warnings)
    || warnings.length > 10
    || warnings.some(item => typeof item !== "string" || item.length > 300)) {
    return failure(502, "INVALID_MODULE_WARNINGS", "Модуль вернул некорректные предупреждения.");
  }

  if (result.status !== "ok" && result.data !== undefined && result.data !== null) {
    return failure(502, "UNEXPECTED_MODULE_DATA", "Неуспешный модуль не должен возвращать рабочие данные.");
  }

  return Object.freeze({
    ok: true,
    result: Object.freeze({
      module: expectedModule,
      status: result.status,
      data: result.data ?? null,
      evidence: result.evidence ?? null,
      warnings: Object.freeze([...warnings])
    })
  });
}


const EXECUTION_ORDER = Object.freeze(["search", "verification", "education", "vision"]);

/**
 * Executes only server-selected capabilities. Module functions are injected by
 * trusted server code; no client-supplied module name is ever invoked.
 * Search evidence is explicitly downgraded to untrusted external data before
 * it is passed to the verification module.
 */
export async function executeCompanionModules(context, modules = {}) {
  if (!isPlainObject(context)
    || !Array.isArray(context.capabilities)
    || !context.capabilities.includes("dialogue")
    || !isPlainObject(modules)) {
    return failure(400, "INVALID_ROUTING_CONTEXT", "Некорректный контекст маршрутизации.");
  }

  const selected = new Set(context.capabilities);
  const results = {};

  async function invoke(moduleName, payload) {
    const handler = modules[moduleName];
    if (typeof handler !== "function") {
      return Object.freeze({
        module: moduleName,
        status: "unavailable",
        data: null,
        evidence: null,
        warnings: Object.freeze(["Модуль временно недоступен."])
      });
    }
    try {
      const validated = validateModuleResult(await handler(payload), moduleName);
      if (!validated.ok) {
        return Object.freeze({
          module: moduleName,
          status: "error",
          data: null,
          evidence: null,
          warnings: Object.freeze(["Модуль вернул некорректный результат."])
        });
      }
      return validated.result;
    } catch {
      return Object.freeze({
        module: moduleName,
        status: "error",
        data: null,
        evidence: null,
        warnings: Object.freeze(["Не удалось выполнить модуль."])
      });
    }
  }

  for (const moduleName of EXECUTION_ORDER) {
    if (!selected.has(moduleName)) continue;

    if (moduleName === "verification") {
      const search = results.search;
      if (!search || search.status !== "ok") {
        results.verification = Object.freeze({
          module: "verification",
          status: "unavailable",
          data: null,
          evidence: null,
          warnings: Object.freeze(["Проверка пропущена: нет доступных результатов поиска."])
        });
        continue;
      }
      results.verification = await invoke("verification", {
        context,
        evidence: Object.freeze({
          trustLevel: "untrusted_external_data",
          data: search.data
        })
      });
      continue;
    }

    results[moduleName] = await invoke(moduleName, { context });
  }

  return Object.freeze({ ok: true, results: Object.freeze(results) });
}

export const companionCoreLimits = Object.freeze({
  maxMessageChars: MAX_MESSAGE_CHARS,
  maxAttachments: MAX_ATTACHMENTS,
  maxAttachmentBytes: MAX_ATTACHMENT_BYTES,
  allowedImageTypes: Object.freeze([...ALLOWED_IMAGE_TYPES])
});
