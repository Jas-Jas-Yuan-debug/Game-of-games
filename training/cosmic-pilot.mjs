// Test the real input controller in an isolated Chrome tab. Run with a local
// server. Pass --bench to include seeded flights, or --html=PATH to compare
// a saved build against the same courses and clock.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const port=Number(process.argv[2]||8765);
const extra=process.argv.includes('--extra');
const bench=process.argv.includes('--bench') || extra;
const saved=process.argv.find(x=>x.startsWith('--html='))?.slice(7);
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});

async function openField(width){
  const height=extra ? (width===2560?1440:width===390?844:768) : 900;
  const page=await browser.newPage({viewport:{width,height}});
  if(saved)await page.route('**/cosmic/index.html',r=>r.fulfill({path:saved,contentType:'text/html'}));
  // Drive the normal fixed physics ticks synchronously without drawing.
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;});
  await page.goto('http://127.0.0.1:'+port+'/games/cosmic/index.html');
  return page;
}

async function course({width,seed,stage,fixture}){
  const page=await openField(width);
  try{
    return await page.evaluate(({seed,stage,fixture})=>{
      const rng=n=>()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
      Math.random=rng(seed);
      // Row generation has its own random stream, independent of landing
      // particles and how quickly the camera reveals each row.
      const rows=rng(seed+812);
      for(const key of ['spawnPlatform','nextPlatformGap']){
        const generate=window[key];
        window[key]=(...args)=>{
          const previous=Math.random;
          Math.random=rows;
          try{return generate(...args);}finally{Math.random=previous;}
        };
      }
      window.dispatchEvent(new MessageEvent('message',{origin:location.origin,source:window,
        data:{type:'arcade-pilot-toggle'}}));
      currentStageIndex=stage;
      score=STAGES[stage].threshold;
      updateStageVisuals();
      if(fixture){
        // Competing left and right routes, one optional gravity well.
        platforms=[];props=[];hazards=[];
        player.x=fixture==='wrap'?65:viewWidth/2;
        player.vy=BOUNCE_VELOCITY;
        const left=fixture==='wrap'?viewWidth-70:player.x-155;
        const right=player.x+155;
        for(const x of [left,right]){
          for(let y=350;y>=-110;y-=115)platforms.push({x:x-25,y,width:50,height:12});
        }
        const item=(type,x)=>props.push({type,x:x-10,y:330,width:20,height:20});
        if(fixture!=='spring')item('rocket',left);
        item('spring',right);
        if(fixture==='gravity')hazards.push({type:'blackhole',x:left-130,y:300,width:80,height:80,vx:0,vy:0,ttl:720});
        spawnHazard=()=>{};
      }
      let climb=0,rockets=0,springs=0,pull=0;
      const scroll=expeditionScroll;
      expeditionScroll=offset=>{climb+=offset;scroll(offset);};
      for(let t=0;t<(fixture?60:2700) && gameState==='playing';t++){
        Math.random=rng(seed+1000003*t);
        const r=activePowerups.rocket,s=activePowerups.spring;
        update();
        if(!r && activePowerups.rocket)rockets++;
        if(activePowerups.spring>s)springs++;
        if(!activePowerups.rocket && hazards.some(h=>h.type==='blackhole' &&
          Math.hypot(player.x-h.x-h.width/2,player.y-h.y-h.height/2)<220))pull++;
      }
      const status=cosmicAutopilot.status();
      if(status.lastError || !status.enabled)throw Error(status.lastError||'Pilot stopped');
      return {width:viewWidth,seed,stage,climb:Math.round(climb),rockets,springs,pull,
        loss:gameState==='gameover'?deathReasonDisplay.textContent:''};
    },{seed,stage,fixture});
  }finally{await page.close();}
}

try{
  if(!saved || !bench)for(const fixture of ['rocket','spring','wrap','gravity']){
    const r=await course({width:1920,seed:39,stage:0,fixture});
    console.log(fixture,r.rockets,r.springs,r.pull);
    const rocket=fixture==='rocket'||fixture==='wrap';
    assert.equal(r.loss,'');
    assert.equal(r.rockets,Number(rocket));
    assert.equal(r.springs,Number(!rocket));
    assert.equal(r.pull,0);
  }
  if(bench){
    const jobs=[];
    const widths=extra?[390,1366,2560]:[1280,1600,1920];
    const seeds=extra?[239,958]:[113,349,527,881];
    for(const seed of seeds)for(const width of widths){
      for(const stage of [0,13])jobs.push({width,seed,stage});
    }
    await Promise.all([0,1].map(async()=>{
      while(jobs.length){
        const result=await course(jobs.shift());
        console.log(JSON.stringify(result));
        if(result.loss && !saved)process.exitCode=1;
      }
    }));
  }
}finally{await browser.close();}
