// Run against a local static checkout. The same probe works on pre-v57 builds.
const {chromium, devices} = require("playwright");
const assert = require("node:assert/strict");
const url = "http://127.0.0.1:8203/";
(async () => {
  const browser = await chromium.launch();
  try {
    for (const [device, options] of [
      ["phone", devices["Pixel 5"]],
      ["desktop", {viewport:{width:1440,height:900}}]
    ]) {
      const page = await browser.newPage({...options, serviceWorkers:"block"});
      await page.route("**/*", route => route.request().url().startsWith(url)
        ? route.continue() : route.abort());
      await page.addInitScript(() => {
        window.clicks = 0;
        window.durations = [];
        document.addEventListener("click", () => window.clicks++, true);
        new PerformanceObserver(list => {
          for (const e of list.getEntries()) if (e.interactionId) window.durations.push(e.duration);
        }).observe({type:"event",durationThreshold:16,buffered:true});
      });
      await page.goto(url);
      await page.waitForSelector(".previewGame");
      await page.waitForSelector(".pulseStats");
      await page.waitForLoadState("networkidle");
      const home = await page.evaluate(() => ({
        elements: document.querySelectorAll("*").length,
        resources: performance.getEntriesByType("resource").length
      }));
      if (await page.locator(".previewProps").count()) {
        await page.locator(".previewProps").first().click();
      } else {
        await page.locator(".previewGame").first().click();
        await page.locator("#seasonBoard .jump").filter({hasText:"Props & research"}).first().click();
      }
      await page.waitForSelector("#parlay.active");
      await page.waitForLoadState("networkidle");
      const result = await page.evaluate(() => ({
        clicks: window.clicks, selected: !!chosenGame, eventDurations: window.durations
      }));
      assert(result.selected);
      console.log({device,...home,...result});
      await page.close();
    }
  } finally {
    await browser.close();
  }
})();
