const {test, expect} = require("@playwright/test");
test.use({serviceWorkers:"block"});
test.beforeEach(async ({page}) => {
  await page.route("**/*", r => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
});

for (const [league, name, id] of [
  ["NBA", "Tyrese Maxey", "1630178"],
  ["NFL", "Josh Allen", "00-0034857"],
]) {
  test(league + " rechecks a published player log and retains verified stats on failure", async ({page}) => {
    const nba = league === "NBA";
    const path = nba ? "nba/" : "nfl/profiles/";
    const index = require("../data/" + path + "index.json");
    const full = require("../data/" + path + id + ".json");
    const dates = nba ? full.map(g => g[0]) : full.games.filter(g => g.season_type === "REG").map(g => g.date);
    const prior = structuredClone(index);
    if (nba) prior.players.find(p => p.id === id).records--;
    const earlier = nba ? full.slice(1) : {...full, games:full.games.filter(g => g.date !== dates[0])};
    let state = "earlier";
    await page.route("**/data/" + path + "index.json", r => r.fulfill({json:state === "earlier" ? prior : index}));
    await page.route("**/data/" + path + id + ".json", r => {
      if (state === "failed") return r.abort();
      if (state === "mixed") return r.fulfill({json:nba ? earlier : {...full,id:"wrong"}});
      return r.fulfill({json:state === "earlier" ? earlier : full});
    });
    await page.goto("/");
    if (nba) await page.click("#nbaLoad");
    await page.fill("#homeSearch",name);
    await page.locator("#homeMatches .playerLink").first().click();
    await expect(page.locator("#profile.active .marketRow").first()).toBeVisible({timeout:15000});
    const stamp = page.locator("#historyStamp");
    await expect(stamp).toContainText(dates[1]);
    state = "latest";
    if (nba) {
      await page.locator(".refreshLines").click();
      await expect(stamp).toContainText(dates[0]);
      await expect(page.locator(".refreshLines")).toBeEnabled();
    }
    await page.locator("#profileTabs").getByText("Game Log").click();
    const recheck = () => page.evaluate(async () => {
      selectedProfile.nflData.historyChecked = 0;
      await checkVisibleStats();
    });
    if (!nba) await recheck();
    const first = page.locator("#profileBody tbody tr").first();
    await expect(first).toContainText(dates[0]);
    await expect(first.locator("td").last()).toHaveText(String(nba ? full[0][4] :
      full.games.find(g => g.date === dates[0]).stats.passing_yards));
    for (state of ["mixed","failed"]) {
      await recheck();
      await expect(stamp).toContainText("Stats update unavailable");
      await expect(first).toContainText(dates[0]);
    }
    state = "latest";
    await recheck();
    await expect(stamp).not.toContainText("unavailable");
    await expect(stamp).toContainText(dates[0]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test("short directory reuse isolates mutations and bypasses cache on refresh",async({page})=>{
  await page.goto("/");
  let reads=0;
  await page.route("**/data/nba/index.json",r=>{
    reads++;
    return r.fulfill({json:{asof:"2099-01-01",players:[{name:"Test fixture"}]}});
  });
  const names=await page.evaluate(async()=>{
    const first=await localJSON("nba/index",true);
    first.players[0].name="Changed copy";
    const second=await localJSON("nba/index");
    const forced=await localJSON("nba/index",true);
    return [second.players[0].name,forced.players[0].name];
  });
  expect(names).toEqual(["Test fixture","Test fixture"]);
  expect(reads).toBe(2);
});
