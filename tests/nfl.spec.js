const {test,expect}=require('@playwright/test');
const fs=require('fs');
test('published NFL samples match official week 14 gamebook',()=>{
 const cases=[['00-0034857', {attempts:34,completions:28,passing_yards:256,passing_tds:4,passing_interceptions:1,carries:10,rushing_yards:49,rushing_tds:1}],['00-0037248',{carries:14,rushing_yards:96,rushing_tds:1}],['00-0035700',{carries:19,rushing_yards:76,rushing_tds:1}]];
 // Reference: https://static.clubs.nfl.com/image/upload/packers/hnib49vz2vwmbfdwir4l
 for(const [id,expected] of cases){
 const d=JSON.parse(fs.readFileSync('data/nfl/profiles/'+id+'.json','utf8'));
 if(d.season!==2026) continue;
 const g=d.games.find(g=>g.week===14&&g.season_type==='REG');
 expect(g.stats).toMatchObject(expected);
 }
});
test.use({serviceWorkers:'block'});
test('NFL historical props count pushes and refuse missing values',async({page})=>{
 const id='00-9999999', retrieved_at='test-only';
 const games=[30,20,20,10,0].map((v,i)=>({date:'2026-12-0'+(5-i),season_type:'REG',team:'BUF',opponent:'GB',venue_side:'home',stats:{rushing_yards:v,receiving_yards:i===2?null:v}}));
 const summary={5:{mean:16,median:20,sd:10,min:0,max:30}};
 await page.route('**/data/nfl/profiles/index.json',r=>r.fulfill({json:{season:2026,retrieved_at,players:[{id,name:'Synthetic test player',last_recorded_team:'BUF'}]}}));
 await page.route('**/data/nfl/profiles/'+id+'.json',r=>r.fulfill({json:{id,name:'Synthetic test player',season:2026,retrieved_at,games,regular_season_summaries:{rushing_yards:summary,receiving_yards:summary}}}));
 await page.goto('/');
 await page.locator(".quick [data-page=research]").click();
 await page.locator('#nflLoad').click();
 await page.locator('#nflResults').getByRole('button',{name:/Synthetic test player/}).click();
 await expect(page.locator('#profileBody')).toContainText('test-only');
 await page.locator('#profileTabs').getByRole('button',{name:'Props',exact:true}).click();
 await require("./offers")(page,[{market:"rushing_yards",line:20},{market:"receiving_yards",line:20}]);
 await page.locator("[data-market=rushing_yards]").click();
 await page.getByText(/All windows/).click();
 await expect(page.getByRole('table',{name:'Historical hit rates'}).locator('tbody td')).toHaveText(['Last 5','1/5 (20.0%)','2/5','2/5']);
 await page.locator("[data-market=receiving_yards]").click();
 await expect(page.locator("[data-market=receiving_yards] strong").first()).toHaveText("1/4");
 await expect(page.locator('#profileBody')).toContainText('incomplete metric coverage');
});
