const { test, expect } = require("@playwright/test");

async function enterHome(page) {
  await page.goto("/");
  await expect(page).toHaveTitle(/QQCross/);
  await expect(page.locator("#guestPlay")).toBeVisible({ timeout: 15000 });
  await page.locator("#guestPlay").click();
  await expect(page.locator(".nav button")).toHaveCount(6);
}

async function expectNoOverflow(page) {
  const size = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
    bodyBox: document.body.getBoundingClientRect().width,
    appBox: document.querySelector("#app")?.getBoundingClientRect().width ?? 0
  }));
  // The document width is the browser's actual horizontal-scroll contract.
  // body.scrollWidth can include independently positioned decorative layers
  // even when the viewport/document are correctly clipped.
  expect(size.document, JSON.stringify(size)).toBeLessThanOrEqual(size.viewport + 1);
  expect(size.bodyBox, JSON.stringify(size)).toBeLessThanOrEqual(size.viewport + 1);
  expect(size.appBox, JSON.stringify(size)).toBeLessThanOrEqual(size.viewport + 1);
}

test("unified visual system styles the home screen and keeps six navigation targets usable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await enterHome(page);
  await expect(page.locator('link[href*="premium-system.css"]')).toHaveCount(1);
  await expect(page.locator(".home-hero")).toBeVisible();
  await expect(page.locator(".qq-game-launch-grid")).toBeVisible();
  const nav = await page.locator(".nav").evaluate(node => ({
    buttons: [...node.querySelectorAll("button")].map(button => {
      const r = button.getBoundingClientRect();
      return { width: r.width, height: r.height };
    }),
    radius: getComputedStyle(node).borderTopLeftRadius
  }));
  expect(nav.buttons).toHaveLength(6);
  expect(nav.buttons.every(item => item.width > 0 && item.height >= 49)).toBeTruthy();
  expect(nav.radius).toBe("22px");

  const play = page.locator("#play-toggle");
  await play.evaluate(node => { node.disabled = true; });
  const disabled = await play.evaluate(node => ({
    opacity: getComputedStyle(node).opacity,
    cursor: getComputedStyle(node).cursor,
    boxShadow: getComputedStyle(node).boxShadow
  }));
  expect(disabled.opacity).toBe("0.48");
  expect(disabled.cursor).toBe("not-allowed");
  await play.evaluate(node => { node.disabled = false; });
  await expectNoOverflow(page);
});

test("shop and profile use the same visual component system without losing content", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await enterHome(page);
  await page.locator('.nav button[data-tab="Магазин"]').click();
  await expect(page.locator("#app h2")).toHaveText("Магазин");
  await expect(page.locator(".qq-shop-frames")).toBeVisible();
  await expect(page.locator(".qq-shop-item")).toHaveCount(4);
  await expectNoOverflow(page);

  await page.locator('.nav button[data-tab="Профиль"]').click();
  await expect(page.locator("#app h2")).toHaveText("Профиль");
  await expect(page.locator(".qq-profile-avatar-card")).toBeVisible();
  await expect(page.locator("#qqProgressionStats")).toBeAttached();
  await expectNoOverflow(page);
});

test("scanword retains its exact 8-by-12 board while receiving presentation-only styling", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await enterHome(page);
  await page.locator("#play-toggle").click();
  await expect(page.locator("#practice")).toBeEnabled({ timeout: 60000 });
  await page.locator("#practice").click();
  await expect(page.locator(".scanword-board")).toBeVisible({ timeout: 60000 });
  const board = await page.locator(".scanword-board").evaluate(node => {
    const style = getComputedStyle(node);
    const clue = node.querySelector(".scan-clue");
    return {
      columns: style.gridTemplateColumns.split(" ").length,
      rows: style.gridTemplateRows.split(" ").length,
      dataColumns: Number(node.dataset.columns),
      dataRows: Number(node.dataset.rows),
      clueCount: node.querySelectorAll(".scan-clue").length,
      cellCount: node.querySelectorAll(".scan-cell").length,
      clueBorder: clue ? getComputedStyle(clue).borderColor : ""
    };
  });
  expect(board.columns).toBe(8);
  expect(board.rows).toBe(12);
  expect(board.dataColumns).toBe(8);
  expect(board.dataRows).toBe(12);
  expect(board.cellCount).toBe(96);
  expect(board.clueBorder).not.toBe("");
  await expectNoOverflow(page);
});

test("daily challenges and settings remain readable on narrow mobile screens", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await enterHome(page);
  await page.locator("[data-qq-daily-open]").click();
  await expect(page.locator(".qq-daily-screen")).toBeVisible();
  await expect(page.locator(".qq-daily-hero")).toBeVisible();
  await expect(page.locator(".qq-daily-task")).toHaveCount(2);
  await expectNoOverflow(page);

  await page.locator("#dailyBack").click();
  await page.locator("#qqSettingsGear").click();
  await expect(page.locator("#app h2")).toHaveText("Настройки");
  await expect(page.locator(".qq-settings-section")).toHaveCount(5);
  await expectNoOverflow(page);
});

test("registration screen has a contained mobile layout and usable avatar picker", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await expect(page.locator(".register-screen")).toBeVisible();
  await expect(page.locator(".register-card")).toBeVisible();
  await page.locator("#showSignup").click();
  await expect(page.locator(".avatar-grid")).toBeVisible();
  await expect(page.locator(".avatar-choice").first()).toBeVisible();
  await expectNoOverflow(page);
});


test("premium visual rules do not alter the Cloud entry, companion, or chat surface", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await enterHome(page);
  await page.locator('.nav button[data-tab="Облачко"]').click();
  const entry = page.locator(".screen:has(.qq-cloud-entry) .qq-cloud-entry");
  await expect(entry).toBeVisible();
  const readEntryStyle = () => entry.evaluate(node => {
    const style = getComputedStyle(node);
    return {
      backgroundImage: style.backgroundImage,
      backgroundColor: style.backgroundColor,
      borderColor: style.borderColor,
      borderRadius: style.borderRadius,
      padding: style.padding,
      boxShadow: style.boxShadow,
      color: style.color
    };
  });
  const entryBefore = await readEntryStyle();
  const bodyOverflowBefore = await page.locator("body").evaluate(node => getComputedStyle(node).overflowX);

  const mascot = page.locator("#qq-cloud-companion");
  await expect(mascot).toBeAttached({ timeout: 15000 });
  const readMascotStyle = () => mascot.evaluate(node => {
    const style = getComputedStyle(node);
    return {
      position: style.position,
      width: style.width,
      height: style.height,
      zIndex: style.zIndex,
      animationName: style.animationName,
      transitionProperty: style.transitionProperty,
      filter: style.filter,
      opacity: style.opacity,
      pointerEvents: style.pointerEvents,
      backgroundColor: style.backgroundColor,
      borderTopWidth: style.borderTopWidth,
      boxShadow: style.boxShadow
    };
  });
  const mascotBefore = await readMascotStyle();

  await page.evaluate(() => window.QQCloudCompanion.open());
  const panel = page.locator(".qq-cloud-chat-panel");
  await expect(panel).toBeVisible();
  const panelBefore = await panel.evaluate(node => {
    const style = getComputedStyle(node);
    return {
      position: style.position,
      width: style.width,
      maxHeight: style.maxHeight,
      borderRadius: style.borderRadius,
      backgroundImage: style.backgroundImage,
      boxShadow: style.boxShadow,
      transform: style.transform
    };
  });

  await page.locator('link[href*="premium-system.css"]').evaluate(link => { link.disabled = true; });
  await expect.poll(readEntryStyle).toEqual(entryBefore);
  await expect.poll(readMascotStyle).toEqual(mascotBefore);
  await expect.poll(() => page.locator("body").evaluate(node => getComputedStyle(node).overflowX)).toBe(bodyOverflowBefore);
  const panelAfter = await panel.evaluate(node => {
    const style = getComputedStyle(node);
    return {
      position: style.position,
      width: style.width,
      maxHeight: style.maxHeight,
      borderRadius: style.borderRadius,
      backgroundImage: style.backgroundImage,
      boxShadow: style.boxShadow,
      transform: style.transform
    };
  });
  expect(panelAfter).toEqual(panelBefore);
});

test("game controls stay above the floating companion without changing its layer", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await enterHome(page);
  await page.locator("#play-toggle").click();
  await expect(page.locator("#practice")).toBeEnabled({ timeout: 60000 });
  await page.locator("#practice").click();
  const tools = page.locator(".game-screen .game-tools");
  const mascot = page.locator("#qq-cloud-companion");
  await expect(tools).toBeVisible();
  await expect(mascot).toBeAttached();
  const layers = await page.evaluate(() => ({
    controls: getComputedStyle(document.querySelector(".game-screen .game-tools")).zIndex,
    companion: getComputedStyle(document.querySelector("#qq-cloud-companion")).zIndex,
    controlsPosition: getComputedStyle(document.querySelector(".game-screen .game-tools")).position
  }));
  expect(layers.controlsPosition).toBe("relative");
  expect(Number(layers.controls)).toBeGreaterThan(Number(layers.companion));

  const overlap = await page.evaluate(() => {
    const control = document.querySelector("#endturn");
    const companion = document.querySelector("#qq-cloud-companion");
    const target = control.getBoundingClientRect();
    const current = companion.getBoundingClientRect();
    const x = target.left + target.width / 2;
    const y = target.top + target.height / 2;
    companion.style.transition = "none";
    companion.style.left = (x - current.width / 2) + "px";
    companion.style.top = (y - current.height / 2) + "px";
    const hit = document.elementFromPoint(x, y);
    return {
      controlReceivesHit: hit === control || control.contains(hit),
      hitTag: hit?.tagName || null,
      hitClass: hit?.getAttribute("class") || ""
    };
  });
  expect(overlap.controlReceivesHit, JSON.stringify(overlap)).toBe(true);
});


test("premium surfaces follow the selected palette in dark and light appearance", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    localStorage.setItem("qqcross_theme_v1", "amber");
    localStorage.setItem("qqcross_appearance_mode_v1", "dark");
  });
  await enterHome(page);
  const root = page.locator("html");
  const hero = page.locator(".home-hero");

  await root.evaluate(node => {
    node.dataset.qqTheme = "amber";
    node.dataset.qqMode = "dark";
  });
  const darkPalette = await page.evaluate(() => {
    const resolveToken = token => {
      const probe = document.createElement("span");
      probe.style.color = `var(${token})`;
      document.body.append(probe);
      const value = getComputedStyle(probe).color;
      probe.remove();
      return value;
    };
    return {
      expectedBorder: resolveToken("--qq-theme-border"),
      expectedText: resolveToken("--qq-theme-text"),
      expectedAccent: resolveToken("--qq-theme-accent"),
      heroBorder: getComputedStyle(document.querySelector(".home-hero")).borderTopColor,
      heroText: getComputedStyle(document.querySelector(".home-hero")).color,
      primaryBorder: getComputedStyle(document.querySelector("#play-toggle")).borderTopColor,
      primaryText: getComputedStyle(document.querySelector("#play-toggle")).color
    };
  });
  // Wait for the theme's color transition instead of sampling an intermediate RGB value.
  await expect.poll(() => hero.evaluate(node => getComputedStyle(node).color), { timeout: 2000 }).toBe(darkPalette.expectedText);
  await expect.poll(() => hero.evaluate(node => getComputedStyle(node).borderTopColor), { timeout: 2000 }).toBe(darkPalette.expectedBorder);
  darkPalette.heroBorder = await hero.evaluate(node => getComputedStyle(node).borderTopColor);
  darkPalette.heroText = await hero.evaluate(node => getComputedStyle(node).color);
  expect(darkPalette.heroBorder).toBe(darkPalette.expectedBorder);
  expect(darkPalette.heroText).toBe(darkPalette.expectedText);
  expect(darkPalette.primaryBorder).toBe(darkPalette.expectedAccent);

  await root.evaluate(node => {
    localStorage.setItem("qqcross_appearance_mode_v1", "light");
    node.dataset.qqMode = "light";
  });
  const lightPalette = await page.evaluate(() => {
    const resolveToken = token => {
      const probe = document.createElement("span");
      probe.style.color = `var(${token})`;
      document.body.append(probe);
      const value = getComputedStyle(probe).color;
      probe.remove();
      return value;
    };
    return {
      expectedBorder: resolveToken("--qq-theme-border"),
      expectedText: resolveToken("--qq-theme-text"),
      heroBorder: getComputedStyle(document.querySelector(".home-hero")).borderTopColor,
      primaryText: getComputedStyle(document.querySelector("#play-toggle")).color,
      heroText: getComputedStyle(document.querySelector(".home-hero")).color
    };
  });
  await expect.poll(() => hero.evaluate(node => getComputedStyle(node).color), { timeout: 2000 }).toBe(lightPalette.expectedText);
  await expect.poll(() => hero.evaluate(node => getComputedStyle(node).borderTopColor), { timeout: 2000 }).toBe(lightPalette.expectedBorder);
  lightPalette.heroBorder = await hero.evaluate(node => getComputedStyle(node).borderTopColor);
  lightPalette.heroText = await hero.evaluate(node => getComputedStyle(node).color);
  expect(lightPalette.expectedBorder).not.toBe(darkPalette.expectedBorder);
  expect(lightPalette.heroBorder).toBe(lightPalette.expectedBorder);
  expect(lightPalette.heroText).toBe(lightPalette.expectedText);
  expect(lightPalette.primaryText).toBe("rgb(38, 55, 70)");

  await root.evaluate(node => { node.dataset.qqMode = "dark"; node.dataset.qqTheme = "graphite"; });
  await page.locator("#play-toggle").click();
  await expect(page.locator("#practice")).toBeEnabled({ timeout: 60000 });
  await page.locator("#practice").click();
  const clue = page.locator(".game-screen .scanword-board .scan-clue").first();
  await expect(clue).toBeVisible({ timeout: 60000 });
  const cluePalette = await page.evaluate(() => {
    const rootStyle = getComputedStyle(document.documentElement);
    const clueStyle = getComputedStyle(document.querySelector(".game-screen .scanword-board .scan-clue"));
    const resolveColor = value => {
      const probe = document.createElement("span");
      probe.style.color = value.trim();
      document.body.append(probe);
      const resolved = getComputedStyle(probe).color;
      probe.remove();
      return resolved;
    };
    return {
      expectedBorder: resolveColor(rootStyle.getPropertyValue("--qq-theme-accent")),
      expectedText: resolveColor(rootStyle.getPropertyValue("--qq-theme-text")),
      clueBorder: clueStyle.borderTopColor,
      clueText: clueStyle.color
    };
  });
  expect(cluePalette.clueBorder).toBe(cluePalette.expectedBorder);
  expect(cluePalette.clueText).toBe(cluePalette.expectedText);
});


test("keyboard focus is visible on primary controls and follows the selected theme", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await enterHome(page);
  await page.locator("html").evaluate(node => { node.dataset.qqTheme = "plum"; });
  const focus = await page.locator("#play-toggle").evaluate(node => {
    node.focus({ focusVisible: true });
    const style = getComputedStyle(node);
    const probe = document.createElement("span");
    probe.style.color = "var(--qq-theme-accent)";
    document.body.append(probe);
    const expected = getComputedStyle(probe).color;
    probe.remove();
    return { outlineStyle: style.outlineStyle, outlineWidth: style.outlineWidth, outlineColor: style.outlineColor, expected };
  });
  expect(focus.outlineStyle).toBe("solid");
  expect(focus.outlineWidth).toBe("2px");
  expect(focus.outlineColor).toBe(focus.expected);
  await expectNoOverflow(page);
});

test("custom premium surfaces follow the light theme tokens on home, shop, and daily screens", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    localStorage.setItem("qqcross_theme_v1", "burgundy");
    localStorage.setItem("qqcross_appearance_mode_v1", "light");
  });
  await enterHome(page);
  await page.locator("html").evaluate(node => {
    node.dataset.qqTheme = "burgundy";
    node.dataset.qqMode = "light";
  });

  const expected = await page.evaluate(() => {
    const card = document.createElement("span");
    card.style.background = "var(--qq-theme-card)";
    document.body.append(card);
    const cardBackground = getComputedStyle(card).backgroundImage;
    card.style.background = "var(--qq-theme-panel)";
    const panelBackground = getComputedStyle(card).backgroundImage;
    card.style.color = "var(--qq-theme-text)";
    const text = getComputedStyle(card).color;
    card.remove();
    return { cardBackground, panelBackground, text };
  });
  const assertSurface = async (selector, background) => {
    const surface = page.locator(selector).first();
    await expect(surface).toBeVisible();
    const actual = await surface.evaluate(node => {
      const style = getComputedStyle(node);
      return { background: style.backgroundImage, color: style.color };
    });
    expect(actual.background === background || actual.background.endsWith(`, ${background}`), selector).toBeTruthy();
    expect(actual.color, selector).toBe(expected.text);
  };

  await assertSurface(".home-hero", expected.cardBackground);
  await assertSurface(".qq-daily-profile", expected.cardBackground);
  await assertSurface(".qq-game-launch", expected.cardBackground);

  await page.locator('.nav button[data-tab="Магазин"]').click();
  await assertSurface(".qq-shop-item", expected.cardBackground);

  await page.locator('.nav button[data-tab="Главная"]').click();
  await expect(page.locator("[data-qq-daily-open]")).toBeVisible();
  await page.locator("[data-qq-daily-open]").click();
  await expect(page.locator(".qq-daily-screen")).toBeVisible();
  const streak = page.locator(".qq-daily-streak");
  await expect(streak).toBeVisible();
  const streakBackground = await streak.evaluate(node => getComputedStyle(node).backgroundImage);
  expect(streakBackground).toBe(expected.panelBackground);
  await expectNoOverflow(page);
});
