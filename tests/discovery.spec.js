const fs = require("node:fs");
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
  test(league+" Matchday opens player research in three taps and preserves matchup state", async({page})=>{
    const [away,home] = league === "NFL" ? ["CHI","BUF"] : ["Celtics","Lakers"];
    const day = new Date().toLocaleDateString("sv-SE",{timeZone:"America/New_York"});
    await page.setViewportSize({width:320,height:725});
    await page.route("**/data/"+league.toLowerCase()+"/board.json",r=>r.fulfill({
      json:[[day,away,home,null,null,"20:15"]],
    }));
    await page.route("**/data/*-lines.html",r=>r.fulfill({body:""}));
    await page.goto("/");
    if (league === "NBA") await page.click("#nbaLoad");
    const game = page.locator(".previewGame");
    await expect(game).toHaveCount(1);
    await game.click();
    const matchup = page.locator("#matchdayGame");
    const player = matchup.getByRole("button",{name:new RegExp(name)});
    await expect(matchup.getByRole("heading",{level:1})).toContainText(/ at /);
    await expect(matchup.getByRole("group",{name:"Common markets"})).toBeVisible();
    await expect(player).toBeVisible();
    await player.click();
    const prop = page.locator('#profile.active .marketRow[data-market="'+keys[0]+'"]');
    await prop.click();
    await expect(page.locator("#profile.active .marketDetail .barScroll")).toBeVisible();
    await page.getByRole("button",{name:"← Matchup"}).click();
    await expect(player).toBeFocused();

    const team = matchup.getByLabel("Matchup team");
    await team.selectOption(home);
    const search = matchup.getByLabel("Search matchup players");
    await search.fill(name);
    const chip = matchup.getByRole("group",{name:"Common markets"}).getByRole("button").first();
    await chip.click();
    const offset = await page.evaluate(() => {scrollTo(0,60);return scrollY;});
    await player.click();
    await expect(page.locator("#profile.active .marketDetail .barScroll")).toBeVisible();
    await page.getByRole("button",{name:"← Matchup"}).click();
    await expect(team).toHaveValue(home);
    await expect(search).toHaveValue(name);
    await expect(chip).toHaveAttribute("aria-pressed","true");
    await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(offset);
    await expect(player).toBeFocused();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

    await matchup.getByRole("button",{name:"Game props & prices"}).click();
    await expect(page.locator("#parlay.active")).toBeVisible();
    expect(await page.evaluate(()=>chosenGame)).toMatchObject({league,date:day,away,home});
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


test("Matchday history renders while the price feed is pending and survives failure",async({page})=>{
  const day = new Date().toLocaleDateString("sv-SE",{timeZone:"America/New_York"});
  await page.route("**/data/nfl/board.json",r=>r.fulfill({json:[[day,"CHI","BUF",null,null,"20:15"]]}));
  await page.route("**/data/*-lines.html",r=>r.fulfill({body:""}));
  await page.route("**/propline.js*",r=>r.fulfill({
    contentType:"application/javascript",
    body:fs.readFileSync("propline.js","utf8")
      .replace('location.origin === "https://propedgeco.github.io"',"true")
      .replace(/const propLineHost = ".*?";/,'const propLineHost = "https://propedge-api-sky-f722.matchday.workers.dev";')
      .replace("AbortSignal.timeout(4500)","AbortSignal.timeout(25000)"),
  }));
  let release, started = 0, completed = 0;
  const pending = new Promise(resolve=>release=resolve);
  await page.route("https://propedge-api-sky-f722.matchday.workers.dev/**",async r=>{
    started++;
    await pending;
    await r.fulfill({status:503,headers:{"Access-Control-Allow-Origin":"*"}});
    completed++;
  });
  try {
    await page.goto("/");
    await page.locator(".previewGame").click();
    await page.locator("#matchdayGame").getByRole("button",{name:/Josh Allen/}).click();
    await page.locator('#profile.active .marketRow[data-market="passing_yards"]').click();
    await expect(page.locator(".marketDetail .barScroll")).toBeVisible();
    await expect.poll(()=>started).toBeGreaterThan(0);
    await expect(page.locator("#profileBody .marketTitle")).toContainText("no book lines");
  } finally {
    release();
  }
  await expect.poll(()=>completed).toBeGreaterThan(0);
  await expect(page.locator(".marketDetail .barScroll")).toBeVisible();
  await page.getByRole("button",{name:"← Matchup"}).click();
  await expect(page.locator("#matchdayGame").getByRole("button",{name:/Josh Allen/})).toBeFocused();
});


test("research chart opens above the market list and searches exact book lines in place",async({page})=>{
  await page.setViewportSize({width:320,height:700});
  await page.route("**/data/*-lines.html",r=>r.fulfill({body:""}));
  await page.goto("/");
  await page.locator("#homeSearch").fill("Josh Allen");
  await page.locator("#homeMatches .playerLink").first().click();
  const chart = page.locator("#profile.active .researchStage .marketDetail");
  await expect(chart.getByRole("heading",{name:"Passing yards"})).toBeVisible();
  await expect(chart.locator(".barScroll")).toBeInViewport();
  await expect(chart.locator(".researchCounts")).toHaveCount(0);
  const projected = chart.getByText("PE Projection details",{exact:true});
  await expect(projected.or(chart.getByText(/^PE Projection · /)).first()).toBeVisible();

  await offers(page,[
    {line:220.5,book:"Main Fixture"},
    {line:224.5,book:"Second Fixture",alternate:true},
    {line:230.5,book:"Third Fixture",alternate:true},
    {line:70.5,book:"Main Fixture",market:"rushing_yards"},
  ]);
  const expected = await page.evaluate(() => [5,10,15].map(size => {
    const games = selectedProfile.nflData.games.filter(g => g.season_type === "REG").slice(0,size);
    const {Over,n} = grades(games,"passing_yards",220.5);
    return n ? Over + "/" + n : "—";
  }));
  await expect(chart.locator(".researchCounts strong")).toHaveText(expected);
  const stage = await page.locator(".researchStage").elementHandle();
  await chart.getByText(/Compare books ·/).click();
  await chart.getByLabel("Search books or lines").fill("224.5");
  const reference = chart.getByLabel("Reference line");
  await expect(reference.locator("option")).toHaveText([/Main Fixture/,/Second Fixture/]);
  await expect(chart.locator(".quoteSearchStatus")).toHaveText("1 matching offers");
  await reference.selectOption("1");
  await expect(chart.locator(".researchReference")).toContainText("Over 224.5");
  await chart.locator(".ranges").getByRole("button",{name:"L10"}).click();
  await expect(chart.locator(".bars button")).toHaveCount(10);
  await page.locator('.featureLinks [data-stat="rushing_yards"]').click();
  await expect(chart.getByRole("heading",{name:"Rushing yards"})).toBeVisible();
  await expect(chart.locator(".ranges [aria-pressed=true]")).toHaveText("L10");
  expect(await stage.evaluate(el=>el.isConnected)).toBe(true);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
