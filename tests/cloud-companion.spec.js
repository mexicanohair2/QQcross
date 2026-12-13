const { test, expect } = require("@playwright/test");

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
    const supabase = { auth: { async getSession() { return { data: { session }, error: null }; } } };
    window.QQCloudCompanion.setContext({ supabase, userId: user.id });
  });

  await page.locator("#qq-cloud-companion .qq-cloud-svg").click();
  const overlay = page.locator(".qq-cloud-chat-overlay");
  await expect(overlay).toBeVisible();
  await expect(overlay.locator(".qq-quantum-head h2")).toHaveText("Облачко");
  await expect(overlay.locator("#qqQuantumStatus")).toHaveText("В сети");
  await expect(overlay.locator("#qqQuantumPrompt")).toBeEnabled();

  await overlay.locator(".qq-cloud-memory summary").click();
  await overlay.locator("#qqQuantumMemory").fill("Предпочитаю короткие объяснения.");
  await overlay.locator("#qqQuantumSaveMemory").click();
  const saved = await page.evaluate(() => localStorage.getItem("qqcross.cloud.memory.v1.8b90b6c7-1e36-4fd5-8a6c-123456789012"));
  expect(saved).toBe("Предпочитаю короткие объяснения.");

  await expect(overlay.locator("#qqQuantumVoice")).toBeVisible();
  await overlay.locator("#qqQuantumWiki").click();
  await expect(overlay.locator("#qqQuantumPrompt")).toHaveValue(/Википедии/);
  await overlay.locator("#qqQuantumPrompt").fill("Что ты помнишь?");
  await overlay.locator("#qqQuantumSend").click();
  await expect(overlay.locator(".qq-quantum-message.is-assistant").last()).toContainText("Помню твои предпочтения.");
  expect(capturedChatBody.messages[0].content).toContain("Предпочитаю короткие объяснения.");
  await overlay.locator("#qqQuantumClearMemory").click();
  const cleared = await page.evaluate(() => localStorage.getItem("qqcross.cloud.memory.v1.8b90b6c7-1e36-4fd5-8a6c-123456789012"));
  expect(cleared).toBeNull();
  await overlay.locator(".qq-cloud-chat-close").click();
  await expect(overlay).toBeHidden();
});
