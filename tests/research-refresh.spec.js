const { test, expect } = require("@playwright/test");
test.use({ serviceWorkers:"block", reducedMotion:"reduce" });

test("a successful delayed quote and its expiry preserve the research window, query, focus and position", async ({page, hasTouch}) => {
  const press = locator => hasTouch ? locator.tap() : locator.click();
  await page.setViewportSize({width:390,height:744});
  await page.clock.install({time:new Date("2026-12-31T16:00:00Z")});
  await page.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1"
    ? route.continue() : route.abort());
  await page.route("**/data/*-lines.html", route => route.fulfill({body:""}));
  await page.goto("/");
  await page.evaluate(() => {
    const delayed = new Promise(done => {
      window.releaseResearchQuote = () => {
        const now = Date.now();
        const event = {
          id:"delayed-fixture", league:"NFL", date:"2026-12-31",
          away:"CHI", home:"BUF", startsAt:new Date(now+3600000).toISOString(),
          offers: [
            {line:220.5, price:-110, bookId:"fanduel", book:"FanDuel", expires:240000},
            {line:224.5, price:-115, bookId:"draftkings", book:"DraftKings", alternate:true, expires:120000},
          ].map(({expires, ...quote}) => ({
            event:"delayed-fixture", player:"00-0034857", playerName:"Josh Allen",
            team:"BUF", market:"passing_yards", side:"Over",
            updatedAt:new Date(now-1000).toISOString(), expiresAt:new Date(now+expires).toISOString(),
            ...quote,
          })),
        };
        bookEvent = event;
        done(event);
      };
    });
    loadBooks = () => delayed;
  });
  await page.locator("#homeSearch").fill("Josh Allen");
  await press(page.locator("#homeMatches .playerLink").first());
  const profile = page.locator("#profile.active");
  const chart = profile.locator(".marketDetail");
  await expect(chart.locator(".barScroll")).toBeVisible();
  await expect(chart.locator(".researchReference")).toContainText("no book line");
  await press(chart.getByRole("button",{name:"L10",exact:true}));
  await press(profile.getByText("All props",{exact:true}));
  const markets = profile.getByLabel("Search all props");
  await markets.fill("pass");
  await markets.evaluate(input => input.setSelectionRange(2,2));
  const beforeQuote = await page.evaluate(() => scrollY);
  await page.evaluate(() => window.releaseResearchQuote());
  await expect(chart.locator(".researchReference")).toContainText("220.5");
  await expect(markets).toHaveValue("pass");
  await expect(markets).toBeFocused();
  expect(await markets.evaluate(input => input.selectionStart)).toBe(2);
  expect(await page.evaluate(() => scrollY)).toBe(beforeQuote);
  await expect(chart.locator(".bars button")).toHaveCount(10);

  await press(chart.getByText(/Compare books · 2 current/));
  const comparison = chart.getByLabel("Reference line");
  await comparison.selectOption({label:"DraftKings · Over 224.5 (-115)"});
  const comparisons = chart.getByLabel("Search books or lines");
  await comparisons.fill("224");
  await comparisons.evaluate(input => input.setSelectionRange(1,1));
  const beforeExpiry = await page.evaluate(() => scrollY);
  await page.clock.fastForward(121000);
  await expect(chart.getByText(/Compare books · 1 current/)).toBeVisible();
  await expect(chart.locator(".researchReference")).toContainText(/last verified/i);
  await expect(chart.locator(".researchReference")).not.toContainText("-115");
  await expect(comparisons).toBeFocused();
  await expect(comparisons).toHaveValue("224");
  expect(await comparisons.evaluate(input => input.selectionStart)).toBe(1);
  expect(await page.evaluate(() => scrollY)).toBe(beforeExpiry);
  await expect(chart.locator(".bars button")).toHaveCount(10);
  await page.goBack();
  await expect(page.locator("#home.active")).toBeVisible();
  await expect(page.locator("#homeSearch")).toHaveValue("Josh Allen");
});

test("verified NFL history renders while matchup context is still loading", async ({page, hasTouch}) => {
  const press = locator => hasTouch ? locator.tap() : locator.click();
  await page.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1"
    ? route.continue() : route.abort());
  await page.route("**/data/*-lines.html", route => route.fulfill({body:""}));
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  await page.route("**/data/nfl/context.json", async route => {
    await pending;
    await route.continue();
  });
  try {
    await page.goto("/");
    await page.locator("#homeSearch").fill("Josh Allen");
    await press(page.locator("#homeMatches .playerLink").first());
    const chart = page.locator("#profile.active .marketDetail");
    await expect(chart.locator(".barScroll")).toBeVisible();
    await expect(chart.locator(".researchReference")).toContainText("Loading matchup context");
    await press(chart.getByRole("button", {name:"L10",exact:true}));
    release();
    await expect(chart.locator(".researchReference")).not.toContainText("Loading matchup context");
    await expect(chart.locator(".ranges [aria-pressed=true]")).toHaveText("L10");
  } finally {
    release();
  }
});
