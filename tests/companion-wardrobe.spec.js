const { test, expect } = require("@playwright/test");

const bundleIds = ["deputat","prisoner","thief","samurai","claw-hero","cat","old-man","chicken","traffic-controller","mummy"];
const itemIds = [
  "deputat-hat","deputat-suit","deputat-tie","deputat-case","prisoner-cap","prisoner-shirt","prisoner-number","prisoner-chain",
  "thief-mask","thief-shirt","thief-bag","thief-gloves","samurai-helmet","samurai-armor","samurai-sash","samurai-crest",
  "claw-hero-mask","claw-hero-suit","claw-hero-gloves","claw-hero-cape","cat-ears","cat-whiskers","cat-bib","cat-bow",
  "old-man-hair","old-man-beard","old-man-cardigan","old-man-scarf","chicken-comb","chicken-bib","chicken-bow","chicken-wings",
  "traffic-cap","traffic-vest","traffic-whistle","traffic-baton","mummy-wrap","mummy-bandages","mummy-neck","mummy-loose-bandage"
];
function makeSupabase(ownedIds) {
  const calls = [];
  const bundles = bundleIds.map((id, index) => ({ id, title: id, price_coins: 1000, sort_order: index + 1 }));
  const catalog = itemIds.map((id, index) => ({
    id, bundle_id: bundleIds[Math.floor(index / 4)], title: id, category: "extra", layer_order: index % 4
  }));
  const dataFor = table => ({
    companion_bundles: bundles,
    companion_catalog_items: catalog,
    companion_inventory: ownedIds.map(item_id => ({ item_id })),
    companion_profiles: { equipped_items: equipped },
    companion_looks: []
  })[table];
  return {
    calls,
    client: {
      from(table) {
        const result = { data: dataFor(table), error: null };
        return {
          select() { return this; },
          eq() { return this; },
          order() { return this; },
          maybeSingle() { return Promise.resolve(result); },
          then(resolve, reject) { return Promise.resolve(result).then(resolve, reject); }
        };
      },
      async rpc(name, args) {
        calls.push({ name, args });
        if (name === "equip_companion_items") return { data: args.p_item_ids, error: null };
        if (name === "purchase_companion_bundle") return { data: { ok: true, balance: 9000 }, error: null };
        if (name === "activate_companion_look") return { data: [], error: null };
        if (name === "save_companion_look") return { data: "look-id", error: null };
        return { data: null, error: null };
      }
    }
  };
}
async function mountWardrobe(page, ownedIds) {
  const mock = makeSupabase(ownedIds);
  await page.evaluate(({ ownedIds, catalogIds }) => {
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
    const rows = table => ({
      companion_bundles: bundles,
      companion_catalog_items: catalog,
      companion_inventory: ownedIds.map(item_id => ({ item_id })),
      companion_profiles: { equipped_items: [] },
      companion_looks: []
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
        return { data: name === "equip_companion_items" ? args.p_item_ids : { ok: true, balance: 9000 }, error: null };
      }
    };
    window.__wardrobeRpcCalls = calls;
    window.QQCompanionWardrobe.bind({ supabase, userId: "8b90b6c7-1e36-4fd5-8a6c-123456789012" });
  }, { ownedIds, catalogIds: itemIds });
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
  await expect(page.locator("#wardrobe-test-host").locator("#qq-cloud-companion .qq-cloud-wardrobe-svg use")).toHaveCount(4);
  expect(await page.evaluate(() => window.__wardrobeRpcCalls.length)).toBe(0);

  await page.locator("#wardrobe-test-host").locator("#qqWardrobeCancelPreview").click();
  await expect(page.locator("#wardrobe-test-host").locator("#qqWardrobePreviewActions")).toBeHidden();
  await page.locator("#wardrobe-test-host").locator('[data-wardrobe-item="cat-ears"]').click();
  await expect(page.locator("#wardrobe-test-host").locator("#qq-cloud-companion .qq-cloud-wardrobe-svg use")).toHaveCount(1);
  await expect(page.locator("#wardrobe-test-host").locator("#qqWardrobePreviewTitle")).toHaveText("Собранный образ");
  await page.locator("#wardrobe-test-host").locator("#qqWardrobeCancelPreview").click();
  await expect(page.locator("#wardrobe-test-host").locator("#qq-cloud-companion .qq-cloud-wardrobe-svg use")).toHaveCount(0);
  await expect(page.locator("#wardrobe-test-host").locator("#qq-cloud-companion .qq-cloud-wardrobe-svg use")).toHaveCount(0);
  expect(await page.evaluate(() => window.__wardrobeRpcCalls.length)).toBe(0);

  await page.locator("#wardrobe-test-host").locator('[data-wardrobe-preview="cat"]').click();
  await page.locator("#wardrobe-test-host").locator("#qqWardrobeConfirmPreview").click();
  await expect(page.locator("#wardrobe-test-host").locator("#qqWardrobePreviewActions")).toBeHidden();
  await expect(page.locator("#wardrobe-test-host").locator("#qq-cloud-companion .qq-cloud-wardrobe-svg use")).toHaveCount(4);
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
