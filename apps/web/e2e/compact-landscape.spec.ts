import {test,expect,type Locator} from '@playwright/test';
const sizes=[{width:568,height:320},{width:667,height:375}];
for(const size of sizes){
 test('compact landscape reserves pause and controls '+size.width+'x'+size.height,async({browser},info)=>{
  const context=await browser.newContext({viewport:size,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  try{
   const page=await context.newPage(),errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto('http://127.0.0.1:4173/');
   const v=page.getByTestId('viewport'),stick=page.getByTestId('touch-stick'),cast=page.getByTestId('touch-cast');
   const pause=page.getByRole('button',{name:'暫停',exact:true}),resume=page.getByRole('button',{name:'繼續',exact:true});
   await expect(v).toHaveAttribute('data-ready','true',{timeout:30000});
   await page.getByRole('button',{name:'開始 1F 測試'}).click();
   await expect(page.locator('main')).toHaveAttribute('data-phase','fighting');
   await page.evaluate(()=>window.scrollTo(0,0));
   const box=async(l:Locator)=>{const b=await l.boundingBox();if(!b)throw Error('missing visible control');return b;};
   const inside=async(l:Locator)=>{const b=await box(l);expect(b.x).toBeGreaterThanOrEqual(-1);expect(b.y).toBeGreaterThanOrEqual(-1);expect(b.x+b.width).toBeLessThanOrEqual(size.width+1);expect(b.y+b.height).toBeLessThanOrEqual(size.height+1);return b;};
   const verify=async()=>{
    await inside(v);const a=await inside(stick),b=await inside(v),c=await inside(cast);
    expect(a.x+a.width).toBeLessThanOrEqual(b.x+1);expect(b.x+b.width).toBeLessThanOrEqual(c.x+1);
    expect(b.height).toBeGreaterThanOrEqual(100);
    const p=await inside(pause);expect(p.height).toBeGreaterThanOrEqual(48);expect(p.y).toBeGreaterThanOrEqual(b.y+b.height-1);
    // Phaser FIT may letterbox, but the actual canvas must retain the logical aspect ratio and fit the host.
    const canvas=page.locator('canvas');
    await expect.poll(async()=>{const h=await box(v),r=await box(canvas);return r.x>=h.x-2&&r.y>=h.y-2&&r.x+r.width<=h.x+h.width+2&&r.y+r.height<=h.y+h.height+2&&Math.abs(r.width/r.height-5/3)<.03;}).toBe(true);
    return b;
   };
   const before=await verify();
   await pause.tap();await expect(page.getByTestId('paused')).toHaveText('已暫停');
   await inside(resume);const paused=await box(v);expect(Math.abs(paused.height-before.height)).toBeLessThanOrEqual(1);
   await resume.tap();await expect(page.getByTestId('paused')).toHaveText('執行中');
   await page.evaluate(()=>window.scrollTo(0,0));
   await verify();await page.screenshot({path:info.outputPath('compact-landscape.png')});
   await expect(page.getByRole('alert')).toHaveCount(0);expect(errors).toEqual([]);
  }finally{await context.close();}
 });
}
