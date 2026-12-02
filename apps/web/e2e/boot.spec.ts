import {test,expect} from '@playwright/test';
test('real Phaser canvas, core session, pause and resume',async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-ready','true',{timeout:30000});
  await expect(page.locator('canvas')).toBeVisible();
  await expect(page.getByTestId('tick')).toHaveText('0');
  await page.getByRole('button',{name:'開始 1F 測試'}).click();
  await expect(page.getByTestId('phase')).toHaveText('fighting');
  await expect.poll(async()=>Number(await page.getByTestId('tick').textContent())).toBeGreaterThan(5);
  await page.getByRole('button',{name:'暫停',exact:true}).click();
  const tick=Number(await page.getByTestId('tick').textContent());await page.waitForTimeout(400);
  await expect(page.getByTestId('tick')).toHaveText(String(tick));
  await page.getByRole('button',{name:'繼續'}).click();
  await expect.poll(async()=>Number(await page.getByTestId('tick').textContent())).toBeGreaterThan(tick);
  await expect(page.getByRole('alert')).toHaveCount(0);expect(errors).toEqual([]);
});
