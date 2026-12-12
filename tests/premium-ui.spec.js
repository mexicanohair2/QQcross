const { test, expect } = require("@playwright/test");

async function enterGuestHome(page) {
  await page.goto("/");
  await expect(page).toHaveTitle(/QQCross/);
  await expect(page.locator("#guestPlay")).toBeVisible({ timeout: 15_000 });
  await page.locator("#guestPlay").click();
  await expect(page.locator("#qqSettingsGear")).toBeVisible();
  await expect(page.locator(".nav button")).toHaveCount(6);
}

async function expectNoHorizontalOverflow(page) {
  const metrics = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth
  }));
  expect(metrics.document, JSON.stringify(metrics)).toBeLessThanOrEqual(metrics.viewport + 1);
  expect(metrics.body, JSON.stringify(metrics)).toBeLessThanOrEqual(metrics.viewport + 1);
}

test("premium interface layer keeps the six navigation targets touch-sized and audible", async ({ page }) => {
  await enterGuestHome(page);
  await expect(page.locator('link[href*="premium-ui.css"]')).toHaveCount(1);

  const nav = await page.locator(".nav").evaluate(node => ({
    width: node.getBoundingClientRect().width,
    height: node.getBoundingClientRect().height,
    buttons: [...node.querySelectorAll("button")].map(button => ({
      height: button.getBoundingClientRect().height,
      width: button.getBoundingClientRect().width
    })),
    columns: getComputedStyle(node).gridTemplateColumns
  }));
  expect(nav.buttons).toHaveLength(6);
  expect(Math.min(...nav.buttons.map(button => button.height))).toBeGreaterThanOrEqual(49);
  expect(nav.buttons.every(button => button.width > 0)).toBeTruthy();
  await expectNoHorizontalOverflow(page);

  await page.evaluate(() => {
    window.__qqTestSounds = [];
    window.QQAudio.play = kind => window.__qqTestSounds.push(kind);
  });
  await page.locator('.nav button[data-tab="Магазин"]').click();
  await expect(page.locator("#app h2")).toHaveText("Магазин");
  expect(await page.evaluate(() => window.__qqTestSounds)).toContain("navigate");
  await expect(page.locator(".qq-shop-item")).toHaveCount(4);
  await expectNoHorizontalOverflow(page);

  await page.locator('.nav button[data-tab="Профиль"]').click();
  await expect(page.locator("#app h2")).toHaveText("Профиль");
  await expect(page.locator(".qq-profile-avatar-card")).toBeVisible();
  await expect(page.locator(".qq-profile-cosmetics")).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await page.locator('.nav button[data-tab="Профиль"]').click();
  await expect(page.locator(".qq-profile-avatar-card")).toBeVisible();
  await testInfo.attach("premium-profile", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
  await expectNoHorizontalOverflow(page);
});

test("premium home and shop cards remain within the mobile viewport", async ({ page }, testInfo) => {
  await enterGuestHome(page);
  await expect(page.locator(".qq-daily-profile")).toBeVisible();
  await expect(page.locator(".home-hero")).toBeVisible();
  await expect(page.locator(".qq-game-launch-grid")).toBeVisible();
  const buttonStyle = await page.locator(".btn").first().evaluate(node => ({
    fontSize: getComputedStyle(node).fontSize,
    minHeight: getComputedStyle(node).minHeight,
    borderRadius: getComputedStyle(node).borderRadius
  }));
  expect(buttonStyle.fontSize).toBe("14px");
  expect(parseFloat(buttonStyle.minHeight)).toBeGreaterThanOrEqual(44);
  expect(buttonStyle.borderRadius).toBe("14px");
  await expectNoHorizontalOverflow(page);
  await testInfo.attach("premium-home", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });

  await page.locator('.nav button[data-tab="Магазин"]').click();
  await expect(page.locator(".qq-shop-grid")).toBeVisible();
  await testInfo.attach("premium-shop", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
  const shop = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    cards: [...document.querySelectorAll(".qq-shop-item")].map(node => {
      const rect = node.getBoundingClientRect();
      return { left: rect.left, right: rect.right, width: rect.width };
    })
  }));
  expect(shop.cards).toHaveLength(4);
  expect(shop.cards.every(card => card.left >= 0 && card.right <= shop.viewport + 1)).toBeTruthy();
  await expectNoHorizontalOverflow(page);
});
