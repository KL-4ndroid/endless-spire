import {test,expect} from '@playwright/test';
test('desktop start and resume bring the arena into the visible viewport',async({page})=>{
 await page.setViewportSize({width:1280,height:720});
 await page.goto('/');const v=page.getByTestId('viewport');
 await expect(v).toHaveAttribute('data-ready','true',{timeout:30000});
 const center=()=>v.evaluate(host=>{
   const c=host.querySelector('canvas');if(!c)throw Error('Canvas missing');const r=c.getBoundingClientRect();
   const x=r.x+r.width*.65,y=r.y+r.height*.5;
   return {x,y,hit:document.elementFromPoint(x,y)===c};
 });
 await page.getByRole('button',{name:'開始 1F 測試'}).click();
 await expect(v).toBeFocused();
 await expect.poll(async()=>(await center()).hit).toBe(true);
 const p=await center();await page.mouse.click(p.x,p.y);
 await expect.poll(async()=>Number(await v.getAttribute('data-accepted-casts'))).toBeGreaterThan(0);
 await page.keyboard.press('Escape');await expect(page.getByTestId('paused')).toHaveText('已暫停');
 await page.getByRole('button',{name:'繼續',exact:true}).click();
 await expect(v).toBeFocused();await expect.poll(async()=>(await center()).hit).toBe(true);
 await expect(page.getByRole('alert')).toHaveCount(0);
});
