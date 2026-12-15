const { test, expect } = require("@playwright/test");

test("premium visual layer loads without changing scanword geometry or companion assets", async ({ page }) => {
  const pageErrors = [];
  const premiumResponse = page.waitForResponse(response => response.url().includes("premium-overhaul.css"));
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto("/");
  const stylesheet = await premiumResponse;
  expect(stylesheet.status()).toBe(200);
  await expect(page.locator("#guestPlay")).toBeVisible({ timeout: 15_000 });
  await page.locator("#guestPlay").click();
  await expect(page.locator("#play-toggle")).toBeVisible();

  const visualState = await page.evaluate(() => ({
    premiumLoaded: [...document.styleSheets].some(sheet => sheet.href?.includes("premium-overhaul.css")),
    cloudScript: [...document.scripts].some(script => script.src.includes("cloud-companion.js")),
    navCount: document.querySelectorAll("#app > .nav button").length,
    homeSurface: getComputedStyle(document.querySelector(".home-hero")).borderRadius,
    gameCss: [...document.styleSheets].find(sheet => sheet.href?.includes("premium-overhaul.css"))?.href || ""
  }));
  expect(visualState.premiumLoaded).toBe(true);
  expect(visualState.cloudScript).toBe(true);
  expect(visualState.navCount).toBe(6);
  expect(visualState.homeSurface).not.toBe("0px");
  expect(visualState.gameCss).toContain("premium-overhaul.css");
  expect(pageErrors).toEqual([]);

  await page.locator("#play-toggle").click();
  await expect(page.locator("#practice")).toBeVisible();
  await page.locator("#practice").click();
  await expect(page.locator(".game-screen .scanword-board")).toBeVisible({ timeout: 60_000 });
  const board = await page.locator(".game-screen .scanword-board").evaluate(node => ({
    columns: getComputedStyle(node).gridTemplateColumns.split(" ").length,
    rows: getComputedStyle(node).gridTemplateRows.split(" ").length,
    children: node.children.length,
    declaredColumns: node.dataset.columns,
    declaredRows: node.dataset.rows
  }));
  expect(board.columns).toBe(8);
  expect(board.rows).toBe(12);
  expect(board.children).toBe(96);
  expect(board.declaredColumns).toBe("8");
  expect(board.declaredRows).toBe("12");
  expect(pageErrors).toEqual([]);
});
