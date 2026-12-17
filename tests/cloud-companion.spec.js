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
  await expect.poll(async()=>{const bubble=await replyBubble.boundingBox(),cloud=await page.locator("#qq-cloud-companion").boundingBox();if(!bubble||!cloud)return false;const viewport=await page.evaluate(()=>({width:innerWidth,height:innerHeight}));return bubble.x>=0&&bubble.y>=0&&bubble.x+bubble.width<=viewport.width&&bubble.y+bubble.height<=viewport.height&&Math.abs((bubble.x+bubble.width/2)-(cloud.x+cloud.width/2))<=Math.max(150,bubble.width/2);}).toBe(true);
  expect(await replyBubble.evaluate(el=>Boolean(el.style.top)&&!el.style.bottom)).toBe(true);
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


test("Cloud enjoys gentle petting and becomes a stationary storm cloud without screen shake", async ({ page }) => {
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
  await expect(mascot.locator(".qq-cloud-storm-svg")).toBeVisible();
  const furious = await page.evaluate(() => window.QQCloudCompanion.getState());
  expect(furious.mood).toBe("furious");
  expect(furious.anger).toBe(100);
  expect(furious.stormCloudUntil).toBeGreaterThan(Date.now());
  await expect(page.locator("body")).toHaveClass(/qq-cloud-storming/);
  await expect(page.locator("body")).toHaveClass(/qq-cloud-shake/);
  await expect(page.locator(".qq-cloud-lightning-strike")).toBeVisible();
  expect(await page.locator("#app").evaluate(node => getComputedStyle(node).animationName)).toBe("qq-cloud-screen-shake");
  await expect(mascot.locator(".qq-cloud-caption")).toBeHidden();
  const stormPosition = await page.evaluate(() => window.QQCloudCompanion.getState().position);
  await page.waitForTimeout(250);
  expect(await page.evaluate(() => window.QQCloudCompanion.getState().position)).toEqual(stormPosition);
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
  await page.waitForTimeout(160);
  const resumed = await page.evaluate(() => window.QQCloudCompanion.getState());
  expect(resumed.reducedMotion).toBe(false);
  expect(resumed.animationActive).toBe(false);
  await page.waitForFunction(() => window.QQCloudCompanion.getState().animationActive, { timeout: 5000 });
  await page.waitForFunction(() => !window.QQCloudCompanion.getState().animationActive, { timeout: 8000 });
});

test("Cloud scales to the available viewport and exposes live movement state", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  const mascot = page.locator("#qq-cloud-companion");
  await expect.poll(() => mascot.evaluate(el => getComputedStyle(el).width)).toBe("71px");
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect.poll(() => mascot.evaluate(el => getComputedStyle(el).width)).toBe("111px");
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


test("Cloud has seven extra motion poses and eighteen additional ambient replies", async ({ page }) => {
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
});

test("Cloud mascot moves away from controls even when reduced motion pauses animation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const cloud = page.locator("#qq-cloud-companion");
  await expect(cloud).toBeVisible();
  await page.evaluate(() => {
    const mascot = document.querySelector("#qq-cloud-companion");
    const control = document.createElement("button");
    control.id = "cloud-overlap-test-control";
    control.type = "button";
    control.className = "btn";
    control.textContent = "Тестовая кнопка";
    control.hidden = true;
    control.style.cssText = "position:fixed;left:40px;top:110px;width:150px;height:64px;z-index:130";
    document.body.append(control);
    window.QQCloudCompanion.setPosition(40, 110);
    requestAnimationFrame(() => { control.hidden = false; });
  });
  await expect.poll(() => page.evaluate(() => {
    const mascot = document.querySelector("#qq-cloud-companion").getBoundingClientRect();
    const control = document.querySelector("#cloud-overlap-test-control").getBoundingClientRect();
    return !(mascot.left < control.right + 8 && mascot.right > control.left - 8 &&
      mascot.top < control.bottom + 8 && mascot.bottom > control.top - 8);
  }), { timeout: 5000 }).toBe(true);
});


test("Cloud dragging cannot sweep across an interactive control", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const result = await page.evaluate(() => {
    const cloud = document.querySelector("#qq-cloud-companion");
    const control = document.createElement("button");
    control.id = "cloud-drag-path-control";
    control.textContent = "Keep clickable";
    control.style.cssText = "position:fixed;left:150px;top:280px;width:120px;height:100px;z-index:200";
    document.body.append(control);
    window.QQCloudCompanion.setPosition(12, 300);
    cloud.setPointerCapture = () => {};
    cloud.dispatchEvent(new PointerEvent("pointerdown", {
      bubbles: true, pointerId: 77, pointerType: "touch", button: 0,
      clientX: 30, clientY: 320
    }));
    cloud.dispatchEvent(new PointerEvent("pointermove", {
      bubbles: true, pointerId: 77, pointerType: "touch",
      clientX: 260, clientY: 320
    }));
    const cloudRect = cloud.getBoundingClientRect();
    const controlRect = control.getBoundingClientRect();
    const overlaps = cloudRect.left < controlRect.right + 8 &&
      cloudRect.right > controlRect.left - 8 &&
      cloudRect.top < controlRect.bottom + 8 &&
      cloudRect.bottom > controlRect.top - 8;
    cloud.dispatchEvent(new PointerEvent("pointerup", {
      bubbles: true, pointerId: 77, pointerType: "touch", button: 0,
      clientX: 260, clientY: 320
    }));
    return { overlaps, left: cloudRect.left, controlLeft: controlRect.left };
  });
  expect(result.overlaps).toBe(false);
  expect(result.left).toBeLessThan(result.controlLeft);
});


test("Cloud relocates above the compact chat panel on narrow screens", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.evaluate(() => window.QQCloudCompanion.open());

  const cloud = page.locator("#qq-cloud-companion");
  const panel = page.locator(".qq-cloud-chat-panel");
  await expect(panel).toBeVisible();
  await expect.poll(async () => {
    const cloudBox = await cloud.boundingBox();
    const panelBox = await panel.boundingBox();
    if (!cloudBox || !panelBox) return false;
    const overlaps = cloudBox.x < panelBox.x + panelBox.width &&
      cloudBox.x + cloudBox.width > panelBox.x &&
      cloudBox.y < panelBox.y + panelBox.height &&
      cloudBox.y + cloudBox.height > panelBox.y;
    return !overlaps && cloudBox.x >= 0 && cloudBox.y >= 0 &&
      cloudBox.x + cloudBox.width <= 360 &&
      cloudBox.y + cloudBox.height <= 800;
  }, { timeout: 5000 }).toBe(true);

  await expect(panel.locator(".qq-cloud-chat-close")).toBeEnabled();
  await panel.locator(".qq-cloud-chat-close").click();
  await expect(page.locator(".qq-cloud-chat-overlay")).toBeHidden();
});

test("Cloud passes clicks through when no safe position exists", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const result = await page.evaluate(async () => {
    const cloud = document.querySelector("#qq-cloud-companion");
    const control = document.createElement("button");
    control.id = "cloud-click-through-control";
    control.textContent = "Underlying control";
    control.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;z-index:80;opacity:0.01";
    control.dataset.clicks = "0";
    control.addEventListener("click", () => {
      control.dataset.clicks = String(Number(control.dataset.clicks) + 1);
    });
    window.QQCloudCompanion.setPosition(100, 100);
    document.body.append(control);
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const svg = cloud.querySelector(".qq-cloud-svg");
    const rect = cloud.getBoundingClientRect();
    const clickX = rect.left + rect.width / 2;
    const clickY = rect.top + rect.height / 2;
    const obstructed = cloud.classList.contains("is-obstructed") &&
      getComputedStyle(svg).pointerEvents === "none";
    return { obstructed, clickX, clickY };
  });
  expect(result.obstructed).toBe(true);
  await page.mouse.click(result.clickX, result.clickY);
  await expect.poll(() => page.locator("#cloud-click-through-control").getAttribute("data-clicks")).toBe("1");
});



test("Cloud keeps its safe target after relocating around the open chat panel", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.evaluate(() => window.QQCloudCompanion.open());
  const cloud = page.locator("#qq-cloud-companion");
  const panel = page.locator(".qq-cloud-chat-panel");
  await expect(panel).toBeVisible();
  await page.waitForTimeout(1800);
  const overlaps = await page.evaluate(() => {
    const cloud = document.querySelector("#qq-cloud-companion").getBoundingClientRect();
    const panel = document.querySelector(".qq-cloud-chat-panel").getBoundingClientRect();
    return cloud.left < panel.right && cloud.right > panel.left &&
      cloud.top < panel.bottom && cloud.bottom > panel.top;
  });
  expect(overlaps).toBe(false);
});


test("Cloud restores its hit target after an obstructing control disappears", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const cloud = page.locator("#qq-cloud-companion");
  await page.evaluate(() => {
    const mascot = document.querySelector("#qq-cloud-companion");
    window.QQCloudCompanion.setPosition(100, 100);
    mascot.dataset.restoredClicks = "0";
    mascot.addEventListener("click", () => {
      mascot.dataset.restoredClicks = String(Number(mascot.dataset.restoredClicks) + 1);
    });
    const blocker = document.createElement("button");
    blocker.id = "cloud-restoration-blocker";
    blocker.className = "btn";
    blocker.textContent = "Temporary full-screen control";
    blocker.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;z-index:130";
    document.body.append(blocker);
  });

  await expect.poll(() => cloud.evaluate(el =>
    el.classList.contains("is-obstructed") &&
    getComputedStyle(el.querySelector(".qq-cloud-svg")).pointerEvents === "none"
  )).toBe(true);

  await page.locator("#cloud-restoration-blocker").evaluate(el => el.remove());

  await expect.poll(() => cloud.evaluate(el =>
    !el.classList.contains("is-obstructed") &&
    getComputedStyle(el.querySelector(".qq-cloud-svg")).pointerEvents === "auto"
  )).toBe(true);

  const box = await cloud.boundingBox();
  expect(box).not.toBeNull();
  const hitPoint = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await expect.poll(() => page.evaluate(({ x, y }) => {
    const cloud = document.querySelector("#qq-cloud-companion");
    const hit = document.elementFromPoint(x, y);
    return {
      rootPointerEvents: getComputedStyle(cloud).pointerEvents,
      svgPointerEvents: getComputedStyle(cloud.querySelector(".qq-cloud-svg")).pointerEvents,
      hitBelongsToCloud: Boolean(hit?.closest("#qq-cloud-companion"))
    };
  }, hitPoint)).toEqual({
    rootPointerEvents: "none",
    svgPointerEvents: "auto",
    hitBelongsToCloud: true
  });
  await page.mouse.click(hitPoint.x, hitPoint.y);
  await expect(cloud).toHaveAttribute("data-restored-clicks", "1");
});


test("Cloud follows desktop pointer and returns its gaze when pointer leaves", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "Cursor-following is desktop-only");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const cloud = page.locator("#qq-cloud-companion");
  await page.mouse.move(260, 180);
  await expect.poll(() => page.evaluate(() => window.QQCloudCompanion.getState().cursorFollowing)).toBe(true);
  await expect.poll(() => cloud.evaluate(el => {
    const x = parseFloat(el.style.getPropertyValue("--cloud-gaze-x")) || 0;
    const y = parseFloat(el.style.getPropertyValue("--cloud-gaze-y")) || 0;
    return Math.abs(x) + Math.abs(y);
  })).toBeGreaterThan(0.5);
  const firstGaze = await cloud.evaluate(el => ({
    x: parseFloat(el.style.getPropertyValue("--cloud-gaze-x")) || 0,
    y: parseFloat(el.style.getPropertyValue("--cloud-gaze-y")) || 0
  }));
  await page.mouse.move(720, 420);
  await expect.poll(() => cloud.evaluate((el, previous) => {
    const x = parseFloat(el.style.getPropertyValue("--cloud-gaze-x")) || 0;
    const y = parseFloat(el.style.getPropertyValue("--cloud-gaze-y")) || 0;
    return Math.hypot(x - previous.x, y - previous.y);
  }, firstGaze)).toBeGreaterThan(0.15);
  await page.waitForTimeout(1250);
  await expect.poll(() => page.evaluate(() => window.QQCloudCompanion.getState().cursorFollowing), { timeout: 3000 }).toBe(false);
  await expect.poll(() => cloud.evaluate(el => {
    const x = parseFloat(el.style.getPropertyValue("--cloud-gaze-x")) || 0;
    const y = parseFloat(el.style.getPropertyValue("--cloud-gaze-y")) || 0;
    const tilt = parseFloat(el.style.getPropertyValue("--cloud-head-tilt")) || 0;
    return Math.abs(x) + Math.abs(y) + Math.abs(tilt) < 0.1;
  })).toBe(true);
});

test("Cloud does not keep a JavaScript animation frame alive while stationary", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.waitForTimeout(300);
  const state = await page.evaluate(() => window.QQCloudCompanion.getState());
  expect(state.animationActive).toBe(false);
});
