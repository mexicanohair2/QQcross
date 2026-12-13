const { test, expect } = require("@playwright/test");

test("Cloud mascot treats a stroke as play and opens the input only on a double tap", async ({ page }) => {
  await page.goto("/");
  const mascot = page.locator("#qq-cloud-companion .qq-cloud-svg");
  const overlay = page.locator(".qq-cloud-chat-overlay");
  await expect(mascot).toBeVisible();
  const bounds = await mascot.boundingBox();
  expect(bounds).not.toBeNull();
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 18, y + 12, { steps: 2 });
  await page.mouse.up();
  await expect(overlay).toBeHidden();
  const movedBounds = await mascot.boundingBox();
  const mx = movedBounds.x + movedBounds.width / 2;
  const my = movedBounds.y + movedBounds.height / 2;
  await page.mouse.move(mx, my);
  await page.mouse.down();
  await page.mouse.move(mx + 70, my + 35, { steps: 3 });
  await page.mouse.up();
  await expect(mascot).toHaveClass(/is-spun/);
  await expect(overlay).toBeHidden();
  await mascot.click();
  await expect(overlay).toBeHidden();
  await mascot.dblclick();
  await expect(overlay).toBeVisible();
});
 

test("Cloud mascot opens a connected companion with memory and search shortcuts", async ({ page }) => {
  let capturedChatBody = null;
  await page.route("https://quantum-ai-chat-api.qq-ai-cloud.workers.dev/**", async route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/health") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    }
    if (url.pathname === "/api/chat" && route.request().method() === "POST") {
      capturedChatBody = route.request().postDataJSON();
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ reply: "Помню твои предпочтения.", sources: [], quota: { used: 1, reserved: 0, remaining: 9999, limit: 10000 } }) });
    }
    if (url.pathname === "/api/balance") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ quota: { used: 0, reserved: 0, remaining: 10000, limit: 10000, resetsAt: "2026-12-13T00:00:00Z" } })
      });
    }
    return route.fulfill({ status: 404, body: "Not found" });
  });

  await page.goto("/");
  await page.evaluate(() => {
    const user = { id: "8b90b6c7-1e36-4fd5-8a6c-123456789012", email: "cloud-test@example.com", email_confirmed_at: "2026-12-13T00:00:00Z" };
    const session = { access_token: "test-session-token", user };
    const preferenceRow = { memory_enabled: false, learned_preferences: [{ type: "unrelated_preference", value: "keep" }] };
    window.__cloudMemoryWrites = [];
    window.__cloudPreferences = preferenceRow;
    const query = {
      select() { return this; },
      eq() { return this; },
      async maybeSingle() { return { data: preferenceRow, error: null }; },
      async upsert(payload) { Object.assign(preferenceRow, payload); window.__cloudMemoryWrites.push(payload); return { data: preferenceRow, error: null }; }
    };
    const supabase = {
      auth: { async getSession() { return { data: { session }, error: null }; } },
      from(table) { if (table !== "qq_ai_preferences") throw new Error("Unexpected table"); return query; }
    };
    window.QQCloudCompanion.setContext({ supabase, userId: user.id });
  });

  const mascot = page.locator("#qq-cloud-companion .qq-cloud-svg");
  const overlay = page.locator(".qq-cloud-chat-overlay");
  await mascot.click();
  await expect(overlay).toBeHidden();
  await mascot.dblclick();
  await expect(overlay).toBeVisible();
  await expect(overlay.locator(".qq-quantum-head h2")).toHaveText("Облачко");
  await expect(overlay.locator("#qqQuantumStatus")).toHaveText("В сети");
  await expect(overlay.locator("#qqQuantumPrompt")).toBeEnabled();

  await overlay.locator(".qq-cloud-memory summary").click();
  await expect(overlay.locator("#qqQuantumMemorySync")).not.toBeChecked();
  await overlay.locator("#qqQuantumMemorySync").check();
  await expect(overlay.locator("#qqQuantumMemorySync")).toBeChecked();
  await expect(overlay.locator("#qqQuantumMemorySync")).toBeEnabled();
  await overlay.locator("#qqQuantumMemory").fill("Предпочитаю короткие объяснения.");
  await overlay.locator("#qqQuantumSaveMemory").click();
  await expect(overlay.locator("#qqQuantumMemoryStatus")).toContainText("синхронизирована");
  const cloudWrite = await page.evaluate(() => window.__cloudMemoryWrites.at(-1));
  expect(cloudWrite.memory_enabled).toBe(true);
  expect(cloudWrite.learned_preferences.find(item => item.type === "qqcross_companion_note").text).toBe("Предпочитаю короткие объяснения.");
  expect(cloudWrite.learned_preferences.some(item => item.type === "unrelated_preference")).toBe(true);
  const saved = await page.evaluate(() => localStorage.getItem("qqcross.cloud.memory.v1.8b90b6c7-1e36-4fd5-8a6c-123456789012"));
  expect(saved).toBe("Предпочитаю короткие объяснения.");

  await expect(overlay.locator("#qqQuantumVoice")).toBeVisible();
  await overlay.locator("#qqQuantumWiki").click();
  await expect(overlay.locator("#qqQuantumPrompt")).toHaveValue(/Википедии/);
  await overlay.locator("#qqQuantumPrompt").fill("Что ты помнишь?");
  await overlay.locator("#qqQuantumSend").click();
  await expect(overlay.locator(".qq-quantum-message.is-assistant").last()).toContainText("Помню твои предпочтения.");
  await expect(overlay).toBeHidden();
  const replyBubble = page.locator("#qq-cloud-reply");
  await expect(replyBubble).toBeVisible();
  const firstTypedFrame = await replyBubble.locator(".qq-cloud-reply-text").textContent();
  expect(firstTypedFrame.length).toBeLessThan("Помню твои предпочтения.".length);
  await expect(replyBubble).toContainText("Помню твои предпочтения.");
  expect(capturedChatBody.messages[0].content).toContain("Предпочитаю короткие объяснения.");
  await page.locator("#qq-cloud-companion .qq-cloud-svg").dblclick();
  await expect(overlay).toBeVisible();
  await overlay.locator("#qqQuantumMemorySync").uncheck();
  await expect(overlay.locator("#qqQuantumMemorySync")).not.toBeChecked();
  await expect(overlay.locator("#qqQuantumMemorySync")).toBeEnabled();
  await overlay.locator("#qqQuantumClearMemory").click();
  await expect(overlay.locator("#qqQuantumMemoryStatus")).toHaveText("Память очищена.");
  const cleared = await page.evaluate(() => localStorage.getItem("qqcross.cloud.memory.v1.8b90b6c7-1e36-4fd5-8a6c-123456789012"));
  expect(cleared).toBeNull();
  const cloudCleared = await page.evaluate(() => window.__cloudPreferences.learned_preferences);
  expect(cloudCleared).toEqual([{ type: "unrelated_preference", value: "keep" }]);
  await overlay.locator(".qq-cloud-chat-close").click();
  await expect(overlay).toBeHidden();
});
