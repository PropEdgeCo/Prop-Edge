const { test, expect } = require("@playwright/test");
test.use({ serviceWorkers: "block" });
const roster = require("../data/nfl/roster.json");
const player = roster.players.find((p) => p.id === "00-0034857");
const id = "a".repeat(32);
function fixture() {
  const now = Date.now(),
    stamp = (ms) => new Date(now + ms).toISOString(),
    start = stamp(3600000);
  const day = new Date(start).toLocaleDateString("sv-SE", {
    timeZone: "America/New_York",
  });
  const event = {
    id,
    commence_time: start,
    sport_key: "americanfootball_nfl",
    away_team: "Chicago Bears",
    home_team: "Buffalo Bills",
  };
  const book = (
    key,
    price,
    line = 210,
    side = "Over",
    alt = false,
    time = -1000,
  ) => ({
    key,
    title: "Fixture " + key,
    markets: [
      {
        key: "player_pass_yds" + (alt ? "_alternate" : ""),
        last_update: stamp(time),
        outcomes: [
          { description: player.name, name: side, point: line, price },
        ],
      },
    ],
  });
  return {
    event,
    now,
    fixtures: [[day, "CHI", "BUF"]],
    roster: {
      week: 15,
      players: [
        { ...player, confirmed: true, week: 15, last_recorded_team: "BUF" },
      ],
    },
    data: {
      ...event,
      bookmakers: [
        book("A", -105),
        book("B", -105),
        book("C", 120, 210, "Under"),
        book("D", 150, 220, "Over", true),
        book("E", 170, 230, "Over", true),
        book("X", 170, 210, "Over", false, -901000),
      ],
    },
  };
}
test("NFL event adapter rejects ambiguous, mismatched and expired offers", async () => {
  const { normalizeEvent, renderCard } =
    await import("../scripts/prop-pilot.mjs");
  const { event, data, fixtures, roster, now } = fixture();
  const run = () => normalizeEvent(event, data, fixtures, roster, now);
  expect(run().offers).toHaveLength(5);
  expect(renderCard(run())).not.toContain("Fixture X");
  data.bookmakers[0].title = '<script>"';
  expect(renderCard(run())).not.toContain("<script>");
  data.bookmakers[0].markets[0].key = "player_pass_tds";
  expect(run().offers[0].market).toBe("passing_tds");
  roster.players.push({ ...roster.players[0], id: "other" });
  expect(run().offers).toHaveLength(0);
  data.id = "wrong";
  expect(run).toThrow("Event mismatch");
});
test("quota reserve stops before the credit-consuming request", async () => {
  const { pilot } = await import("../scripts/prop-pilot.mjs");
  let count = 0;
  await pilot("test-only", async (url) => {
    count++;
    expect(url.pathname.endsWith("/events")).toBeTruthy();
    return new Response("[]", { headers: { "x-requests-remaining": "1" } });
  });
  expect(count).toBe(1);
});
async function mockCard(page) {
  const { normalizeEvent, renderCard } =
    await import("../scripts/prop-pilot.mjs");
  const { event, data, fixtures, roster, now } = fixture();
  const html = renderCard(normalizeEvent(event, data, fixtures, roster, now));
  await page.route("**/data/nfl-lines.html", (r) =>
    r.fulfill({ contentType: "text/html", body: html }),
  );
  await page.route("**/data/nfl/context.json", async (r) => {
    const c = await (await r.fetch()).json();
    c.fixtures.push(...fixtures);
    await r.fulfill({ json: c });
  });
  await page.route("**/data/nfl/roster.json", async (r) => {
    const c = await (await r.fetch()).json();
    Object.assign(
      c.players.find((p) => p.id === player.id),
      roster.players[0],
      { week: c.week },
    );
    await r.fulfill({ json: c });
  });
}
test("research to three lines, exact prices and reviewable slip", async ({
  page,
}) => {
  await mockCard(page);
  await page.setViewportSize({ width: 320, height: 600 });
  await page.goto("/");
  await page.getByRole("button", { name: "Explore players" }).click();
  const lab = page.locator("#lineLab");
  await lab.locator("summary").first().click();
  await lab.locator("input").fill("allen");
  await lab.locator(".bookRows summary").first().click();
  await expect(lab.locator(".bookPick")).toHaveCount(5);
  await expect(lab.getByText(/Best price/)).toHaveCount(2);
  await lab.locator(".bookToggle").first().click();
  await expect(page.locator("#slipSize")).toHaveText("1");
  await lab.getByText("Alternate lines").click();
  await lab.locator(".bookToggle").last().click();
  await expect(page.locator("#slipSize")).toHaveText("1");
  await expect(page.locator("#miniLegs")).toContainText("Fixture E");
  await lab.getByText("Chart & compare").click();
  await page.getByLabel("Compare with").selectOption("3");
  await page.getByLabel("Third line").selectOption("4");
  await expect(page.locator(".gradeLine")).toHaveCount(3);
  await expect(page.locator(".bars .otherLine")).toHaveCount(2);
  await expect(
    page.locator(".gradeLine").filter({ hasText: "Best price" }),
  ).toHaveCount(1);
  await expect(page.locator(".changeNote")).toHaveCount(2);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await page.locator(".slip").click();
  await expect(page.locator("#legs")).toContainText("CHI @ BUF");
  await expect(page.locator("#legs")).toContainText("Over 230");
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", { value: null }),
  );
  await page.locator("#copyPicks").click();
  await expect(page.locator("#copyText")).toHaveValue(/Fixture E/);
  await page.locator("#saveSlip").click();
  await page.reload();
  await page.locator(".slip").click();
  await expect(page.locator("#legs")).toContainText("Fixture E");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  // The persisted slip renders before the asynchronous price refresh.
  // Verify the loaded offer independently before simulating a book change.
  await expect
    .poll(() =>
      page.evaluate(() =>
        bookEvent?.offers.find((q) => q.book === "Fixture E")?.price,
      ),
    )
    .toBe(170);
  await page.evaluate(() => {
    bookEvent.offers.find((q) => q.book === "Fixture E").price = 190;
    refreshBooks();
  });
  await expect(page.locator("#legs")).toContainText("Price changed · review");
  await expect(page.locator("#legs")).toContainText("+170");
  await page.evaluate(() => {
    bookEvent.offers = bookEvent.offers.filter((q) => q.book !== "Fixture E");
    refreshBooks();
  });
  await expect(page.locator("#legs")).toContainText("unavailable");
  await page.locator("#legs .remove").click();
  await expect(page.locator("#slipSize")).toHaveText("0");
});
test("builder preserves alternate, filters and exact slip when visiting a chart", async ({
  page,
}) => {
  await mockCard(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  await page.locator(".slip").click();
  const lab = page.locator("#builderLab");
  await page.evaluate(() => loadBooks(true));
  await expect.poll(() => page.evaluate(() => bookEvents().some(e => e.id === "a".repeat(32)))).toBe(true);
  await page.getByLabel("Schedule date (Eastern)").selectOption(fixture().fixtures[0][0]);
  await page.locator(".slateGame").filter({hasText:"Props"}).filter({hasText:/Buffalo|Bills|BUF/i}).first().click();
  await page.locator(".byPlayer").click();
  await lab.getByLabel("Select player").selectOption(player.id);
  await lab.getByLabel("Select stat").selectOption("passing_yards");
  const book = lab.getByLabel(/Sportsbook for/);
  await book.selectOption("Fixture C");
  await expect(lab.locator(".tapOffer")).toContainText("Under 210");
  await book.selectOption("Fixture E");
  await lab.getByLabel(/Line for/).selectOption("230");
  await lab.locator(".tapOffer").click();
  await expect(lab.locator(".bookChart,.bars")).toHaveCount(0);
  const profile = lab.getByRole("button",{name:"View player profile for "+player.name});
  await profile.click();
  const detail = page.locator(".marketDetail");
  await expect(detail.locator(".gradeLine").first()).toContainText("Fixture E · Over 230 (+170)");
  await page.evaluate(() => refreshBooks());
  await detail.locator(".returnToBuilder").click();
  await expect(page.locator("#parlay")).toHaveClass(/active/);
  await expect(lab.getByLabel("Select player")).toHaveValue(player.id);
  await expect(lab.getByLabel("Select stat")).toHaveValue("passing_yards");
  await expect(lab.locator("[aria-pressed=true].tapOffer")).toContainText("Over 230");
  await page.locator("#reviewPicks").click();
  await page.locator("#legs .legChart").click();
  await expect(detail.locator(".gradeLine").first()).toContainText("Fixture E");
  await detail.locator("summary").first().click();
  await page.getByLabel("Compare with").selectOption("0");
  await detail.locator(".useOffer").click();
  await expect(detail.locator(".gradeLine").first()).toContainText("Fixture A");
  await expect(detail.locator(".gradeLine").last()).toContainText("Fixture E");
  await expect(detail.locator(".pickButtons button")).toContainText(
    "Replace Over 210",
  );
  await page.locator("#profileBack").click();
  await expect(lab).not.toHaveAttribute("open", "");
  await expect(page.locator("#legs")).toContainText("Fixture E");
  await expect(page.locator("#legs")).toContainText("Over 230");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});
test("open Research refreshes changed cards and retries a failed fetch without another revision", async ({
  page,
}) => {
  let revision = "one";
  await mockCard(page);
  await page.route("**/data/lines-version.json", (r) =>
    r.fulfill({ body: revision }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Explore players" }).click();
  const lab = page.locator("#lineLab");
  await lab.locator("summary").first().click();
  await expect(lab.locator(".bookRows summary")).toHaveCount(1);
  await page.waitForFunction(() => !checkingRevision);
  revision = "two";
  await page.route(
    "**/data/nfl-lines.html",
    (r) => r.fulfill({ status: 503 }),
    { times: 1 },
  );
  await page.evaluate(() => checkLineRevision());
  await expect(lab.locator(".bookRows summary")).toHaveCount(0);
  await page.evaluate(() => checkLineRevision());
  await expect(lab.locator(".bookRows summary")).toHaveCount(1);
  expect(await page.evaluate(() => lineRevision)).toBe("two");
});
