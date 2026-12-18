// This code is appended inside the game closure in a throwaway Playwright page only.
// Keep the original clock, cast, collision, haul, carrier and hazard logic.
window.resetModel=()=>mineQ.forEach(row=>row.fill(0));
window.getModel=()=>mineQ;
sound.activate=sound.playCue=sound.pick=()=>{};
save=drawClaw=placeLabels=scoreBoard=syncControls=announce=scoreFx=updateLedger=()=>{};
let stamp=0;
performance.now=()=>stamp;
window.simulate=(first,count,total)=>{
  const scores=[];
  let steps=0;
  for(let i=first;i<first+count;i++){
    const id=i%stages.length;
    run=progress.start();
    const rules=progress.rules(id,'challenge',0);
    Object.assign(run,{stage:id,bonusRoute:id>=normalCount,quota:rules.quota,slots:rules.slots,
      duration:rules.seconds*1000,remaining:rules.seconds*1000});
    if (id>0) {
      run.strong=true;
      run.mineGear=['reel'];
      if (id>1) run.owned=['spring','winch'];
    }
    setupMine();
    claw.phase=Math.random()*Math.PI*2;
    plan=null;
    const dt=1/30;
    while(!targetMet() && !shiftOver()){
      const row=mineQ[mineState()], fraction=total ? i/total : 1;
      const action=total ? explore(row,fraction) : row.indexOf(Math.max(...row));
      const haul=run.haul, time=run.remaining, minerals=run.markedMinerals.length;
      let castStarted=false;
      do {
        stamp+=dt*1000;
        playFrame(dt,stamp);
        if (canAim() && !castStarted) pilotCast(dt,action);
        if (claw.mode==='cast') castStarted=true;
      } while(!shiftOver() && !(castStarted && canAim()));
      const done=targetMet()||shiftOver();
      const reward=(Math.min(run.haul,run.quota)-haul)*.12 - (time-run.remaining)/1000*5 +
        (run.markedMinerals.length-minerals)*.5 + (targetMet()?55:done?-65:0);
      if(total) learn(row,action,reward,done?null:mineQ[mineState()],fraction);
      steps++;
    }
    scores.push({id,win:targetMet(),score:targetMet()?Math.round((run.duration-run.remaining)/1000):-run.haul});
  }
  return {steps,scores,wins:scores.filter(r=>r.win).length};
};
