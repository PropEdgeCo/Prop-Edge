const { test, expect } = require("@playwright/test");
test.use({ serviceWorkers: "block" });
test("game tracker rolls over Eastern midnight and rejects unverified scores", async () => {
  const { scoreDates, activeGames, scores } =
    await import("../scripts/board.mjs");
  const at = new Date("2026-12-17T05:20:00Z");
  expect(scoreDates(at)).toEqual(["2026-12-16", "2026-12-17", "2026-12-18"]);
  const game = {
    date: "2026-12-17T03:00:00Z",
    visitor_team: { full_name: "Visitors" },
    home_team: { full_name: "Hosts" },
    visitor_team_score: 0,
    home_team_score: 6,
    status_state: "in_progress",
  };
  const input = {
    data: [
      game,
      { ...game, status_state: "final" },
      { ...game, date: "2026-12-17", status_state: "final" },
      { ...game, home_team_score: null },
      { ...game, date: "2026-12-18" },
    ],
  };
  expect(scores({ data: activeGames(input, at) })).toEqual([
    "Visitors 0 at Hosts 6 · 10:00 PM ET · In progress at retrieval",
    "Visitors 0 at Hosts 6 · Final",
  ]);
  expect(() =>
    activeGames({ ...input, meta: { next_cursor: 112 } }, at),
  ).toThrow();
});

test("scheduled moneyline windows follow noon, 4 PM and 8 PM Eastern in winter and summer", async () => {
  const { scheduledWindow, shouldRefreshMoneylines } = await import("../scripts/board.mjs");
  const scheduled = { GITHUB_EVENT_NAME: "schedule" };
  const scheduleHours = [0, 1, 4, 5, 10, 11, 16, 17, 20, 21];
  for (const [date, moneylines, props] of [
    ["2026-12-17", [1, 17, 21], [5, 11]],
    ["2026-07-17", [0, 16, 20], [4, 10]],
  ]) {
    const at = (hour) => new Date(date + "T" + String(hour).padStart(2, "0") + ":00:00Z");
    expect(scheduleHours.filter((hour) => shouldRefreshMoneylines(at(hour), scheduled))).toEqual(moneylines);
    expect(scheduleHours.filter((hour) => scheduledWindow(at(hour)) === "props")).toEqual(props);
    expect(scheduleHours.filter((hour) => scheduledWindow(at(hour)) === "scores"))
      .toEqual(scheduleHours.filter((hour) => ![...moneylines, ...props].includes(hour)));
  }
});

test("skipped windows preserve the moneyline guards and manual refresh behavior", async () => {
  const { canRefreshOdds, shouldRefreshMoneylines } = await import("../scripts/board.mjs");
  const scheduled = { GITHUB_EVENT_NAME: "schedule" };
  const noon = new Date("2026-12-17T17:00:00Z");
  const afterWindow = new Date("2026-12-17T18:00:00Z");
  expect(shouldRefreshMoneylines(noon, scheduled)).toBe(true);
  expect(shouldRefreshMoneylines(afterWindow, scheduled)).toBe(false);
  expect(shouldRefreshMoneylines(noon, { ...scheduled, SCORES_ONLY: "true" })).toBe(false);
  expect(shouldRefreshMoneylines(noon, { ...scheduled, PREGAME_ONLY: "true" })).toBe(false);
  expect(shouldRefreshMoneylines(afterWindow, { GITHUB_EVENT_NAME: "workflow_dispatch" })).toBe(true);
  expect(shouldRefreshMoneylines(afterWindow, { GITHUB_EVENT_NAME: "push" })).toBe(true);
  expect([null, 200, 201].map((remaining) => canRefreshOdds(remaining))).toEqual([false, false, true]);
});

test("game tracker refreshes all games, clears stale data and switches sports", async ({
  page,
}) => {
  let age = 1000;
  await page.route("**/data/*-score.html", (r) => {
    const sport = r.request().url().includes("nba-score") ? "NBA" : "NFL";
    return r.fulfill({
      body:
        "<section><time>" +
        new Date(Date.now() - age).toISOString() +
        "</time>" +
        Array.from(
          { length: 13 },
          (_, i) => "<p>" + sport + " fixture " + i + "</p>",
        ).join("") +
        "</section>",
    });
  });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  await page.locator('[data-page="games"]').click();
  const rail = page.locator("#currentScores");
  await expect(rail.locator("p")).toHaveCount(13);
  await expect(rail).toContainText("NFL fixture 12");
  await page.locator("#nbaLoad").click();
  await expect(rail).toContainText("NBA fixture 12");
  await expect(rail).not.toContainText("NFL fixture");
  await expect(page.locator("#officialGames")).toHaveAttribute(
    "href",
    "https://www.nba.com/games",
  );
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  age = 901000;
  await page.evaluate(() => updateGameTracker());
  await expect(rail).toContainText("No recent scores");
  await expect(rail.locator("p")).toHaveCount(0);
});
test("line and price changes only compare the same sportsbook, side and game", async ({
  page,
}) => {
  await page.goto("/");
  const result = await page.evaluate(() => {
    const now = Date.now();
    const sample = (step, fields = {}) => {
      const q = {
        event: "test",
        player: "player",
        side: "Over",
        line: 5.5,
        price: -110,
        bookId: "source",
        market: "points",
        updatedAt: new Date(now - 10000 + step).toISOString(),
        expiresAt: new Date(now + 60000).toISOString(),
        ...fields,
      };
      trackPrices(
        [
          {
            id: q.event,
            league: "NBA",
            startsAt: new Date(now + 1000000).toISOString(),
            offers: [q],
          },
        ],
        now,
      );
      return movementLabel(q);
    };
    return [
      sample(0),
      sample(1, { price: -105 }),
      sample(2, { line: 6.5 }),
      sample(3, { alternate: true }),
      sample(4, { alternate: true, line: 7.5 }),
      sample(5, { side: "Under" }),
      sample(6, { event: "new" }),
      sample(7, { bookId: "other" }),
      sample(8, { price: -120, expiresAt: new Date(0).toISOString() }),
    ];
  });
  expect(result[0]).toBe("");
  expect(result[1]).toContain("Was -110");
  expect(result[2]).toContain("Was 5.5 at -105");
  expect(result.slice(3)).toEqual(["", "", "", "", "", ""]);
});
test("secondary provider check rejects paid accounts, checks available quota and reports counts only", async () => {
  const { probe } = await import("../scripts/check-secondary.mjs");
  const responses = [];
  const account = {
    tier: "amateur",
    isActive: true,
    rateLimits: {
      "per-month": { "max-entities": 2500, "current-entities": 0 },
    },
  };
  const request = async (url, options) => {
    expect(url).not.toContain("test-key");
    expect(options.headers["x-api-key"]).toBe("test-key");
    responses.push(url);
    return Response.json({
      success: true,
      data: url.includes("usage")
        ? account
        : [
            {
              leagueID: "NBA",
              status: { started: true, ended: false },
              players: { p: {} },
              results: { game: { p: { points: 0 }, home: { points: 2 } } },
              odds: {
                o: {
                  playerID: "p",
                  byBookmaker: {
                    fanduel: {
                      available: true,
                      lastUpdatedAt: new Date().toISOString(),
                      odds: "-110",
                    },
                  },
                },
              },
            },
          ],
    });
  };
  expect(await probe("NBA", "test-key", request)).toEqual({
    league: "NBA",
    liveGame: true,
    playersWithStats: 1,
    playersWithPoints: 1,
    pricedPropRows: 1,
    limited: false,
  });
  account.tier = "paid";
  await expect(probe("NBA", "test-key", request)).rejects.toThrow();
  account.tier = "amateur";
  account.rateLimits["per-month"]["current-entities"] = 2500;
  await expect(probe("NBA", "test-key", request)).rejects.toThrow();
  expect(responses.filter((url) => url.includes("/events/"))).toHaveLength(1);
});
