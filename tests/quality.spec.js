const {test, expect} = require("@playwright/test");
test.use({serviceWorkers:"block", reducedMotion:"reduce", locale:"en-US", timezoneId:"America/New_York"});

if (process.platform === "linux") test.use({
  launchOptions: async ({browserName},use)=>{
    await use(browserName==="chromium" ? {
      args:["--font-render-hinting=none"],
      env:{...process.env,FONTCONFIG_FILE:require("path").join(__dirname,"visual-fonts.conf")},
    } : {});
  }
});

test.beforeEach(async ({page,baseURL})=>{
  const origin = new URL(baseURL).origin;
  await page.route("**/*",route=>new URL(route.request().url()).origin===origin
    ? route.continue() : route.abort());
});

async function layout(page) {
  await expect(page.locator(".quick")).toBeInViewport();
  expect(await page.evaluate(()=>Math.max(document.body.scrollWidth,document.documentElement.scrollWidth)-innerWidth)).toBeLessThanOrEqual(1);
}

async function accessible(page, screen) {
  if (!await page.evaluate(()=>!!window.axe))
    await page.addScriptTag({path:require.resolve("axe-core/axe.min.js")});
  const problems = await page.evaluate(async()=>{
    const report=await axe.run(document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"]}});
    return report.violations.map(rule=>[rule.id,rule.nodes.map(node=>node.target)]);
  });
  expect.soft(problems,screen).toEqual([]);
}

test("keyboard search to saved profile, reload, return and games navigation",async({page})=>{
  test.setTimeout(90000);
  const errors=[];
  page.on("pageerror",e=>errors.push(e.name));
  let scheduleReads = 0;
  page.on("request", request => {
    if (new URL(request.url()).pathname.endsWith("/data/nfl/board.json"))
      scheduleReads++;
  });
  await page.goto("/");
  await expect(page.locator("#pulse .pulseCard").first()).toBeVisible();
  await layout(page);
  await accessible(page,"Home");
  const search = page.locator("#homeSearch");
  await search.fill("Josh Allen");
  await expect(page.locator("#homeMatches .playerLink").first()).toContainText("Josh Allen");
  await search.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.locator("#profile.active")).toContainText("JOSH ALLEN");
  await page.locator("[data-market=passing_yards]").first().click();
  await expect(page.locator(".marketDetail").first()).toBeVisible();
  await layout(page);
  await accessible(page,"Player research");
  // A keyboard activation must keep focus within the rebuilt profile tabs.
  const tabs = page.locator("#profileTabs");
  const log = tabs.getByRole("button", {name: "Game Log", exact: true});
  await log.focus();
  await page.keyboard.press("Enter");
  await expect(log).toBeFocused();
  await expect(log).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Player metric")).toBeVisible();
  // Selecting the active league must also preserve the page and current tab.
  const readsBefore = scheduleReads;
  await page.locator("#nflLoad").click();
  await expect(page.locator("#profile.active")).toBeVisible();
  await expect(log).toHaveAttribute("aria-pressed", "true");
  expect(scheduleReads).toBe(readsBefore);
  await page.click("#starPlayer");
  await expect(page.locator("#starPlayer")).toHaveAttribute("aria-pressed","true");
  await page.reload();
  await page.click("#menuToggle");
  await page.locator("#drawer .watchCard").filter({hasText:"Josh Allen"}).first().click();
  await expect(page.locator("#starPlayer")).toHaveAttribute("aria-pressed","true");
  await page.locator(".quick [data-page=games]").click();
  await expect(page.locator("#games.active")).toBeVisible();
  await layout(page);
  await accessible(page,"Games");
  expect(errors).toEqual([]);
});

test("responsive research entry points",async({page,browserName},info)=>{
  await page.clock.setFixedTime(new Date("2026-12-31T16:00:00Z"));
  await page.goto("/");
  await page.evaluate(()=>document.fonts.ready);
  const widths=info.project.name==="desktop"?[820,1440]:info.project.name==="iphone"?[320,390,430]:[393];
  for (const width of widths) {
    await page.setViewportSize({width,height:844});
    await layout(page);
    for (const selector of ["#homeSearch","#ehrHome",".matchdayHeading"]) {
      const box=await page.locator(selector).boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x+box.width).toBeLessThanOrEqual(width+1);
      expect(box.height).toBeGreaterThanOrEqual(24);
    }
    if (browserName==="chromium" && [393,1440].includes(width)) {
      // Stable, real controls only. Changing fixtures and odds never enter the baseline.
      for (const [name,selector] of [["research",".matchdayHeading"],["forecast","#ehrHome"]])
        await expect(page.locator(selector)).toHaveScreenshot(name+".png",{
          animations:"disabled",scale:"css",maxDiffPixelRatio:0.002,
        });
    }
    await page.click("#ehrHome");
    await expect(page.locator("#ehrDialog")).toBeVisible();
    expect(await page.locator("#ehrDialog").evaluate(d=>d.scrollWidth-d.clientWidth)).toBeLessThanOrEqual(1);
    await page.keyboard.press("Escape");
    await expect(page.locator("#ehrHome")).toBeFocused();
  }
});

test("Matchday matchup layout and accessible controls",async({page})=>{
  const today = new Date().toLocaleDateString("sv-SE",{timeZone:"America/New_York"});
  await page.route("**/data/nfl/board.json",r=>r.fulfill({json:[[today,"CHI","BUF",null,null,"13:00"]]}));
  await page.goto("/");
  await page.locator(".previewGame").click();
  await expect(page.locator(".matchdayPlayer").first()).toBeVisible();
  await accessible(page,"Matchday matchup");
  await layout(page);
});
