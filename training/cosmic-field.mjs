// Run against the same static server as training/background.mjs.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const port=Number(process.argv[2]||8765);
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
try {
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+port+'/games/cosmic/index.html');
  for(const width of [390,600,900,1200,1500,1800,2400]){
    await page.setViewportSize({width,height:850});
    const result=await page.evaluate(()=>{
      let seed=591;
      Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
      startGame();
      let landings=0,items=0;
      for(let i=0;i<1200;i++){
        const count=platforms.length,loot=props.length;
        spawnPlatform(highestPlatform().y-nextPlatformGap());
        for(const p of platforms.slice(count)){
          if(p.x<0||p.x+p.width>viewWidth)throw Error('Platform outside field');
          if(!p.recovery)landings++;
        }
        items+=props.length-loot;
        if(i%25===24){platforms=[highestPlatform()];props=[];}
      }

      startGame();
      currentStageIndex=13;
      score=STAGES[currentStageIndex].threshold;
      updateStageVisuals();
      for(let i=0;i<1000;i++)spawnHazard();
      hazards=hazards.filter(h=>h.type==='blackhole');
      const holes=hazards.slice();
      for(const a of holes)for(const b of holes){
        if(a!==b && Math.hypot(a.x-b.x,a.y-b.y)<520)throw Error('Overlapping gravity fields');
      }
      Math.random=()=>.95;
      for(let i=0;i<720;i++){player.y=viewHeight/2;player.vy=0;update();}
      return {width:viewWidth,canvasWidth:canvas.clientWidth,playerWidth:player.width,
        landings,items,holes:holes.length,expired:holes.every(h=>!hazards.includes(h))};
    });
    assert.equal(result.width,width);
    assert.equal(result.canvasWidth,width);
    assert.equal(result.playerWidth,40);
    assert.equal(result.landings,1200*Math.max(1,width/600));
    assert(Math.abs(result.items/result.landings-.13)<.04);
    assert.equal(result.holes,Math.max(1,Math.min(3,Math.floor(width/600))));
    assert(result.expired);
    console.log(width+'px',result.landings,'landings',result.items,'pickups',result.holes,'black holes');
  }
  await page.evaluate(()=>{
    Math.random=()=>.02;
    startGame();
    score=17;
    const catches=platforms.filter(p=>p.recovery).length;
    for(let i=0;i<20;i++){
      reframeFlight(600,650);
      reframeFlight(2400,850);
      if(platforms.filter(p=>p.recovery).length>catches)throw Error('Duplicated catch ledge');
      if(!props.every(item=>platforms.some(p=>Math.abs(p.y-item.y-20)<.1 &&
        Math.abs(p.x+p.width/2-item.x-10)<.1)))throw Error('Detached pickup');
      if(score!==17||player.y!==425)throw Error('Lost progress on resize');
    }
  });
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
}
