// Run with Node and Playwright. All simulation and test state lives in a disposable browser.
import {chromium} from 'playwright';
import {rename,writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {preload,handleRequest} from './resources.mjs';
const name=process.argv[2], evaluateOnly=process.argv.includes('--evaluate');
if (!['barramanv3','geographygoldminer'].includes(name)) throw Error('Specify a game folder');
const battle=name==='barramanv3';
const root=new URL('../games/',import.meta.url);
const agent=battle?'battleQ':'mineQ';
const dir=new URL(name+'/',root);
const responses=await preload(name);
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
try {
  const context=await browser.newContext({serviceWorkers:'block'});
  await context.route('**/*',route=>handleRequest(responses,route));
  const page=await context.newPage();
  page.on('pageerror',e=>console.error(e.message.slice(0,160)));
  await page.addInitScript(()=>{
    window.requestAnimationFrame=()=>0;
    let seed=192753;
    window.reseed=n=>seed=n;
    Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    window.learn=(row,action,reward,next,progress)=>{
      const estimate=reward+(next ? .92*Math.max(...next) : 0);
      row[action]+=(.2-.14*progress)*(estimate-row[action]);
    };
    window.explore=(row,progress)=>Math.random()<.65-.59*progress ?
      Math.floor(Math.random()*row.length) : row.indexOf(Math.max(...row));
  });
  await page.goto('http://localhost/'+name+'/index.html');
  const policy=new URL('policy.js',dir);
  const count=battle?11:12;
  const total=count*(battle?200:80);
  if(!evaluateOnly){
    await page.evaluate(()=>window.resetModel());
    let steps=0;
    for(let first=0;first<total;first+=count*4){
      const result=await page.evaluate(([a,n,t])=>window.simulate(a,n,t),[first,count*4,total]);
      steps+=result.steps;
      if(first%(count*20)===0) console.log(name,first,steps,result.wins);
    }
    const table=await page.evaluate(()=>window.getModel().map(row=>row.map(v=>+v.toFixed(4))));
    if (table.length!==count*(battle?12:4) ||
        table.some(row=>row.length!==(battle?6:4) || !row.every(Number.isFinite))) {
      throw Error('Invalid policy dimensions or values');
    }
    const body='// Learned by training/train.mjs. One row per state.\nconst '+agent+' = [\n'+table.map(r=>'  '+JSON.stringify(r)).join(',\n')+'\n];\n';
    const temporary=new URL('policy-'+randomUUID()+'.tmp',dir);
    await writeFile(temporary,body,{flag:'wx'});
    await rename(temporary,policy);
    responses.get('http://localhost/'+name+'/policy.js').body=body;
    console.log('Trained',total,'episodes',steps,'updates');
    await page.reload();
  }
  await page.evaluate(()=>window.reseed(4291973));
  const results=[];
  for(let i=0;i<10;i++){
    const test=await page.evaluate(([a,n])=>window.simulate(a,n,0),[i*count,count]);
    results.push(...test.scores);
  }
  if (battle) {
    const hit=results.filter(r=>r.loss>0);
    console.log('Damage-free wins',results.filter(r=>r.win && r.loss===0).length,'/',results.length);
    console.log('HP losses by encounter',hit.map(r=>[r.id,+r.loss.toFixed(2)]));
    console.log('Mean combat seconds',(results.reduce((sum,r)=>sum+r.seconds,0)/results.length).toFixed(2));
  }
  if(!battle) console.log('Full carts',results.filter(r=>r.full).length,'/',results.length);
  console.log('Validation wins',results.filter(r=>r.win).length,'/',results.length);
  for(let i=0;i<count;i++) console.log(i,results.filter(r=>r.id===i).map(r=>r.score).join(' '));
}finally{await browser.close()}
