const {test,expect}=require('@playwright/test');
test('navigation, player profile and manual projection',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore players'}).click();
 await expect(page.locator('#research')).toBeVisible();
 await page.locator('#manualTools summary').click();
 await page.locator('#profileExamples button').first().click();
 await expect(page.locator('#profile')).toBeVisible();
 for(const tab of ['Game Log','Splits','Overview','Props']) await page.locator('#profileTabs').getByRole('button',{name:tab,exact:true}).click();
 await page.locator('#profileProject').click();
 await page.locator('#manualName').fill('Test player yards');
 await page.locator('#logs').fill('10,20,30');
 await page.locator('#line').fill('15');
 await page.locator('#calculate').click();
 await expect(page.locator('#result')).toContainText('20.00');
 await page.locator('#line').fill('17');
 await expect(page.locator('#result')).toBeEmpty();
 await expect(page.locator('#save')).toBeDisabled();
 await page.locator('#calculate').click();
 await page.locator('#save').click();
 await expect(page.locator('#legCount')).toHaveText('1 LEG');
 await page.locator('[data-remove="0"]').click();
 await expect(page.locator('#legCount')).toHaveText('0 LEGS');
 expect(errors).toEqual([]);
});
test('mobile layout fits viewport',async({page})=>{
 await page.goto('/');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
 await page.locator('#menuToggle').click();
 await expect(page.locator('#drawer')).toHaveClass(/open/);
 await page.locator('#drawer').getByRole('button',{name:'Player research'}).click();
 await expect(page.locator('#research')).toBeVisible();
 await expect(page.locator('#drawer')).not.toHaveClass(/open/);
});

test('header clears the iPhone status area and Home goes straight to games',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.route('**/arena.css*',async route=>{
   const response=await route.fetch();
   const css=(await response.text()).replaceAll('env(safe-area-inset-top, 0px)','59px');
   await route.fulfill({response,body:css});
 });
 await page.goto('/');
 for(const id of ['nflLoad','nbaLoad']){
   await page.locator('#'+id).click();
   for(const selector of ['#menuToggle','.brand','.slip']){
     const box=await page.locator(selector).boundingBox();
     expect(box.y).toBeGreaterThanOrEqual(59);
     expect(box.x+box.width).toBeLessThanOrEqual(390);
   }
   await expect(page.locator('#home #myBoard,#boardHint')).toHaveCount(0);
   await expect(page.locator('#matchdaySlateTitle')).toHaveText(/Today’s games|Next games/);
 }
});
