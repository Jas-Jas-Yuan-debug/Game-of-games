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
    run.cart=Math.min(id,3);
    const rules=progress.rules(id,'challenge',run.cart);
    Object.assign(run,{stage:id,bonusRoute:id>=normalCount,quota:rules.quota,slots:rules.slots,
      duration:rules.seconds*1000,remaining:rules.seconds*1000});
    if (id>0) {
      run.strong=true;
      run.mineGear=['reel','grip'];
      if (id>1) run.owned=['spring','winch'];
    }
    setupMine();
    claw.phase=Math.random()*Math.PI*2;
    plan=null;
    const dt=1/30;
    while(!shiftOver()){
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
      const done=shiftOver();
      // Keep rewarding value after quota, with a one-time clearance bonus.
      const reward=(run.haul-haul)*.15 - (time-run.remaining)/1000*.3 +
        (run.markedMinerals.length-minerals)*.5 + (haul<run.quota && targetMet()?55:0) -
        (done && !targetMet()?65:0);
      if(total) learn(row,action,reward,done?null:mineQ[mineState()],fraction);
      steps++;
    }
    scores.push({id,win:targetMet(),score:targetMet()?run.haul:-run.haul,full:freeSlots()===0});
  }
  return {steps,scores,wins:scores.filter(r=>r.win).length};
};
