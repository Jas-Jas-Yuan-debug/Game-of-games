// Test the real input controller in an isolated Chrome tab. Run with a local
// server. Pass --bench to include seeded flights, or --html=PATH to compare
// a saved build against the same courses and clock.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const port=Number(process.argv[2]||8765);
const extra=process.argv.includes('--extra');
const supercluster=process.argv.includes('--supercluster');
const endurance=process.argv.includes('--endurance');
const pursuit=process.argv.includes('--pursuit');
const bench=endurance || pursuit || process.argv.includes('--bench') || extra || supercluster;
const saved=process.argv.find(x=>x.startsWith('--html='))?.slice(7);
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});

async function openField(width,fixture){
  const height=fixture ? 900 : endurance || supercluster ? (width===542?423:width===1084?846:900) : extra ? (width===2560?1440:width===390?844:768) : 900;
  const page=await browser.newPage({viewport:{width,height}});
  if(saved)await page.route('**/cosmic/index.html',r=>r.fulfill({path:saved,contentType:'text/html'}));
  // Drive the normal fixed physics ticks synchronously without drawing.
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;});
  await page.goto('http://127.0.0.1:'+port+'/games/cosmic/index.html');
  return page;
}

async function course({width,seed,stage,fixture}){
  const page=await openField(width,fixture);
  try{
    return await page.evaluate(({seed,stage,fixture,endurance})=>{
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
      score=stage===15 ? 312200*9460730472580 : STAGES[stage].threshold;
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
        if(fixture==='relay'){
          // The rocket is three takeoffs away, across from an easier route.
          props=[];
          platforms=platforms.filter(p=>p.x>player.x);
          for(let step=1;step<=4;step++){
            const x=player.x-step*170,y=465-step*115;
            platforms.push({x:x-25,y,width:50,height:12});
            if(step===3)props.push({type:'rocket',x:x-10,y:y-20,width:20,height:20});
          }
        }
        if(fixture==='detour'){
          props=props.filter(p=>p.type==='spring');
          platforms.push({x:left-25,y:465,width:50,height:12});
          props.push({type:'rocket',x:left-10,y:445,width:20,height:20});
        }
        if(fixture==='pursuit'){
          // Independent generated fork courses, each with a single known
          // rocket at the end of a two-, three- or four-jump branch.
          const random=rng(seed*10337);
          const toward=seed%2?1:-1;
          const steps=2+seed%3;
          player.x=seed%4<2?viewWidth/2:toward>0?viewWidth-85:85;
          platforms=[];props=[];
          const wrap=x=>(x%viewWidth+viewWidth)%viewWidth;
          for(const sign of [toward,-toward]){
            let x=player.x;
            for(let step=1;step<=steps;step++){
              x=wrap(x+sign*(105+random()*65));
              x=Math.max(38,Math.min(viewWidth-38,x));
              const y=465-step*115;
              const pad={x:x-23,y,width:46,height:12};
              if(seed%5===0)pad.moving={home:pad.x,speed:.018,range:9,phase:6*random()};
              platforms.push(pad);
              if(sign===toward && step===steps)
                props.push({type:'rocket',x:x-10,y:y-20,width:20,height:20});
              if(sign!==toward && step===1)
                props.push({type:'spring',x:x-10,y:y-20,width:20,height:20});
            }
          }
          // Keep the fixture isolated from unrelated random item rolls.
          spawnProp=()=>{};
        }
        spawnHazard=()=>{};
      }
      let climb=0,rockets=0,springs=0,pull=0,thrust=0,steered=0,landed=0;
      let inputs=0;
      window.addEventListener('keydown',e=>{
        if(activePowerups.rocket && ['ArrowLeft','ArrowRight','Space'].includes(e.code))inputs++;
      });
      const scroll=expeditionScroll;
      expeditionScroll=offset=>{climb+=offset;scroll(offset);};
      for(let t=0;t<(fixture?(fixture==='spring'?60:360):endurance?3600:2700) && gameState==='playing';t++){
        Math.random=rng(seed+1000003*t);
        const r=activePowerups.rocket,s=activePowerups.spring;
        if(r){
          thrust++;
          if(keys.ArrowLeft||keys.ArrowRight)steered++;
        }
        update();
        if(fixture && r && !activePowerups.rocket)break;
        if(!r && activePowerups.rocket){
          rockets++;
          landed=expedition.landings;
        }
        if(activePowerups.spring>s)springs++;
        if(!activePowerups.rocket && hazards.some(h=>h.type==='blackhole' &&
          Math.hypot(player.x-h.x-h.width/2,player.y-h.y-h.height/2)<220))pull++;
      }
      const status=cosmicAutopilot.status();
      if(status.lastError || !status.enabled)throw Error(status.lastError||'Pilot stopped');
      return {width:viewWidth,seed,stage,thrust,steered,inputs,landed,climb:Math.round(climb),rockets,springs,pull,
        loss:gameState==='gameover'?deathReasonDisplay.textContent:''};
    },{seed,stage,fixture,endurance});
  }finally{await page.close();}
}

try{
  if(!saved || !bench)for(const fixture of ['rocket','spring','wrap','gravity','relay','detour']){
    const r=await course({width:1920,seed:39,stage:0,fixture});
    console.log(fixture,r.rockets,'rocket(s),',r.thrust,'thrust ticks,',r.steered,'steered');
    const rocket=fixture!=='spring';
    assert.equal(r.loss,'');
    assert.equal(r.rockets,Number(rocket));
    assert.equal(r.springs,Number(!rocket));
    if(fixture!=='gravity')assert.equal(r.pull,0);
    if(rocket)assert(r.thrust>0);
    if(fixture==='relay')assert(r.landed>=2);
    assert.equal(r.steered+r.inputs,0,'Pilot steered under rocket thrust');
  }
  if(pursuit){
    for(let i=0;i<48;i++){
      const result=await course({width:[1280,1600,1920,2400][i%4],seed:i+1,stage:0,fixture:'pursuit'});
      console.log(JSON.stringify(result));
      if(!saved){
        assert.equal(result.rockets,1,'Missed rocket on course '+(i+1));
        assert.equal(result.steered+result.inputs,0);
        assert.equal(result.loss,'');
      }
    }
  }else if(bench){
    const jobs=[];
    const widths=endurance?[542]:supercluster?[542,1084,1366,1920]:extra?[390,1366,2560]:[1280,1600,1920];
    const seeds=endurance || supercluster?[39,113,349,527,881,2098]:extra?[239,958]:[113,349,527,881];
    for(const seed of seeds)for(const width of widths){
      for(const stage of endurance || supercluster?[15]:[0,13])jobs.push({width,seed,stage});
    }
    await Promise.all([0,1].map(async()=>{
      while(jobs.length){
        const result=await course(jobs.shift());
        console.log(JSON.stringify(result));
        if((result.loss || result.steered || result.inputs) && !saved)process.exitCode=1;
      }
    }));
  }
}finally{await browser.close();}
