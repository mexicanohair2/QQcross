const { test, expect } = require("@playwright/test");

test("Cloud mascot opens and closes the integrated companion chat", async ({ page }) => {
  await page.goto("/");
  const artwork = page.locator("#qq-cloud-companion .qq-cloud-svg");
  await expect(artwork).toBeAttached();
  await artwork.click();

  const overlay = page.locator(".qq-cloud-chat-overlay");
  await expect(overlay).toBeVisible();
  await expect(overlay.locator(".qq-quantum-head h2")).toHaveText("Облачко");
  await expect(overlay.locator("#qqQuantumPrompt")).toBeVisible();

  await overlay.locator(".qq-cloud-chat-close").click();
  await expect(overlay).toBeHidden();
});
