const { test, expect } = require("@playwright/test");

test("Cloud World dark styling leaves the light theme surfaces intact", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("qqcross_theme_v1", "light"));
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-qq-theme", "light");
  await expect(page.locator("#guestPlay")).toBeVisible({ timeout: 15000 });
  await page.locator("#guestPlay").click();

  const colors = await page.evaluate(() => {
    const probe = document.createElement("div");
    probe.innerHTML = `
      <section class="card" id="cloud-theme-card">Card</section>
      <input class="input" id="cloud-theme-input" value="Light theme">
      <nav class="nav" id="cloud-theme-nav"></nav>
      <div class="scanword-board"><div class="scan-cell" id="cloud-theme-cell">A</div></div>
    `;
    document.body.append(probe);
    const read = selector => {
      const node = document.querySelector(selector);
      const style = getComputedStyle(node);
      return { background: style.background, backgroundColor: style.backgroundColor, color: style.color };
    };
    return {
      card: read("#cloud-theme-card"),
      input: read("#cloud-theme-input"),
      nav: read("#cloud-theme-nav"),
      cell: read("#cloud-theme-cell")
    };
  });

  expect(colors.card.background).toContain("255, 255, 255");
  expect(colors.card.background).not.toContain("64, 43, 78");
  expect(colors.input.backgroundColor).toBe("rgb(255, 255, 255)");
  expect(colors.input.color).toBe("rgb(38, 55, 70)");
  expect(colors.nav.background).toContain("237, 245, 251");
  expect(colors.nav.background).not.toContain("25, 17, 34");
  expect(colors.cell.background).toContain("255, 255, 255");
  expect(colors.cell.background).not.toContain("68, 48, 82");
});
