import {test,expect} from '@playwright/test';
test('real enemy render and melee warning with screenshot evidence',async({page},info)=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');const v=page.getByTestId('viewport');
  await expect(v).toHaveAttribute('data-ready','true',{timeout:30000});
  await page.getByRole('button',{name:'開始 1F 測試'}).click();
  await expect.poll(async()=>Number(await v.getAttribute('data-render-enemies')),{timeout:15000}).toBeGreaterThan(0);
  await expect.poll(async()=>Number(await v.getAttribute('data-render-windups')),{timeout:15000,intervals:[50,100,100]}).toBeGreaterThan(0);
  await v.screenshot({path:info.outputPath('battle-scene.png')});
  await expect(page.getByRole('alert')).toHaveCount(0);expect(errors).toEqual([]);
});
