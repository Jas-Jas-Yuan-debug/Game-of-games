// Injected only into the isolated training page. Keep movement, attacks, hits and cooldowns.
updateSkillControl=burst=ring=leaveDashTrail=addAuroraTrail=scrollToArena=save=()=>{};
Soundtrack.startBattle=Soundtrack.resume=()=>{};
paintRoster=paintArmor=paintSkills=()=>{};
reduced=true;
selectedDifficulty='expert';
secretCodeUsed=huCodeUsed=true;
Object.defineProperty(battlePilot,'enabled',{value:true});
window.resetModel=()=>{learning=true; battleQ.forEach(row=>row.fill(0));};
window.getModel=()=>battleQ;
window.simulate=(first,count,total)=>{
  const scores=[];
  let steps=0;
  const dt=total ? 1/30 : pilotTick;
  for(let i=first;i<first+count;i++){
    selected=i%bosses.length;
    skillIndex=selected>0 ? selected-1 : -1;
    if (!total) records=Object.fromEntries(bosses.slice(0,selected).map(b=>[b.id,{levels:['expert']}]));
    equippedArmor=!total && auroraUnlocked() ? 'aurora' : 'classic';
    pilotLoss=0;
    start();
    const progress=total ? i/total : 1;
    for(let j=0;j<180;j++){
      const state=()=>pilotState(closestBossTarget(player.x,player.y));
      const row=battleQ[state()];
      tactic=total?explore(row,progress):pilotBestAction(row);
      const action=tactic;
      tacticLeft=1;
      const hp=player.hp, foe=boss.hp;
      let caught=0;
      for(let k=0;k<(total?12:32);k++){
        updateFight(dt);
        if(mode==='grab'){
          caught++;
          answerGrab($('grab-choices').querySelector('[data-grab-answer="'+grabAnswer+'"]'));
          releaseGrab();
        }
        if(mode!=='fight')break;
        updateEffects(dt);
      }
      if(mode==='quiz'){
        answerQuestion(overlay.querySelector('[data-answer="'+bosses[selected].correct+'"]'));
        beginFrenzy();
        while(mode==='frenzy')updateEffects(dt);
      }
      const win=mode==='victory', done=win || mode==='lose' || j===179;
      const reward=.6*(foe-boss.hp)-1.4*(hp-player.hp)-.3-caught*1.6+(win?40:done?-40:0);
      if(total) learn(row,action,reward,done?null:battleQ[state()],progress);
      steps++;
      if(done){
        scores.push({id:selected,win,loss:pilotLoss,seconds:time,score:Math.round(win?player.hp:-boss.hp)});
        break;
      }
    }
  }
  return {scores,steps,wins:scores.filter(r=>r.win).length};
};
