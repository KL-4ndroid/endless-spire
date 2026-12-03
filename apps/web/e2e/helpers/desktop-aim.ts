import {expect,type Page} from '@playwright/test';
/** Real viewport hit-test before native mouse input; never synthesize game commands. */
export async function aimAtVisibleEnemy(page:Page){
  const v=page.getByTestId('viewport');
  await page.locator('canvas').scrollIntoViewIfNeeded();
  await expect(v).toHaveAttribute('data-target-x',/\d/);
  const point=await v.evaluate(host=>{
    const canvas=host.querySelector('canvas');if(!canvas)throw Error('Canvas missing');
    const r=canvas.getBoundingClientRect();
    const x=r.x+Number(host.dataset.targetX)/800*r.width,y=r.y+Number(host.dataset.targetY)/480*r.height;
    return {x,y,hit:document.elementFromPoint(x,y)===canvas};
  });
  expect(point.hit,`Target must be on the visible canvas at ${point.x},${point.y}`).toBe(true);
  await page.mouse.move(point.x,point.y);await page.mouse.down();
}
