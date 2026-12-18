'use strict';
let tacticLeft = 0, tactic = 0, menuDelay = 0;
const battlePilot = arcadePilot('barramanv3', enabled => {
  tacticLeft = menuDelay = 0;
  clearControls();
  if (!enabled) return;
  if (mode === 'title') {
    const next = bosses.findIndex(b => canChallenge(b) && !records[b.id]?.levels?.includes(expertKey));
    selectBoss(Math.max(0, next));
    const expert = overlay.querySelector('input[value="expert"]');
    if (expert) expert.checked = true;
  }
  if (mode === 'paused' && !modals.some(d => d.open)) pause();
});

function battleMenu(dt) {
  if (document.hidden || mode === 'paused') return;
  if (mode === 'title') return battlePilot.stop();
  if ((menuDelay -= dt) > 0) return;
  menuDelay = .65;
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
  if (mode === 'ready') $('start').click();
  else if (mode === 'lose') $('retry').click();
  else if (mode === 'quiz') {
    if (shieldDone) $('begin-frenzy').click();
    else overlay.querySelector('[data-answer="'+bosses[selected].correct+'"]').click();
  } else if (mode === 'win') {
    const next = bosses.findIndex(b => canChallenge(b) && !records[b.id]?.levels?.includes(b.secret ? expertKey : selectedDifficulty));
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

function battleControl(dt) {
  const target = closestBossTarget(player.x, player.y);
  if ((tacticLeft -= dt) <= 0) {
    tactic = pilotBestAction(battleQ[pilotState(target)]);
    tacticLeft = .40;
  }
  const facing = target.x < player.x ? -1 : 1;
  const gap = Math.abs(target.x-player.x);
  let move = player.dir === facing ? 0 : facing;
  if (tactic >> 1 === 1 && gap > 150) move = facing;
  if (tactic >> 1 === 2 && gap < 370 && player.cool > .05) move = -facing;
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
