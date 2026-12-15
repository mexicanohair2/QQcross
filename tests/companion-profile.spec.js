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
  await expect(page.locator("#qq-cloud-companion")).toHaveAttribute("aria-label", "Пуфи — коснись, чтобы поиграть");
  await expect(page.locator(".qq-cloud-chat-name")).toHaveText("Пуфи");

  await mountProfile(page, "local-account-b");
  await expect(page.locator("#qqCompanionGreeting")).toHaveText("Твоё Облачко");
  await expect(page.locator("#qq-cloud-companion")).toHaveAttribute("aria-label", "Облачко — коснись, чтобы поиграть");
  await expect(page.locator(".qq-cloud-chat-name")).toHaveText("Облачко");
  await expect(page.locator("#qqCompanionName")).toHaveValue("");

  await page.locator("#qqCompanionName").fill("Искра");
  await page.locator("#qqCompanionNameSave").click();
  await expect(page.locator("#qqCompanionGreeting")).toHaveText("Искра");

  await mountProfile(page, "local-account-a");
  await expect(page.locator("#qqCompanionGreeting")).toHaveText("Пуфи");
  await expect(page.locator("#qqCompanionName")).toHaveValue("Пуфи");
  await expect(page.locator("#qq-cloud-companion")).toHaveAttribute("aria-label", "Пуфи — коснись, чтобы поиграть");
  await expect(page.locator(".qq-cloud-chat-name")).toHaveText("Пуфи");
});


test("mascot identity switches accounts even when the profile view is not mounted", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    Object.keys(localStorage)
      .filter(key => key.startsWith("qqcross.companion.name.v1."))
      .forEach(key => localStorage.removeItem(key));
  });
  await mountProfile(page, "local-account-a");
  await page.locator("#qqCompanionName").fill("Пуфи");
  await page.locator("#qqCompanionNameSave").click();
  await expect(page.locator(".qq-cloud-chat-name")).toHaveText("Пуфи");

  await page.evaluate(() => {
    document.querySelector("#companion-profile-test-host")?.remove();
    window.QQCompanionProfile.bind({ supabase: null, userId: "local-account-b" });
  });
  await expect(page.locator("#qq-cloud-companion")).toHaveAttribute("aria-label", "Облачко — коснись, чтобы поиграть");
  await expect(page.locator(".qq-cloud-chat-name")).toHaveText("Облачко");

  await page.evaluate(() => window.QQCompanionProfile.bind({ supabase: null, userId: "local-account-a" }));
  await expect(page.locator("#qq-cloud-companion")).toHaveAttribute("aria-label", "Пуфи — коснись, чтобы поиграть");
  await expect(page.locator(".qq-cloud-chat-name")).toHaveText("Пуфи");
});

test("a stale profile response cannot overwrite the next account on a reused view", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(async () => {
    const host = document.createElement("main");
    host.id = "companion-profile-test-host";
    host.innerHTML = window.QQCompanionProfile.markup();
    document.body.appendChild(host);

    let resolveFirst;
    const delayedSupabase = {
      from() {
        return {
          select() { return this; },
          eq() { return this; },
          maybeSingle() { return new Promise(resolve => { resolveFirst = resolve; }); }
        };
      }
    };
    const currentSupabase = {
      from() {
        return {
          select() { return this; },
          eq() { return this; },
          maybeSingle() { return Promise.resolve({ data: { companion_name: "Искра" }, error: null }); }
        };
      }
    };

    window.QQCompanionProfile.bind({ supabase: delayedSupabase, userId: "account-a" });
    window.QQCompanionProfile.bind({ supabase: currentSupabase, userId: "account-b" });
    await Promise.resolve();
    await Promise.resolve();
    if (document.querySelector("#qqCompanionGreeting").textContent !== "Искра") {
      throw new Error("The current account name did not load");
    }

    resolveFirst({ data: { companion_name: "Пуфи" }, error: null });
    await Promise.resolve();
    await Promise.resolve();
  });
  await expect(page.locator("#qqCompanionGreeting")).toHaveText("Искра");
  await expect(page.locator("#qqCompanionName")).toHaveValue("Искра");
  await expect(page.locator("#qq-cloud-companion")).toHaveAttribute("aria-label", "Искра — коснись, чтобы поиграть");
  await expect(page.locator(".qq-cloud-chat-name")).toHaveText("Искра");
});

test("a failed cloud profile lookup reports a recoverable local state", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    const host = document.createElement("main");
    host.id = "companion-profile-test-host";
    host.innerHTML = window.QQCompanionProfile.markup();
    document.body.appendChild(host);
    const supabase = {
      from() {
        return {
          select() { return this; },
          eq() { return this; },
          maybeSingle() { return Promise.reject(new Error("temporary network failure")); }
        };
      }
    };
    window.QQCompanionProfile.bind({ supabase, userId: "cloud-account" });
  });
  await expect(page.locator("#qqCompanionNameStatus"))
    .toHaveText("Не удалось загрузить имя из аккаунта. Можно сохранить его локально.");
});

test("a pending save from the previous account cannot lock the next account form", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(async () => {
    const host = document.createElement("main");
    host.id = "companion-profile-test-host";
    host.innerHTML = window.QQCompanionProfile.markup();
    document.body.appendChild(host);
    let resolveSave;
    const delayedSupabase = {
      from() {
        return {
          select() { return this; },
          eq() { return this; },
          maybeSingle() { return Promise.resolve({ data: null, error: null }); }
        };
      },
      rpc() { return new Promise(resolve => { resolveSave = resolve; }); }
    };
    window.QQCompanionProfile.bind({ supabase: delayedSupabase, userId: "cloud-account-a" });
    document.querySelector("#qqCompanionName").value = "Старое имя";
    document.querySelector("#qqCompanionNameForm").requestSubmit();
    await Promise.resolve();
    window.QQCompanionProfile.bind({ supabase: null, userId: "local-account-b" });
    if (document.querySelector("#qqCompanionNameSave").disabled) {
      throw new Error("The new account form remained disabled");
    }
    resolveSave({ data: "Старое имя", error: null });
    await Promise.resolve();
    await Promise.resolve();
    if (localStorage.getItem("qqcross.companion.name.v1.cloud-account-a") !== null) {
      throw new Error("A stale save wrote into the previous account's local profile");
    }
  });
  await expect(page.locator("#qqCompanionGreeting")).toHaveText("Твоё Облачко");
  await expect(page.locator("#qqCompanionNameSave")).toBeEnabled();
  await expect(page.locator("#qqCompanionName")).toHaveValue("");
});


test("mascot identity resets when the profile container exists before its form is mounted", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem("qqcross.companion.name.v1.local-account-a", "Пуфи");
    const host = document.createElement("main");
    host.innerHTML = '<section class="qq-companion-identity"></section>';
    document.body.appendChild(host);
    window.QQCompanionProfile.bind({ supabase: null, userId: "local-account-b" });
  });
  await expect(page.locator("#qq-cloud-companion"))
    .toHaveAttribute("aria-label", "Облачко — коснись, чтобы поиграть");
  await expect(page.locator(".qq-cloud-chat-name")).toHaveText("Облачко");
});
