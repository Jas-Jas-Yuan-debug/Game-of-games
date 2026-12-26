// Real Chrome tabs. Playwright's default focus emulation keeps documents
// visible even after a tab switch, so use Chrome's debugging pipe directly.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';

const port=Number(process.argv[2] || 8765);
assert(Number.isInteger(port) && port>0 && port<65536);
const chrome=process.env.CHROME_PATH || (process.platform==='darwin'
  ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');
const profile=await mkdtemp(join(tmpdir(),'arcade-background-'));
const browser=spawn(chrome,[
  '--headless=new','--enable-unsafe-swiftshader','--no-first-run','--no-default-browser-check','--disable-extensions',
  '--mute-audio','--user-data-dir='+profile,'--remote-debugging-pipe','about:blank'
],{stdio:['ignore','ignore','ignore','pipe','pipe']});
let id=0, buffer='';
const pending=new Map();
function send(method,params={},sessionId) {
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('Timeout in '+method)),15000);
    pending.set(++id,reply=>{
      clearTimeout(timer);
      if(reply.error) reject(Error(reply.error.message));
      else resolve(reply.result);
    });
    browser.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0');
  });
}
browser.stdio[4].setEncoding('utf8').on('data',chunk=>{
  const messages=(buffer+chunk).split('\0');
  buffer=messages.pop();
  for(const line of messages){
    const message=JSON.parse(line);
    pending.get(message.id)?.(message);
    pending.delete(message.id);
  }
});

async function open(game) {
  const url='http://127.0.0.1:'+port+'/#'+game;
  const {targetId}=await send('Target.createTarget',{url});
  const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
  async function read(expression){
    const reply=await send('Runtime.evaluate',{expression,returnByValue:true},sessionId);
    if(reply.exceptionDetails)throw Error(reply.exceptionDetails.exception?.description || game);
    return reply.result.value;
  }
  async function until(expression){
    for(let i=0;i<200;i++){
      if(await read(expression))return;
      await wait(100);
    }
    throw Error(game+' timed out waiting for '+expression);
  }
  async function key(key,code,windowsVirtualKeyCode){
    for(const type of ['keyDown','keyUp']){
      await send('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode},sessionId);
      await wait(120);
    }
  }
  const activate=()=>send('Target.activateTarget',{targetId});
  async function configureClock(){
    if(process.argv.includes('--no-worker'))await read('frames[0].Worker=undefined');
  }
  if(game==='blackline'){
    await until("frames[0]?.document.getElementById('canvas') && !frames[0].document.getElementById('status')");
    await read("frames[0].document.querySelector('canvas').focus()");
    await configureClock();
    await wait(1400);
    return {read,until,key,activate};
  }
  const toggle=async on=>{
    await read("document.querySelector('#pilot').click()");
    await until("document.querySelector('#pilot').getAttribute('aria-pressed')==='"+on+"'");
  };
  await until("!!document.querySelector('#pilot:enabled')");
  await configureClock();
  await toggle(true);
  await until("document.title.startsWith('Autopilot')");
  return {read,until,toggle,activate,sessionId,reload:()=>send("Page.reload",{},sessionId)};
}

async function checkBlackline(){
  const race=await open('blackline');
  const save="JSON.parse(localStorage.getItem('blackline.run.v1'))";
  const progress=()=>race.read("(({page,distance_m,speed,energy,generation})=>({page,distance_m,speed,energy,generation}))("+save+")");
  if(process.argv.includes('--boost')){
    const sprint=process.argv.includes('--sprint');
    const mode=sprint ? 'sprint' : 'knock';
    if(sprint) await race.key('r','KeyR',82);
    else await race.key('k','KeyK',75);
    await race.until(save+"?.competition?.mode==='"+mode+"'");
    await race.key('h','KeyH',72);
    await race.until("document.title.startsWith('Autopilot')");
    await send('Target.createTarget',{url:'about:blank'});
    await race.until('document.hidden && frames[0].document.hidden');
    // No Space input. The pilot must draft and spend the earned charge.
    await race.until(save+'.competition.challenge.burst>0');
    const run=await race.read(save);
    assert.equal(run.competition.challenge.charge,0);
    assert(run.lives===3 && run.distance_m>0);
    if(sprint) assert(run.competition.challenge.burst>1,'Expected a sustained boost');
    console.log('Hidden',mode,'boost active at',run.distance_m,'m, seconds left',run.competition.challenge.burst);
    return;
  }
  await race.key('Enter','Enter',13);
  await race.until(save+"?.page==='race'");
  await race.key('h','KeyH',72);
  const pilotOn="document.title.startsWith('Autopilot')";
  await race.until(pilotOn);
  await race.until(save+'.distance_m > 1');
  // The music shortcut should preserve both pilot state and driving input.
  const music="localStorage.getItem('blackline.music.v1')";
  await race.key('l','KeyL',76);
  await race.until(music+"==='off'");
  assert(await race.read(pilotOn));
  const before=await progress();
  console.log('Driving',before);
  const other=await send('Target.createTarget',{url:'about:blank'});
  const hidden='document.hidden && frames[0].document.hidden';
  await race.until(hidden);
  const duration=process.argv.includes('--no-worker') ? 5000 : 3700;
  const long=process.argv.includes('--long');
  await wait(long ? 25000 : duration);
  const after=await progress();
  console.log('Background',after);
  assert(await race.read(hidden));
  assert(after.distance_m>before.distance_m+20);
  assert(after.generation>=before.generation+2);
  if(long){
    // Free Drive starts with 60 E. A perfect bend earns 3 E once.
    assert.equal(after.page,'pit');
    assert.equal(after.energy,0);
    assert.equal(after.speed,0);
    const {stage,gate_mask,perfect_time}=await race.read(save);
    const rewards=Math.round((after.distance_m*.09-60)/3);
    assert(rewards>=0 && rewards<=stage+Number(gate_mask===7));
    assert(!perfect_time || rewards>0);
    assert(Math.abs(after.distance_m-(60+3*rewards)/.09)<3);
    assert.equal(await race.read(pilotOn),false);
    await wait(1500);
    assert.deepEqual(await progress(),after);
    console.log('Background drive stopped at the energy limit.');
    return;
  }
  assert.equal(after.page,'race');
  await race.activate();
  await race.until('!document.hidden');
  await race.until(save+'.distance_m > '+after.distance_m);
  assert(await race.read(pilotOn));
  assert.equal(await race.read(music),'off');
  await race.key('l','KeyL',76);
  await race.until(music+"==='on'");
  assert(await race.read(pilotOn));
  console.log('Music toggled across tab switches without interrupting the pilot.');
  await race.key('w','KeyW',87);
  await race.until('!'+pilotOn);
  await send('Target.activateTarget',other);
  await race.until(hidden);
  // Some platforms suspend frames without sending a Godot focus event.
  await wait(250);
  const paused=await progress();
  await wait(2400);
  assert(await race.read(hidden));
  assert.equal((await progress()).distance_m,paused.distance_m);
  await race.activate();
  await race.until('!document.hidden');
  if(paused.page==='pause')await race.key('Enter','Enter',13);
  await race.key('h','KeyH',72);
  await race.until(pilotOn);
  await send('Target.activateTarget',other);
  await race.until(hidden);
  await race.until(save+'.distance_m > '+(paused.distance_m+10));
  await race.activate();
  await race.until('!document.hidden');
  await race.key('Escape','Escape',27);
  await race.until(save+".page==='pause'");
  await race.until('!'+pilotOn);
  console.log('Manual takeover, pilot restart and explicit pause passed.');
}

try {
  await once(browser,'spawn');
  if(process.argv.includes('--blackline')){
    await checkBlackline();
  } else if(process.argv.includes('--cosmic')){
    await checkCosmic();
  } else await checkClassic();
} finally {
  if(browser.pid && browser.exitCode===null){
    const exit=once(browser,'exit');
    browser.kill();
    await exit;
  }
  await rm(profile,{recursive:true,force:true,maxRetries:4});
}

async function checkClassic(){
  const battle=await open('barramanv3');
  await battle.until("frames[0].eval('mode')==='fight'");
  const mine=await open('geographygoldminer');
  const other=await send('Target.createTarget',{url:'about:blank'});
  const hidden='document.hidden && frames[0].document.hidden';
  await battle.until(hidden);
  await mine.until(hidden);
  const before=await battle.read("frames[0].eval('time')");
  const saved="JSON.parse(localStorage.getItem('geography-gold-mine-expedition-v4'))";
  await mine.until(saved+"?.haul > 0");
  assert(await battle.read(hidden));
  assert(await mine.read(hidden));
  assert(await battle.read("frames[0].eval('time')")>before);
  assert.equal(await battle.read("frames[0].eval('pilotLoss')"),0);
  assert(await mine.read("frames[0].document.querySelector('#theme').paused"));
  for(const game of [battle,mine]){
    await game.activate();
    await game.until('!document.hidden');
    await game.toggle(false);
    await send('Target.activateTarget',other);
    await game.until(hidden);
  }
  await battle.until("frames[0].eval('mode')==='paused'");
  const paused=await mine.read(saved);
  await wait(1500);
  assert.deepEqual(await mine.read(saved),paused);
  console.log('Hidden battle, tutorial, mining and manual takeover passed.');
}

async function checkCosmic(){
  const game=await open('cosmic');
  const hidden='document.hidden && frames[0].document.hidden';
  const active="frames[0]?.cosmicAutopilot?.status().enabled";
  const sample=()=>game.read("frames[0].eval('({score,gameState,paused,viewHeight,ticks:expedition.ticks,...cosmicAutopilot.status()})')");
  await game.until("frames[0].eval('score>0.15')");
  const start=await sample();
  await game.read("frames[0].dispatchEvent(new KeyboardEvent('keydown',{code:'Digit3',metaKey:true}))");
  assert((await sample()).ticks>=start.ticks,'Shortcut restarted flight');
  // Headless Chrome delivers the Mac chord but may not act on it.
  // Activate another real tab while the modifier is down.
  const chord=(type,key,code,windowsVirtualKeyCode,modifiers)=>
    send('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode,modifiers},game.sessionId);
  const other=await send('Target.createTarget',{url:'about:blank',background:true});
  await game.read('frames[0].focus()');
  await chord('rawKeyDown','Meta','MetaLeft',91,4);
  await chord('rawKeyDown','2','Digit2',50,4);
  await send('Target.activateTarget',other);
  await game.until(hidden);
  await game.until("frames[0].cosmicAutopilot.status().backgroundTicks>30");
  const away=await sample();
  assert(away.enabled && !away.paused && away.backgroundTicks>start.backgroundTicks);
  assert(away.score>=start.score && away.ticks>start.ticks && away.attempts===start.attempts);
  // Reproduce a temporary iframe shrink on returning from another tab.
  await game.read("document.querySelector('iframe').style.cssText='position:fixed;height:120px;min-height:0;top:0;left:0'");
  await game.activate();
  await game.until('!document.hidden && frames[0].innerHeight===120');
  await chord('keyUp','2','Digit2',50,4);
  await chord('keyUp','Meta','MetaLeft',91,0);
  await wait(800);
  const back=await sample();
  assert.equal(back.viewHeight,start.viewHeight);
  assert(back.enabled && !back.paused && back.attempts===start.attempts && back.score>=away.score);
  await game.read("document.querySelector('iframe').style.cssText=''");
  await send('Target.activateTarget',other);
  await game.until(hidden);
  const checkpoint=await sample();
  const origin=await game.read('performance.timeOrigin');
  await game.reload();
  await game.until('performance.timeOrigin!=='+origin+' && '+active);
  await game.until(hidden);
  const restored=await sample();
  assert(restored.score>=checkpoint.score && restored.ticks>=checkpoint.ticks);
  assert.equal(restored.attempts,checkpoint.attempts);
  await game.until("frames[0].cosmicAutopilot.status().backgroundTicks>20");
  console.log('Cosmic flight continued across tab switches, resize and hidden reload',start.score,back.score,restored.score);
  // End a flight through the ordinary fall boundary in this disposable tab.
  await game.read("frames[0].eval('player.y=viewHeight+200;player.vy=10')");
  await game.until("frames[0].eval('gameState')==='gameover'");
  await wait(800);
  await game.activate();
  await game.until('!document.hidden');
  await wait(600);
  const result=await sample();
  assert(!result.enabled && result.gameState==='gameover' && result.score>=restored.score);
  assert.equal(result.attempts,start.attempts);
  await game.toggle(true);
  await game.until("frames[0].eval('gameState')==='playing'");
  assert.equal((await sample()).attempts,start.attempts+1);
  // Explicit pause still belongs to the player, including after a tab switch.
  await game.read('frames[0].focus()');
  await game.read("frames[0].dispatchEvent(new KeyboardEvent('keydown',{code:'KeyP'}))");
  await game.until("frames[0].eval('paused')");
  const held=await sample();
  await send('Target.activateTarget',other);
  await game.until(hidden);
  await wait(500);
  await game.activate();
  await game.until('!document.hidden');
  const resumed=await sample();
  assert(resumed.paused && held.ticks===resumed.ticks);
  await game.read("frames[0].dispatchEvent(new KeyboardEvent('keydown',{code:'KeyP'}))");
  await game.until("frames[0].eval('!paused')");
  await game.toggle(false);
  console.log('Background loss and intentional pause preserved.');
}
