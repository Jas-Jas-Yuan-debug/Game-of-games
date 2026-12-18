'use strict';

// Skill demonstrations and live battles use the same timings and geometry.
function barHeight(zone) {
  const age = zone.max-zone.life-zone.delay;
  return zone.radius * clamp(Math.min(age/.18,(.75-age)/.23),0,1);
}

function orbitPoints(actor,zone) {
  const phase = (zone.max-zone.life)*5.5;
  return [0,1,2].map(i => {
    const a = phase+i*Math.PI*2/3;
    return {x:actor.x+Math.cos(a)*zone.radius, y:actor.y-26+Math.sin(a)*48};
  });
}

function updateCoreSkill(z,targets,dt,damage,actor,incoming) {
  if (z.hit && z.kind!=='vault') return;
  const age = z.max-z.life;
  const nearest = targets.reduce((best,t) =>
    Math.hypot(t.x-actor.x,t.y-actor.y) < Math.hypot(best.x-actor.x,best.y-actor.y) ? t : best);
  const strike = (target,amount) => {
    if (!target) return;
    z.hit = true;
    damage(amount,target);
  };
  if (z.kind==='blink') {
    strike(targets.find(t=>Math.abs(t.y-z.y)<t.height/2+26 &&
      t.x>=Math.min(z.x,z.end)-t.width*.35 && t.x<=Math.max(z.x,z.end)+t.width*.35),24);
  } else if (z.kind==='column') {
    const height=barHeight(z);
    if (height>0) strike(targets.find(t=>Math.abs(t.x-z.x)<27+t.width*.29 && t.y+t.height*.42>FLOOR-height),10);
  } else if (z.kind==='counter') {
    z.flash=Math.max(0,(z.flash||0)-dt);
    for (const h of incoming) {
      // updateHazards subtracts dt just after the counter runs.
      if (h.warn>dt || h.life<=0) continue;
      const ray=h.kind==='beam' && nearBeam(actor.x,actor.y-13,h);
      const push=h.kind==='force' && !h.hit && Math.abs(h.x-actor.x)<h.width/2+32 && actor.y>420;
      const missile=Number.isFinite(h.vx) && Math.hypot(h.x-actor.x,h.y-actor.y+12)<=z.radius;
      if (!ray && !push && !missile) continue;
      h.life=0;
      z.flash=.25;
      z.tx=nearest.x; z.ty=nearest.y;
      if (z.returns++<3) damage(12,nearest);
    }
  } else if (z.kind==='rush') {
    z.x=actor.x; z.y=actor.y;
    strike(targets.find(t=>Math.abs(actor.x-t.x)<t.width*.4+44 && Math.abs(actor.y-10-t.y)<t.height*.45+29),
      13+Math.min(19,Math.floor(Math.abs(actor.x-z.start)/20)));
  } else if (z.kind==='orbit') {
    z.tick-=dt;
    if (z.tick>0) return;
    const points=orbitPoints(actor,z);
    const target=targets.find(t=>points.some(p=>Math.abs(t.x-p.x)<t.width*.42+15 && Math.abs(t.y-p.y)<t.height*.45+15));
    if (target) {
      z.tick=.43;
      damage(4,target);
    }
  } else if (z.kind==='prism') {
    z.tx=nearest.x; z.ty=nearest.y;
    z.connected=(z.tx-actor.x)*actor.dir>=0;
    if (age>=z.pulses*.3 && z.pulses<7) {
      z.pulses++;
      if (z.connected) damage(4,nearest);
    }
  } else if (z.kind==='vault' && !z.hit) {
    z.x=nearest.x; z.y=nearest.y;
    if (age>=1) {
      strike(nearest,28);
      const hp=actor.hp??92;
      actor.hp=Math.min(100,hp+8);
      z.recovered=Math.round(actor.hp-hp);
    }
  }
}

function drawCoreSkill(c,z,actor,t,reduced) {
  const age=z.max-z.life;
  const {x,y,col}=z;
  const {line,oval,poly,glow}=Art;
  const clear='#00000000';
  if (z.kind==='blink') {
    const dir=Math.sign(z.end-x);
    for(let i=-2;i<=2;i++) {
      const d=i*11;
      line(c,[[x,y+d],[z.end,y-d*.6]],i===0?'#ffffff':col+'99',i===0?5:2);
    }
    for(let i=0;i<5;i++) {
      const step=x+(z.end-x)*(i+.5)/5;
      line(c,[[step-dir*13,y-22],[step+dir*8,y],[step-dir*13,y+22]],col,4);
    }
  } else if (z.kind==='column') {
    const h=barHeight(z);
    if (h<=0) return;
    const ramp=c.createLinearGradient(x,y,x,y-h);
    ramp.addColorStop(0,'#281d5e99');ramp.addColorStop(1,col+'dd');
    c.fillStyle=ramp;c.fillRect(x-25,y-h,50,h);
    line(c,[[x-25,y],[x-25,y-h],[x+25,y-h],[x+25,y]],col,2);
    for(let j=16;j<h;j+=16) line(c,[[x-24,y-j],[x-11,y-j]],'#ffffffaa',1.5);
    line(c,[[x-25,y-h],[x+25,y-h]],'#ffffff',4);
  } else if (z.kind==='counter') {
    const cy=actor.y-12;
    for (let i=0;i<8;i++) {
      const a=i*Math.PI/4+t*1.4;
      c.save();c.translate(actor.x,cy);c.rotate(a);
      poly(c,[[70,-22],[87,-28],[96,0],[87,28],[70,22],[79,0]],'#493c2bca',col,2);
      line(c,[[83,-13],[88,0],[83,13]],'#fff5d0',3);
      c.restore();
    }
    if (z.flash>0) {
      line(c,[[actor.x,cy],[z.tx,z.ty]],col+'aa',14);
      line(c,[[actor.x,cy],[z.tx,z.ty]],'#fff4ce',4);
      glow(c,z.tx,z.ty,65,col);
    }
  } else if (z.kind==='rush') {
    for (let i=0;i<6;i++) {
      const cy=actor.y-48+i*13;
      const back=actor.x-z.dir*Math.min(60+i*19,Math.abs(actor.x-z.start));
      line(c,[[back,cy],[actor.x,cy]],i%2?col:'#ffeecb',3);
    }
    c.beginPath();
    c.ellipse(actor.x+z.dir*20,actor.y-9,41,55,z.dir<0?Math.PI:0,-1.42,1.42);
    c.strokeStyle=col;c.lineWidth=6;c.stroke();
  } else if (z.kind==='orbit') {
    oval(c,actor.x,actor.y-26,z.radius,48,clear,'#91dbffab',2);
    orbitPoints(actor,z).forEach((p,i)=>{
      const shade=['#ff746b','#82ecff','#ffdc72'][i];
      if (!reduced) glow(c,p.x,p.y,31,shade);
      oval(c,p.x,p.y,12,12,shade,'#ffffff',2);
      oval(c,p.x-3,p.y-3,4,4,'#ffffff',null);
    });
  } else if (z.kind==='prism') {
    const start=actor.x+actor.dir*33, sy=actor.y-10;
    if (z.connected) {
      spectrumBands.forEach((band,i)=>{
        const d=(i-3)*5;
        c.beginPath();c.moveTo(start,sy);
        c.quadraticCurveTo((start+z.tx)/2,(sy+z.ty)/2+d*3-48,z.tx,z.ty);
        c.strokeStyle=band.color;c.lineWidth=4;c.stroke();
      });
      glow(c,z.tx,z.ty,30+12*Math.cos(age*21),'#f3fdff');
    }
    WinterArt.crystal(c,start,sy,18,z.connected?'#fffaff':'#668099');
  } else if (z.kind==='vault') {
    const split=Math.max(0,age-1);
    const r=92-Math.min(1,age)*48+split*245;
    if (!reduced) glow(c,x,y,105,'#64fbef');
    for (let i=0;i<10;i++) {
      const a=i*Math.PI/5+(reduced?0:age*.8);
      c.save();c.translate(x+Math.cos(a)*r,y+Math.sin(a)*r*.8);
      c.rotate(a+Math.PI/2);
      const color=i%2?'#53d7f6':'#ffd881';
      poly(c,[[0,-30],[13,-6],[7,19],[-7,19],[-13,-6]],color+'ba','#e6fcff',2);
      line(c,[[0,-29],[3,1],[-7,18]],'#fff9dd',2);
      c.restore();
    }
    if (z.hit) {
      c.fillStyle='#a2ffcc';c.font='bold 20px system-ui';c.textAlign='center';
      c.fillText(z.recovered>0?'+'+z.recovered+' HP':'FULL HP',clamp(actor.x,52,908),actor.y-66-40*split);
    }
  }
}
