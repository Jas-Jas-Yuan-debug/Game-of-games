// Run against a local copy of the arcade in a fresh profile. Only the clock,
// sound and drawing are accelerated or suppressed. All play uses the UI.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';

const port=Number(process.argv[2] || 8765);
assert(Number.isInteger(port) && port>0 && port<65536);
const origin='http://127.0.0.1:'+port;
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});

function simulationClock() {
  if (window===parent) return;
  let time=1000, sequence=0;
  const queue=new Map(), timers=new Map();
  window.requestAnimationFrame=fn=>{
    queue.set(++sequence,fn);
    return sequence;
  };
  window.cancelAnimationFrame=id=>queue.delete(id);
  window.setInterval=(fn,ms)=>{
    timers.set(++sequence,{fn,ms,next:time+ms});
    return sequence;
  };
  window.clearInterval=id=>timers.delete(id);
  performance.now=()=>time;
  window.simulateFrames=frames=>{
    for(let i=0;i<frames;i++){
      time+=1000/30;
      for(const timer of timers.values()){
        if (time>=timer.next) {
          timer.next+=timer.ms;
          timer.fn();
        }
      }
      const batch=[...queue.values()];
      queue.clear();
      for(const fn of batch) fn(time);
    }
  };
}

async function checkGame(id) {
  const page=await browser.newPage({viewport:{width:1260,height:740}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400) errors.push([r.status(),r.url()]);});
  await page.addInitScript(simulationClock);
  await page.goto(origin+'/#'+id);
  await page.waitForSelector('#pilot:enabled');
  const frame=page.frames().find(f=>f.url().includes('/games/'+id+'/'));
  assert(frame);
  const battle=id==='barramanv3';
  if(battle) await frame.evaluate(()=>{
    render=()=>{};
    WinterArt.updateBossPose=()=>{};
    Soundtrack.tick=()=>{};
  });
  if(!battle) await frame.evaluate(()=>{
    // Observe real expedition saves without granting the pilot any gear.
    const {save}=expeditionProgress;
    window.shifts={};
    expeditionProgress.save=run=>{
      save(run);
      if(run.screen!=='mine')return;
      const shift=shifts[run.stage]??={};
      if(run.haul>=run.quota)shift.atQuota??=run.sold.length;
      Object.assign(shift,{
        haul:run.haul,slots:run.slots,sold:run.sold.length,cart:run.cart,
        gear:[...run.mineGear],coins:run.coins,quota:run.quota
      });
    };
  });
  const toggle=async on=>{
    await page.click('#pilot');
    await page.waitForSelector('#pilot[aria-pressed="'+on+'"]',{timeout:5000});
  };
  await toggle(true);
  await frame.evaluate(()=>simulateFrames(30));
  const firstLoss=battle ? await frame.evaluate(()=>pilotLoss) : 0;
  await toggle(false);
  await toggle(true);
  let seconds=1;
  for(let i=0;i<900;i++){
    await frame.evaluate(()=>simulateFrames(30));
    seconds++;
    assert.deepEqual(errors,[]);
    if(await page.getAttribute('#pilot','aria-pressed')==='false') break;
  }
  assert.equal(await page.getAttribute('#pilot','aria-pressed'),'false');
  console.log(id,'campaign time rounded up to seconds',seconds);
  if(battle){
    const damage=firstLoss+await frame.evaluate(()=>pilotLoss);
    console.log('Total HP lost before healing',damage);
    assert.equal(damage,0);
    assert.equal(await frame.evaluate(()=>bosses.filter(b=>records[b.id]?.levels.includes('expert')).length),11);
  } else {
    const stages=await frame.evaluate(()=>['','-expert'].map(suffix=>{
      const run=JSON.parse(localStorage.getItem('geography-gold-mine-expedition-v4'+suffix));
      return [run?.stage,run?.screen];
    }));
    assert.deepEqual(stages,[[9,'finish'],[11,'finish']]);
    const shifts=await frame.evaluate(()=>Object.values(window.shifts));
    assert.equal(shifts.length,12);
    assert(shifts[0].sold>shifts[0].atQuota,'Stopped at the first quota');
    for(const [i,shift] of shifts.entries()){
      assert(shift.coins>=0 && shift.haul>=shift.quota);
      assert.equal(shift.sold,shift.slots,'Cart left early in mine '+i);
      if(i>0) assert(shift.gear.includes('reel') && shift.gear.includes('grip'));
    }
    assert.equal(shifts.at(-1).cart,3);
    console.log('Full carts',shifts.length,'total haul',shifts.reduce((sum,r)=>sum+r.haul,0));
  }
  await page.click('[data-game="cosmic"]');
  await page.waitForSelector('#pilot:enabled');
  assert.equal(await page.getAttribute('#pilot','aria-pressed'),'false');
  assert.deepEqual(errors,[]);
  await page.close();
  console.log(id,'completed, returned control and switched games');
}

try {
  await checkGame('barramanv3');
  await checkGame('geographygoldminer');
} finally {await browser.close();}
