// Smoke test for a fresh visit, fast travel and reentry in an isolated profile.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const port=Number(process.argv[2] || 8765);
assert(Number.isInteger(port) && port>0 && port<65536);
const root='http://127.0.0.1:'+port+'/';
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio','--enable-unsafe-swiftshader']});
try {
  const ctx=await browser.newContext({viewport:{width:1160,height:760}});
  const page=await ctx.newPage();
  const errors=[],network=[];
  page.setDefaultTimeout(60000);
  page.on('pageerror',e=>errors.push(e.message));
  ctx.on('response',r=>{
    if(!r.url().startsWith(root))return;
    if(!r.fromServiceWorker())network.push(r.url().slice(root.length));
    if(r.status()>=400 && !r.url().endsWith('favicon.ico'))errors.push(r.url());
  });
  await page.goto(root+'#hogwarts');
  const game=page.frameLocator('#game iframe');
  const ready=()=>game.locator('#frame-stats').waitFor({state:'visible'});
  await ready();
  assert(network.some(x=>x.includes('hogwarts.glb.pack')));
  assert(!network.some(x=>/glasshouse|quaffle[.]glb|room-|studies/.test(x)));
  const frame=page.frames().find(f=>f.url().includes('/games/hogwarts/'));
  const move=id=>frame.evaluate(id=>{
    document.querySelector('[data-place="'+id+'"]').click();
    document.querySelector('#place-go').click();
  },id);
  const download=asset=>page.waitForResponse(r=>r.url().includes(asset)&&r.status()===200);
  await Promise.all([download('glasshouse.glb.pack'), move('greenhouses')]);
  await Promise.all([download('quaffle.glb.pack'),frame.evaluate(()=>{
    document.querySelector('[data-mode="walk"]').click();
    document.querySelector('#touch-throw').click();
  })]);
  for(const [place,model] of [['charms','charms'],['botany','herbology'],['potions','potions']]){
    await Promise.all([download('room-'+model+'.glb.pack'),move(place)]);
    await frame.waitForFunction(()=>document.querySelector('#classroom').dataset.stage!=='loading'
      && document.querySelector('#class-topic').textContent.trim().length>0);
  }
  await move('castle');
  await page.click('[data-game=cosmic]');
  await page.waitForSelector('#pilot:enabled');
  network.length=0;
  await page.click('[data-game=hogwarts]');
  await ready();
  assert.deepEqual(network.filter(x=>x.includes('.pack')),[]);
  assert.deepEqual(errors,[]);
  console.log('Hogwarts deferred models, classroom visits and repeat visit passed.');
} finally {await browser.close();}
