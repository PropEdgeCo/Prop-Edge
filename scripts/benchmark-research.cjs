// Serve the checkout separately. Never benchmark against a live worker.
const { chromium, webkit, devices } = require("playwright");
const { performance } = require("node:perf_hooks");

const url = new URL(process.argv[2] || "http://127.0.0.1:8197/");
if (url.protocol !== "http:" || url.hostname !== "127.0.0.1")
  throw Error("Serve the candidate on http://127.0.0.1 before benchmarking.");

async function benchmark(name, engine, device) {
  const browser = await engine.launch();
  const samples = [];
  try {
    for (let run = 0; run < 3; run++) {
      const context = await browser.newContext({
        ...device, serviceWorkers: "block", reducedMotion: "reduce",
      });
      try {
        const page = await context.newPage();
        await page.clock.setFixedTime(new Date("2026-12-31T16:00:00Z"));
        await page.route("**/*", route => {
          const request = new URL(route.request().url());
          if (request.origin !== url.origin) return route.abort();
          if (/data\/.*-lines\.html$/.test(request.pathname)) return route.fulfill({ body: "" });
          return route.continue();
        });
        await page.goto(url.toString());
        await page.locator("#homeSearch").fill("Josh Allen");
        const player = page.locator("#homeMatches .playerLink").first();
        await player.waitFor();
        const started = performance.now();
        await player.click();
        await page.locator("#profile.active .marketRow[data-market=passing_yards]").waitFor();
        await page.locator("#profile.active .marketDetail .barScroll").waitFor();
        samples.push(Math.round(performance.now() - started));
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
  console.log(JSON.stringify({ browser: name, samplesMs: samples, medianMs: samples.slice().sort((a, b) => a - b)[1] }));
}

(async () => {
  await benchmark("iPhone WebKit", webkit, devices["iPhone 13"]);
  await benchmark("Desktop Chromium", chromium, { viewport: { width: 1440, height: 900 } });
})().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
