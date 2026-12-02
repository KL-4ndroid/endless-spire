import {test,expect} from '@playwright/test';
test('explicit practice configuration, core compile and combat lock',async({page},info)=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');const v=page.getByTestId('viewport');
  await expect(v).toHaveAttribute('data-ready','true',{timeout:30000});
  await page.getByRole('button',{name:'查看構築'}).click();
  await page.getByRole('radio',{name:'練習 3 級'}).check();
  await page.getByLabel('主動技能石').selectOption('storm-bolt');
  await page.getByRole('checkbox',{name:'連鎖',exact:true}).check();
  await page.getByRole('button',{name:'元素 1',exact:true}).click();
  await expect(page.getByTestId('talent-points')).toHaveText('1 / 2 可用');
  await expect(page.getByTestId('build-status')).toHaveText('尚未套用');
  await page.getByRole('button',{name:'套用構築'}).click();
  await expect(page.getByTestId('applied-build')).toHaveText('練習 3 級 · 風暴彈');
  await expect(page.getByTestId('build-status')).toHaveText('已套用');
  await page.screenshot({path:info.outputPath('build-panel.png'),fullPage:true});
  await page.getByRole('button',{name:'開始 1F 測試'}).click();
  await expect(page.getByTestId('phase')).toHaveText('fighting');
  await expect(page.getByLabel('主動技能石')).toBeDisabled();
  await expect(page.getByRole('button',{name:'套用構築'})).toBeDisabled();
  await page.locator('canvas').scrollIntoViewIfNeeded();
  const box=await page.locator('canvas').boundingBox();if(!box)throw new Error('no canvas');
  await page.mouse.move(box.x+box.width*.75,box.y+box.height*.5);await page.mouse.down();
  await expect.poll(async()=>Number(await v.getAttribute('data-accepted-casts'))).toBeGreaterThan(0);await page.mouse.up();
  await expect(page.getByRole('alert')).toHaveCount(0);expect(errors).toEqual([]);
});


test('summon practice loadout casts and renders actual core minions',async({page},info)=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');const v=page.getByTestId('viewport');
  await expect(v).toHaveAttribute('data-ready','true',{timeout:30000});
  await page.getByRole('button',{name:'查看構築'}).click();
  await page.getByRole('radio',{name:'練習 3 級'}).check();
  await page.getByLabel('主動技能石').selectOption('summon-wisp');
  await page.getByRole('button',{name:'套用構築'}).click();
  await expect(page.getByTestId('applied-build')).toHaveText('練習 3 級 · 召喚微光');
  await page.getByRole('button',{name:'收合構築'}).click();
  await page.getByRole('button',{name:'開始 1F 測試'}).click();
  await expect(page.getByTestId('phase')).toHaveText('fighting');
  await page.locator('canvas').scrollIntoViewIfNeeded();const box=await page.locator('canvas').boundingBox();if(!box)throw new Error('no canvas');
  await page.mouse.click(box.x+box.width*.75,box.y+box.height*.5);
  await expect.poll(async()=>Number(await v.getAttribute('data-accepted-casts')),{timeout:5000}).toBeGreaterThan(0);
  await expect.poll(async()=>Number(await v.getAttribute('data-render-minions')),{timeout:5000}).toBeGreaterThan(0);
  await v.screenshot({path:info.outputPath('summon-combat.png')});
  await expect(page.getByRole('alert')).toHaveCount(0);expect(errors).toEqual([]);
});
