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

test("Desktop diagnostic isolates Cloud motion and visual-effect overhead", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "Desktop performance diagnostic");
  test.skip(process.env.QQC_PERF_RUN !== "1", "Run in the isolated desktop benchmark step");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.locator("#qq-cloud-companion")).toBeVisible();

  const scenarios = [
    { name: "normal", css: "" },
    { name: "cloud-motion-paused", css: "#qq-cloud-companion, #qq-cloud-companion * { animation: none !important; transition: none !important; }" },
    { name: "backdrop-blur-disabled", css: "* { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }" },
    { name: "cloud-visual-effects-disabled", css: "#qq-cloud-companion, #qq-cloud-companion * { animation: none !important; transition: none !important; filter: none !important; }" }
  ];

  const samples = [];
  for (const scenario of scenarios) {
    const metrics = await page.evaluate(async css => {
      let style = null;
      if (css) {
        style = document.createElement("style");
        style.dataset.qqPerfDiagnostic = "true";
        style.textContent = css;
        document.head.append(style);
        await new Promise(resolve => setTimeout(resolve, 250));
      }
      const intervals = [];
      await new Promise(resolve => {
        let previous = 0;
        let frames = 0;
        const sample = now => {
          if (previous) intervals.push(now - previous);
          previous = now;
          frames += 1;
          if (frames >= 181) resolve();
          else requestAnimationFrame(sample);
        };
        requestAnimationFrame(sample);
      });
      const sorted = [...intervals].sort((a, b) => a - b);
      const mean = intervals.reduce((sum, value) => sum + value, 0) / Math.max(1, intervals.length);
      const result = {
        sampleCount: intervals.length,
        meanFrameMs: Math.round(mean * 100) / 100,
        medianFrameMs: Math.round((sorted[Math.floor(sorted.length / 2)] || 0) * 100) / 100,
        p95FrameMs: Math.round((sorted[Math.floor((sorted.length - 1) * .95)] || 0) * 100) / 100,
        averageFps: Math.round(1000 / Math.max(1, mean) * 10) / 10
      };
      style?.remove();
      await new Promise(resolve => setTimeout(resolve, 250));
      return result;
    }, scenario.css);
    samples.push({ scenario: scenario.name, ...metrics });
  }

  const report = {
    viewport: { width: 1440, height: 900, devicePixelRatio: await page.evaluate(() => devicePixelRatio) },
    purpose: "Diagnostic comparison only; not a physical-device benchmark or a performance pass threshold.",
    samples
  };
  console.info("QQCROSS_DESKTOP_EFFECT_DIAGNOSTIC", JSON.stringify(report));
  await testInfo.attach("qqcross-desktop-effect-diagnostic.json", {
    body: JSON.stringify(report, null, 2),
    contentType: "application/json"
  });
  expect(samples.every(sample => sample.sampleCount >= 150)).toBe(true);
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
