// On-policy clipped PPO over discrete, physically simulated jump choices.
// Usage: node training/cosmic-ppo.mjs 600 /tmp/cosmic-checkpoint.json
import {readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
const source=new URL('../games/cosmic/index.html',import.meta.url);
const html=readFileSync(source,'utf8');
const begin=html.indexOf('(function cosmicBarracudaAutopilot()');
const end=html.indexOf('  window.cosmicAutopilot = api;',begin);
assert(begin>=0 && end>begin,'Cosmic predictor not found');
const mod={exports:{}};
new Function('module',html.slice(begin,end)+'\n})();')(mod);
const {physicalWorld,physicalBody,physicalRollout,physicalTargets,approachFeatures}=mod.exports;
const mode=process.argv[2], path=process.argv[3], seconds=Number(mode);
const evaluate=mode==='--evaluate', install=mode==='--install';
assert(path && (evaluate || install ? existsSync(path) : seconds>0 && Number.isFinite(seconds)),
  'Pass seconds, --evaluate or --install followed by a checkpoint path');
const initial=[-1,-1,0,0,0,0,0,0,0,-1,0,0,0,0];
const zeros=n=>Array(n).fill(0);
function params(w){return {w,m:zeros(w.length),v:zeros(w.length),t:0};}
const state=existsSync(path)?JSON.parse(readFileSync(path,'utf8')):{
  actor:params(initial),critic:params(zeros(initial.length+1)),seed:650193,
  episodes:0,steps:0,batches:0,seconds:0};
const {actor,critic}=state;
assert.equal(actor.w.length,initial.length);
assert.equal(critic.w.length,initial.length+1);
assert([...actor.w,...critic.w].every(Number.isFinite));
if(install){
  const weights=actor.w.map(x=>Number(x.toFixed(5)));
  const marker=/const rocketActor=\[[^\]]*\];/;
  assert(marker.test(html),'Missing rocket actor');
  writeFileSync(source,html.replace(marker,'const rocketActor='+JSON.stringify(weights)+';'));
  console.log('Installed actor from',state.steps,'decisions');
  process.exit(0);
}
function random(){state.seed=(Math.imul(state.seed,1664525)+1013904223)>>>0;return state.seed/4294967296;}
const pick=a=>a[Math.floor(random()*a.length)];
const dot=(x,w)=>x.reduce((sum,v,i)=>sum+v*w[i],0);
function probabilities(xs){
  const z=xs.map(x=>dot(x,actor.w)),max=Math.max(...z);
  const ex=z.map(a=>Math.exp(a-max)),sum=ex.reduce((a,b)=>a+b);
  return ex.map(p=>p/sum);
}
function adam(p,g,lr){
  p.t++;
  for(let j=0;j<g.length;j++){
    p.m[j]=.9*p.m[j]+.1*g[j];
    p.v[j]=.999*p.v[j]+.001*g[j]**2;
    p.w[j]+=lr*(p.m[j]/(1-.9**p.t))/(Math.sqrt(p.v[j]/(1-.999**p.t))+1e-8);
  }
}
// Short randomized courses use the shipped jump and collision predictor.
// The actor chooses a landing among the valid steering rollouts. A missed
// or unreachable goal ends the episode without any synthetic pickup.
function course(){
  const width=pick([542,900,1084,1280,1600,1920,2560]),height=width===542?423:900;
  const x=width*random(),y=height/2,period=width+40;
  const platforms=[],hazards=[],props=[];
  let center=x,level=y+15;
  const rows=[];
  for(let j=0;j<6;j++){
    if(j){level-=104+24*random();center=(center+period+pick([-1,1])*(95+63*random()))%period;}
    const laneCount=Math.max(1,Math.floor(width/600+random()));
    const row=[];
    for(let k=0;k<laneCount;k++){
      const left=Math.max(5,Math.min(width-55,(center+width*k/laneCount)%width-24));
      const pad={x:left,y:level,width:48,height:12};
      if(j && random()<.2)pad.moving={home:left,phase:random()*6,speed:.018,range:9};
      row.push(platforms.length);platforms.push(pad);
    }
    rows.push(row);
  }
  const goal=pick(rows[pick([1,2,2,3,3,4,5])]);
  const item=(i,type)=>props.push({x:platforms[i].x+14,y:platforms[i].y-20,type,width:20,height:20});
  item(goal,'rocket');
  if(random()<.45){const id=pick(rows[1]);if(id!==goal)item(id,'spring');}
  if(random()<.55)hazards.push({x:random()*(width-80),y:y-random()*500,width:80,height:80,
    vx:0,vy:0,ttl:120+Math.floor(600*random()),type:'blackhole'});
  if(random()<.35)hazards.push({x:random()*width,y:-80,width:20,height:20,vx:random()*8-4,vy:5,type:'asteroid'});
  const w=physicalWorld({width,height,platforms,hazards,props,score:0,ticks:0,mult:1,nextThreshold:3600,
    player:{x,y,width:40,height:30,vx:random()*10-5,vy:-8.5},gravity:.24,accel:.4,speed:6,bounce:-8.5,
    friction:.85,shield:random()<.1,gateCount:0,freeze:0,power:{},objects:[],stageIndex:15});
  return {w,goal};
}
function episode(greedy=false){
  const {w,goal}=course(),history=[];
  let b=physicalBody(w);
  for(let n=0;n<6;n++){
    const actions=new Map();
    for(const {p,i} of physicalTargets(w,b)){
      const image=Math.round((b.unwrapped-p.x-p.width/2)/(w.width+w.player.width));
      for(const offset of [0,-24,24]){
        const move=physicalRollout(w,b,i,image,offset,0,160);
        if(!move)continue;
        const a=move.state;
        const key=[a.landing,Math.round(a.x/25),Math.sign(a.vx),a.rocket].join(',');
        if(!actions.has(key))actions.set(key,a);
      }
    }
    if(!actions.size){if(history.length)history.at(-1).reward-=9;break;}
    const choices=[...actions.values()];
    const xs=choices.map(a=>approachFeatures(w,a,goal));
    const obs=[...approachFeatures(w,b,goal),1];
    const pi=probabilities(xs);
    let id=0;
    if(greedy){
      // At inference a guaranteed pickup always outranks a partial route.
      id=choices.findIndex(a=>a.rocket);
      if(id<0)id=pi.indexOf(Math.max(...pi));
    }else{
      let u=random();
      while(id+1<pi.length && (u-=pi[id])>0)id++;
    }
    const a=choices[id];
    const reward=(a.rocket?12:0)+.002*(b.y-a.y)-.006*(a.tick-b.tick)-
      Math.min(2,(a.risk-b.risk)/220);
    history.push({xs,id,obs,old:pi[id],value:dot(obs,critic.w),reward});
    b=a;
    if(a.rocket)break;
    if(w.platforms[goal].y+a.camera>=w.height+70 || n===5){history.at(-1).reward-=5;break;}
  }
  // Generalized advantage estimation, gamma .97 and lambda .95.
  let next=0,gae=0;
  for(let i=history.length-1;i>=0;i--){
    const h=history[i];
    gae=h.reward+.97*next-h.value+.97*.95*gae;
    h.adv=gae;h.ret=gae+h.value;next=h.value;
  }
  return {history,success:b.rocket};
}
function optimize(batch){
  const mean=batch.reduce((s,h)=>s+h.adv,0)/batch.length;
  const scale=Math.sqrt(batch.reduce((s,h)=>s+(h.adv-mean)**2,0)/batch.length+1e-8);
  for(let epoch=0;epoch<4;epoch++){
    for(let i=batch.length-1;i>0;i--){
      const j=Math.floor(random()*(i+1));[batch[i],batch[j]]=[batch[j],batch[i]];
    }
    for(let i=0;i<batch.length;i+=64){
      const ag=zeros(actor.w.length),vg=zeros(critic.w.length);
      const mini=batch.slice(i,i+64);
      for(const h of mini){
        const probs=probabilities(h.xs);
        const ratio=probs[h.id]/h.old,adv=(h.adv-mean)/scale;
        // Differentiate the active side of the clipped PPO surrogate.
        if(!(adv>0?ratio>1.2:ratio<.8)){
          for(let k=0;k<probs.length;k++){
            const g=adv*ratio*((k===h.id?1:0)-probs[k])/mini.length;
            for(let j=0;j<ag.length;j++)ag[j]+=g*h.xs[k][j];
          }
        }
        const error=h.ret-dot(h.obs,critic.w);
        for(let j=0;j<vg.length;j++)vg[j]+=error*h.obs[j]/mini.length;
      }
      adam(actor,ag,.003);adam(critic,vg,.008);
    }
  }
  assert([...actor.w,...critic.w].every(Number.isFinite));
}
if(evaluate){
  // Independent courses and identical starts, including failed attempts.
  const trained=actor.w;
  for(const [label,weights] of [['initial',initial],['trained',trained]]){
    actor.w=weights;
    let picked=0;
    const trials=2000;
    for(let i=0;i<trials;i++){
      state.seed=(777113+Math.imul(i,1000003))>>>0;
      if(episode(true).success)picked++;
    }
    console.log(label,{picked,trials,rate:picked/trials});
  }
  process.exit(0);
}
const start=performance.now(), prior=state.seconds;
let last=-10,success=0,total=0;
do{
  const batch=[];
  while(batch.length<512){
    const e=episode();batch.push(...e.history);
    success+=Number(e.success);total++;state.episodes++;
  }
  optimize(batch);state.batches++;state.steps+=batch.length;
  const elapsed=(performance.now()-start)/1000;
  state.seconds=prior+elapsed;
  if(elapsed-last>=10 || elapsed>=seconds){
    writeFileSync(path+'.tmp',JSON.stringify(state));renameSync(path+'.tmp',path);
    console.log(new Date().toISOString(),elapsed.toFixed(2),state.batches,state.steps,state.episodes,(success/total).toFixed(4));
    last=elapsed;success=total=0;
  }
}while(state.seconds-prior<seconds);
