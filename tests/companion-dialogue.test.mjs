import test from "node:test";
import assert from "node:assert/strict";
import { createDialogueManager } from "../supabase/functions/_shared/companion-dialogue.mjs";

test("Dialogue Manager sends a normalized prompt to the selected adapter", async () => {
  let captured;
  const manager = createDialogueManager({
    adapter: {
      async generate(input) {
        captured = input;
        return { text: "Подумай о значении слова.", suggestions: [] };
      },
    },
  });
  const result = await manager.reply({
    request: {
      message: "Подскажи",
      surface: "scanword",
      hint_level: "direction",
    },
    history: [{ role: "user", content: "Предыдущий вопрос" }],
    context: { games_played: 3, answer: "НЕ ДОЛЖЕН ПОПАСТЬ" },
  });
  assert.equal(result.text, "Подумай о значении слова.");
  assert.equal(captured.messages.at(-1).content, "Подскажи");
  assert.match(captured.systemPolicy, /scanword/);
  assert.match(captured.systemPolicy, /direction/);
  assert.doesNotMatch(captured.systemPolicy, /НЕ ДОЛЖЕН ПОПАСТЬ/);
  assert.equal(captured.outputSchemaVersion, 1);
});

test("Dialogue Manager rejects missing adapters and unvalidated request shapes", async () => {
  assert.throws(() => createDialogueManager(), /adapter is required/i);
  const manager = createDialogueManager({
    adapter: { async generate() { return { text: "ok" }; } },
  });
  await assert.rejects(() => manager.reply({ request: { message: 4 } }));
});

test("Dialogue Manager rejects malformed model output", async () => {
  const manager = createDialogueManager({
    adapter: { async generate() { return { text: "" }; } },
  });
  await assert.rejects(() => manager.reply({
    request: { message: "Привет", surface: "general", hint_level: "nudge" },
  }), /пустой или слишком длинный ответ/i);
});
