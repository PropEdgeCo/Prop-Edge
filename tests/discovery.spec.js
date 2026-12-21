const { test, expect } = require("@playwright/test");
const offers = require("./offers");
test.use({serviceWorkers:"block", reducedMotion:"reduce"});
test.beforeEach(async({page})=>{
  await page.route("**/*", r=>new URL(r.request().url()).hostname==="127.0.0.1"?r.continue():r.abort());
});
for (const [league, name, keys, extra] of [
  ["NFL","Josh Allen",["passing_yards","rushing_yards","passing_tds"],"receiving_yards"],
  ["NBA","Luka Doncic",["points","rebounds","assists","points_rebounds_assists","threes"],"steals"]
]) {
  test(league+" home to the exact game in one tap", async({page})=>{
    const games = require("../data/"+league.toLowerCase()+"/board.json");
    const [day,away,home] = games[0];
    const date = new Date(Date.now()+86400000).toLocaleDateString("sv-SE",{timeZone:"America/New_York"});
    await page.route("**/data/"+league.toLowerCase()+"/board.json",r=>r.fulfill({json:[[date,away,home,null,null,"20:15"]]}));
    await page.goto("/");
    if(league==="NBA") await page.click("#nbaLoad");
    await expect(page.locator(".previewProps")).toHaveCount(1);
    await page.click(".previewProps");
    await expect(page.locator("#parlay.active")).toBeVisible();
    expect(await page.evaluate(()=>chosenGame)).toMatchObject({league,date,away,home});
    await expect(page.locator("#builderLab")).toHaveJSProperty("open",true);
  });
  test(league+" profile resists reversed quotes and filters the full catalog",async({page})=>{
    await page.goto("/");
    await page.fill("#homeSearch",name);
    await page.locator("#homeMatches .playerLink").first().click();
    await expect(page.locator("#profile.active .marketRow").first()).toBeVisible();
    await offers(page,[extra,...keys.slice().reverse(),extra].map((market,i)=>({market,line:i+.5,alternate:i===0})));
    const rail=page.locator("#profileBody .featureLinks");
    const visible=page.locator("#profileBody .propTile:visible .marketRow");
    expect((await visible.evaluateAll(rows=>rows.map(r=>r.dataset.market))).slice(0,keys.length)).toEqual(keys);
    expect((await rail.locator("[data-stat]").evaluateAll(rows=>rows.map(r=>r.dataset.stat))).slice(0,keys.length)).toEqual(keys);
    await rail.getByText("All props",{exact:true}).click();
    await page.getByLabel("Search all props",{exact:true}).fill(extra.replaceAll("_"," "));
    await expect(page.locator("#profileBody [data-market="+extra+"]")).toBeVisible();
    await expect(page.locator("#profileBody [data-market="+keys[0]+"]")).toBeHidden();
    await page.getByLabel("Search all props",{exact:true}).fill('"'+extra.replaceAll("_"," ")+'"');
    await expect(visible).toHaveCount(1);
    await expect(visible).toHaveAttribute("data-market",extra);
    await rail.locator("[data-stat="+keys[0]+"]").click();
    await expect(page.locator("#profileBody .marketDetail")).toBeVisible();
    await expect(page.locator('#profileBody [data-market='+keys[0]+']')).toHaveAttribute("aria-expanded","true");
  });
}

test("expired research quotes never increase the available book count",async({page})=>{
  await page.goto("/");
  await page.fill("#homeSearch","Josh Allen");
  await page.locator("#homeMatches .playerLink").first().click();
  await expect(page.locator("#profile.active .marketRow").first()).toBeVisible();
  const expired={line:210.5,updatedAt:"2025-01-01T01:00:00Z",expiresAt:"2025-01-01T01:10:00Z"};
  for(const [quotes,expected] of [[[expired],"last verified only"],[[expired,{line:212.5}],"1 current"]]){
    await offers(page,quotes);
    await page.click("#profileBody [data-market=passing_yards]");
    await expect(page.locator(".marketDetail summary").first()).toHaveText("Compare books · "+expected);
  }
});

test("primary navigation restores a scrolled home and keeps matchup filters separate",async({page})=>{
  await page.setViewportSize({width:390,height:700});
  await page.goto("/");
  await page.waitForSelector(".pulseStats");
  const offset = await page.evaluate(()=>{
    const first = {league:"NFL",date:"2026-12-21",home:"KC",away:"NE"};
    const second = {...first,home:"PHI",away:"HOU"};
    Object.assign(builderRoster.current(first),{query:"Mahomes",position:"QB"});
    builderRoster.current(second).query="Stroud";
    window.scrollTo(0,150);
    return [scrollY,builderRoster.current(first).query,builderRoster.current(first).position];
  });
  expect(offset).toEqual([150,"Mahomes","QB"]);
  await page.click(".quick [data-page=games]");
  await page.click(".quick [data-page=home]");
  await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(offset[0]);
});
