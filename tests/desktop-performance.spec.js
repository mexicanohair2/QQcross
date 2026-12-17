const { test, expect } = require("@playwright/test");

test("Desktop workspace uses a board column and a separate control column", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "Desktop layout check");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const desktop = await page.evaluate(() => {
    const screen = document.createElement("section");
    screen.className = "screen game-screen";
    screen.innerHTML = '<header class="top game-topbar"></header><div class="score-strip qq-score-strip"></div><div class="ai-turn-status"></div><div class="board-wrap scanword-wrap"><div class="scanword-board"></div></div><div class="game-tools"><div class="letter-area"></div><div class="items"></div></div>';
    document.body.append(screen);
    const board = screen.querySelector(".board-wrap");
    const tools = screen.querySelector(".game-tools");
    const result = {
      display: getComputedStyle(screen).display,
      columns: getComputedStyle(screen).gridTemplateColumns.trim().split(" ").filter(Boolean).length,
      boardColumn: getComputedStyle(board).gridColumnStart,
      toolsColumn: getComputedStyle(tools).gridColumnStart,
      boardLeft: board.getBoundingClientRect().left,
      toolsLeft: tools.getBoundingClientRect().left
    };
    screen.remove();
    return result;
  });
  expect(desktop.display).toBe("grid");
  expect(desktop.columns).toBe(2);
  expect(desktop.boardColumn).toBe("1");
  expect(desktop.toolsColumn).toBe("2");
  expect(desktop.boardLeft).toBeLessThan(desktop.toolsLeft);

  await page.setViewportSize({ width: 390, height: 844 });
  const mobileDisplay = await page.evaluate(() => {
    const screen = document.createElement("section");
    screen.className = "screen game-screen";
    document.body.append(screen);
    const display = getComputedStyle(screen).display;
    screen.remove();
    return display;
  });
  expect(mobileDisplay).toBe("flex");
});

test("Cloud positioning does not retain obsolete left/top transitions or layer hints", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "Desktop compositor positioning check");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const result = await page.evaluate(() => {
    const cloud = document.querySelector("#qq-cloud-companion");
    const style = getComputedStyle(cloud);
    window.QQCloudCompanion.setPosition(160, 160);
    return {
      transitionProperty: style.transitionProperty,
      willChange: style.willChange,
      translate: getComputedStyle(cloud).translate
    };
  });
  expect(result.transitionProperty.split(",").map(value => value.trim())).not.toContain("left");
  expect(result.transitionProperty.split(",").map(value => value.trim())).not.toContain("top");
  expect(result.willChange).not.toMatch(/(?:^|\s)(?:left|top)(?:\s|$)/);
  expect(result.translate).toContain("160px");
});

test("Themed surfaces retain a reduced backdrop blur", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(() => {
    const selector = "html[data-qq-theme] .card, html[data-qq-theme] .hero, html[data-qq-theme] .notice, html[data-qq-theme] .register-card, html[data-qq-theme] .settings-card, html[data-qq-theme] .clue-popup, html[data-qq-theme] .friend-pick, html[data-qq-theme] .qq-daily-task, html[data-qq-theme] .panel, html[data-qq-theme] .modal-content, html[data-qq-theme] .profile-card, html[data-qq-theme] .friend-card, html[data-qq-theme] .match-card, html[data-qq-theme] .inventory-panel, html[data-qq-theme] .shop-card, html[data-qq-theme] .leaderboard-row";
    return [...document.querySelectorAll(selector)]
      .map(element => ({
        tag: element.tagName,
        className: typeof element.className === "string" ? element.className : "",
        backdropFilter: getComputedStyle(element).backdropFilter
      }))
      .filter(element => element.backdropFilter !== "none");
  });
  expect(result.length).toBeGreaterThan(0);
  expect(result.every(element => element.backdropFilter === "blur(8px)")).toBe(true);
});

test("Cloud panel open/close cycles keep a stable singleton DOM", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "Desktop companion lifecycle check");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.locator("#qq-cloud-companion")).toBeVisible();

  const result = await page.evaluate(async () => {
    const cloud = document.querySelector("#qq-cloud-companion");
    const panel = document.querySelector(".qq-cloud-chat-overlay");
    const reply = document.querySelector("#qq-cloud-reply");
    if (!cloud || !panel || !reply || !window.QQCloudCompanion) {
      return { available: false };
    }

    const initial = { cloud, panel, reply };
    const counts = [];
    for (let cycle = 0; cycle < 10; cycle += 1) {
      window.QQCloudCompanion.open();
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const opened = !panel.hidden && panel.getAttribute("aria-hidden") === "false";
      window.QQCloudCompanion.close();
      await new Promise(resolve => requestAnimationFrame(resolve));
      counts.push({
        opened,
        cloud: document.querySelectorAll("#qq-cloud-companion").length,
        panel: document.querySelectorAll(".qq-cloud-chat-overlay").length,
        reply: document.querySelectorAll("#qq-cloud-reply").length,
        contentChildren: panel.querySelector(".qq-cloud-chat-content")?.childElementCount ?? -1
      });
    }

    return {
      available: true,
      stableReferences:
        document.querySelector("#qq-cloud-companion") === initial.cloud &&
        document.querySelector(".qq-cloud-chat-overlay") === initial.panel &&
        document.querySelector("#qq-cloud-reply") === initial.reply,
      counts
    };
  });

  expect(result.available).toBe(true);
  expect(result.stableReferences).toBe(true);
  expect(result.counts).toHaveLength(10);
  expect(result.counts.every(cycle =>
    cycle.opened && cycle.cloud === 1 && cycle.panel === 1 && cycle.reply === 1 &&
    cycle.contentChildren === 0
  )).toBe(true);
});

test("Desktop diagnostic isolates Cloud motion and visual-effect overhead", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "Desktop performance diagnostic");
  test.skip(process.env.QQC_PERF_RUN !== "1", "Run in the isolated desktop benchmark step");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.locator("#qq-cloud-companion")).toBeVisible();

  const surfaceSelector = "html[data-qq-theme] .card, html[data-qq-theme] .hero, html[data-qq-theme] .notice, html[data-qq-theme] .register-card, html[data-qq-theme] .settings-card, html[data-qq-theme] .clue-popup, html[data-qq-theme] .friend-pick, html[data-qq-theme] .qq-daily-task, html[data-qq-theme] .panel, html[data-qq-theme] .modal-content, html[data-qq-theme] .profile-card, html[data-qq-theme] .friend-card, html[data-qq-theme] .match-card, html[data-qq-theme] .inventory-panel, html[data-qq-theme] .shop-card, html[data-qq-theme] .leaderboard-row";
  const scenarios = [
    { name: "normal", css: "" },
    { name: "surface-blur-4px", css: surfaceSelector + " { backdrop-filter: blur(4px) !important; -webkit-backdrop-filter: blur(4px) !important; }" },
    { name: "surface-blur-disabled", css: surfaceSelector + " { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }" },
    { name: "navigation-blur-disabled", css: "html[data-qq-theme] .nav { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }" },
    { name: "reply-bubble-blur-disabled", css: ".qq-cloud-reply { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }" },
    { name: "all-backdrop-blur-disabled", css: "* { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }" },
    { name: "cloud-motion-paused", css: "#qq-cloud-companion, #qq-cloud-companion * { animation: none !important; transition: none !important; }" },
    { name: "cloud-visual-effects-disabled", css: "#qq-cloud-companion, #qq-cloud-companion * { animation: none !important; transition: none !important; filter: none !important; }" }
  ];
  const order = [...scenarios, ...scenarios.slice().reverse()];
  const samples = [];

  for (const scenario of order) {
    const metrics = await page.evaluate(async ({ css, surfaceSelector }) => {
      let style = null;
      if (css) {
        style = document.createElement("style");
        style.dataset.qqPerfDiagnostic = "true";
        style.textContent = css;
        document.head.append(style);
        await new Promise(resolve => setTimeout(resolve, 300));
      }
      const intervals = [];
      await new Promise(resolve => {
        let previous = 0;
        let frames = 0;
        const sample = now => {
          if (previous) intervals.push(now - previous);
          previous = now;
          frames += 1;
          if (frames >= 121) resolve();
          else requestAnimationFrame(sample);
        };
        requestAnimationFrame(sample);
      });
      const sorted = [...intervals].sort((a, b) => a - b);
      const mean = intervals.reduce((sum, value) => sum + value, 0) / Math.max(1, intervals.length);
      const blurCount = selector => [...document.querySelectorAll(selector)]
        .filter(element => {
          const value = getComputedStyle(element).backdropFilter;
          return value && value !== "none";
        }).length;
      const result = {
        sampleCount: intervals.length,
        meanFrameMs: Math.round(mean * 100) / 100,
        medianFrameMs: Math.round((sorted[Math.floor(sorted.length / 2)] || 0) * 100) / 100,
        p95FrameMs: Math.round((sorted[Math.floor((sorted.length - 1) * .95)] || 0) * 100) / 100,
        averageFps: Math.round(1000 / Math.max(1, mean) * 10) / 10,
        activeBlurElements: {
          surfaces: blurCount(surfaceSelector),
          surfaceDetails: [...document.querySelectorAll(surfaceSelector)]
            .filter(element => getComputedStyle(element).backdropFilter !== "none")
            .map(element => ({
              tag: element.tagName,
              className: typeof element.className === "string" ? element.className : "",
              backdropFilter: getComputedStyle(element).backdropFilter,
              rect: {
                width: Math.round(element.getBoundingClientRect().width),
                height: Math.round(element.getBoundingClientRect().height)
              }
            })),
          navigation: blurCount("html[data-qq-theme] .nav"),
          replyBubble: blurCount(".qq-cloud-reply"),
          allDocument: blurCount("*")
        }
      };
      style?.remove();
      await new Promise(resolve => setTimeout(resolve, 200));
      return result;
    }, { css: scenario.css, surfaceSelector });
    samples.push({ scenario: scenario.name, ...metrics });
  }

  const grouped = scenarios.map(scenario => {
    const entries = samples.filter(sample => sample.scenario === scenario.name);
    const mean = entries.reduce((sum, sample) => sum + sample.meanFrameMs, 0) / Math.max(1, entries.length);
    return {
      scenario: scenario.name,
      repetitions: entries.length,
      meanOfMeansFrameMs: Math.round(mean * 100) / 100,
      averageFpsFromMean: Math.round(1000 / Math.max(1, mean) * 10) / 10,
      samples: entries
    };
  });
  const report = {
    viewport: { width: 1440, height: 900, devicePixelRatio: await page.evaluate(() => devicePixelRatio) },
    purpose: "Repeated diagnostic comparison only; not a physical-device benchmark or a performance pass threshold.",
    grouped,
    sequence: samples
  };
  console.info("QQCROSS_DESKTOP_EFFECT_DIAGNOSTIC_V2", JSON.stringify(report));
  await testInfo.attach("qqcross-desktop-effect-diagnostic-v2.json", {
    body: JSON.stringify(report, null, 2),
    contentType: "application/json"
  });
  expect(samples.length).toBe(scenarios.length * 2);
  expect(samples.every(sample => sample.sampleCount >= 100)).toBe(true);
});

test("Desktop render telemetry records frame pacing, long tasks and page weight", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "Desktop performance telemetry");
  test.skip(process.env.QQC_PERF_RUN !== "1", "Run in the isolated desktop benchmark step");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.locator("#qq-cloud-companion")).toBeVisible();
  await page.waitForTimeout(350);

  const controlPage = await page.context().newPage();
  await controlPage.setViewportSize({ width: 1440, height: 900 });
  await controlPage.setContent("<!doctype html><html><head><title>rAF control</title></head><body></body></html>");
  const browserBaseline = await controlPage.evaluate(async () => {
    const intervals = [];
    await new Promise(resolve => {
      let previous = 0;
      let frames = 0;
      const sample = now => {
        if (previous) intervals.push(now - previous);
        previous = now;
        frames += 1;
        if (frames >= 121) resolve();
        else requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    const sorted = [...intervals].sort((a, b) => a - b);
    const mean = intervals.reduce((sum, value) => sum + value, 0) / Math.max(1, intervals.length);
    return {
      sampleCount: intervals.length,
      meanFrameMs: Math.round(mean * 100) / 100,
      medianFrameMs: Math.round((sorted[Math.floor(sorted.length / 2)] || 0) * 100) / 100,
      p95FrameMs: Math.round((sorted[Math.floor((sorted.length - 1) * .95)] || 0) * 100) / 100,
      averageFps: Math.round(1000 / Math.max(1, mean) * 10) / 10
    };
  });
  await controlPage.close();
  await page.bringToFront();

  const metrics = await page.evaluate(async () => {
    const longTasks = [];
    let observer = null;
    if ("PerformanceObserver" in window) {
      try {
        observer = new PerformanceObserver(list => {
          for (const entry of list.getEntries()) {
            if (entry.duration >= 50) longTasks.push({
              startTime: Math.round(entry.startTime * 100) / 100,
              duration: Math.round(entry.duration * 100) / 100
            });
          }
        });
        observer.observe({ type: "longtask", buffered: false });
      } catch {
        observer = null;
      }
    }

    const started = performance.now();
    const frameIntervals = [];
    await new Promise(resolve => {
      let previous = 0;
      let frames = 0;
      const sample = now => {
        if (previous) frameIntervals.push(now - previous);
        previous = now;
        frames += 1;
        if (frames >= 301) resolve();
        else requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    const elapsed = performance.now() - started;
    observer?.disconnect();

    const sorted = [...frameIntervals].sort((a, b) => a - b);
    const percentile = p => sorted.length
      ? Math.round(sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p))] * 100) / 100
      : null;
    const mean = frameIntervals.length
      ? frameIntervals.reduce((sum, value) => sum + value, 0) / frameIntervals.length
      : 0;
    const resources = performance.getEntriesByType("resource")
      .sort((a, b) => (b.transferSize || 0) - (a.transferSize || 0))
      .slice(0, 8)
      .map(entry => ({
        name: new URL(entry.name).pathname.split("/").pop() || entry.name,
        durationMs: Math.round(entry.duration),
        transferBytes: entry.transferSize || null,
        decodedBytes: entry.decodedBodySize || null
      }));
    const cloud = window.QQCloudCompanion?.getState?.() || null;
    const runningAnimations = document.getAnimations().filter(animation => animation.playState === "running").length;
    const cloudAnimations = document.querySelector("#qq-cloud-companion")
      ? document.querySelector("#qq-cloud-companion").getAnimations({ subtree: true }).filter(animation => animation.playState === "running").length
      : 0;
    return {
      viewport: { width: innerWidth, height: innerHeight, devicePixelRatio },
      sampleCount: frameIntervals.length,
      elapsedMs: Math.round(elapsed),
      meanFrameMs: Math.round(mean * 100) / 100,
      medianFrameMs: percentile(0.5),
      p95FrameMs: percentile(0.95),
      maxFrameMs: sorted.length ? Math.round(sorted[sorted.length - 1] * 100) / 100 : null,
      averageFps: mean ? Math.round(1000 / mean * 10) / 10 : null,
      longTasks,
      longTaskCount: longTasks.length,
      domElements: document.querySelectorAll("*").length,
      runningCssAnimations: runningAnimations,
      cloudCssAnimations: cloudAnimations,
      cloudAnimationFramePending: cloud?.animationActive ?? null,
      topResources: resources,
      navigationMs: Math.round(performance.getEntriesByType("navigation")[0]?.duration || 0)
    };
  });

  const report = { ...metrics, browserBaseline };
  console.info("QQCROSS_DESKTOP_PERF_METRICS", JSON.stringify(report));
  await testInfo.attach("qqcross-desktop-performance.json", {
    body: JSON.stringify(report, null, 2),
    contentType: "application/json"
  });
  expect(metrics.sampleCount).toBeGreaterThanOrEqual(250);
  expect(metrics.domElements).toBeGreaterThan(0);
});


test("Cloud visibility changes do not accumulate movement intervals", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "Desktop companion visibility lifecycle check");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.locator("#qq-cloud-companion")).toBeVisible();

  const result = await page.evaluate(async () => {
    const cloud = document.querySelector("#qq-cloud-companion");
    const companion = window.QQCloudCompanion;
    if (!cloud || !companion) return { available: false };

    let hidden = false;
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => hidden
    });

    const nativeSetInterval = window.setInterval.bind(window);
    const nativeClearInterval = window.clearInterval.bind(window);
    const movementIntervals = new Set();
    window.setInterval = (callback, delay, ...args) => {
      const id = nativeSetInterval(callback, delay, ...args);
      if (Number(delay) === 15000) movementIntervals.add(id);
      return id;
    };
    window.clearInterval = id => {
      movementIntervals.delete(id);
      return nativeClearInterval(id);
    };

    const cycles = [];
    for (let cycle = 0; cycle < 8; cycle += 1) {
      hidden = true;
      document.dispatchEvent(new Event("visibilitychange"));
      await new Promise(resolve => requestAnimationFrame(resolve));
      const hiddenState = {
        pausedClass: cloud.classList.contains("is-paused"),
        animationActive: companion.getState().animationActive,
        movementIntervals: movementIntervals.size
      };

      hidden = false;
      document.dispatchEvent(new Event("visibilitychange"));
      await new Promise(resolve => setTimeout(resolve, 40));
      const visibleState = {
        pausedClass: cloud.classList.contains("is-paused"),
        animationActive: companion.getState().animationActive,
        movementIntervals: movementIntervals.size
      };
      cycles.push({ hidden: hiddenState, visible: visibleState });
    }

    const stableReferences =
      document.querySelector("#qq-cloud-companion") === cloud &&
      window.QQCloudCompanion === companion;
    const finalState = {
      stableReferences,
      cycles,
      activeMovementIntervals: movementIntervals.size
    };

    hidden = true;
    document.dispatchEvent(new Event("visibilitychange"));
    for (const id of movementIntervals) nativeClearInterval(id);
    movementIntervals.clear();
    window.setInterval = nativeSetInterval;
    window.clearInterval = nativeClearInterval;
    return finalState;
  });

  expect(result.available).not.toBe(false);
  expect(result.stableReferences).toBe(true);
  expect(result.cycles).toHaveLength(8);
  expect(result.cycles.every(cycle =>
    cycle.hidden.pausedClass &&
    !cycle.hidden.animationActive &&
    cycle.hidden.movementIntervals === 0 &&
    !cycle.visible.pausedClass &&
    cycle.visible.movementIntervals === 1
  )).toBe(true);
  expect(result.activeMovementIntervals).toBe(1);
});


test("Desktop gameplay frame telemetry samples the real scanword screen", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "Desktop gameplay performance telemetry");
  test.skip(process.env.QQC_PERF_RUN !== "1", "Run in the isolated desktop benchmark step");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/?debugTiming=1");
  await expect(page.locator("#guestPlay")).toBeVisible({ timeout: 15_000 });
  await page.locator("#guestPlay").click();
  await expect(page.locator("#play-toggle")).toBeVisible();
  await page.locator("#play-toggle").click();
  await expect(page.locator("#practice")).toBeVisible();
  await page.locator("#practice").click();
  await expect(page.locator(".game-screen")).toBeVisible({ timeout: 60_000 });
  await expect(page.locator(".scanword-board")).toBeVisible();
  await expect(page.locator(".letter.letter-enter")).toHaveCount(0, { timeout: 5_000 });
  await page.waitForTimeout(500);

  const metrics = await page.evaluate(async () => {
    const longTasks = [];
    let observer = null;
    if ("PerformanceObserver" in window) {
      try {
        observer = new PerformanceObserver(list => {
          for (const entry of list.getEntries()) {
            if (entry.duration >= 50) longTasks.push({
              startTime: Math.round(entry.startTime * 100) / 100,
              duration: Math.round(entry.duration * 100) / 100
            });
          }
        });
        observer.observe({ type: "longtask", buffered: false });
      } catch {
        observer = null;
      }
    }

    const started = performance.now();
    const intervals = [];
    await new Promise(resolve => {
      let previous = 0;
      let frames = 0;
      const sample = now => {
        if (previous) intervals.push(now - previous);
        previous = now;
        frames += 1;
        if (frames >= 301) resolve();
        else requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    const elapsed = performance.now() - started;
    observer?.disconnect();

    const sorted = [...intervals].sort((a, b) => a - b);
    const mean = intervals.reduce((sum, value) => sum + value, 0) / Math.max(1, intervals.length);
    const percentile = p => sorted.length
      ? Math.round(sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p))] * 100) / 100
      : null;
    const backdropSurfaces = [...document.querySelectorAll("body *")].map(element => {
      const style = getComputedStyle(element);
      if (style.backdropFilter === "none" && style.webkitBackdropFilter === "none") return null;
      const rect = element.getBoundingClientRect();
      return {
        tag: element.tagName,
        className: typeof element.className === "string" ? element.className : "",
        backdropFilter: style.backdropFilter,
        area: Math.round(rect.width * rect.height)
      };
    }).filter(Boolean).slice(0, 20);
    const cloud = window.QQCloudCompanion?.getState?.() || null;
    const runningAnimations = document.getAnimations().filter(animation => animation.playState === "running").length;
    const memory = performance.memory ? {
      usedJSHeapSize: performance.memory.usedJSHeapSize,
      totalJSHeapSize: performance.memory.totalJSHeapSize,
      jsHeapSizeLimit: performance.memory.jsHeapSizeLimit
    } : null;

    return {
      scenario: "guest-practice-scanword",
      viewport: { width: innerWidth, height: innerHeight, devicePixelRatio },
      sampleCount: intervals.length,
      elapsedMs: Math.round(elapsed),
      meanFrameMs: Math.round(mean * 100) / 100,
      medianFrameMs: percentile(0.5),
      p95FrameMs: percentile(0.95),
      maxFrameMs: sorted.length ? Math.round(sorted[sorted.length - 1] * 100) / 100 : null,
      averageFps: mean ? Math.round(1000 / mean * 10) / 10 : null,
      longTasks,
      longTaskCount: longTasks.length,
      domElements: document.querySelectorAll("*").length,
      runningCssAnimations: runningAnimations,
      cloudAnimationFramePending: cloud?.animationActive ?? null,
      backdropSurfaces,
      memory
    };
  });

  console.info("QQCROSS_DESKTOP_GAMEPLAY_PERF", JSON.stringify(metrics));
  await testInfo.attach("qqcross-desktop-gameplay-performance.json", {
    body: JSON.stringify(metrics, null, 2),
    contentType: "application/json"
  });
  expect(metrics.sampleCount).toBeGreaterThanOrEqual(250);
  expect(metrics.domElements).toBeGreaterThan(0);
});
