const { test, expect } = require("@playwright/test");
const { readFileSync } = require("node:fs");
const path = require("node:path");

const bundleIds = ["deputat","prisoner","thief","samurai","claw-hero","cat","old-man","chicken","traffic-controller","mummy"];
const itemIds = [
  "deputat-hat","deputat-suit","deputat-tie","deputat-case","prisoner-cap","prisoner-shirt","prisoner-number","prisoner-chain",
  "thief-mask","thief-shirt","thief-bag","thief-gloves","samurai-helmet","samurai-armor","samurai-sash","samurai-crest",
  "claw-hero-mask","claw-hero-suit","claw-hero-gloves","claw-hero-cape","cat-ears","cat-whiskers","cat-bib","cat-bow",
  "old-man-hair","old-man-beard","old-man-cardigan","old-man-scarf","chicken-comb","chicken-bib","chicken-bow","chicken-wings",
  "traffic-cap","traffic-vest","traffic-whistle","traffic-baton","mummy-wrap","mummy-bandages","mummy-neck","mummy-loose-bandage"
];
async function mountWardrobe(page, ownedIds, savedLooks = []) {
  await page.evaluate(({ ownedIds, catalogIds, savedLooks: initialSavedLooks }) => {
    document.querySelector("#wardrobe-test-host")?.remove();
    const host = document.createElement("main");
    host.id = "wardrobe-test-host";
    host.innerHTML = window.QQCompanionWardrobe.markup();
    (document.querySelector("#app") || document.body).appendChild(host);
    const calls = [];
    const bundles = ["deputat","prisoner","thief","samurai","claw-hero","cat","old-man","chicken","traffic-controller","mummy"]
      .map((id, index) => ({ id, title: id, price_coins: 1000, sort_order: index + 1 }));
    const ids = catalogIds;
    const catalog = ids.map((id, index) => ({
      id, bundle_id: ["deputat","prisoner","thief","samurai","claw-hero","cat","old-man","chicken","traffic-controller","mummy"][Math.floor(index / 4)],
      title: id, category: "extra", layer_order: index % 4
    }));
    let equipped = [];
    let savedLooks = [...initialSavedLooks];
    const rows = table => ({
      companion_bundles: bundles,
      companion_catalog_items: catalog,
      companion_inventory: ownedIds.map(item_id => ({ item_id })),
      companion_profiles: { equipped_items: equipped },
      companion_looks: savedLooks
    })[table];
    const supabase = {
      from(table) {
        const result = { data: rows(table), error: null };
        return {
          select() { return this; }, eq() { return this; }, order() { return this; },
          maybeSingle() { return Promise.resolve(result); },
          then(resolve, reject) { return Promise.resolve(result).then(resolve, reject); }
        };
      },
      async rpc(name, args) {
        calls.push({ name, args });
        if (name === "equip_companion_items") equipped = [...args.p_item_ids];
        if (name === "save_companion_look") {
          savedLooks.push({ id: "look-1", name: args.p_name, item_ids: [...args.p_item_ids], created_at: "2026-12-14T00:00:00Z" });
          return { data: "look-1", error: null };
        }
        if (name === "activate_companion_look") {
          const look = savedLooks.find(item => item.id === args.p_look_id);
          if (!look) return { data: null, error: { message: "look_not_found" } };
          equipped = [...look.item_ids];
          return { data: equipped, error: null };
        }
        if (name === "rename_companion_look") {
          const look = savedLooks.find(item => item.id === args.p_look_id);
          if (!look) return { data: null, error: { message: "look_not_found" } };
          look.name = args.p_name;
          return { data: true, error: null };
        }
        if (name === "delete_companion_look") {
          const index = savedLooks.findIndex(item => item.id === args.p_look_id);
          if (index < 0) return { data: null, error: { message: "look_not_found" } };
          savedLooks.splice(index, 1);
          return { data: true, error: null };
        }
        return { data: name === "equip_companion_items" ? args.p_item_ids : { ok: true, balance: 9000 }, error: null };
      }
    };
    window.__wardrobeTestSupabase = supabase;
    window.__wardrobeRpcCalls = calls;
    window.__wardrobeBalanceUpdates = [];
    window.QQCompanionWardrobe.bind({ supabase, userId: "8b90b6c7-1e36-4fd5-8a6c-123456789012", onBalance: balance => window.__wardrobeBalanceUpdates.push(balance) });
  }, { ownedIds, catalogIds: itemIds, savedLooks });
  await expect(page.locator("#wardrobe-test-host").locator("#qqWardrobeStatus")).toContainText("10 тематических комплектов");
  await expect(page.locator("#wardrobe-test-host").locator(".qq-wardrobe-item")).toHaveCount(10);
}

test("wardrobe previews real SVG layers and only equips after confirmation", async ({ page }) => {
  await page.goto("/");
  await mountWardrobe(page, itemIds);
  const asset = await page.evaluate(async () => (await fetch("./assets/companion-wardrobe.svg")).status);
  expect(asset).toBe(200);

  await page.locator("#wardrobe-test-host").locator('[data-wardrobe-preview="cat"]').click();
  await expect(page.locator("#wardrobe-test-host").locator("#qqWardrobePreviewActions")).toBeVisible();
  await expect(page.locator("#wardrobe-test-host").locator("#qqWardrobeCancelPreview")).toHaveText("Отмена");
  await expect(page.locator("#wardrobe-test-host").locator("#qqWardrobeConfirmPreview")).toHaveText("Надеть");
  await expect(page.locator("#qq-cloud-companion .qq-cloud-svg > .qq-cloud-wardrobe-svg use")).toHaveCount(4);
  expect(await page.evaluate(() => window.__wardrobeRpcCalls.length)).toBe(0);

  await page.locator("#wardrobe-test-host").locator("#qqWardrobeCancelPreview").click();
  await expect(page.locator("#wardrobe-test-host").locator("#qqWardrobePreviewActions")).toBeHidden();
  await page.locator("#wardrobe-test-host").locator('[data-wardrobe-item="cat-ears"]').click();
  await expect(page.locator("#qq-cloud-companion .qq-cloud-wardrobe-svg use")).toHaveCount(1);
  await expect(page.locator("#wardrobe-test-host").locator("#qqWardrobePreviewTitle")).toHaveText("Собранный образ");
  await page.locator("#wardrobe-test-host").locator("#qqWardrobeCancelPreview").click();
  await expect(page.locator("#qq-cloud-companion .qq-cloud-wardrobe-svg use")).toHaveCount(0);
  expect(await page.evaluate(() => window.__wardrobeRpcCalls.length)).toBe(0);

  await page.locator("#wardrobe-test-host").locator('[data-wardrobe-preview="cat"]').click();
  await page.locator("#wardrobe-test-host").locator("#qqWardrobeConfirmPreview").click();
  await expect(page.locator("#wardrobe-test-host").locator("#qqWardrobePreviewActions")).toBeHidden();
  await expect(page.locator("#qq-cloud-companion .qq-cloud-wardrobe-svg use")).toHaveCount(4);
  const calls = await page.evaluate(() => window.__wardrobeRpcCalls);
  expect(calls).toHaveLength(1);
  expect(calls[0].name).toBe("equip_companion_items");
  expect(calls[0].args.p_item_ids).toEqual(["cat-ears","cat-whiskers","cat-bib","cat-bow"]);
});

test("wardrobe does not allow confirming a preview before all items are owned", async ({ page }) => {
  await page.goto("/");
  await mountWardrobe(page, []);
  await page.locator("#wardrobe-test-host").locator('[data-wardrobe-preview="mummy"]').click();
  await expect(page.locator("#wardrobe-test-host").locator("#qqWardrobeConfirmPreview")).toBeDisabled();
  await expect(page.locator("#wardrobe-test-host").locator("#qqWardrobePreviewNote")).toContainText("сначала собери");
  await page.locator("#wardrobe-test-host").locator("#qqWardrobeCancelPreview").click();
  expect(await page.evaluate(() => window.__wardrobeRpcCalls.length)).toBe(0);
});


test("wardrobe purchases bundles only through the server RPC and refreshes the balance", async ({ page }) => {
  await page.goto("/");
  await mountWardrobe(page, []);
  await page.locator("#wardrobe-test-host").locator('[data-wardrobe-buy="cat"]').click();
  await expect.poll(() => page.evaluate(() => window.__wardrobeRpcCalls.length)).toBe(1);
  const calls = await page.evaluate(() => window.__wardrobeRpcCalls);
  expect(calls[0]).toEqual({ name: "purchase_companion_bundle", args: { p_bundle_id: "cat" } });
  await expect.poll(() => page.evaluate(() => window.__wardrobeBalanceUpdates)).toEqual([9000]);
});

test("wardrobe saves a named look only after an owned outfit is equipped", async ({ page }) => {
  await page.goto("/");
  await mountWardrobe(page, itemIds);
  await page.locator("#wardrobe-test-host").locator('[data-wardrobe-preview="cat"]').click();
  await page.locator("#wardrobe-test-host").locator("#qqWardrobeConfirmPreview").click();
  await expect(page.locator("#wardrobe-test-host").locator("#qqWardrobePreviewActions")).toBeHidden();
  await page.locator("#wardrobe-test-host").locator("#qqWardrobeLookName").fill("Мой образ");
  await page.locator("#wardrobe-test-host").locator("#qqWardrobeSaveForm button").click();
  await expect.poll(() => page.evaluate(() => window.__wardrobeRpcCalls.length)).toBe(2);
  const calls = await page.evaluate(() => window.__wardrobeRpcCalls);
  expect(calls[0].name).toBe("equip_companion_items");
  expect(calls[1]).toEqual({
    name: "save_companion_look",
    args: { p_name: "Мой образ", p_item_ids: ["cat-ears", "cat-whiskers", "cat-bib", "cat-bow"] }
  });
  await expect(page.locator("#wardrobe-test-host").locator('[data-wardrobe-activate="look-1"]')).toBeVisible();
  await page.locator("#wardrobe-test-host").locator('[data-wardrobe-activate="look-1"]').click();
  await expect(page.locator("#wardrobe-test-host").locator("#qqWardrobePreviewActions")).toBeVisible();
  await expect(page.locator("#qq-cloud-companion .qq-cloud-svg > .qq-cloud-wardrobe-svg use")).toHaveCount(4);
  expect(await page.evaluate(() => window.__wardrobeRpcCalls.length)).toBe(2);
  await page.locator("#wardrobe-test-host").locator("#qqWardrobeConfirmPreview").click();
  await expect.poll(() => page.evaluate(() => window.__wardrobeRpcCalls.length)).toBe(3);
  const updatedCalls = await page.evaluate(() => window.__wardrobeRpcCalls);
  expect(updatedCalls[2]).toEqual({ name: "activate_companion_look", args: { p_look_id: "look-1" } });
  await expect(page.locator("#qq-cloud-companion .qq-cloud-wardrobe-svg use")).toHaveCount(4);
});

test("saved looks can be previewed, cancelled, and only activated after confirmation", async ({ page }) => {
  await page.goto("/");
  await mountWardrobe(page, itemIds, [{
    id: "look-1", name: "Мой образ", item_ids: ["cat-ears", "cat-whiskers"], created_at: "2026-12-14T00:00:00Z"
  }]);
  await page.locator("#wardrobe-test-host").locator('[data-wardrobe-activate="look-1"]').click();
  await expect(page.locator("#wardrobe-test-host").locator("#qqWardrobePreviewActions")).toBeVisible();
  await expect(page.locator("#qq-cloud-companion .qq-cloud-svg > .qq-cloud-wardrobe-svg use")).toHaveCount(2);
  expect(await page.evaluate(() => window.__wardrobeRpcCalls.length)).toBe(0);
  await page.locator("#wardrobe-test-host").locator("#qqWardrobeCancelPreview").click();
  await expect(page.locator("#qq-cloud-companion .qq-cloud-svg > .qq-cloud-wardrobe-svg use")).toHaveCount(0);
  expect(await page.evaluate(() => window.__wardrobeRpcCalls.length)).toBe(0);

  await page.locator("#wardrobe-test-host").locator('[data-wardrobe-activate="look-1"]').click();
  await page.locator("#wardrobe-test-host").locator("#qqWardrobeConfirmPreview").click();
  await expect.poll(() => page.evaluate(() => window.__wardrobeRpcCalls.length)).toBe(1);
  const calls = await page.evaluate(() => window.__wardrobeRpcCalls);
  expect(calls[0]).toEqual({ name: "activate_companion_look", args: { p_look_id: "look-1" } });
});

test("wardrobe sprite is valid SVG and defines every catalog item exactly once", async ({ page }) => {
  await page.goto("/");
  const sprite = await page.evaluate(async () => {
    const response = await fetch("./assets/companion-wardrobe.svg");
    const source = await response.text();
    const documentSvg = new DOMParser().parseFromString(source, "image/svg+xml");
    return {
      status: response.status,
      hasParserError: !!documentSvg.querySelector("parsererror"),
      ids: [...documentSvg.querySelectorAll("symbol")].map(symbol => symbol.id)
    };
  });
  expect(sprite.status).toBe(200);
  expect(sprite.hasParserError).toBe(false);
  expect(sprite.ids).toHaveLength(40);
  expect(new Set(sprite.ids).size).toBe(40);
  expect([...sprite.ids].sort()).toEqual([...itemIds].sort());
});

test("editing a saved-look preview confirms the edited item selection, not the original look", async ({ page }) => {
  await page.goto("/");
  await mountWardrobe(page, itemIds, [{
    id: "look-1", name: "Мой образ", item_ids: ["cat-ears", "cat-whiskers"], created_at: "2026-12-14T00:00:00Z"
  }]);
  await page.locator("#wardrobe-test-host").locator('[data-wardrobe-activate="look-1"]').click();
  await page.locator("#wardrobe-test-host").locator('[data-wardrobe-item="cat-bib"]').click();
  await expect(page.locator("#qq-cloud-companion .qq-cloud-svg > .qq-cloud-wardrobe-svg use")).toHaveCount(3);
  await page.locator("#wardrobe-test-host").locator("#qqWardrobeConfirmPreview").click();
  await expect.poll(() => page.evaluate(() => window.__wardrobeRpcCalls.length)).toBe(1);
  const calls = await page.evaluate(() => window.__wardrobeRpcCalls);
  expect(calls[0]).toEqual({
    name: "equip_companion_items",
    args: { p_item_ids: ["cat-ears", "cat-whiskers", "cat-bib"] }
  });
});

test("a pending purchase from the previous account cannot update the next account balance", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    const host = document.createElement("main");
    host.id = "wardrobe-account-switch-test";
    host.innerHTML = window.QQCompanionWardrobe.markup();
    document.body.appendChild(host);
    const tableRows = {
      companion_bundles: [{ id: "cat", title: "Кот", price_coins: 1000, sort_order: 1 }],
      companion_catalog_items: [],
      companion_inventory: [],
      companion_profiles: null,
      companion_looks: [{ id: "private-look", name: "Private old look", item_ids: [], created_at: "2026-12-14T00:00:00Z" }]
    };
    let resolvePurchase;
    const delayedClient = {
      from(table) {
        const result = { data: tableRows[table], error: null };
        return {
          select() { return this; },
          eq() { return this; },
          order() { return this; },
          maybeSingle() { return Promise.resolve(result); },
          then(resolve, reject) { return Promise.resolve(result).then(resolve, reject); }
        };
      },
      rpc(name) {
        if (name !== "purchase_companion_bundle") throw new Error("Unexpected RPC: " + name);
        return new Promise(resolve => { resolvePurchase = resolve; });
      }
    };
    window.__previousAccountBalanceUpdates = [];
    window.__resolvePreviousAccountPurchase = value => resolvePurchase(value);
    window.QQCompanionWardrobe.bind({
      supabase: delayedClient,
      userId: "cloud-account-a",
      onBalance: balance => window.__previousAccountBalanceUpdates.push(balance)
    });
  });
  const buy = page.locator("#wardrobe-account-switch-test [data-wardrobe-buy='cat']");
  await expect(buy).toBeVisible();
  await buy.click();
  await page.evaluate(() => {
    window.QQCompanionWardrobe.bind({ supabase: null, userId: "local-account-b" });
    window.__resolvePreviousAccountPurchase({ data: { balance: 9000 }, error: null });
  });
  await expect(page.locator("#wardrobe-account-switch-test #qqWardrobeStatus"))
    .toHaveText("Гардероб и облачное сохранение доступны после входа в аккаунт.");
  await expect(page.locator("#wardrobe-account-switch-test .qq-wardrobe-item")).toHaveCount(0);
  await expect(page.locator("#wardrobe-account-switch-test #qqWardrobeLooksList")).not.toContainText("Private old look");
  await expect.poll(() => page.evaluate(() => window.__previousAccountBalanceUpdates)).toEqual([]);
});



test("a delayed cloud wardrobe response from account A cannot expose its saved looks to account B", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    const host = document.createElement("main");
    host.id = "wardrobe-cloud-account-isolation-test";
    host.innerHTML = window.QQCompanionWardrobe.markup();
    document.body.appendChild(host);
    const baseRows = {
      companion_bundles: [{ id: "cat", title: "Кот", price_coins: 1000, sort_order: 1 }],
      companion_catalog_items: [],
      companion_inventory: [],
      companion_profiles: { equipped_items: [] }
    };
    let releaseAccountA;
    const accountAResponse = new Promise(resolve => { releaseAccountA = resolve; });
    const client = (looks, delayed = false) => ({
      from(table) {
        const result = { data: table === "companion_looks" ? looks : baseRows[table], error: null };
        return {
          select() { return this; },
          eq() { return this; },
          order() { return this; },
          maybeSingle() { return Promise.resolve(result); },
          then(resolve, reject) {
            return (table === "companion_looks" && delayed ? accountAResponse : Promise.resolve(result))
              .then(resolve, reject);
          }
        };
      },
      rpc() { return Promise.resolve({ data: [], error: null }); }
    });
    const oldLooks = [{ id: "private-a", name: "Личный образ A", item_ids: [], created_at: "2026-12-14T00:00:00Z" }];
    const newLooks = [{ id: "private-b", name: "Образ B", item_ids: [], created_at: "2026-12-14T00:00:00Z" }];
    window.QQCompanionWardrobe.bind({ supabase: client(oldLooks, true), userId: "cloud-account-a" });
    window.QQCompanionWardrobe.bind({ supabase: client(newLooks), userId: "cloud-account-b" });
    releaseAccountA({ data: oldLooks, error: null });
  });
  const list = page.locator("#wardrobe-cloud-account-isolation-test #qqWardrobeLooksList");
  const savedLookName = list.locator("[data-wardrobe-look-name]");
  await expect(savedLookName).toHaveValue("Образ B");
  await expect(savedLookName).not.toHaveValue("Личный образ A");
});

test("a pending save from the previous account cannot leave the next wardrobe form locked", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    const host = document.createElement("main");
    host.id = "wardrobe-save-account-switch-test";
    host.innerHTML = window.QQCompanionWardrobe.markup();
    document.body.appendChild(host);
    const rows = {
      companion_bundles: [{ id: "cat", title: "Кот", price_coins: 1000, sort_order: 1 }],
      companion_catalog_items: [{ id: "cat-ears", bundle_id: "cat", title: "Ушки", category: "headwear", layer_order: 1 }],
      companion_inventory: [{ item_id: "cat-ears" }],
      companion_profiles: { equipped_items: ["cat-ears"] },
      companion_looks: []
    };
    window.__wardrobeSaveCalls = [];
    window.__makeWardrobeAccountClient = delayed => ({
      from(table) {
        const result = { data: rows[table], error: null };
        return {
          select() { return this; },
          eq() { return this; },
          order() { return this; },
          maybeSingle() { return Promise.resolve(result); },
          then(resolve, reject) { return Promise.resolve(result).then(resolve, reject); }
        };
      },
      rpc(name, args) {
        window.__wardrobeSaveCalls.push({ name, args });
        if (name !== "save_companion_look") throw new Error("Unexpected RPC: " + name);
        if (delayed) return new Promise(resolve => { window.__resolveOldWardrobeSave = resolve; });
        return Promise.resolve({ data: "look-account-b", error: null });
      }
    });
    window.QQCompanionWardrobe.bind({
      supabase: window.__makeWardrobeAccountClient(true),
      userId: "cloud-account-a"
    });
  });
  const form = page.locator("#wardrobe-save-account-switch-test #qqWardrobeSaveForm");
  const save = form.locator("button");
  await form.locator("#qqWardrobeLookName").fill("Образ A");
  await save.click();
  await expect(save).toBeDisabled();
  await page.evaluate(() => {
    window.QQCompanionWardrobe.bind({
      supabase: window.__makeWardrobeAccountClient(false),
      userId: "cloud-account-b"
    });
  });
  await expect(save).toBeEnabled();
  await expect(save).toHaveText("Сохранить текущий образ");
  await expect(form.locator("#qqWardrobeLookName")).toHaveValue("");
  await form.locator("#qqWardrobeLookName").fill("Образ B");
  await save.click();
  await expect.poll(() => page.evaluate(() => window.__wardrobeSaveCalls.length)).toBe(2);
  await expect(page.locator("#wardrobe-save-account-switch-test #qqWardrobeStatus")).toContainText("10 тематических комплектов");
  await page.evaluate(() => window.__resolveOldWardrobeSave({ data: "look-account-a", error: null }));
  await expect(save).toBeEnabled();
  await expect(form.locator("#qqWardrobeLookName")).toHaveValue("");
  await expect(page.locator("#wardrobe-save-account-switch-test #qqWardrobeStatus")).toContainText("10 тематических комплектов");
});


test("switching accounts clears the previous account's preview and unsaved look name", async ({ page }) => {
  await page.goto("/");
  await mountWardrobe(page, itemIds);
  const host = page.locator("#wardrobe-test-host");
  await host.locator('[data-wardrobe-preview="cat"]').click();
  await expect(host.locator("#qqWardrobePreviewActions")).toBeVisible();
  await host.locator("#qqWardrobeLookName").fill("Черновик аккаунта A");

  await page.evaluate(() => {
    window.QQCompanionWardrobe.bind({
      supabase: window.__wardrobeTestSupabase,
      userId: "another-cloud-account"
    });
  });

  await expect(host.locator("#qqWardrobePreviewActions")).toBeHidden();
  await expect(host.locator("#qqWardrobeLookName")).toHaveValue("");
  await expect(host.locator("#qqWardrobeConfirmPreview")).toBeDisabled();
  await expect(host.locator("#qqWardrobeStatus")).toContainText("10 тематических комплектов");
  await expect(page.locator("#qq-cloud-companion .qq-cloud-wardrobe-svg use")).toHaveCount(0);
});


test("saved looks can be renamed through the owner-scoped RPC", async ({ page }) => {
  await page.goto("/");
  await mountWardrobe(page, itemIds, [{
    id: "look-1", name: "Старое имя", item_ids: ["cat-ears"], created_at: "2026-12-14T00:00:00Z"
  }]);
  const host = page.locator("#wardrobe-test-host");
  await host.locator('[data-wardrobe-look-name="look-1"]').fill("Новое имя");
  await host.locator('[data-wardrobe-rename="look-1"]').click();
  await expect(host.locator('[data-wardrobe-look-name="look-1"]')).toHaveValue("Новое имя");
  const calls = await page.evaluate(() => window.__wardrobeRpcCalls);
  expect(calls.at(-1)).toEqual({
    name: "rename_companion_look",
    args: { p_look_id: "look-1", p_name: "Новое имя" }
  });
});

test("saved looks can be deleted after explicit confirmation", async ({ page }) => {
  await page.goto("/");
  await mountWardrobe(page, itemIds, [{
    id: "look-1", name: "Удаляемый образ", item_ids: ["cat-ears"], created_at: "2026-12-14T00:00:00Z"
  }]);
  page.on("dialog", dialog => dialog.accept());
  const host = page.locator("#wardrobe-test-host");
  await host.locator('[data-wardrobe-delete="look-1"]').click();
  await expect(host.locator('[data-wardrobe-look-name="look-1"]')).toHaveCount(0);
  const calls = await page.evaluate(() => window.__wardrobeRpcCalls);
  expect(calls.at(-1)).toEqual({
    name: "delete_companion_look",
    args: { p_look_id: "look-1" }
  });
});


test("deleting the look currently being previewed clears the stale preview", async ({ page }) => {
  await page.goto("/");
  await mountWardrobe(page, itemIds, [{
    id: "look-1", name: "Предпросмотр", item_ids: ["cat-ears"], created_at: "2026-12-14T00:00:00Z"
  }]);
  const host = page.locator("#wardrobe-test-host");
  await host.locator('[data-wardrobe-activate="look-1"]').click();
  await expect(host.locator("#qqWardrobePreviewActions")).toBeVisible();
  await expect(page.locator("#qq-cloud-companion .qq-cloud-wardrobe-svg use")).toHaveCount(1);
  page.on("dialog", dialog => dialog.accept());
  await host.locator('[data-wardrobe-delete="look-1"]').click();
  await expect(host.locator("#qqWardrobePreviewActions")).toBeHidden();
  await expect(page.locator("#qq-cloud-companion .qq-cloud-wardrobe-svg use")).toHaveCount(0);
});


test("wardrobe migration uses valid PostgreSQL dollar-quoted function bodies", () => {
  const migrationPath = path.join(__dirname, "../supabase/migrations/202612140001_companion_wardrobe_foundation.sql");
  const sql = readFileSync(migrationPath, "utf8");
  const invalidDelimiters = sql.split("\n").filter(line => {
    const trimmed = line.trim();
    return trimmed === "as $" || trimmed === "$;" || trimmed.startsWith("as $ select") || trimmed.endsWith(" $;");
  });
  expect(invalidDelimiters).toEqual([]);
});


test("saved looks persist independently when switching A to B and back", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    const host = document.createElement("main");
    host.id = "wardrobe-persistent-account-switch-test";
    host.innerHTML = window.QQCompanionWardrobe.markup();
    document.body.appendChild(host);

    const stores = {
      "cloud-account-a": { equipped: ["cat-ears"], inventory: ["cat-ears"], looks: [] },
      "cloud-account-b": { equipped: ["cat-ears"], inventory: ["cat-ears"], looks: [] }
    };
    let nextLookId = 0;
    const bundles = [{ id: "cat", title: "Кот", price_coins: 1000, sort_order: 1 }];
    const catalog = [{
      id: "cat-ears", bundle_id: "cat", title: "Ушки",
      category: "headwear", layer_order: 1, visual_key: "cat/ears"
    }];

    const makeClient = userId => ({
      from(table) {
        const data = () => {
          const account = stores[userId];
          if (table === "companion_bundles") return bundles;
          if (table === "companion_catalog_items") return catalog;
          if (table === "companion_inventory") return account.inventory.map(item_id => ({ item_id }));
          if (table === "companion_profiles") return { equipped_items: [...account.equipped] };
          if (table === "companion_looks") return account.looks.map(look => ({ ...look, item_ids: [...look.item_ids] }));
          return [];
        };
        return {
          select() { return this; },
          eq() { return this; },
          order() { return this; },
          maybeSingle() { return Promise.resolve({ data: data(), error: null }); },
          then(resolve, reject) { return Promise.resolve({ data: data(), error: null }).then(resolve, reject); }
        };
      },
      async rpc(name, args) {
        const account = stores[userId];
        if (name === "save_companion_look") {
          const id = "look-" + (++nextLookId);
          account.looks.push({
            id, name: args.p_name, item_ids: [...args.p_item_ids],
            created_at: new Date(2026, 11, 14, 0, 0, nextLookId).toISOString()
          });
          return { data: id, error: null };
        }
        if (name === "equip_companion_items") {
          account.equipped = [...args.p_item_ids];
          return { data: [...account.equipped], error: null };
        }
        return { data: null, error: { message: "unexpected_rpc_" + name } };
      }
    });

    window.__wardrobePersistentStores = stores;
    window.__bindPersistentWardrobeAccount = userId => {
      window.QQCompanionWardrobe.bind({ supabase: makeClient(userId), userId });
    };
    window.__bindPersistentWardrobeAccount("cloud-account-a");
  });

  const host = page.locator("#wardrobe-persistent-account-switch-test");
  const saveForm = host.locator("#qqWardrobeSaveForm");
  const savedNames = host.locator("#qqWardrobeLooksList [data-wardrobe-look-name]");

  await expect(host.locator("#qqWardrobeStatus")).toContainText("10 тематических комплектов");
  await saveForm.locator("#qqWardrobeLookName").fill("Образ A");
  await saveForm.locator("button").click();
  await expect(savedNames).toHaveValue("Образ A");

  await page.evaluate(() => window.__bindPersistentWardrobeAccount("cloud-account-b"));
  await expect(host.locator("#qqWardrobeStatus")).toContainText("10 тематических комплектов");
  await expect(savedNames).toHaveCount(0);
  await expect(host.locator("#qqWardrobeLooksList")).toContainText("Пока нет сохранённых образов.");

  await saveForm.locator("#qqWardrobeLookName").fill("Образ B");
  await saveForm.locator("button").click();
  await expect(savedNames).toHaveValue("Образ B");

  await page.evaluate(() => window.__bindPersistentWardrobeAccount("cloud-account-a"));
  await expect(host.locator("#qqWardrobeStatus")).toContainText("10 тематических комплектов");
  await expect(savedNames).toHaveValue("Образ A");
  await expect(savedNames).not.toHaveValue("Образ B");

  await page.evaluate(() => window.__bindPersistentWardrobeAccount("cloud-account-b"));
  await expect(host.locator("#qqWardrobeStatus")).toContainText("10 тематических комплектов");
  await expect(savedNames).toHaveValue("Образ B");
  await expect(savedNames).not.toHaveValue("Образ A");

  const stores = await page.evaluate(() => window.__wardrobePersistentStores);
  expect(stores["cloud-account-a"].looks.map(look => look.name)).toEqual(["Образ A"]);
  expect(stores["cloud-account-b"].looks.map(look => look.name)).toEqual(["Образ B"]);
});


test("exclusive wardrobe categories are enforced by server RPCs, not only the UI", () => {
  const migration = readFileSync(
    path.join(__dirname, "../supabase/migrations/202612140001_companion_wardrobe_foundation.sql"),
    "utf8"
  );
  expect(migration).toContain("category <> 'extra'");
  expect(migration).toContain("having count(*) > 1");
  for (const functionName of [
    "equip_companion_items",
    "save_companion_look",
    "activate_companion_look"
  ]) {
    const start = migration.indexOf(`create or replace function private.${functionName}`);
    expect(start, `missing private.${functionName}`).toBeGreaterThanOrEqual(0);
    const end = migration.indexOf("\n$$;", start);
    expect(end, `unterminated private.${functionName}`).toBeGreaterThan(start);
    expect(migration.slice(start, end)).toContain(
      "perform private.validate_companion_item_categories(v_items);"
    );
  }
});
