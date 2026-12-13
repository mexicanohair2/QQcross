const { test, expect } = require("@playwright/test");

async function mountProfile(page, userId) {
  await page.evaluate(({ userId }) => {
    document.querySelector("#companion-profile-test-host")?.remove();
    const host = document.createElement("main");
    host.id = "companion-profile-test-host";
    host.innerHTML = window.QQCompanionProfile.markup();
    document.body.appendChild(host);
    window.QQCompanionProfile.bind({ supabase: null, userId });
  }, { userId });
}

test("companion names stay private to each local account and have no shared default", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    Object.keys(localStorage)
      .filter(key => key.startsWith("qqcross.companion.name.v1."))
      .forEach(key => localStorage.removeItem(key));
  });

  await mountProfile(page, "local-account-a");
  await expect(page.locator("#qqCompanionGreeting")).toHaveText("Твоё Облачко");
  await page.locator("#qqCompanionName").fill("Пуфи");
  await page.locator("#qqCompanionNameSave").click();
  await expect(page.locator("#qqCompanionGreeting")).toHaveText("Пуфи");

  await mountProfile(page, "local-account-b");
  await expect(page.locator("#qqCompanionGreeting")).toHaveText("Твоё Облачко");
  await expect(page.locator("#qqCompanionName")).toHaveValue("");

  await page.locator("#qqCompanionName").fill("Искра");
  await page.locator("#qqCompanionNameSave").click();
  await expect(page.locator("#qqCompanionGreeting")).toHaveText("Искра");

  await mountProfile(page, "local-account-a");
  await expect(page.locator("#qqCompanionGreeting")).toHaveText("Пуфи");
  await expect(page.locator("#qqCompanionName")).toHaveValue("Пуфи");
});
