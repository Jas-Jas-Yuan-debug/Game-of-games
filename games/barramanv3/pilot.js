'use strict';
let tactic = 0, learning = false, pilotArmor = null;
battlePilot = arcadePilot('barramanv3', enabled => {
  tacticLeft = decisionIn = 0;
  route = [];
  if (enabled) pilotLoss = 0;
  $('pilot-loss').hidden = !enabled && mode !== 'win';
  if (!enabled && pilotArmor) {
    equipArmor(pilotArmor);
    pilotArmor = null;
  }
  clearControls();
  if (!enabled) return;
  if (mode === 'title') {
    const next = nextBattle(expertKey);
    selectBoss(Math.max(0, next));
    const expert = overlay.querySelector('input[value="expert"]');
    if (expert) expert.checked = true;
  }
  if (mode === 'paused' && !modals.some(d => d.open)) pause();
}, advanceBattle);

// Unlock Bar Quake before Ice Guard. Keep a manually selected fight in progress.
function nextBattle(level) {
  for (const slot of bosses.keys()) {
    const i=slot===2 ? 3 : slot===3 ? 2 : slot;
    const b = bosses[i];
    if (canChallenge(b) && !records[b.id]?.levels?.includes(b.secret ? expertKey : level)) return i;
  }
  return -1;
}

function battleMenu(dt) {
  if (mode === 'paused') return;
  if (mode === 'title') return battlePilot.stop();
  const label=' · HP lost '+Number(pilotLoss.toFixed(2));
  if ($('pilot-loss').textContent !== label) $('pilot-loss').textContent=label;
  if ($('completion').open) {
    if (canChallenge(Goldminer.design) && !bossDefeated(Goldminer.design)) $('completion').close();
    else return battlePilot.stop();
  }
  if (mode === 'grab') {
    if (grabAnswer < 0) $('grab-release').click();
    else $('grab-choices').querySelector('[data-grab-answer="'+grabAnswer+'"]')?.click();
    return;
  }
  if (mode === 'win' && $('victory-review').open) {
    if (victoryReview.answer < 0) $('victory-review-next').click();
    else $('victory-review-answers').querySelector('[data-review-answer="'+victoryReview.answer+'"]')?.click();
    return;
  }
  if (modals.some(d => d.open)) return;
  if (mode === 'ready') {
    if (equippedArmor === 'classic' && armorAvailable('aurora')) {
      pilotArmor = equippedArmor;
      equipArmor('aurora');
    }
    $('start').click();
  }
  else if (mode === 'lose') $('retry').click();
  else if (mode === 'quiz') {
    if (shieldDone) $('begin-frenzy').click();
    else overlay.querySelector('[data-answer="'+bosses[selected].correct+'"]').click();
  } else if (mode === 'win') {
    const next = nextBattle(selectedDifficulty);
    if (next < 0 || !selectBoss(next)) battlePilot.stop();
  }
}

// Q state: opponent, phase, distance band and vertical alignment.
// Six actions pair hold, approach and retreat with staying down or jumping.
function pilotState(target) {
  const distance = Math.abs(target.x - player.x);
  const range = distance < 145 ? 0 : distance < 355 ? 1 : 2;
  const aboveShot = target.y + target.height * .45 + 5 < 451;
  return (((selected * 2 + Number(boss.frenzy)) * 3 + range) * 2 + Number(aboveShot));
}

function pilotBestAction(row) {
  return row.indexOf(Math.max(...row));
}

function pilotThreat(p, seconds) {
  const x = clamp(p.x + p.glide * seconds, 30, 930);
  const y = Math.min(460, p.y + p.vy * seconds + 775 * seconds * seconds) - 13;
  for (const h of hazards) {
    if (h.life <= seconds || h.warn > seconds) continue;
    const dx = x - h.x;
    if (h.kind === 'beam' || (h.kind === 'grab' && h.points)) {
      if (nearBeam(x,y,h)) return h;
    } else if (h.kind === 'grab') {
      if (Math.abs(dx) < h.width/2 + 8 && Math.abs(y-h.y) < h.height/2 + 6) return h;
    } else if (h.kind === 'pulse' || h.kind === 'slam') {
      if (Math.hypot(dx,y-(h.kind === 'slam' ? 447 : h.y)) < h.r+16) return h;
    } else if (h.kind === 'block' || h.kind === 'force') {
      if (Math.abs(dx) < h.width/2 + 12 && y > (h.kind === 'block' ? FLOOR-h.height-37 : 407)) return h;
    } else if (Number.isFinite(h.vx)) {
      const travel = Math.max(0,seconds-Math.max(0,h.warn)) * (boss.frenzy ? 1.23 : 1);
      if (Math.abs(dx-h.vx*travel) < h.r+18 && Math.abs(y-h.y-h.vy*travel) < h.r+23) return h;
    }
  }
  return null;
}

function trainingControl(dt) {
  const target = closestBossTarget(player.x, player.y);
  if ((tacticLeft -= dt) <= 0) {
    tactic = pilotBestAction(battleQ[pilotState(target)]);
    tacticLeft = .40;
  }
  const facing = target.x < player.x ? -1 : 1;
  const gap = Math.abs(target.x-player.x);
  let move = player.dir === facing ? 0 : facing;
  if ((tactic >> 1) === 1 && gap > 150) move = facing;
  if ((tactic >> 1) === 2 && gap < 370 && player.cool > .05) move = -facing;
  let jump = Boolean(tactic & 1), dodge = false;
  // Short-range collision guard runs every tick between learned decisions.
  const danger = pilotThreat(player,.06) || pilotThreat(player,.17);
  const contact = gap < target.width*.36+48 && Math.abs(player.y-12-target.y) < target.height*.43+46;
  const grip = boss.grab?.phase === 'windup' && boss.grab.duration - boss.grab.age < .10;
  if ((danger || contact || grip) && (grip ? player.grabGuard : player.inv) < .10) {
    jump = true;
    if (player.dash <= 0) {
      dodge = true;
      move = player.x < (danger?.x ?? target.x) ? -1 : 1;
      if (player.x < 155) move = 1;
      if (player.x > 805) move = -1;
    }
  }
  const skill = skillIndex >= 0 && skillCooldown <= 0 &&
    (skillIndex === 0 ? gap < 210 : skillIndex === 4 ? gap < 145 : true);
  return {move,jump:jump && player.y >= 460,dodge,skill,fire:!boss.guard && !dodge};
}

// Evaluate movement on private copies of the live combat graph. structuredClone
// preserves shared pilot rays, moving minions and circular grab references.
// Dealt attacks can be forecast. Never draw a new random deck for a forecast.
function combatSnapshot() {
  return {player,boss,hazards,shots,skillZones,time,skillCooldown,skillIndex,
          skillCooldownTotal,moveText,moveTextTime,grabTimer,attackTimer,followupDelay,attackDeck,lastMove,
          jumpBuffer,fireRequested,dashRequested,skillRequested,impact,shake,fx,ghosts};
}
function restoreCombat(s) {
  ({player,boss,hazards,shots,skillZones,time,skillCooldown,skillIndex,
    skillCooldownTotal,moveText,moveTextTime,grabTimer,attackTimer,followupDelay,attackDeck,lastMove,
    jumpBuffer,fireRequested,dashRequested,skillRequested,impact,shake,fx,ghosts}=s);
}
function pilotSkill(target,protection) {
  if (skillCooldown>pilotTick) return;
  const ready=i=>bossDefeated(bosses[i]) && canChallenge(bosses[i]);
  if (protection && ready(2)) return 2;
  // Keep Ice Guard available for the last two bosses' overlapping waves.
  if ((boss.pilots || bosses[selected].ultimate) && ready(2) && boss.hp>28) return;
  if (ready(0) && Math.hypot(player.x-target.x,player.y-target.y)<223) return 0;
  if (ready(3) && !boss.pilots && !bosses[selected].ultimate && boss.hp>18) return 3;
  if (ready(6)) return 6;
}
function nextShot(move,jump,dodge,guard=false) {
  const target=closestBossTarget(player.x, player.y);
  const equip=pilotSkill(target,guard);
  return {move,jump,dodge,equip,skill:equip!==undefined,
          fire:!boss.guard || boss.guard.age>=boss.guard.end};
}
let route=[], decisionIn=0, beforeThreats=0, lastBoss, lastPhase;
function planCombat() {
  const real=combatSnapshot();
  const target=closestBossTarget(player.x,player.y);
  const row=battleQ[pilotState(target)];
  const face=target.x<player.x?-1:1;
  const pref=pilotBestAction(row);
  // Reassess short attack runs sooner on regular opponents. Keep the
  // longer safety forecast for overlapping patterns and secret fights.
  const design=bosses[selected];
  const horizon=boss.pilots ? 116 : (design.secret || design.ultimate) ? 92 : 78;
  const classic=equippedArmor==='classic';
  const options=[];
  // Move inputs last one short segment. Jump and dash are press edges.
  for(const move of [0,face,-face]){
    for(const jump of player.y>=460?[false,true]:[false]){
      options.push({move,jump,dodge:false});
      if(player.dash<=pilotTick && move)options.push({move,jump,dodge:true});
    }
  }
  let bestScore=-Infinity, best;
  function evaluate(action,second,turn,priorRoute) {
    const {move,jump,dodge,guard}=action;
    const trial={...real,fx:[],ghosts:[]};
    trial.player={...real.player,trail:[]};
    restoreCombat(structuredClone(trial));
    forecastStop='';
    let score=0, step=0, previous=boss.hp;
    const prior=(move===0?0:move===face?2:4)+Number(jump);
    score += (row[prior]-row[pref])*.012 - (dodge?(classic?4:3):0) - (jump ? 1.6 : 0);
    const commands=[];
    for(;step<horizon;step++){
      const follow=step>=turn;
      const a=follow?second:action;
      let dir=a.move;
      if((step>4 || (step===0 && !dodge && move===0)) && player.cool<=pilotTick && player.dash<=dashEnd+pilotTick) {
        const t=closestBossTarget(player.x,player.y);
        if(Math.abs(t.x-player.x)>48)dir=t.x<player.x?-1:1;
      }
      const edge=step===0||step===turn;
      const input=priorRoute?.[step] ?? nextShot(dir,edge&&a.jump,edge&&a.dodge,edge&&a.guard);
      if (step===0 && action.blink) {
        input.equip=1;
        input.skill=true;
      }
      commands.push(input);
      updateFight(pilotTick,input);
      for(const z of skillZones)z.life-=pilotTick;
      skillZones=skillZones.filter(z=>z.life>0);
      if(boss.hp<previous){
        const delta=previous-boss.hp;
        score+=delta*(1.45-step/horizon*.62);
        previous=boss.hp;
      }
      if(forecastStop)break;
    }
    const t=closestBossTarget(player.x,player.y);
    const gap=Math.abs(t.x-player.x);
    const ideal=classic?165:120;
    score-=Math.abs(gap-ideal)*.014;
    if(player.inv<.1 && player.dash>.2 && gap<100)score-=6;
    score-=Math.max(0,Math.abs(player.x-480)-340)*.012;
    if((t.x-player.x)*player.dir>0)score+=.6;
    if(forecastStop==='hit')score-=10000+100*(horizon-step);
    else if(forecastStop==='grab')score-=100+2*(horizon-step);
    else if(forecastStop==='clear')score+=200+5*(horizon-step);
    if(guard)score-=12;
    if(score>bestScore){bestScore=score;best=commands;}
  }
  try {
    predicting=true;
    for(const a of options)evaluate(a,null,Infinity);
    if (real.skillCooldown<=pilotTick && bossDefeated(bosses[1]) &&
        !real.boss.pilots && !bosses[selected].ultimate && Math.abs(real.player.x-target.x)<320) {
      evaluate({move:face,blink:true},null,Infinity);
    }
    // Keep the safe suffix of the last plan as a candidate when all new
    // straight moves collide. In particular, preserve precise delayed jumps.
    if(bestScore<-50 && route.length)evaluate(route[0],null,Infinity,route);
    if(bestScore<-50 && real.skillCooldown<=pilotTick && bossDefeated(bosses[2])) {
      for(const move of [0,face,-face])evaluate({move,guard:true},null,Infinity);
    }
    // Search a second input when a straight trajectory is unsafe.
    if(bestScore<-50) {
      for(const turn of [6,14,25,40,58,74]){
        for(const a of options){
          if(a.dodge && a.jump)continue;
          for(const move of [face,-face]){
            evaluate(a,{move,dodge:!a.dodge},turn);
            if(!a.jump)evaluate(a,{move,jump:true},turn);
          }
          if(bestScore>-50)break;
        }
        if(bestScore>-50)break;
      }
    }
  } finally {
    restoreCombat(real);
    predicting=false;
    forecastStop='';
  }
  return best;
}

function battleControl(dt) {
  if (learning) return trainingControl(dt);
  if (lastBoss!==boss || lastPhase!==boss.frenzy) route=[];
  if (!route.length || decisionIn<=0 || hazards.length!==beforeThreats ||
      (player.cool<=dt && player.dash<=dashEnd+dt)) {
    route=planCombat();
    lastBoss=boss;
    lastPhase=boss.frenzy;
    beforeThreats=hazards.length;
    decisionIn=7;
  }
  decisionIn--;
  return route.shift();
}
