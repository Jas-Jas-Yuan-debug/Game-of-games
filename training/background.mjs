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
  '--headless=new','--no-first-run','--no-default-browser-check','--disable-extensions',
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
  const toggle=async on=>{
    await read("document.querySelector('#pilot').click()");
    await until("document.querySelector('#pilot').getAttribute('aria-pressed')==='"+on+"'");
  };
  await until("!!document.querySelector('#pilot:enabled')");
  if(process.argv.includes('--no-worker')){
    await read('frames[0].Worker=undefined');
  }
  await toggle(true);
  await until("document.title.startsWith('Autopilot')");
  return {read,until,toggle,activate:()=>send('Target.activateTarget',{targetId})};
}

try {
  await once(browser,'spawn');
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
} finally {
  if(browser.pid && browser.exitCode===null){
    const exit=once(browser,'exit');
    browser.kill();
    await exit;
  }
  await rm(profile,{recursive:true,force:true,maxRetries:4});
}
