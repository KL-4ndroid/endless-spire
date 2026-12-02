import {test,expect} from '@playwright/test';
test('mobile Chromium multi-touch moves and casts via native pointer events',async({browser},info)=>{
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
  try{
    const page=await context.newPage(),errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto('http://127.0.0.1:4173/');const v=page.getByTestId('viewport');
    await expect(v).toHaveAttribute('data-ready','true',{timeout:30000});
    await page.getByRole('button',{name:'開始 1F 測試'}).click();
    const stick=page.getByTestId('touch-stick'),cast=page.getByTestId('touch-cast');
    await stick.scrollIntoViewIfNeeded();await expect(cast).toBeVisible();
    await expect.poll(async()=>Number(await v.getAttribute('data-render-enemies'))).toBeGreaterThan(0);
    const a=await stick.boundingBox(),b=await cast.boundingBox();if(!a||!b)throw Error('touch controls missing');
    const x=a.x+a.width/2,y=a.y+a.height/2,u=b.x+b.width/2,w=b.y+b.height/2;
    const cdp=await context.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1},{x:u,y:w,id:2}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+40,y,id:1},{x:u+20,y:w,id:2}]});
    await expect.poll(async()=>Number(await v.getAttribute('data-player-x'))).toBeGreaterThan(5);
    await expect.poll(async()=>Number(await v.getAttribute('data-accepted-casts'))).toBeGreaterThan(0);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await expect(v).toHaveAttribute('data-input-source','touch');
    await page.getByRole('button',{name:'暫停',exact:true}).tap();
    await expect(page.getByTestId('paused')).toHaveText('已暫停');
    const tick=await v.getAttribute('data-render-tick');await page.waitForTimeout(200);await expect(v).toHaveAttribute('data-render-tick',tick!);
    await page.screenshot({path:info.outputPath('mobile-controls.png'),fullPage:true});
    await expect(page.getByRole('alert')).toHaveCount(0);expect(errors).toEqual([]);
  }finally{await context.close();}
});
