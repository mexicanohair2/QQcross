const { test, expect } = require("@playwright/test");

test("Desktop render telemetry records frame pacing, long tasks and page weight", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "Desktop performance telemetry");
  test.skip(process.env.QQC_PERF_RUN !== "1", "Run in the isolated desktop benchmark step");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.locator("#qq-cloud-companion")).toBeVisible();
  await page.waitForTimeout(350);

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

  console.info("QQCROSS_DESKTOP_PERF_METRICS", JSON.stringify(metrics));
  await testInfo.attach("qqcross-desktop-performance.json", {
    body: JSON.stringify(metrics, null, 2),
    contentType: "application/json"
  });
  expect(metrics.sampleCount).toBeGreaterThanOrEqual(250);
  expect(metrics.domElements).toBeGreaterThan(0);
});
