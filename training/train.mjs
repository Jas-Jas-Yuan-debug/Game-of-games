// Run with Node and Playwright. All simulation and test state lives in a disposable browser.
import {chromium} from 'playwright';
import {readFile,writeFile} from 'node:fs/promises';
const name=process.argv[2], evaluateOnly=process.argv.includes('--evaluate');
if (!['barramanv3','geographygoldminer'].includes(name)) throw Error('Specify a game folder');
const battle=name==='barramanv3';
const root=new URL('../games/',import.meta.url);
const agent=battle?'battleQ':'mineQ';
const dir=new URL(name+'/',root);
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
try {
  const page=await browser.newPage();
  page.on('pageerror',e=>console.error(e.message.slice(0,160)));
  const env=await readFile(new URL(name+'.js',import.meta.url),'utf8');
  await page.route('**/*',async route=>{
    const path=new URL(route.request().url()).pathname.slice(1);
    if (!/^[\w/-]+\.(js|html|css)$/.test(path)) return route.abort();
    let body=await readFile(new URL(path,root),'utf8');
    if (path===name+'/pilot.js' && battle) body+='\n'+env;
    if (path===name+'/game.js' && !battle) body=body.replace(/\}\)\(\);\s*$/,()=>env+'\n})();');
    await route.fulfill({body,contentType:path.endsWith('.js')?'application/javascript':path.endsWith('.css')?'text/css':'text/html'});
  });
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
    await writeFile(policy,'// Learned by training/train.mjs. One row per state.\nconst '+agent+' = [\n'+table.map(r=>'  '+JSON.stringify(r)).join(',\n')+'\n];\n');
    console.log('Trained',total,'episodes',steps,'updates');
    await page.reload();
  }
  await page.evaluate(()=>window.reseed(4291973));
  const results=[];
  for(let i=0;i<10;i++){
    const test=await page.evaluate(([a,n])=>window.simulate(a,n,0),[i*count,count]);
    results.push(...test.scores);
  }
  console.log('Validation wins',results.filter(r=>r.win).length,'/',results.length);
  for(let i=0;i<count;i++) console.log(i,results.filter(r=>r.id===i).map(r=>r.score).join(' '));
}finally{await browser.close()}
