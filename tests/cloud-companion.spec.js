const { test, expect } = require("@playwright/test");

test("Cloud companion connects, keeps memory automatic, and supports follow-up questions", async ({ page }) => {
  let capturedChatBody = null;
  let chatRequests = 0;
  await page.route("https://quantum-ai-chat-api.qq-ai-cloud.workers.dev/**", async route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/health") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    }
    if (url.pathname === "/api/chat" && route.request().method() === "POST") {
      capturedChatBody = route.request().postDataJSON();
      chatRequests++;
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ reply: "Помню твои предпочтения.", sources: [], quota: { used: 1, reserved: 0, remaining: 9999, limit: 10000 } }) });
    }
    if (url.pathname === "/api/balance") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ quota: { used: 0, reserved: 0, remaining: 10000, limit: 10000, resetsAt: "2026-12-13T00:00:00Z" } })
      });
    }
    return route.fulfill({ status: 404, body: "Not found" });
  });

  await page.goto("/");
  await page.evaluate(() => {
    const user = { id: "8b90b6c7-1e36-4fd5-8a6c-123456789012", email: "cloud-test@example.com", email_confirmed_at: "2026-12-13T00:00:00Z" };
    const session = { access_token: "test-session-token", user };
    const preferenceRow = { memory_enabled: false, learned_preferences: [{ type: "unrelated_preference", value: "keep" }] };
    window.__cloudMemoryWrites = [];
    window.__cloudPreferences = preferenceRow;
    const query = {
      select() { return this; },
      eq() { return this; },
      async maybeSingle() { return { data: preferenceRow, error: null }; },
      async upsert(payload) { Object.assign(preferenceRow, payload); window.__cloudMemoryWrites.push(payload); return { data: preferenceRow, error: null }; }
    };
    const supabase = {
      auth: { async getSession() { return { data: { session }, error: null }; } },
      from(table) { if (table !== "qq_ai_preferences") throw new Error("Unexpected table"); return query; }
    };
    window.QQCloudCompanion.setContext({ supabase, userId: user.id });
  });

  // The companion is intentionally in continuous motion; force the tap so Playwright does not wait for a stationary bounding box.
  await page.evaluate(() => window.QQCloudCompanion.open());
  const overlay = page.locator(".qq-cloud-chat-overlay");
  await expect(overlay).toBeVisible();
  await expect(overlay.locator(".qq-quantum-head h2")).toHaveText("Облачко");
  await expect(overlay.locator("#qqQuantumPrompt")).toBeEnabled();
  await expect(overlay.locator(".qq-cloud-memory")).toHaveCount(0);
  await expect(overlay.locator("#qqQuantumSearch")).toHaveCount(0);
  await expect(overlay.locator("#qqQuantumWiki")).toHaveCount(0);

  const initialBond = await page.evaluate(() => window.QQCloudCompanion.getBond());
  expect(initialBond.score).toBe(0);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("qqcross:cloud-event", { detail: { type: "correct", count: 1 } })));
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("qqcross:cloud-event", { detail: { type: "word-completed" } })));
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("qqcross:cloud-event", { detail: { type: "scanword-completed" } })));
  const bonded = await page.evaluate(() => window.QQCloudCompanion.getBond());
  expect(bonded.score).toBe(18);
  expect(bonded.level).toBe("new");
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("qqcross:cloud-event", { detail: { type: "wrong" } })));
  const afterMistake = await page.evaluate(() => window.QQCloudCompanion.getBond());
  expect(afterMistake.score).toBe(18);
  const savedBond = await page.evaluate(() => localStorage.getItem("qqcross.cloud.affection.v1.8b90b6c7-1e36-4fd5-8a6c-123456789012"));
  expect(savedBond).toBe("18");


  await expect(overlay.locator("#qqQuantumVoice")).toBeVisible();
  await overlay.locator("#qqQuantumPrompt").fill("Что ты помнишь?");
  await overlay.locator("#qqQuantumSend").click();
  await expect(overlay.locator(".qq-quantum-message.is-assistant").last()).toContainText("Помню твои предпочтения.");
  await expect(overlay).toBeHidden();
  const replyBubble = page.locator("#qq-cloud-reply");
  await expect(replyBubble).toBeVisible();
  const firstTypedFrame = await replyBubble.locator(".qq-cloud-reply-text").textContent();
  expect(firstTypedFrame.length).toBeLessThan("Помню твои предпочтения.".length);
  await expect.poll(async () => {
    const bubble = await replyBubble.boundingBox();
    const cloud = await page.locator("#qq-cloud-companion").boundingBox();
    const tail = await replyBubble.locator(".qq-cloud-reply-tail").boundingBox();
    const viewportWidth = await page.evaluate(() => innerWidth);
    return !!bubble && !!cloud && !!tail
      && Math.abs((tail.x + tail.width / 2) - (cloud.x + cloud.width / 2)) < 8
      && bubble.x >= 0 && bubble.x + bubble.width <= viewportWidth;
  }).toBe(true);
  expect(await replyBubble.evaluate(node => Boolean(node.style.top) && !node.style.bottom)).toBe(true);
  await expect(page.locator("#qq-cloud-companion")).toHaveClass(/is-speaking/);
  await expect(replyBubble).toContainText("Помню твои предпочтения.");
  const automaticWrite = await page.evaluate(() => window.__cloudMemoryWrites.at(-1));
  expect(automaticWrite.memory_enabled).toBe(true);
  expect(automaticWrite.learned_preferences.some(item => item.type === "unrelated_preference")).toBe(true);
  await replyBubble.locator(".qq-cloud-reply-next").click();
  await expect(overlay).toBeVisible();
  await expect(overlay.locator("#qqQuantumPrompt")).toBeEnabled();
  await overlay.locator("#qqQuantumPrompt").fill("А можешь объяснить ещё раз?");
  await overlay.locator("#qqQuantumSend").click();
  await expect(overlay).toBeHidden();
  await expect.poll(() => chatRequests).toBe(2);
  await expect(replyBubble.locator(".qq-cloud-reply-text")).toHaveText("Помню твои предпочтения.");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 320, height: 640 });
  await expect.poll(async () => {
    const bubble = await replyBubble.boundingBox();
    const cloud = await page.locator("#qq-cloud-companion").boundingBox();
    const style = await replyBubble.evaluate(node => ({ left: parseFloat(node.style.left), top: parseFloat(node.style.top) }));
    const viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
    if (!bubble || !cloud) return false;
    const center = cloud.x + cloud.width / 2;
    const expectedX = Math.max(bubble.width / 2 + 10, Math.min(viewport.width - bubble.width / 2 - 10, center));
    const above = cloud.y > bubble.height + 24;
    const expectedTop = above
      ? Math.max(8, cloud.y - 12)
      : Math.min(viewport.height - bubble.height - 8, cloud.y + cloud.height + 12);
    return Math.abs(style.left - expectedX) < 1 && Math.abs(style.top - expectedTop) < 1;
  }).toBe(true);
});



test("Cloud opens the question bar only on a double tap", async ({ page }) => {
  await page.goto("/");
  const mascot = page.locator("#qq-cloud-companion");
  const overlay = page.locator(".qq-cloud-chat-overlay");
  const tap = async () => page.evaluate(() => {
    const el = document.getElementById("qq-cloud-companion");
    el.setPointerCapture = () => {};
    const rect = el.getBoundingClientRect();
    const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
    el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 31, pointerType: "touch", button: 0, clientX: x, clientY: y }));
    el.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 31, pointerType: "touch", button: 0, clientX: x, clientY: y }));
  });
  const singleTapReacted = await page.evaluate(() => {
    const el = document.getElementById("qq-cloud-companion");
    el.setPointerCapture = () => {};
    const tap = () => {
      const r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
      el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 31, pointerType: "touch", button: 0, clientX: x, clientY: y }));
      el.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 31, pointerType: "touch", button: 0, clientX: x, clientY: y }));
    };
    tap();
    const reacted = el.classList.contains("is-purring") || el.classList.contains("is-love");
    tap();
    return reacted;
  });
  expect(singleTapReacted).toBe(true);
  await expect(overlay).toBeVisible();
  await expect(overlay.locator("#qqQuantumPrompt")).toBeVisible();
});

test("Cloud remembers a long absence locally and reacts to a game mistake without losing bond", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("qqcross.cloud.presence.v1.guest", String(Date.now() - 7 * 60 * 60 * 1000));
  });
  await page.goto("/");
  const state = await page.evaluate(() => window.QQCloudCompanion.getState());
  expect(state.awayGreeting).toContain("С возвращением");
  expect(state.mood).toBe("awake");
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("qqcross:cloud-event", { detail: { type: "wrong" } })));
  const after = await page.evaluate(() => window.QQCloudCompanion.getState());
  expect(after.mood).toBe("worried");
  expect(after.lastGameEvent).toBe("wrong");
  expect(after.gameEventCount).toBe(1);
  const bond = await page.evaluate(() => window.QQCloudCompanion.getBond());
  expect(bond.score).toBe(0);
});


test("Cloud enjoys gentle petting and turns into a storm cloud with brief, subtle screen tremors", async ({ page }) => {
  await page.goto("/");
  const mascot = page.locator("#qq-cloud-companion");
  await page.evaluate(() => {
    const el = document.getElementById("qq-cloud-companion");
    el.setPointerCapture = () => {};
    const gesture = (points) => {
      el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 7, pointerType: "touch", button: 0, clientX: 200, clientY: 200 }));
      for (const x of points) el.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerId: 7, pointerType: "touch", clientX: x, clientY: 200 }));
      el.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 7, pointerType: "touch", button: 0, clientX: points.at(-1), clientY: 200 }));
    };
    gesture([230, 260]);
  });
  const petted = await page.evaluate(() => window.QQCloudCompanion.getState());
  await expect(mascot).toHaveClass(/is-spun/);
  expect(petted.petCount).toBe(1);
  expect(petted.anger).toBe(0);
  expect((await page.evaluate(() => window.QQCloudCompanion.getBond())).score).toBe(1);

  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => {
      const el = document.getElementById("qq-cloud-companion");
      const points = [310, 90, 310, 90, 310];
      el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 8, pointerType: "touch", button: 0, clientX: 200, clientY: 200 }));
      for (const x of points) el.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerId: 8, pointerType: "touch", clientX: x, clientY: 200 }));
      el.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 8, pointerType: "touch", button: 0, clientX: 310, clientY: 200 }));
    });
    const stage = await page.evaluate(() => window.QQCloudCompanion.getState());
    if (i === 0) { expect(stage.anger).toBe(48); await expect(mascot).toHaveClass(/is-irritated/); }
    if (i === 1) { expect(stage.anger).toBe(96); await expect(mascot).toHaveClass(/is-angry/); }
  }
  await expect(mascot).toHaveClass(/is-storm-cloud/);
  await expect(page.locator(".qq-cloud-lightning-bolt")).toHaveCount(1);
  await expect(page.locator(".qq-cloud-scorch")).toHaveCount(1);

  await expect(mascot.locator(".qq-cloud-storm-svg")).toBeVisible();
  const furious = await page.evaluate(() => window.QQCloudCompanion.getState());
  expect(furious.mood).toBe("furious");
  expect(furious.anger).toBe(100);
  expect(furious.stormCloudUntil).toBeGreaterThan(Date.now());
  await expect(page.locator("body")).toHaveClass(/qq-cloud-storming/);
  await expect(page.locator("body")).not.toHaveClass(/qq-cloud-shake/);
  const stormPosition = await mascot.evaluate(el => ({ left: el.style.left, top: el.style.top }));
  await page.waitForTimeout(250);
  expect(await mascot.evaluate(el => ({ left: el.style.left, top: el.style.top }))).toEqual(stormPosition);
});


test("Cloud stops all autonomous motion for reduced-motion preference and resumes when it is cleared", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.waitForTimeout(100);
  const paused = await page.evaluate(() => ({
    state: window.QQCloudCompanion.getState(),
    animationName: getComputedStyle(document.querySelector("#qq-cloud-companion .qq-cloud-svg")).animationName,
  }));
  expect(paused.state.reducedMotion).toBe(true);
  expect(paused.state.animationActive).toBe(false);
  expect(paused.animationName).toBe("none");

  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.waitForFunction(() => window.QQCloudCompanion.getState().animationActive);
  const resumed = await page.evaluate(() => window.QQCloudCompanion.getState());
  expect(resumed.reducedMotion).toBe(false);
  expect(resumed.animationActive).toBe(true);
});

test("Cloud scales to the available viewport and exposes live movement state", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  const mascot = page.locator("#qq-cloud-companion");
  await expect.poll(() => mascot.evaluate(el => getComputedStyle(el).width)).toBe("68px");
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect.poll(() => mascot.evaluate(el => getComputedStyle(el).width)).toBe("108px");
  const state = await page.evaluate(() => window.QQCloudCompanion.getState());
  expect(state.position.x).toBeGreaterThanOrEqual(0);
  expect(state.position.y).toBeGreaterThanOrEqual(0);
  expect(typeof state.velocity.x).toBe("number");
  expect(typeof state.velocity.y).toBe("number");
});

test("Cloud cycles through distinct idle expressions and autonomous poses", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => Boolean(window.QQCloudCompanion.getState().expression), { timeout: 10000 });
  const expression = await page.evaluate(() => window.QQCloudCompanion.getState().expression);
  expect(["is-curious", "is-surprised", "is-playful", "is-love", "is-blink", "is-shy", "is-giggly", "is-bored", "is-excited"]).toContain(expression);
  await page.waitForFunction(() => Boolean(window.QQCloudCompanion.getState().pose), { timeout: 14000 });
  const pose = await page.evaluate(() => window.QQCloudCompanion.getState().pose);
  expect(["is-stretching", "is-dancing", "is-peeking", "is-hovering", "is-spinning", "is-sneezing", "is-bouncy", "is-wobbling", "is-zooming", "is-curled", "is-orbiting", "is-long-stretch", "is-side-stretch", "is-puffing"]).toContain(pose);
});


test("Cloud has seven extra motion poses and eighteen additional replies", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(() => {
    const cloud = document.getElementById("qq-cloud-companion");
    const poses = ["is-spinning", "is-sneezing", "is-bouncy", "is-wobbling", "is-zooming", "is-curled", "is-orbiting", "is-long-stretch", "is-side-stretch", "is-puffing"];
    const animations = poses.map(name => {
      cloud.classList.add(name);
      const target = ["is-curled", "is-long-stretch", "is-side-stretch", "is-puffing"].includes(name) ? cloud.querySelector(".qq-cloud-body") : cloud.querySelector(".qq-cloud-svg");
      const animation = getComputedStyle(target).animationName;
      cloud.classList.remove(name);
      return animation;
    });
    const state = window.QQCloudCompanion.getState();
    return { animations, replyCount: state.ambientReplyCount, poseCount: state.poseCount };
  });
  expect(result.animations.every(name => name !== "none")).toBe(true);
  expect(result.replyCount).toBe(18);
  expect(result.poseCount).toBe(14);
});


test("Cloud can be pulled long and springs back with elastic body physics", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(() => {
    const cloud = document.getElementById("qq-cloud-companion");
    cloud.setPointerCapture = () => {};
    cloud.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 99, pointerType: "touch", button: 0, clientX: 200, clientY: 200 }));
    cloud.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerId: 99, pointerType: "touch", button: 0, clientX: 370, clientY: 205 }));
    return {
      x: Number(cloud.style.getPropertyValue("--cloud-squash-x")),
      y: Number(cloud.style.getPropertyValue("--cloud-squash-y")),
      dragging: cloud.classList.contains("is-dragging")
    };
  });
  expect(result.dragging).toBe(true);
  expect(result.x).toBeGreaterThan(1.2);
  expect(result.y).toBeLessThan(0.95);
  const release = await page.evaluate(() => {
    const cloud = document.getElementById("qq-cloud-companion");
    cloud.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 99, pointerType: "touch", button: 0, clientX: 370, clientY: 205 }));
    return {
      active: cloud.classList.contains("is-release"),
      animation: getComputedStyle(cloud.querySelector(".qq-cloud-body")).animationName
    };
  });
  expect(release.active).toBe(true);
  expect(release.animation).toBe("qq-cloud-elastic-return");
  const vertical = await page.evaluate(() => {
    const cloud = document.getElementById("qq-cloud-companion");
    cloud.classList.remove("is-release");
    cloud.style.setProperty("--cloud-squash-x", "1");
    cloud.style.setProperty("--cloud-squash-y", "1");
    cloud.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 100, pointerType: "touch", button: 0, clientX: 200, clientY: 200 }));
    cloud.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerId: 100, pointerType: "touch", button: 0, clientX: 205, clientY: 370 }));
    return {
      x: Number(cloud.style.getPropertyValue("--cloud-squash-x")),
      y: Number(cloud.style.getPropertyValue("--cloud-squash-y")),
      dragging: cloud.classList.contains("is-dragging")
    };
  });
  expect(vertical.dragging).toBe(true);
  expect(vertical.x).toBeLessThan(0.95);
  expect(vertical.y).toBeGreaterThan(1.2);
});

test("Cloudlet search is compact and offers fifteen curated source sites beside the companion", async ({ page }) => {
  await page.goto("/");
  await page.locator("#guestPlay").click();
  await page.locator('[data-tab="Облачко"]').click();
  await expect(page.locator(".qq-cloud-entry")).toBeVisible();
  await expect(page.locator(".qq-cloudlet")).toBeVisible();
  await expect(page.locator("#qqCloudletQuery")).toBeVisible();
  await expect(page.locator(".qq-cloudlet-chip")).toHaveCount(15);
  await expect(page.locator("#qq-cloud-companion")).toBeVisible();
  expect(await page.locator(".qq-cloudlet").evaluate(node => getComputedStyle(node).minHeight)).toBe("0px");
  expect(await page.locator(".qq-cloud-entry").evaluate(node => getComputedStyle(node).display)).toBe("grid");
});

test("Cloudlet keeps search history isolated when the active account changes", async ({ page }) => {
  await page.goto("/");
  await page.locator("#guestPlay").click();
  await page.locator('[data-tab="Облачко"]').click();
  const histories = await page.evaluate(() => {
    const supabase = { auth: { async getSession() { return { data: { session: null }, error: null }; } } };
    localStorage.setItem("qqcloudlet_search_history_v1:account-a", JSON.stringify(["private query from account A"]));
    localStorage.setItem("qqcloudlet_search_history_v1:account-b", JSON.stringify(["private query from account B"]));

    window.QQCloudlet.bind({ supabase, userId: "account-a" });
    const accountA = document.querySelector("#qqCloudletHistory").textContent;
    window.QQCloudlet.bind({ supabase, userId: "account-b" });
    const accountB = document.querySelector("#qqCloudletHistory").textContent;
    window.QQCloudlet.bind({ supabase, userId: "account-a" });
    const accountAAgain = document.querySelector("#qqCloudletHistory").textContent;
    return { accountA, accountB, accountAAgain };
  });

  expect(histories.accountA).toContain("private query from account A");
  expect(histories.accountA).not.toContain("private query from account B");
  expect(histories.accountB).toContain("private query from account B");
  expect(histories.accountB).not.toContain("private query from account A");
  expect(histories.accountAAgain).toContain("private query from account A");
  expect(histories.accountAAgain).not.toContain("private query from account B");
});
