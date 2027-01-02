const { test, expect } = require("@playwright/test");
const http = require("node:http");
const { readFileSync } = require("node:fs");
const cacheVersion = readFileSync(require.resolve("../sw.js"), "utf8")
  .match(/^const CACHE = "(prop-edge-v\d+)";/m)?.[1];

// A real origin outage still lets WebKit dispatch fetch events to the service
// worker. WebKit's protocol-level offline switch can stop navigation earlier.
test("installed Pages shell survives navigation during an origin outage", async ({
  page,
  baseURL,
}) => {
  const server = http.createServer(async (req, res) => {
    const path = req.url.slice("/Prop-Edge".length);
    if (!req.url.startsWith("/Prop-Edge/")) return res.writeHead(404).end();
    try {
      const r = await fetch(baseURL + path);
      const body = Buffer.from(await r.arrayBuffer());
      res.writeHead(r.status, {
        "Content-Type":
          r.headers.get("content-type") || "application/octet-stream",
      });
      res.end(body);
    } catch {
      res.writeHead(502).end();
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const origin = "http://127.0.0.1:" + server.address().port + "/Prop-Edge/";
    await page.goto(origin);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await expect
      .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller))
      .toBeTruthy();
    // Isolate cache inspection from WebKit's failing socket pool. Compare
    // the same installed entries before and after the disconnected interaction.
    const installedFiles = () =>
      page.evaluate(async name => {
        const names = await caches.keys();
        if (!names.includes(name)) throw Error("Installed shell missing");
        const cache = await caches.open(name);
        return (await cache.keys()).map((r) => r.url).sort();
      }, cacheVersion);
    expect(cacheVersion).toMatch(/^prop-edge-v\d+$/);
    const before = await installedFiles();
    expect(before).toContain(origin);
    expect(
      before.some(
        (url) => url.includes("/data/") || url.includes("workers.dev"),
      ),
    ).toBe(false);
    // Shut the listener down cleanly. Resetting each individual socket while
    // WebKit still has active requests conflates socket errors with storage failure.
    await page.waitForLoadState("networkidle");
    await new Promise((resolve) => {
      server.close(resolve);
      server.closeIdleConnections();
    });
    expect(server.listening).toBe(false);
    await page.goto(origin + "?source=home", { waitUntil: "domcontentloaded" });
    await expect(page.locator("#homeSearch")).toBeVisible();
    await page.locator("#nbaLoad").click();
    await expect(page.locator("#intelSport")).toHaveText("NBA");
    await expect(page.locator(".tapOffer")).toHaveCount(0);
    await expect(page.locator("#gamePreview")).toContainText(
      "Schedule unavailable.",
    );
    // Check the identical cache while the origin is still completely offline.
    await page.waitForLoadState("networkidle");
    const after = await installedFiles();
    expect(
      after.some(
        (url) => url.includes("/data/") || url.includes("workers.dev"),
      ),
    ).toBe(false);
    expect(after).toEqual(before);
  } finally {
    if (server.listening) server.close();
    server.closeAllConnections();
  }
});
