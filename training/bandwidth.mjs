// Run against the local arcade with Chrome and Playwright.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const port=Number(process.argv[2] || 8765);
assert(Number.isInteger(port) && port>0 && port<65536);
const root='http://127.0.0.1:'+port+'/';
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
try {
  const ctx=await browser.newContext();
  const page=await ctx.newPage();
  const errors=[],network=[];
  page.on('pageerror',e=>errors.push(e.message));
  ctx.on('response',r=>{
    if(!r.url().startsWith(root))return;
    if(!r.fromServiceWorker())network.push(r.url().slice(root.length));
    if(r.status()>=400 && !r.url().endsWith('favicon.ico'))errors.push(r.url());
  });
  await page.goto(root);
  await page.waitForSelector('#pilot:enabled');
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  assert(network.some(x=>x.startsWith('games/cosmic/')));
  assert(!network.some(x=>x.startsWith('games/')&&!x.startsWith('games/cosmic/')));
  assert(await page.evaluate(()=>performance.getEntriesByType('navigation')[0].decodedBodySize<16000));
  const game=page.frameLocator('#game iframe');
  await page.click('[data-game=barra]');
  await game.locator('#challenge-music').waitFor();
  assert(!network.some(x=>x.includes('challenge.mp3')));
  await game.locator('#challenge-music').click();
  await game.locator('#challenge-audio').evaluate(el=>new Promise((resolve,reject)=>{
    if(el.currentTime>0)return resolve();
    const timeout=setTimeout(()=>reject(Error('Audio did not play')),8000);
    el.addEventListener('timeupdate',()=>{clearTimeout(timeout);resolve();},{once:true});
  }));
  await page.click('[data-game=duat]');
  await game.locator('#begin').click();
  const child=page.frames().find(f=>f.url().includes('/duat/'));
  await child.waitForFunction(()=>performance.getEntriesByType('resource').some(r=>r.name.includes('/music/')));
  assert(!network.some(x=>x.startsWith('games/hogwarts/')||x.startsWith('games/blackline/')));
  // Validate byte-range replay and simulate expiry in this disposable profile.
  const url='games/barra/challenge.mp3';
  const range=()=>page.evaluate(async path=>{
    const r=await fetch(path,{headers:{Range:'bytes=13-42'}});
    return [r.status,(await r.arrayBuffer()).byteLength,r.headers.get('Content-Range')];
  },url);
  const count=()=>network.filter(x=>x.startsWith(url)).length;
  const initial=count();
  assert(initial>0);
  const [status,size,info]=await range();
  assert.equal(status,206);
  assert.equal(size,30);
  assert.match(info,/^bytes 13-42\//);
  assert.equal(count(),initial);
  await page.evaluate(async path=>{
    const cache=await caches.open('arcade-media-v1:'+new URL('.',location.href).href);
    const key=(await cache.keys()).find(k=>k.url.includes(path+'?asset='));
    if(!key)throw Error('No cached recording');
    await cache.put(key,new Response('expired',{headers:{'X-Arcade-Saved':'1'}}));
    const r=await fetch(path);
    if((await r.arrayBuffer()).byteLength<1000000)throw Error('Expired item reused');
  },url);
  assert.equal(count(),initial+1);
  assert.deepEqual(errors,[]);
  console.log('Game isolation, on-demand music, range replay and expiration passed.');
} finally {await browser.close();}
