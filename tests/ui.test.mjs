import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'msedge',headless:true});
try{
 const context=await browser.newContext({viewport:{width:1440,height:950},acceptDownloads:true,offline:true});
 const page=await context.newPage(), errors=[], external=[];
 page.on('pageerror',e=>errors.push(e.message)); page.on('request',r=>{if(/^https?:/.test(r.url()))external.push(r.url())});
 const url=new URL('../dist/Hyperspace.html',import.meta.url).href;
 // WebGL may be unavailable in a virtual headless browser; computation/export still work.
 await page.goto(url); await page.waitForFunction(()=>document.querySelector('#mPoints').textContent!=='—');
 await page.waitForTimeout(250);
 const count=await page.locator('.view canvas').count();
 console.log('WEBGL_CANVASES',count);
 await page.screenshot({path:'tests/preview-desktop.png',fullPage:true});
 await page.locator('#reset').click();await page.waitForFunction(()=>document.querySelector('#mVol').textContent==='8.000');
 assert.equal(await page.locator('#mPoints').textContent(),'8');
 assert.equal(await page.locator('#mFaces').textContent(),'12');
 const dlP=page.waitForEvent('download'); await page.locator('#export').click();const dl=await dlP;
 const path=await dl.path(),stl=await fs.readFile(path);
 assert.equal(stl.readUInt32LE(80),12);assert.equal(stl.length,684);
 let min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(let off=84;off<stl.length;off+=50)for(let j=0;j<3;j++)for(let k=0;k<3;k++){const v=stl.readFloatLE(off+12+12*j+4*k);min[k]=Math.min(min[k],v);max[k]=Math.max(max[k],v)}
 console.log('STL_BOUNDS_MM',min,max);assert.ok(Math.abs(Math.max(...max.map((v,i)=>v-min[i]))-80)<.001);assert.ok(Math.abs(min[2])<.001);
 async function slider(id,value){await page.locator(id).evaluate((e,v)=>{e.value=String(v);e.dispatchEvent(new Event('input',{bubbles:true}))},value);}
 await slider('#slice',2.1);await page.waitForFunction(()=>document.querySelector('#mPoints').textContent==='0');assert.ok(await page.locator('#export').isDisabled());
 await page.locator('[data-shape=cross]').click();await page.waitForFunction(()=>document.querySelector('#mPoints').textContent==='6');assert.equal(await page.locator('#mVol').textContent(),'5.461');
 await slider('#r3',42);await page.waitForFunction(()=>document.querySelector('#o3').textContent==='42°');
 await page.locator('#animate').click();await page.waitForTimeout(260);assert.notEqual(await page.locator('#o3').textContent(),'42°');await page.locator('#animate').click();
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(250);await page.screenshot({path:'tests/preview-mobile.png',fullPage:true});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 console.log('OFFLINE_UI_TEST_OK', {count,errors,external});
} finally {await browser.close()}
