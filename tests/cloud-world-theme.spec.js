const { test, expect } = require("@playwright/test");

test("Cloud World dark palette does not override the independent light appearance mode", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("qqcross_theme_v1", "burgundy");
    localStorage.setItem("qqcross_appearance_mode_v1", "light");
  });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-qq-theme", "burgundy");
  await expect(page.locator("html")).toHaveAttribute("data-qq-mode", "light");
  await expect(page.locator("#guestPlay")).toBeVisible({ timeout: 15000 });
  await page.locator("#guestPlay").click();

  const colors = await page.evaluate(() => {
    const probe = document.createElement("div");
    probe.innerHTML = `
      <section class="card" id="cloud-theme-card">Card</section>
      <section class="hero" id="cloud-theme-hero">Hero</section>
      <section class="clue-popup" id="cloud-theme-popup">Clue</section>
      <input class="input" id="cloud-theme-input" value="Light appearance">
      <nav class="nav" id="cloud-theme-nav"><button>Navigation</button></nav>
      <button class="btn primary" id="cloud-theme-button">Primary</button>
      <span class="pill" id="cloud-theme-pill">Pill</span>
      <div class="scanword-board">
        <div class="scan-cell cell" id="cloud-theme-cell">A</div>
        <div class="scan-cell scan-clue" id="cloud-theme-clue">?</div>
      </div>
    `;
    const expectedTextProbe = document.createElement("span");
    expectedTextProbe.style.color = "var(--qq-theme-text)";
    probe.append(expectedTextProbe);
    document.body.append(probe);
    const expectedText = getComputedStyle(expectedTextProbe).color;
    const read = selector => {
      const node = document.querySelector(selector);
      const style = getComputedStyle(node);
      return { background: style.background, color: style.color };
    };
    return {
      surfaces: {
        card: read("#cloud-theme-card"),
        hero: read("#cloud-theme-hero"),
        popup: read("#cloud-theme-popup"),
        input: read("#cloud-theme-input"),
        nav: read("#cloud-theme-nav"),
        button: read("#cloud-theme-button"),
        pill: read("#cloud-theme-pill"),
        cell: read("#cloud-theme-cell"),
        clue: read("#cloud-theme-clue")
      },
      expectedText
    };
  });

  for (const surface of Object.values(colors.surfaces)) {
    expect(surface.background).not.toContain("64, 43, 78");
    expect(surface.background).not.toContain("25, 17, 34");
    expect(surface.color).not.toBe("rgb(248, 240, 251)");
  }
  expect(colors.surfaces.card.color).toBe(colors.expectedText);
  expect(colors.surfaces.input.color).toBe(colors.expectedText);
});

test("Cloud World burgundy dark appearance keeps its dark palette", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("qqcross_theme_v1", "burgundy");
    localStorage.setItem("qqcross_appearance_mode_v1", "dark");
  });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-qq-theme", "burgundy");
  await expect(page.locator("html")).toHaveAttribute("data-qq-mode", "dark");
  await expect(page.locator("#guestPlay")).toBeVisible({ timeout: 15000 });
  await page.locator("#guestPlay").click();

  const colors = await page.evaluate(() => {
    const probe = document.createElement("div");
    probe.innerHTML = `
      <section class="card" id="cloud-dark-card">Card</section>
      <input class="input" id="cloud-dark-input" value="Dark appearance">
      <nav class="nav" id="cloud-dark-nav"></nav>
    `;
    document.body.append(probe);
    const read = selector => {
      const style = getComputedStyle(document.querySelector(selector));
      return { background: style.background, color: style.color };
    };
    return {
      card: read("#cloud-dark-card"),
      input: read("#cloud-dark-input"),
      nav: read("#cloud-dark-nav")
    };
  });

  expect(colors.card.background).toContain("64, 43, 78");
  expect(colors.card.color).toBe("rgb(248, 240, 251)");
  expect(colors.input.background).toContain("22, 14, 30");
  expect(colors.nav.background).toContain("25, 17, 34");
});
