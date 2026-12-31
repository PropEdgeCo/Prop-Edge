const { test, expect } = require("@playwright/test");
async function fits(page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
}
test("cross-sport keyboard search and permanent navigation", async ({
  page,
}) => {
  await page.goto("/");
  const field = page.locator("#homeSearch");
  await field.fill("luka doncic");
  await expect(page.locator("#homeMatches button").first()).toContainText(
    "NBA",
  );
  await field.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.locator("#profile.active")).toContainText("LUKA DONCIC");
  await page.getByRole("button",{name:"← Matchday"}).click();
  await expect(field).toHaveValue("luka doncic");
  await expect(page.locator("#homeMatches .playerLink").first()).toContainText("Luka Doncic");
  await page.locator("#homeMatches .playerLink").first().click();
  await expect(page.locator("#profile.active")).toContainText("LUKA DONCIC");
  await expect(page.locator(".quick")).toBeInViewport();
  await fits(page);
  await page.setViewportSize({ width: 320, height: 680 });
  await fits(page);
  await page.locator("#findAnywhere").click();
  await expect(field).toBeFocused();
  await field.fill("buffalo");
  await expect(page.locator("#homeMatches")).toContainText("Bills");
  await field.press("Escape");
  await expect(field).toHaveValue("");
  await fits(page);
});
async function player(page, name = "Josh Allen") {
  await page.goto("/");
  await page.locator("#homeSearch").fill(name);
  await page.locator("#homeMatches .playerLink").first().click();
  await expect(page.locator("#profile.active")).toBeVisible();
}
test("venue filters use actual log rows for both sports", async ({ page }) => {
  for (const [name, key] of [
    ["Josh Allen", "passing_yards"],
    ["Luka Doncic", "points"],
  ]) {
    await player(page, name);
    await page.locator('[data-market="' + key + '"]').click();
    await page.locator(".marketDetail .splitFilter").getByText("Away").click();
    const count = await page.evaluate(
      () =>
        selectedProfile.nflData.games.filter((g) => g.venue_side === "away")
          .length,
    );
    expect(count).toBeGreaterThan(0);
    await expect(
      page.locator(".marketDetail .bars button").first(),
    ).toBeVisible();
    await page.locator("#profileTabs").getByText("Game Log").click();
    await page.locator("#profileBody .splitFilter").getByText("Away").click();
    await expect(page.locator("#profileBody tbody tr")).toHaveCount(count);
    await fits(page);
  }
});
test("cheatsheet uses NFL season defense and earlier NBA finals and sorts both leagues", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator(".quick [data-page=games]").click();
  for (const sport of ["NFL", "NBA"]) {
    if (sport === "NBA") await page.locator("#nbaLoad").click();
    const dates = page.getByLabel("Game date", { exact: true });
    const games = require("../data/" + sport.toLowerCase() + "/board.json");
    const date = games.filter((g) => Number.isFinite(g[3])).at(-1)[0];
    await dates.selectOption(date);
    const panel = page.locator("#seasonBoard > .formSheet");
    await panel.locator("summary").click();
    await panel.getByLabel("Sort teams").selectOption("allowed");
    const rows = panel.locator("tbody tr");
    await expect(rows.first()).toBeVisible();
    const allowed = await rows.locator("td:nth-child(4)").allTextContents();
    expect(allowed.map(Number)).toEqual(
      allowed.map(Number).sort((a, b) => a - b),
    );
    const team = await rows.first().locator("button").innerText();
    if (sport === "NFL") {
      const defense = require("../data/nfl/context.json").defense[team];
      expect(allowed[0]).toBe(
        (
          defense.reduce((sum, [pass, rush]) => sum + pass + rush, 0) /
          defense.length
        ).toFixed(1),
      );
    } else {
      const sample = games
        .filter(
          ([d, a, h, x, y]) =>
            d < date && [a, h].includes(team) && x != null && y != null,
        )
        .slice(-5);
      expect(allowed[0]).toBe(
        (
          sample.reduce((s, [, a, , x, y]) => s + (team === a ? y : x), 0) /
          sample.length
        ).toFixed(1),
      );
    }
    await page
      .locator("#seasonBoard article .formSheet summary")
      .first()
      .click();
    await expect(
      page.locator("#seasonBoard article .formSheet tbody tr"),
    ).toHaveCount(2);
    await fits(page);
  }
});
test("saved slip labels survive reload and removal can be undone", async ({
  page,
}) => {
  await player(page);
  await require("./offers")(page, [{ line: 201.5 }]);
  await page.locator("[data-market=passing_yards]").click();
  await page.locator(".pickButtons .Over").click();
  await page.locator(".slip").click();
  await page.locator("#saveSlip").click();
  await page.locator("#savedList summary").click();
  await page.getByLabel("Saved slip name").fill("Sunday research");
  await page.reload();
  await page.locator(".slip").click();
  await expect(page.locator("#savedList summary")).toContainText(
    "Sunday research",
  );
  await page.locator("#legs .remove").click();
  await page.locator("#undoSlot button").click();
  await expect(page.locator("#legs .leg")).toHaveCount(1);
  await expect(page.locator("#reviewCount")).toContainText("1 of 1");
  await fits(page);
});
test("edge breakdown separates pushes and excludes unavailable values", async ({
  page,
}) => {
  await player(page);
  const line = await page.evaluate(() => {
    const logs = selectedProfile.nflData.games.filter(
      (g) => g.season_type === "REG",
    );
    logs[1].stats.passing_yards = null;
    return logs[0].stats.passing_yards;
  });
  await require("./offers")(page, [{ line, side: "Under" }]);
  await page.locator("[data-market=passing_yards]").click();
  const edge = page.locator(".edgeBreakdown");
  await edge.locator("summary").click();
  await expect(edge).toContainText("4/5 recorded");
  const expected = await page.evaluate((line) => {
    const values = selectedProfile.nflData.games
      .filter((g) => g.season_type === "REG")
      .slice(0, 5)
      .map((g) => g.stats.passing_yards)
      .filter(Number.isFinite);
    return (
      values.filter((x) => x < line).length +
      "/4 hits · " +
      values.filter((x) => x === line).length +
      " pushes"
    );
  }, line);
  await expect(edge).toContainText(expected);
  await expect(edge).toContainText("No predictive probability");
  await fits(page);
});
test("install assets, start preference and isolated concurrent reads", async ({
  page,
}) => {
  await page.goto("/");
  const sizes = await page.evaluate(async () => {
    const manifest = await (await fetch("manifest.webmanifest")).json();
    return Promise.all(
      manifest.icons.slice(1).map(async (icon) => {
        const image = new Image();
        image.src = icon.src;
        await image.decode();
        return image.naturalWidth;
      }),
    );
  });
  expect(sizes).toEqual([192, 512]);
  await page.locator("#menuToggle").click();
  await page.locator("#startSport").selectOption("NBA");
  await page.reload();
  await expect(page.locator("#intelSport")).toHaveText("NBA");
  await expect(page.locator("#nbaLoad")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const isolated = await page.evaluate(async () => {
    const [a, b] = await Promise.all([
      localJSON("nba/index"),
      localJSON("nba/index"),
    ]);
    return a.players[0] !== b.players[0] && a.players[0].id === b.players[0].id;
  });
  expect(isolated).toBe(true);
  await fits(page);
});
test("slow second directory does not block search or replace the focused result", async ({
  page,
}) => {
  let release;
  const wait = new Promise((resolve) => (release = resolve));
  await page.route("**/data/nba/index.json", async (route) => {
    await wait;
    await route.continue();
  });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  try {
    const field = page.locator("#homeSearch");
    await field.fill("Josh Allen");
    const result = page.locator("#homeMatches .playerLink").first();
    await expect(result).toContainText("Josh Allen");
    await field.press("ArrowDown");
    await expect(result).toBeFocused();
    release();
    await expect(page.locator("#homeMatches > small")).toHaveCount(0);
    await expect(result).toBeFocused();
    await page.locator("#menuToggle").click();
    await expect(page.locator(".app")).toHaveAttribute("inert", "");
    await page.keyboard.press("Escape");
    await expect(page.locator("#menuToggle")).toBeFocused();
  } finally {
    release();
  }
});

test.describe("isolated schedule fixtures", () => {
  test.use({ serviceWorkers: "block" });
  for (const league of ["NFL", "NBA"]) {
    test(
      league +
        " start times follow the scheduled game across Home, Games and Parlay",
      async ({ page }) => {
        const day = new Date().toLocaleDateString("sv-SE", {
          timeZone: "America/New_York",
        });
        const pairs =
          league === "NFL"
            ? [
                ["NE", "NYJ"],
                ["CHI", "BUF"],
                ["SEA", "SF"],
              ]
            : [
                ["Nets", "Bulls"],
                ["Heat", "Lakers"],
                ["Suns", "Jazz"],
              ];
        const games = pairs.map(([away, home], i) => [
          day,
          away,
          home,
          null,
          null,
          ["20:15", "13:00", null][i],
        ]);
        await page.setViewportSize({ width: 320, height: 680 });
        // The builder also merges fixtures from published prices. Keep those
        // real games out of this deterministic three-game schedule.
        await page.route("**/data/*-lines.html", (r) => r.fulfill({ body: "" }));
        await page.route(
          "**/data/" + league.toLowerCase() + "/board.json",
          (r) => r.fulfill({ json: games }),
        );
        await page.goto("/");
        if (league === "NBA") await page.click("#nbaLoad");
        const times = ["1:00 PM ET", "8:15 PM ET", "Time TBD"];
        await expect(page.locator("#gamePreview .gameTime")).toHaveText(times);
        await page.locator(".previewGame").first().click();
        await expect(page.locator("#matchdayGame .matchdayGameHead")).toContainText(times[0]);
        await page.locator(".quick [data-page=games]").click();
        await expect(page.locator(".matchState .gameTime")).toHaveText(times);
        await fits(page);
        await page.locator(".quick [data-page=parlay]").click();
        const cards = page.locator(".slateGame");
        await expect(cards.locator(".gameTime")).toHaveText(times);
        await fits(page);
        await cards.first().click();
        await expect(page.locator("#parlayGames .gameTime")).toHaveText(
          "1:00 PM ET",
        );
        expect(
          await page.evaluate(() => [
            easternStart("2026-12-20T01:15:00Z"),
            easternStart("2026-09-10T00:15:00Z"),
            easternStart("2026-12-20"),
          ]),
        ).toEqual(["2026-12-19 · 8:15 PM ET", "2026-09-09 · 8:15 PM ET", ""]);
      },
    );
  }
});
