'use strict';

// The feet, trunk and weapon are separate. Cache the inked body poses at
// double resolution. The gun pivot and recoil remain continuous at any FPS.
const ArmorStudio = (() => {
  const night='#070c22', snow='#fff9e7', trim='#ffd56b', cyan='#50fff3';
  const metal={
    pearl:['#ebf5ff','#fffdf8','#bbc5ec','#5f739d','#e5eaff','#9bb4d5'],
    gold:['#fffac1','#fffdf0','#ffce42','#bb650c','#ffe985','#d48813'],
    ruby:['#ff8f83','#ffddd0','#ef3136','#760824','#ff6143','#af0620'],
    cobalt:['#86e7ff','#e7fcff','#1968e9','#122479','#489dff','#0b38ad'],
    onyx:['#465880','#6783b3','#283362','#0d1028','#363c65','#14192d'],
    jade:['#3ee1e1','#fcffff','#60fff5','#02869d','#66f8ff','#2447b7'],
    fin:['#d9ccff','#bda2ff','#5173de','#1d5acb','#29dce2','#defff9']
  };
  const stops=[0,.16,.33,.64,.66,1];
  function paint(c,points,color,edge=night,thickness=1.45) {
    let fill=color;
    if(metal[color]){
      const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
      const top=Math.min(...ys),left=Math.min(...xs);
      fill=c.createLinearGradient(left,top,left+(Math.max(...xs)-left)*.44,Math.max(...ys));
      metal[color].forEach((col,i)=>fill.addColorStop(stops[i],col));
    }
    Art.poly(c,points,fill,edge,thickness);
    if(metal[color])Art.line(c,points.slice(0,3),'#fff8dfb5',.66);
  }
  function jewel(c,x,y,r,ruby=false){
    c.save(); c.translate(x,y);
    const pale=ruby?'#ffd574':'#8ffff5', bright=ruby?'#ff7836':'#00dbed', deep=ruby?'#be0f2f':'#0f54b4';
    paint(c,[[0,-r],[r*.8,0],[0,r],[-r*.8,0]],deep,trim,1.6);
    paint(c,[[-r*.65,0],[0,-r*.81],[r*.64,0],[0,r*.8]],bright,null);
    paint(c,[[-r*.64,0],[0,-r*.8],[0,r*.7]],pale,null);
    paint(c,[[0,-r*.8],[r*.64,0],[0,-r*.2],[-r*.64,0]],'#fffff8',null);
    Art.glow(c,0,0,r*1.6,bright);
    c.restore();
  }
  function splinter(c,x,y,dx,dy,half,cut=false) {
    const length=Math.hypot(dx,dy);
    c.save();c.translate(x,y);c.rotate(Math.atan2(dx,-dy));
    paint(c,[[-half*.5,2],[-half,-length*.36],[0,-length],[half,-length*.4],[half*.55,1]],cut?'jade':'fin',night,1.18);
    paint(c,[[-half*.86,-length*.39],[0,-length*.94],[.4,-length*.32]],'#deffffcd',null);
    Art.line(c,[[0,0],[.4,-length*.34],[0,-length*.95]],'#e8ffff',.7);
    c.restore();
  }
  function star(c,x,y,r,col){
    c.save();c.translate(x,y);
    for(let j=0;j<3;j++){Art.line(c,[[0,-r],[0,r]],col,1);c.rotate(Math.PI/3)}
    c.restore();
  }
  function boot(c,side,shape,rider) {
    const {run,dash,air,held,step,lift,bob,wave,fall}=shape;
    const sideColor=rider?(side===1?'cobalt':'ruby'):'pearl';
    const phase=step*side;
    const pivot=run ? -side*lift : 0;
    // The supporting foot stays on the floor. The return leg tucks up and
    // the toe points down before the next heel strike.
    const tx=dash?(side===1?16:-29):air?(side===1?17:-19)+fall*3:
      held?side*(10+3*wave):run?side*3+18*phase:side*13;
    const ty=29-(run?Math.max(0,-pivot)*12:air?(side===1?12-fall*4:5+fall*3):
      held?5+side*wave*3:dash&&side===-1?4:0);
    const kx=tx*.58+(run?7:air?11:side*2)+(dash?8:0);
    const ky=ty-12-(run?Math.max(0,phase)*2:air?3:0);
    const ankleY=ty-4;
    Art.line(c,[[side*6,5+bob],[kx,ky],[tx,ankleY]],night,13);
    Art.line(c,[[side*6,5+bob],[kx,ky],[tx,ankleY]],'#2b335b',9);
    Art.line(c,[[side*6+3,6+bob],[kx+3,ky]],'#6876bd',1.8);
    c.save();c.translate(tx,ankleY);c.rotate(Math.atan2(kx-tx,ankleY-ky));
    const len=Math.hypot(kx-tx,ky-ankleY);
    if(!rider) {
      splinter(c,-5,-2,-9,-11,3.7);
      Art.line(c,[[-9,-8],[-6,-4]],trim,1.3);
    } else paint(c,[[-6,-5],[-12,-10],[-9,-1],[-5,1]],sideColor,night,1.2);
    paint(c,[[-6,-len-1],[5,-len-2],[7,-1],[0,2],[-7,-1]],sideColor);
    paint(c,[[-5,-len-1],[1,-len-4],[5,-len-2],[1,-len+3]],rider?'gold':'jade',trim,.7);
    Art.line(c,[[-5,-3],[1,-1],[6,-4]],rider?'#c8f2ff':trim,1.4);
    c.restore();
    c.save();c.translate(tx,ty);
    c.rotate(held?.23+side*wave*.24:air?(side===1?-.10:.42):run?Math.max(-pivot,0)*.31:0);
    paint(c,[[-7,-6],[3,-6],[11,-3],[12,0],[-7,0]],sideColor);
    Art.line(c,[[-6,-1],[10,-1]],rider?'#101739':'#18245d',1.6);
    Art.line(c,[[-5,-2.5],[3,-3.5],[9,-2.4]],rider?'#ffe6a3':trim,.86);
    c.restore();
  }
  function cape(c,shape,rider) {
    const {dash,run,wave,held,bob}=shape;
    const t=wave*(run?5:2.8),s=dash?-7:held?9:0;
    const a=-17+s+t, b=-24+s-t*.8;
    if(rider) {
      paint(c,[[-9,-17],[-25,-24],[-35,b-2],[-44,b+1],[-54,b-5],[-49,b+4],[-35,b+6],[-25,-15],[-8,-11]],'gold');
      paint(c,[[-8,-16],[-24,-21],[-34,a-1],[-48,a+2],[-54,a+11],[-42,a+7],[-29,a+8],[-17,-11]],'gold');
      Art.line(c,[[-49,a+7],[-41,a+4],[-32,a+4],[-24,-17]],'#fff6b6',1.1);
      Art.line(c,[[-50,b],[-44,b+3],[-36,b+1],[-27,-21]],'#fca21c',1.2);
    } else {
      paint(c,[[-9,-18],[-22,-23],[-34,b-1],[-45,b+2],[-51,b+8],[-37,b+7],[-23,-13]],'ruby');
      paint(c,[[-9,-15],[-23,-18],[-38,a-1],[-50,a+3],[-46,a+13],[-31,a+6],[-15,-9]],'#a30935');
      Art.line(c,[[-46,a+3],[-41,a+9]],trim,1.7);
      star(c,-36,a+3,3.2,'#ffe3a0');
      Art.line(c,[[-45,a+2],[-32,a],[-23,-16]],'#eb3f5c',1.2);
    }
  }
  function torso(c,rider) {
    paint(c,[[-17,-14],[-6,-21],[11,-19],[18,-8],[10,9],[0,13],[-11,9],[-18,-2]],'onyx');
    if (rider) {
      paint(c,[[-16,-13],[-4,-20],[9,-13],[2,-4],[-7,-3],[-17,-9]],'ruby');
      paint(c,[[-12,-5],[12,-17],[18,-10],[-10,3]],'cobalt');
      paint(c,[[-9,4],[15,-8],[10,2],[-4,8]],'ruby');
      Art.line(c,[[-11,-5],[8,-14]],trim,1);
      paint(c,[[-11,4],[0,7],[11,4],[11,9],[0,12],[-11,9]],'gold');
      Art.oval(c,0,8,5,5,'#892115',trim,1.1);
      jewel(c,0,8,3.5,true);
    } else {
      for (let i=2;i>=0;i--) {
        const y=-12+i*5;
        paint(c,[[-15,y-2],[0,y+2],[14,y-3],[11,y+4],[0,y+10],[-11,y+5]],'pearl','#624115',1.3);
        Art.line(c,[[-12,y+3],[0,y+9],[10,y+4]],trim,1.1);
      }
      paint(c,[[-11,3],[0,9],[10,3],[7,9],[0,15],[-8,9]],'gold');
      jewel(c,1,9,3.7);
      jewel(c,0,-6,7.5);
    }
    paint(c,[[-15,-21],[9,-21],[12,-17],[2,-13],[-11,-15]],rider?'gold':'ruby');
    Art.line(c,[[-11,-17],[-1,-15],[7,-17]],rider?'#fff1ac':'#ff8299',1);
  }
  function gauntlet(c,d) {
    const {step,dash,air,held,wave,rider}=d;
    const ex=-23-step*8-(dash?8:0), ey=-1+3*step;
    const hx=ex+(dash?-6:held?-3:5)-step*4,hy=ey+(air?3:held?-6:6)-step*9;
    Art.line(c,[[-15,-12],[ex,ey],[hx,hy]],night,12);
    Art.line(c,[[-15,-12],[ex,ey],[hx,hy]],rider?'#850c2c':'#243773',8);
    Art.line(c,[[-19,-9],[ex+2,ey]],rider?'#f54547':'#617ddd',2.5);
    c.save();c.translate(hx,hy);c.rotate(Math.atan2(ex-hx,hy-ey));
    const l=Math.max(5,Math.hypot(ex-hx,hy-ey));
    paint(c,[[-5,-l],[2,-l-2],[6,-l+2],[5,1],[-5,1]],rider?'ruby':'pearl');
    Art.line(c,[[-5,-3],[0,-2],[5,-4]],trim,1.3);
    if (!rider) star(c,0,-l*.55,2.6,trim);
    paint(c,[[-5,0],[2,-1],[5,3],[2,6],[-4,5]],rider?'ruby':'onyx',night,1.3);
    Art.line(c,[[-3,2],[2,1]],rider?'#ffba6f':'#bcc7ec',1.1);
    c.restore();
    if (!rider) {
      splinter(c,-19,-13,-14,-11,5.2);
      paint(c,[[-27,-13],[-19,-20],[-12,-17],[-9,-10],[-15,-8],[-20,-11],[-28,-8]],'pearl','#5e3314',1.5);
      Art.line(c,[[-26,-13],[-20,-15],[-11,-11]],trim,1.4);
    } else {
      paint(c,[[-28,-10],[-24,-18],[-16,-20],[-10,-14],[-11,-9],[-19,-12]],'ruby');
      Art.line(c,[[-26,-11],[-20,-13],[-14,-11]],trim,1.2);
      paint(c,[[-25,-14],[-20,-18],[-16,-18],[-21,-15]],'#ffdef2',null);
    }
  }
  function auroraHelmet(c,phase) {
    // Gold-rimmed spectral sails rise from the crown in a three-step arc.
    const shine=1+Math.sin(phase)*.05;
    for (let i=0;i<3;i++) {
      c.save();c.translate(-12+i*8,-33-i*3);c.rotate(-.13+.10*i);
      const h=(11+i*2)*shine;
      paint(c,[[-6,3],[-11,-h],[1,-h*.72],[7,-1],[2,3]],'fin',night,1.35);
      paint(c,[[-6,2],[-11,-h],[-4,-h*.67],[2,1]],'#78f4f17d',null);
      Art.line(c,[[-10,-h+1],[-6,-h*.82],[1,-h*.58]],'#ffffef',1.1);
      Art.line(c,[[-6,2],[0,-1],[6,1]],trim,1.7);c.restore();
    }
    paint(c,[[-19,-31],[-10,-37],[3,-40],[12,-36],[29,-27],[12,-24],[-6,-18]],'pearl');
    Art.line(c,[[-17,-31],[-9,-37],[2,-39],[11,-36],[26,-28]],trim,1.35);
    paint(c,[[-3,-34],[11,-33],[27,-27],[1,-26]],'#06132f','#3e518b',1.15);
    Art.line(c,[[2,-31.5],[15,-30]],'#4bfee5',2.6);
    Art.line(c,[[3,-32],[11,-31]],snow,1.1);
    Art.glow(c,9,-31,9,'#02f6e4');
    for (let i=0;i<3;i++) Art.line(c,[[-14+i*3.5,-30],[-11+i*3.5,-25]],'#223564',1.7);
    paint(c,[[-4,-24],[26,-26],[16,-18],[-6,-18]],'#0b183a');
    for (let i=0;i<5;i++) paint(c,[[i*4,-23],[i*4+3.7,-23.5],[i*4+1.5,-19]],snow,null);
    Art.line(c,[[-5,-19],[14,-19],[22,-24]],trim,1.15);
    jewel(c,-2,-37,3.7);
  }
  function riderHelmet(c) {
    // The silver muzzle and gills stay visible beneath the two swept fins.
    paint(c,[[-17,-29],[-18,-36],[-25,-38],[-13,-42],[-17,-47],[-26,-50],[-8,-54],[5,-51],[15,-38],[-8,-32]],'gold');
    paint(c,[[-24,-49],[-6,-48],[9,-41],[-9,-44],[-15,-43]],'#9d4d08',null);
    paint(c,[[-16,-50],[-7,-53],[3,-50],[11,-42],[-3,-47]],'#fff4ad66',null);
    Art.line(c,[[-21,-50],[-7,-49],[1,-47],[12,-41]],'#ffef98',1.15);
    Art.line(c,[[-9,-52],[-5,-49],[3,-50],[5,-45],[11,-42]],'#fff2b4',.75);
    Art.line(c,[[-20,-39],[-11,-40],[-3,-38]],'#fff0b0',1.3);
    paint(c,[[-19,-29],[-13,-39],[-3,-43],[9,-40],[19,-33],[26,-30],[12,-19],[-8,-17]],'cobalt');
    paint(c,[[16,-35],[30,-28],[24,-27],[16,-31]],'ruby',night,.92);
    paint(c,[[-16,-29],[-3,-38],[13,-33],[31,-27],[14,-23],[-4,-18],[-12,-20]],'pearl');
    paint(c,[[-4,-24],[26,-26],[16,-17],[-3,-17],[-8,-21]],night);
    for(let i=0;i<5;i++) {
      const x=-1+i*4.4,y=-22.7-i*.3;
      paint(c,[[x,y],[x+4.1,y-.38],[x+1.85,y+4.3]],snow,null);
    }
    paint(c,[[-10,-22],[-2,-18.8],[15,-19],[24,-24],[17,-17],[-4,-16.5]],'pearl',night,.85);
    Art.line(c,[[-4,-17],[14,-17.8]],snow,.83);
    paint(c,[[-3,-35],[13,-32],[27,-27],[1,-26]],'#030c26','#061225',1.4);
    Art.line(c,[[2,-31.8],[14,-30]],'#23ffcb',2.95);
    Art.line(c,[[2,-32.2],[13,-30.5]],'#e3fffe',1.2);
    Art.glow(c,8,-31,9,'#27ffd0');
    paint(c,[[-20,-37],[-9,-38],[-4,-33],[-12,-33],[-15,-29],[-10,-20],[-17,-24]],'ruby',night,1.06);
    Art.line(c,[[-17,-36],[-11,-36],[-6,-34]],'#ffb87c',.84);
    for(let i=0;i<3;i++)Art.line(c,[[-12+i*3.4,-29],[-10+i*3.4,-24]],'#162340',1.78);
  }

  function torsoAndLegs(c,x,y,scale,t,pose,armor,fall) {
    const run=pose==='run', air=pose==='air', held=pose==='held', dash=pose==='dash';
    const step=run?Math.sin(t*18):0, lift=run?Math.cos(t*18):0;
    const wave=run?step:Math.sin(t*3), bob=run?-Math.abs(step)*2:pose==='idle'?wave*.85:0;
    const rider=armor==='prism';
    const shape={run,air,dash,held,step,lift,wave,bob,fall,rider};
    c.save();c.translate(x,y);c.scale(scale,scale);c.lineCap='round';c.lineJoin='round';
    if (dash) {
      const a=rider?'#ff4441':'#49ffe4';
      Art.glow(c,-32,3,28,a);
      paint(c,[[-18,2],[-67,10],[-34,-3],[-59,-4],[-15,-10]],a+'cf',null);
      Art.line(c,[[-51,6],[-19,0]],snow,1.7);
      Art.line(c,[[-54,14],[-24,7]],rider?'#5bafff':'#d6a4ff',1.8);
    }
    boot(c,-1,shape,rider);boot(c,1,shape,rider);
    c.translate(0,bob);
    c.rotate(dash?.34:run?.105:held?-.23:air?.06-fall*.06:0);
    cape(c,shape,rider);
    torso(c,rider);
    gauntlet(c,shape);
    c.save();
    c.translate(1,-26);
    c.rotate(held?-.12:dash?-.17:run?-.065+.015*lift:air?fall*.09:wave*.016);
    c.translate(-1,26);
    if (rider) riderHelmet(c); else auroraHelmet(c,t*3);
    c.restore();
    if (rider) {
      splinter(c,13,-13,3,-6,3.7,true);
      splinter(c,17,-13,11,-8.2,4.1,true);
      splinter(c,18,-10,13,-5,3.7,true);
    } else splinter(c,16,-14,12,-9,5.5);
    paint(c,[[8,-13],[16,-18],[23,-14],[22,-7],[16,-5],[9,-6]],rider?'cobalt':'pearl');
    Art.line(c,[[11,-12],[16,-15],[22,-12]],rider?'#9beeff':trim,1.25);
    c.restore();
  }

  function cannon(c,armor) {
    const rider=armor==='prism';
    c.lineJoin='round'; c.lineCap='round';
    Art.line(c,[[1,-1],[8,3],[15,1]],night,12);
    Art.line(c,[[1,-1],[8,3],[15,1]],rider?'#284dcc':'#2d4466',8);
    if(armor==='classic') {
      paint(c,[[7,-5],[24,-5],[32,1],[26,10],[7,10],[4,3]],'pearl');
      paint(c,[[10,-5],[22,-11],[21,-5]],'#90fffe');
      paint(c,[[17,10],[27,10],[24,14],[13,12]],'#416d8c');
      for(let i=0;i<3;i++)Art.line(c,[[10+i*4,0],[13+i*4,5]],'#122d4b',1.8);
    } else {
      paint(c,[[7,-6],[24,-6],[31,-1],[29,9],[17,11],[6,9],[4,3]],rider?'cobalt':'pearl');
      paint(c,[[6,-6],[10,-7],[9,2],[11,10],[7,9],[4,3]],'gold',night,1.1);
      if (rider) {
        paint(c,[[13,-6],[11,-13],[19,-10],[23,-5]],'cobalt',trim,1.4);
        Art.line(c,[[10,5],[18,7],[24,6]],trim,1.6);
        for(let i=0;i<3;i++)Art.line(c,[[11+i*3.4,-2],[12.5+i*3.4,2.4]],night,1.8);
        paint(c,[[14,9],[25,9],[20,14]],'gold',night,.9);
      } else {
        splinter(c,14,-5,1,-9,4.1);
        Art.line(c,[[13,7],[17,7],[20,9],[24,9]],'#b96819',1);
        star(c,17,1,4.2,'#ac6312');
        star(c,16.5,.5,3.2,trim);
        paint(c,[[12,10],[21,10],[18,14]],'fin',night,1);
      }
    }
    const flame=rider?'#ff602c':cyan;
    Art.oval(c,27,1,6.2,8.4,night,night,1.3);
    Art.oval(c,27.6,1,5.4,7.7,'#092857',armor==='classic'?'#9ac4d1':trim,1.6);
    Art.oval(c,28.6,1,3.7,5.6,flame,'#071327',1.1);
    Art.oval(c,29,1,1.4,3.4,snow,null);
    Art.glow(c,29,1,11,flame);
  }
  const tiles=new Map(), weapons=new Map();
  const samples={run:24,idle:12,air:6,dash:1,held:6};
  const rate={run:18,idle:3,air:3,dash:0,held:3};
  function makeTile(w,h,draw){
    const tile=document.createElement('canvas');
    tile.width=w*2;tile.height=h*2;
    const ctx=tile.getContext('2d');ctx.scale(2,2);
    draw(ctx);return tile;
  }
  function frameFor(armor,time,pose,actor){
    const count=samples[pose], speed=pose==='idle' && armor==='classic' ? 2 : rate[pose];
    const stride=pose==='air' && actor ? Math.round(5*clamp(((actor.vy||0)+625)/1250,0,1)):
      Math.round(time*speed*count/(2*Math.PI))%count;
    const key=armor+pose+stride;
    let tile=tiles.get(key);
    if (!tile) {
      const t=speed?stride*(2*Math.PI)/(count*speed):0;
      const fall=pose==='air'?2*stride/5-1:0;
      tile=makeTile(126,106,c=>{
        if(armor==='classic')Art.character(c,72,64,1,t,pose);
        else torsoAndLegs(c,72,64,1,t,pose,armor,fall);
      });
      tiles.set(key,tile);
    }
    return tile;
  }
  // Bake the equipped suit in small idle-time batches while the player chooses
  // a stage. Cancel promptly if play starts or the suit changes.
  const prepared=new Set();
  let warming='';
  function prepare(armor){
    if (warming===armor || prepared.has(armor)) return;
    warming=armor;
    const queue=[];
    for(const pose of ['idle','run','air','dash','held']){
      const count=samples[pose], speed=pose==='idle' && armor==='classic'?2:rate[pose];
      for(let i=0;i<count;i++)queue.push([pose,speed?i*2*Math.PI/(count*speed):0]);
    }
    let next=0;
    const later=fn=>window.requestIdleCallback?requestIdleCallback(fn):setTimeout(fn,24);
    function bake(deadline){
      if (warming!==armor) return;
      if (document.hidden || (mode!=='title' && mode!=='ready')) { warming='';return; }
      const end=performance.now()+1.5;
      for (let i=0;i<3 && next<queue.length;i++){
        const [pose,t]=queue[next++];
        frameFor(armor,t,pose);
        if(performance.now()>end || deadline?.timeRemaining()<2)break;
      }
      if(next<queue.length)later(bake);
      else {prepared.add(armor);warming='';}
    }
    later(bake);
  }
  function render(c,x,y,scale,time,pose,armor='classic',actor){
    const tile=frameFor(armor,time,pose,actor);
    if(!weapons.has(armor)) weapons.set(armor,makeTile(54,41,g=>{g.translate(8,19);cannon(g,armor)}));
    const run=pose==='run', dash=pose==='dash', held=pose==='held';
    const stride=run?Math.sin(time*18):0, idle=pose==='idle'?Math.sin(time*(armor==='classic'?2:3)):0;
    const lean=dash?.30:run?.10:held?-.17:pose==='air'?.05:0;
    const bob=run?-Math.abs(stride)*2:idle*.85;
    const recoil=actor?.cool>0&&!reduced?clamp(1-((armor==='classic'?.175:.26)-actor.cool)/.142,0,1):0;
    const kick=Math.sin(Math.PI*Math.pow(recoil,2));
    const rest=held?.95:dash?-.12:run?.37+.13*stride:pose==='air'?.05:.24+.075*idle;
    const aimed=actor?.cool>0 || actor?.aim>0;
    const raise=aimed?(actor?.aim>0?Math.min(1,actor.aim/.13):1):0;
    const angle=held?rest:rest*(1-raise)-.135*kick;
    c.save();c.translate(x,y);c.scale(scale,scale);
    c.drawImage(tile,-72,-64,126,106);
    c.translate(15+lean*9-kick*3.7,(-10+lean*12+bob)*(1-raise)-10*raise);
    c.rotate(angle);
    c.drawImage(weapons.get(armor),-8,-19,54,41);
    c.restore();
  }

  // The diorama uses the exact pose library shown in a fight.
  function preview(canvas,armor,t){
    const c=canvas.getContext('2d'), w=canvas.width, h=canvas.height;
    const loop=t%5.4;
    const running=loop>1.45 && loop<3.9, air=loop>2.46 && loop<3.23;
    const dash=loop>3.94 && loop<4.24;
    const pose=dash?'dash':air?'air':running?'run':'idle';
    const airborne=(loop-2.46)/.77;
    const recoil=loop-([.85,1.12,2.1,2.79,4.5,4.77].filter(mark=>mark<=loop).at(-1)??-1);
    const actor={vy:air?(airborne-.5)*1250:0,cool:Math.max(0,(armor==='classic'?.175:.26)-recoil),aim:Math.max(0,.52-recoil)};
    c.clearRect(0,0,w,h);
    const scale=Math.min(w/126,h/112);
    const cx=w*.5,cy=h*.64;
    c.save();c.translate(cx,cy);c.scale(scale,scale);
    Art.oval(c,0,30,31,3,'#00051e8c',null);
    const climb=air?Math.sin(airborne*Math.PI)*11:0;
    if (dash) {
      c.save();c.globalAlpha=.35;
      render(c,-12,0,1,t,pose,armor,actor);
      c.restore();
    }
    render(c,0,-climb,1,t,pose,armor,actor);
    if(recoil<.14) {
      const x=45+recoil*160;
      Art.line(c,[[x,-9-climb],[x+12,-9-climb]],armor==='prism'?'#ffc245':'#81ffd9',4.7);
      Art.line(c,[[x,-9-climb],[x+12,-9-climb]],'#fff',1.5);
    }
    c.restore();
  }
  function install(){
    const dialog=document.getElementById('armory');
    const canvases=[...dialog.querySelectorAll('[data-armor-preview]')];
    let raf=0,last=0;
    function update(now){
      raf=0;
      if(!dialog.open || !dialog.classList.contains('testing-suits'))return;
      if(!last || now-last>1000/28) {
        last=now;
        for(const canvas of canvases)preview(canvas,canvas.dataset.armorPreview,reduced?0:now/1000);
      }
      if(!reduced)raf=requestAnimationFrame(update);
    }
    const toggle=document.getElementById('suit-demo');
    toggle.onclick=()=>{
      const testing=dialog.classList.toggle('testing-suits');
      toggle.setAttribute('aria-pressed',String(testing));
      toggle.textContent=testing?'Show portraits':'Preview moves';
      if(raf)cancelAnimationFrame(raf);
      last=0;
      if(testing)update(performance.now());
    };
    dialog.addEventListener('close',()=>{
      if(raf)cancelAnimationFrame(raf);
      raf=0;last=0;
    });
    new MutationObserver(()=>{if(dialog.open&&dialog.classList.contains('testing-suits')&&!raf)update(performance.now())})
      .observe(dialog,{attributes:true,attributeFilter:['open']});
  }
  document.addEventListener('DOMContentLoaded',install,{once:true});
  return {render,preview,prepare};
})();

