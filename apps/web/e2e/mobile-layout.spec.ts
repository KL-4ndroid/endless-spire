import {test,expect,type Locator} from '@playwright/test';
test('mobile portrait and landscape keep controls visible and reset on rotation',async({browser},info)=>{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 try{
  const page=await context.newPage(),errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:4173/');
  const v=page.getByTestId('viewport'),stick=page.getByTestId('touch-stick'),cast=page.getByTestId('touch-cast');
  await expect(v).toHaveAttribute('data-ready','true',{timeout:30000});
  await page.getByRole('button',{name:'開始 1F 測試'}).click();
  await expect(page.locator('main')).toHaveAttribute('data-phase','fighting');
  await page.evaluate(()=>window.scrollTo(0,0));
  const bounds=async(l:Locator)=>{const b=await l.boundingBox();if(!b)throw Error('missing box');return b;};
  const inside=async(l:Locator,w:number,h:number)=>{const b=await bounds(l);expect(b.x).toBeGreaterThanOrEqual(0);expect(b.y).toBeGreaterThanOrEqual(0);expect(b.x+b.width).toBeLessThanOrEqual(w+1);expect(b.y+b.height).toBeLessThanOrEqual(h+1);};
  await expect.poll(async()=>{const b=await bounds(cast);return b.y+b.height;}).toBeLessThanOrEqual(844);
  await inside(v,390,844);await inside(stick,390,844);await inside(cast,390,844);await inside(page.getByRole('button',{name:'暫停',exact:true}),390,844);
  const a=await bounds(stick),x=a.x+a.width/2,y=a.y+a.height/2;
  const cdp=await context.newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+40,y,id:1}]});
  await expect.poll(async()=>Number(await stick.getAttribute('data-offset-x'))).toBeGreaterThan(5);
  await page.screenshot({path:info.outputPath('mobile-portrait.png')});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await expect(stick).toHaveAttribute('data-offset-x','0');
  await page.setViewportSize({width:844,height:390});
  await expect(page.getByTestId('paused')).toHaveText('已暫停');
  await page.evaluate(()=>window.scrollTo(0,0));
  await expect.poll(async()=>{const a=await bounds(stick),b=await bounds(v);return a.x+a.width<=b.x+1;}).toBe(true);
  await inside(v,844,390);await inside(stick,844,390);await inside(cast,844,390);
  const a2=await bounds(v),b2=await bounds(cast);expect(a2.x+a2.width).toBeLessThanOrEqual(b2.x+1);
  await page.getByRole('button',{name:'繼續',exact:true}).click();
  await expect(page.getByTestId('paused')).toHaveText('執行中');
  await expect(stick).toHaveAttribute('data-offset-x','0');
  await page.evaluate(()=>window.scrollTo(0,0));
  await inside(page.getByRole('button',{name:'暫停',exact:true}),844,390);
  await page.screenshot({path:info.outputPath('mobile-landscape.png')});
  await expect(page.getByRole('alert')).toHaveCount(0);expect(errors).toEqual([]);
 }finally{await context.close();}
});
