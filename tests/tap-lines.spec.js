const { test, expect } = require("@playwright/test");
test.use({ serviceWorkers: "block" });
test("NBA reserves free credits before requesting the three selected sportsbooks", async () => {
  const { nbaProps, reserve } = await import("../scripts/nba-props.mjs");
  const now = Date.parse("2026-12-16T15:00:00Z");
  const game = {
    id: "b".repeat(32),
    sport_key: "basketball_nba",
    commence_time: "2026-12-16T21:00:00Z",
    away_team: "Washington Wizards",
    home_team: "Boston Celtics",
  };
  const index = {
    fixtures: [["2026-12-16", "Wizards", "Celtics"]],
    players: [],
  };
  for (const extra of [5, 6]) {
    let count = 0;
    await nbaProps(
      "fixture",
      index,
      async (url) => {
        count++;
        if (count === 2) {
          expect(url.searchParams.get("bookmakers")).toBe(
            "fanduel,draftkings,espnbet",
          );
          expect(url.searchParams.get("markets").split(",")).toHaveLength(6);
        }
        return Response.json(count === 1 ? [game] : game, {
          headers: { "x-requests-remaining": String(reserve(now) + extra) },
        });
      },
      now,
    );
    expect(count).toBe(extra === 5 ? 1 : 2);
  }
});
for (const league of ["NBA", "NFL"])
  test(
    league + " profile taps add, replace, remove and expire",
    async ({ page }) => {
      const nba = league === "NBA",
        player = nba ? "Luka Doncic" : "Josh Allen";
      const { normalizeEvent, renderCard } =
        await import("../scripts/prop-pilot.mjs");
      const now = Date.now(),
        start = new Date(now + 3600000).toISOString();
      const date = new Date(start).toLocaleDateString("sv-SE", {
        timeZone: "America/New_York",
      });
      const event = {
        id: "a".repeat(32),
        sport_key: nba ? "basketball_nba" : "americanfootball_nfl",
        commence_time: start,
        away_team: nba ? "Boston Celtics" : "Chicago Bears",
        home_team: nba ? "Los Angeles Lakers" : "Buffalo Bills",
      };
      const fixture = [date, ...(nba ? ["Celtics", "Lakers"] : ["CHI", "BUF"])];
      const index = require(
        nba ? "../data/nba/index.json" : "../data/nfl/roster.json",
      );
      const key = nba ? "points" : "pass_yds";
      const game = {
        ...event,
        bookmakers: [
          {
            title: "FanDuel",
            key: "fanduel",
            markets: [false, true].map((alt, i) => ({
              key: "player_" + key + (alt ? "_alternate" : ""),
              last_update: new Date(now - 1000).toISOString(),
              outcomes: ["Over", "Under"].map((name, j) => ({
                description: player,
                name,
                price: -110,
                point: 21.5 + i,
                sid: String(j + 1),
                link:
                  "https://sportsbook.fanduel.com/addToBetslip?marketId=42." +
                  i +
                  "&selectionId=" +
                  (j + 1),
              })),
            })),
          },
        ],
      };
      const normalized = normalizeEvent(
        event,
        game,
        [fixture],
        index,
        now,
        league,
      );
      expect(normalized.offers).toHaveLength(4);
      let html = renderCard(normalized);
      let revision = "1";
      await page.route("**/data/lines-version.json", (r) =>
        r.fulfill({ body: revision }),
      );
      await page.route("**/data/*-lines.html", (r) =>
        r.fulfill({
          contentType: "text/html",
          body: r
            .request()
            .url()
            .includes(league.toLowerCase() + "-lines")
            ? html
            : "",
        }),
      );
      const file = nba ? "nba/index" : "nfl/context";
      const context = require("../data/" + file + ".json");
      await page.route("**/data/" + file + ".json", (r) =>
        r.fulfill({
          json: { ...context, fixtures: [...context.fixtures, fixture] },
        }),
      );
      await page.route("**/data/" + league.toLowerCase() + "/board.json", (r) =>
        r.fulfill({
          json: [
            [...fixture, null, null],
            [date, "AAA", "BBB", null, null],
          ],
        }),
      );
      await page.setViewportSize({ width: 320, height: 670 });
      await page.goto("/");
      if (nba) await page.locator("#nbaLoad").click();
      await page.locator("#homeSearch").fill(player);
      await page
        .locator("#homeMatches button")
        .filter({ hasText: player })
        .first()
        .click();
      const lines = page.locator(".tapLines").first();
      const main = lines.getByRole("button", { name: /Add .*Over 21.5/ });
      await main.click();
      await expect(page.locator("#slipSize")).toHaveText("1");
      await expect(lines.locator("[aria-pressed=true]")).toContainText(
        "Over 21.5",
      );
      await lines.locator("summary").click();
      await lines.getByRole("button", { name: /Replace .*Under 22.5/ }).click();
      await expect(page.locator("#slipSize")).toHaveText("1");
      expect(await page.evaluate(() => legs[0].playerId)).toMatch(
        new RegExp("^" + league + "-"),
      );
      await expect(page.locator("#miniLegs")).toContainText("Under 22.5");
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(320);
      await lines.getByRole("button", { name: /Remove .*Under 22.5/ }).click();
      await expect(page.locator("#slipSize")).toHaveText("0");
      await page.locator(".slip").click();
      await expect(page.locator(".lineCoverage")).toContainText("Latest quote");
      await page.locator(".slateGame").filter({ hasText: "Research" }).click();
      await expect(page.locator(".lineCoverage")).toContainText(
        "No current lines",
      );
      await page.getByRole("button", { name: "See games with lines" }).click();
      await expect(page.locator(".lineCoverage")).toContainText("Latest quote");
      await page.locator(".slateGame").filter({ hasText: "Research" }).click();
      await expect(page.locator("#builderLab .tapOffer")).toHaveCount(0);
      await expect(page.locator(".slateTeams button")).toHaveCount(2);
      // Dedicated matchup view returns to the full slate via Back to games.
      await expect(page.locator(".slateGame")).toHaveCount(0);
      await page.getByRole("button", { name: /Back to games/ }).click();
      await expect(page.locator(".slateGame")).toHaveCount(2);
      await expect(page.locator(".slateGame[aria-pressed=true]")).toHaveCount(0);
      await page.locator(".slateGame").filter({ hasText: "Props" }).click();
      await expect(page.locator(".slateGame")).toHaveCount(0);
      await expect(page.locator(".matchPlayers")).not.toHaveAttribute("open", "");
      await page.locator(".byPlayer").click();
      await expect(page.locator("#builderLab .propTeamGroup")).toHaveCount(1);
      await expect(page.locator("#builderLab .propPlayerGroup h4")).toHaveText(player);
      const market = page.locator("#builderLab .propPlayerGroup .gameMarket").first();
      await expect(market.locator(".bookChart")).toHaveCount(0);
      await market.getByRole("button", { name: /Add .*Under 21.5/ }).click();
      await expect(page.locator("#slipSize")).toHaveText("1");
      await page.locator("#builderLab .propPlayerGroup").first().getByRole("button", { name: "View player profile for " + player }).click();
      await expect(
        page.locator(".marketDetail .gradeLine").first(),
      ).toContainText("Under 21.5");
      await page.locator(".returnToBuilder").click();
      await expect(market.locator("[aria-pressed=true]")).toContainText(
        "Under 21.5",
      );
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(320);
      await page.locator("#builderLab .propPlayerGroup").first().getByRole("button", { name: "View player profile for " + player }).click();
      html = "";
      await page.locator(".refreshLines").click();
      await expect(page.locator(".tapOffer")).toHaveCount(0);
      await expect(page.locator(".marketTitle")).toContainText("no book lines");
      await expect.poll(() => page.evaluate(() => lineRevision)).toBe("1");
      html = renderCard(normalized);
      revision = "2";
      await page.evaluate(() =>
        document.dispatchEvent(new Event("visibilitychange")),
      );
      await expect(lines.locator(".tapOffer").first()).toBeVisible();
      revision = "3";
      html = "";
      await page.evaluate(() =>
        document.dispatchEvent(new Event("visibilitychange")),
      );
      await expect(page.locator(".marketTitle")).toContainText("no book lines");
    },
  );

test("filter unrequested books and show the current espnbet brand", async () => {
  const { selectedBooks } = await import("../scripts/books-catalog.mjs");
  const event = selectedBooks({
    bookmakers: ["fanduel", "draftkings", "espnbet", "other"].map((key) => ({
      key,
    })),
  });
  expect(event.bookmakers.map((b) => b.title)).toEqual([
    "FanDuel",
    "DraftKings",
    "theScore Bet",
  ]);
});
