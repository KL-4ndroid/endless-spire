import {test,expect,type Locator} from '@playwright/test';
test('native touch cancel and pagehide suspension do not retain movement or casting',async({browser},info)=>{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 try{
  const page=await context.newPage(),errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:4173/');
  const v=page.getByTestId('viewport'),stick=page.getByTestId('touch-stick'),cast=page.getByTestId('touch-cast');
  await expect(v).toHaveAttribute('data-ready','true',{timeout:30000});
  await page.getByRole('button',{name:'開始 1F 測試'}).click();
  await page.evaluate(()=>window.scrollTo(0,0));
  await expect.poll(async()=>Number(await v.getAttribute('data-render-enemies'))).toBeGreaterThan(0);
  const box=async(l:Locator)=>{const b=await l.boundingBox();if(!b)throw Error('missing control');return b;};
  const a=await box(stick),b=await box(cast),x=a.x+a.width/2,y=a.y+a.height/2,u=b.x+b.width/2,w=b.y+b.height/2;
  const cdp=await context.newCDPSession(page);
  const hold=async()=>{
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1},{x:u,y:w,id:2}]});
   await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+40,y,id:1},{x:u+20,y:w,id:2}]});
   await expect.poll(async()=>Number(await stick.getAttribute('data-offset-x'))).toBeGreaterThan(5);
   await expect(cast).toHaveAttribute('data-held','true');
  };
  await hold();
  await expect.poll(async()=>Number(await v.getAttribute('data-accepted-casts'))).toBeGreaterThan(0);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
  await expect(stick).toHaveAttribute('data-offset-x','0');await expect(cast).toHaveAttribute('data-held','false');
  const before=await v.getAttribute('data-player-x'),casts=await v.getAttribute('data-accepted-casts'),tick=Number(await v.getAttribute('data-render-tick'));
  await expect.poll(async()=>Number(await v.getAttribute('data-render-tick'))).toBeGreaterThan(tick+8);
  await expect(v).toHaveAttribute('data-player-x',before!);await expect(v).toHaveAttribute('data-accepted-casts',casts!);
  await hold();
  // Deliberately synthetic lifecycle event: verifies app handling, not a real OS app switch.
  await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})));
  await expect(page.getByTestId('paused')).toHaveText('已暫停');
  await expect(stick).toHaveAttribute('data-offset-x','0');await expect(cast).toHaveAttribute('data-held','false');
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
  const paused=await v.getAttribute('data-render-tick');await page.waitForTimeout(200);await expect(v).toHaveAttribute('data-render-tick',paused!);
  await page.getByRole('button',{name:'繼續',exact:true}).tap();
  await expect(page.getByTestId('paused')).toHaveText('執行中');
  const resumedTick=Number(await v.getAttribute('data-render-tick')),resumedX=await v.getAttribute('data-player-x'),resumedCasts=await v.getAttribute('data-accepted-casts');
  await expect.poll(async()=>Number(await v.getAttribute('data-render-tick'))).toBeGreaterThan(resumedTick+8);
  await expect(v).toHaveAttribute('data-player-x',resumedX!);await expect(v).toHaveAttribute('data-accepted-casts',resumedCasts!);
  await hold();await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await expect(stick).toHaveAttribute('data-offset-x','0');
  await page.getByRole('button',{name:'暫停',exact:true}).tap();
  await page.screenshot({path:info.outputPath('mobile-interruption.png')});
  await expect(page.getByRole('alert')).toHaveCount(0);expect(errors).toEqual([]);
 }finally{await context.close();}
});
