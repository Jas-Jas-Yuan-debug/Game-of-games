'use strict';

const Goldminer = (() => {
  const jade = '#6fffe0', gold = '#ffce72', ink = '#12202b';
  const farewell = 'I’ll see you in Q3 for the next version of Barra-Man!';
  const exitDuration = 6.4;
  const design = {
    id:'mrhu', ultimate:true, secret:true, name:'Mr. Hu', type:'Rocks & minerals',
    color:gold, icon:'◆', width:90, height:145, maxHp:480, speed:102, gait:'step',
    frenzy:'Prism Rider', cadence:{normal:3.45, frenzy:4.95, followup:2.35},
    desc:'The Goldminer has brought his haul claw and his museum collection.',
    tip:'When the claw spins, stop firing! Jump over returned shots or dash behind Mr. Hu. Fire when his guard drops. Watch out for his summons and grabs.',
    q:'Which pair names a rock first and then a mineral found in that rock?',
    answers:['Quartz and granite','Granite and quartz','Granite and basalt'], correct:1,
    fact:'A rock can contain several different minerals. Look for a rock first.',
    explain:'Granite is a rock that often contains quartz, feldspar and mica. Quartz is a mineral.',
    moves:[
      ['Granite Skip',()=>toss('granite',20,0,1)],
      ['Amethyst Fan',()=>[-.25,0,.25].forEach(a=>toss('amethyst',15,a))],
      ['Quartz Shower',()=>shower('quartz',3,126)],
      ['Basalt Barrage',()=>[0,.38,.76].forEach((delay,i)=>toss('basalt',17,i===1?-.21:0,0,delay))],
      ['Pyrite Ricochet',()=>toss('pyrite',21,-.27,3)],
      ['Diamond Crossfire',()=>[-1,1].forEach(side=>crossfire(side))],
      ['Goldminer Swing',()=>swing(false)],
      ['Double Pendulum',()=>swing(true)],
      ['Pyramid Awakening',()=>Monuments.summon('pyramid')],
      ['Stonehenge Falls',()=>Monuments.summon('stonehenge')],
      ['Petra Steps',()=>[0,1,2].forEach(i=>summon('petra',player.x+(player.x<480?1:-1)*i*125,94,88,.87+i*.34))],
      ['Rushmore Awakens',()=>Monuments.summon('rushmore')]
    ],
    skill:{name:'Crystal Vault',cool:9,desc:'Raise a geode around the boss. It shatters after one second and restores 8 HP.',
      cast({target,effect}) {
        effect('vault',target.x,target.y,92,1.55);
      }}
  };

  const quiz = {
    name:'Haul Claw', firstAt:4.3, warning:1.05,
    questions:[
      {prompt:'Which rock forms when lava cools quickly at the surface?',
       answers:['Basalt','Marble','Sandstone'],hint:'Look for an igneous rock.',
       explain:'Basalt forms from cooling lava. Its crystals are usually tiny.'},
      {prompt:'What does the Mohs scale measure?',
       answers:['Resistance to scratching','Color in sunlight','Weight'],
       hint:'Think about what a diamond can do to glass.',explain:'Harder minerals can scratch softer minerals.'},
      {prompt:'Which rock can form when sand grains are pressed and cemented together?',
       answers:['Sandstone','Granite','Slate'],hint:'The grains give this sedimentary rock its name.',
       explain:'Sandstone forms when grains of sand become stuck together.'},
      {prompt:'Heat and pressure change limestone into which rock?',
       answers:['Marble','Pumice','Shale'],hint:'Think about a metamorphic rock used for statues.',
       explain:'In marble, the mineral grains in limestone have recrystallized.'},
      {prompt:'You rub a mineral on unglazed porcelain. What is the color of its powder called?',
       answers:['Streak','Luster','Cleavage'],hint:'Look at the line left on the tile.',
       explain:'A mineral’s streak can be different from its surface color.'},
      {prompt:'Which specimen is a purple variety of quartz?',
       answers:['Amethyst','Pyrite','Magnetite'],hint:'Look for the purple crystals from the fight.',
       explain:'Amethyst is quartz with a purple color.'}
    ]
  };
  const review = [
    {prompt:'Which observation is the best clue that a rock formed from sediment?',
     answers:['It contains layers of cemented sand grains','It formed from cooling lava','Its minerals changed under heat and pressure'],
     explain:'Sand is sediment. Layers of sand can become sandstone.'},
    {prompt:'Quartz scratches a sample of calcite. Which mineral is harder?',
     answers:['Quartz','Calcite','Both have the same hardness'],
     explain:'Quartz has a Mohs hardness of 7. Calcite has a hardness of 3.'}
  ];
  const song = {
    name:'Heart of the Geode', bpm:138, frenzyBpm:167, tonic:62, scale:[0,2,3,5,7,8,11],
    barSteps:16, beatSteps:4, voice:'glass', level:.185,
    chords:[0,5,3,4,0,3,5,4],
    melody:[
      [[0,0,2],[3,4,2],[6,7,3],[10,6,1],[12,4,3]],
      [[0,5,3],[4,9,1],[6,8,2],[10,7,2],[13,5,2]],
      [[0,3,2],[3,5,2],[6,7,2],[8,10,2],[12,9,3]],
      [[0,8,2],[3,6,2],[6,4,3],[10,3,2],[12,-1,3]],
      [[0,7,2],[2,9,2],[4,11,3],[8,14,3],[12,11,2],[14,9,2]],
      [[0,10,2],[3,12,2],[6,14,2],[8,12,2],[10,10,2],[12,7,3]],
      [[0,12,2],[2,11,2],[4,9,2],[6,7,2],[8,5,2],[11,7,1],[12,9,2]],
      [[0,8,2],[3,6,2],[6,4,2],[8,6,2],[10,7,2],[12,6,3]]
    ],
    backing:[
      {voice:'round',octave:-24,level:.24,notes:[[0,0,3],[4,4,2],[7,0,2],[10,4,2],[12,0,3]]},
      {voice:'bell',octave:-12,level:.12,notes:[[2,2,2],[6,4,2],[10,7,2],[14,4,2]]},
      {voice:'pulse',octave:0,level:.07,refrain:true,notes:[[0,4,1],[3,7,1],[8,4,1],[11,7,1]]}
    ],
    drums:[[0,'kick',.8],[2,'hat',.56],[4,'snare',.61],[6,'jingle',.55],[8,'kick',.72],[11,'kick',.6],[12,'snare',.7],[14,'hat',.6]]
  };

  let art;
  function prepare() {
    Monuments.prepare();
    if (art) return art;
    art = {};
    for (const key of ['mrhu','hu-poses','hu-steps','rider-poses','rider-steps','rider-stunts',
      'prism-change','prism-cavern','christmas-miner-cheer',
      'granite','quartz','amethyst','pyrite','basalt','diamond','model-pyramid','model-petra','model-stonehenge']) {
      const image = new Image();
      image.src = WinterArt.imagePath(key);
      art[key] = image;
    }
    return art;
  }

  function picture(c,key,x,y,w,h=w) {
    const image=art[key];
    if (image?.naturalWidth) c.drawImage(image,x-w/2,y-h/2,w,h);
  }

  function cavern() {
    const image=art?.['prism-cavern'];
    return image?.naturalWidth ? image : null;
  }

  function aim() {
    boss.dir = player.x<boss.x ? -1 : 1;
    return {x:boss.x+boss.dir*46,y:boss.y-34};
  }
  function projectile(key,x,y,vx,vy,r,warn,extra={}) {
    telegraph('geology',x,y,warn,3.6,{key,vx,vy,r,...extra});
  }
  function toss(key,r,offset,bounces=0,delay=0) {
    const {x,y}=aim();
    const angle=Math.atan2(player.y-12-y,player.x-x)+offset;
    const speed=boss.frenzy?435:350;
    projectile(key,x,y,speed*Math.cos(angle),speed*Math.sin(angle)-(bounces?135:0),
      r,.76+delay,{bounces,gravity:bounces?610:0});
  }
  function shower(key,count,spacing) {
    const center=clamp(player.x,spacing+38,922-spacing);
    for (let i=0;i<count;i++) {
      projectile(key,center+(i-1)*spacing,117,0,242,18,.72+i*.19,{gravity:550});
    }
  }
  function crossfire(side) {
    const x=side<0?32:928;
    const y=side<0?225:320;
    const angle=Math.atan2(player.y-10-y,player.x-x);
    projectile('diamond',x,y,370*Math.cos(angle),370*Math.sin(angle),16,side<0 ? .8 : 1.18);
  }
  function summon(name,x,width,height,warn) {
    telegraph('geology',clamp(x,width/2,960-width/2),FLOOR,warn,1.22,
      {key:'model-'+name,width,height,structure:true});
  }
  function rise(h) {
    return clamp(Math.min(-h.warn/.23,h.life/.32),0,1);
  }
  function updateHazard(h,dt,activated) {
    if (h.structure) {
      if (activated) burst(h.x,FLOOR-6,gold,18,194);
      const dx=Math.abs(player.x-h.x);
      const slope=h.key==='model-pyramid'?clamp(1-(dx-11)/(h.width/2),0,1):1;
      if (!h.hit && player.inv<=0 && dx<h.width*.46+11 && player.y+23>FLOOR-h.height*rise(h)*slope) {
        h.hit=true;
        hurt(16);
      }
      return;
    }
    h.vy+=(h.gravity||0)*dt;
    h.x+=h.vx*dt;
    h.y+=h.vy*dt;
    if (h.y+h.r>=FLOOR) {
      burst(h.x,FLOOR-2,gold,7,90);
      if (!h.bounces) { h.life=0; return; }
      h.bounces--;
      h.y=FLOOR-h.r;
      h.vy=-235;
    }
    if (player.inv<=0 && Math.hypot(player.x-h.x,player.y-10-h.y)<h.r+19) {
      hurt(14);
      h.life=0;
    }
  }
  // Seals stay on the ground beneath each landmark. Their outline doubles
  // as the warning for the horizontal extent of the eruption.
  function seal(c,h,t) {
    const w=h.width*.54;
    c.save();c.translate(h.x,FLOOR-4);c.scale(w,w*.16);
    c.rotate(reduced?0:t*1.4);
    const point=(i,r)=>[r*Math.cos(i*Math.PI/6),r*Math.sin(i*Math.PI/6)];
    const color=h.warn>0?gold:jade;
    Art.oval(c,0,0,1,1,'#36185275',color,.045);
    Art.oval(c,0,0,.8,.8,'#ffc44424',color,.027);
    for(let i=0;i<12;i++) {
      Art.line(c,[point(i,.88),point(i,1.06)],'#ffe6be',.04);
      if(i%2===0)Art.line(c,[point(i,1),point(i+4,1)],color,.027);
    }
    c.restore();
    if (!reduced && h.warn<=0 && h.warn>-.49) {
      const p=-h.warn/.49;
      for(let i=-4;i<=4;i++){
        const x=h.x+i*w*.26*(1+p);
        const y=FLOOR-Math.sin(p*Math.PI)*(42+(i*i%6)*12);
        WinterArt.crystal(c,x,y,7-p*5,i%2?jade:gold);
      }
    }
  }
  const oreColor={granite:'#ffb17b',amethyst:'#cd72ff',quartz:'#b5faff',basalt:'#ff633b',pyrite:'#ffc227',diamond:'#38deff'};
  function trail(c,h) {
    const color=oreColor[h.key]||gold;
    c.save();c.translate(h.x,h.y);c.rotate(Math.atan2(h.vy,h.vx));
    const r=h.r,tail=Math.min(107,Math.hypot(h.vx,h.vy)*.26);
    const flame=c.createLinearGradient(-tail,0,0,0);
    flame.addColorStop(0,color+'00');flame.addColorStop(.68,color+'88');flame.addColorStop(1,'#fff6e7');
    Art.poly(c,[[-tail,0],[-r,-.84*r],[0,-r],[0,r],[-r,r*.84]],flame,null);
    for(let i=0;i<4;i++) {
      const p=(h.life*4+i*.25)%1;
      const d=(i%2?1:-1)*r*(.8+.34*p);
      Art.line(c,[[-tail*p,d],[-tail*p-16,d*1.13]],color+'ba',1.8);
    }
    Art.glow(c,0,0,r*2.2,color);
    c.restore();
  }
  function drawHazard(c,h,t) {
    c.save();
    if (h.structure) {
      const warn=h.warn>0;
      const w=h.width, height=h.height, x=h.x;
      seal(c,h,t);
      if (warn) {
        c.globalAlpha=.18+.37*(1-h.warn/h.maxWarn);
        const beacon=c.createLinearGradient(0,FLOOR-height,0,FLOOR);
        beacon.addColorStop(0,'#ffc05100');beacon.addColorStop(1,'#ffc051bd');
        c.fillStyle=beacon;
        c.fillRect(x-w/2,FLOOR-height,w,height);
      }
      c.beginPath(); c.rect(0,80,960,FLOOR-80); c.clip();
      const bottom=FLOOR+(warn?0:height*(1-rise(h)));
      const size=h.key==='model-pyramid'?height*1.33:height*1.08;
      picture(c,h.key,x,bottom-height/2,w,size);
      if (warn) {
        c.globalAlpha=1;
        for(const dx of [-21,0,21]) {
          Art.line(c,[[x+dx-6,FLOOR-16],[x+dx,FLOOR-25],[x+dx+6,FLOOR-16]],gold,3);
        }
      }
    } else {
      if (h.warn>0) {
        c.setLineDash([7,7]);
        const path=[];
        for (let i=0;i<=20;i++) {
          const s=i*.05;
          const y=h.y+h.vy*s+(h.gravity||0)*s*s/2;
          path.push([h.x+h.vx*s,Math.min(y,FLOOR)]);
          if (y>=FLOOR) break;
        }
        Art.line(c,path,'#ffdd95cf',2);
        c.setLineDash([]);
        Art.oval(c,h.x,h.y,h.r+4,h.r+4,'#162035aa',gold,2);
      } else if (!reduced) {
        trail(c,h);
      }
      c.translate(h.x,h.y);
      if (!reduced) c.rotate(t*3);
      picture(c,h.key,0,0,h.r*2.3);
    }
    c.restore();
  }

  // Each pass follows a circular arc. The pivot and the two end angles
  // are fixed when the warning appears so the player can dodge the sweep.
  function swing(back) {
    const dir=player.x<boss.x?-1:1;
    const end=clamp(player.x+dir*105,70,890);
    const anchor=(boss.x+end)/2;
    const span=Math.abs(boss.x-end)/2;
    const length=Math.max(back?274:315,span+18);
    const angle=Math.asin(span/length);
    boss.swing={anchor,top:FLOOR-design.height/2-length,angle,length,dir,age:0,
      back,wind:.65,pass:boss.frenzy ? (back ? .54 : .69) : (back ? .84 : 1.1)};
    boss.dir=dir;
  }
  function arc(s,p) {
    const a=-s.dir*s.angle*Math.cos(Math.PI*p);
    return {x:s.anchor+Math.sin(a)*s.length,y:s.top+Math.cos(a)*s.length};
  }
  function swingFrame(s){
    const total=s.back?2:1;
    const travel=clamp((s.age-s.wind)/s.pass,0,total);
    const returning=travel>1;
    const p=returning?2-travel:travel;
    return {p,travel,dir:returning?-s.dir:s.dir,
      after:s.age-s.wind-total*s.pass,kick:p>.09&&p<.91};
  }
  function kickContact(s,dt,travel){
    // Sweep only the active part of this pass. At the reversal the leading
    // foot changes sides, so never connect it to the previous pass.
    const pass=travel>1?1:0,dir=pass?-s.dir:s.dir;
    const start=Math.max(.09,travel-pass-dt/s.pass),end=Math.min(.91,travel-pass);
    if(start>end||player.inv>0)return;
    const steps=Math.max(1,Math.ceil((end-start)*s.length*s.angle*Math.PI/18));
    for(let i=0;i<=steps;i++){
      const q=start+(end-start)*i/steps,pt=arc(s,pass?1-q:q);
      if(Math.abs(player.x-pt.x-dir*55)<48&&Math.abs(player.y-pt.y-29)<39){
        hurt(17);
        if(!reduced){
          ring(player.x,player.y-11,gold);
          burst(player.x,player.y-11,pass?red:blue,16,305);
        }
        break;
      }
    }
  }
  // A defensive reaction between moves, independent of the attack deck.
  // Face one direction for the whole sweep, so players can get behind it.
  function noteShot(shot) {
    if (boss.guard || (boss.x-shot.origin)*shot.vx<=0) return;
    boss.volley=time-(boss.lastFire??-10)<.55 ? (boss.volley||0)+1 : 1;
    boss.lastFire=time;
  }
  function guardStep(dt) {
    const g=boss.guard;
    if(g){
      const was=g.age;
      g.age+=dt;
      if(was<g.wind && g.age>=g.wind) Chiptune.clasp('rail',64);
      if(g.age>=g.end+g.recover){
        boss.guard=null;
        boss.guardReady=time+(boss.frenzy?5.8:7.5);
        attackTimer=Math.max(attackTimer,.35);
        grabTimer=Math.max(grabTimer,.55);
      }
      return true;
    }
    if(time<(boss.guardReady||0)||!(boss.volley>=3)||time-boss.lastFire>.45 ||
       boss.action||boss.grab||bossSurge()||boss.landing>0||followupDelay!==null ||
       Math.abs(player.x-boss.x)<132||!shots.some(s=>(boss.x-(s.origin??s.x))*s.vx>0))return false;
    boss.dir=towardPlayer();
    const wind=boss.frenzy?.63:.83;
    boss.guard={age:0,wind,end:wind+(boss.frenzy?1.48:1.22),recover:.58,hits:0};
    boss.volley=0;
    moveTextTime=0;
    Chiptune.clasp('tick',54);
    return true;
  }

  const mirrorX=25, mirrorRX=81, mirrorRY=76;
  function intercept(shot,dt) {
    const g=boss.guard;
    if(!g || g.age<g.wind || g.age>=g.end || shot.vx*boss.dir>=0)return false;
    // Sweep from the shooter's center on frame one, even for Aurora lasers.
    const from=((shot.origin??shot.x)-boss.x)*boss.dir;
    const dy=(shot.y-boss.y)/mirrorRY;
    if(from<=0 || Math.abs(dy)>1)return false;
    const wall=mirrorX+mirrorRX*Math.sqrt(1-dy*dy);
    if((shot.x+shot.vx*dt-boss.x)*boss.dir>wall+shot.r)return false;
    const x=boss.x+boss.dir*Math.min(wall,from), y=shot.y;
    const dx=player.x-x,dyAim=player.y-10-y;
    // Snapshot aim once. A jump or dash after the flash evades the return.
    const angle=dx*boss.dir>0 ? Math.atan2(dyAim,dx) : (boss.dir>0?0:Math.PI);
    const speed=(boss.frenzy?505:430)+(shot.laser?65:0);
    telegraph('return',x,y,.15,2.6,{
      vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,
      r:shot.laser?9:7,laser:!!shot.laser,dir:boss.dir,
      color:shot.laser?'#ff619e':'#ff7345'
    });
    g.hits++;
    g.hitAt=g.age;g.hitY=shot.y-boss.y;g.hitX=(x-boss.x)*boss.dir;
    burst(x,y,shot.laser?jade:gold,6,215);
    Chiptune.clasp('tick',[74,78,81,86][(g.hits-1)%4]);
    return true;
  }
  function moveReturn(h,dt) {
    const step=Math.min(dt,-h.warn);
    const dx=h.vx*step,dy=h.vy*step;
    const u=clamp(((player.x-h.x)*dx+(player.y-11-h.y)*dy)/(dx*dx+dy*dy||1),0,1);
    if (Math.abs(player.x-h.x-dx*u)<14+h.r && Math.abs(player.y-11-h.y-dy*u)<21+h.r){
      if(player.inv<=0)hurt(h.laser?11:9);
      h.life=0;
    }
    h.x+=dx;h.y+=dy;
  }
  function drawReturn(c,h){
    const d=h.laser?65:37,r=h.r;
    c.save();c.translate(h.x,h.y);c.rotate(Math.atan2(h.vy,h.vx));
    if(h.warn>0){
      const f=1-h.warn/h.maxWarn;
      Art.line(c,[[0,0],[42+f*25,0]],'#fff4d8',2);
      Art.line(c,[[39,-6],[49,0],[39,6]],h.color,4);
      Art.oval(c,0,0,r+8-6*f,r+8-6*f,ink,h.color,3);
      if(!reduced)flare(c,0,0,30*(1-f)+14,gold);
    }else{
      Art.poly(c,[[-d-14,0],[-10,-r],[4,0],[-10,r]],h.color+'a3',null);
      if(!leanFX)Art.glow(c,-4,0,r*2.8,h.color);
      Art.line(c,[[-d*.78,0],[2,0]],'#ffeb9e',h.laser?5:3);
      for(let j=1;j<=2;j++){
        const x=-j*11;
        Art.line(c,[[x-5,-r],[x,0],[x-5,r]],h.color,2);
      }
    }
    Art.poly(c,[[r+4,0],[-3,-r-2],[-r,0],[-3,r+2]],h.color,ink,2);
    Art.poly(c,[[r,0],[-3,-r*.56],[-5,0],[-3,r*.56]],'#fff9da',null);
    c.restore();
  }

  // A forged, articulated pair of jaws. The handle pivots about the wrist.
  function guardClaw(c,angle,q,tint,flash,reach){
    c.save();c.rotate(angle);
    const span=Math.max(12,reach-24);
    Art.line(c,[[0,0],[span,0]],'#161226',10);
    Art.line(c,[[0,0],[span,0]],gold,5);
    Art.line(c,[[2,-1],[span,-1]],'#fff7cf',1.5);
    for(let j=8;j<span-6;j+=7)Art.line(c,[[j,-3],[j+2,3]],'#945221',2);
    c.translate(span,0);
    for(const side of [-1,1]){
      c.save();c.scale(1,side);
      c.rotate(.18*(1-q)-flash*.16);
      Art.poly(c,[[-5,2],[2,-10],[16,-20],[28,-19],[40,-6],[26,-11],[19,-10],[7,1]],'#a55223','#150e21',3);
      Art.poly(c,[[0,-4],[4,-10],[17,-18],[28,-17],[39,-7],[27,-12],[18,-13],[8,-5]],gold,null);
      Art.line(c,[[7,-12],[18,-19],[28,-18],[39,-7]],'#fff2c5',2);
      Art.poly(c,[[12,-8],[21,-12],[31,-9],[23,-5]],tint,ink,1.3);
      Art.oval(c,5,-7,3,3,'#ffe6a0',ink,1.5);
      c.restore();
    }
    Art.oval(c,0,0,11,11,gold,ink,2.5);
    Art.oval(c,0,0,7,7,tint,ink,2);
    Art.poly(c,[[-4,0],[0,-6],[4,0],[0,6]],'#fffce2',null);
    c.restore();
  }
  function drawGuard(c,state,armored) {
    const g=state.guard, wind=g.age<g.wind, open=g.age>=g.end;
    const load=ease(ramp(g.age,0,g.wind));
    const q=ramp(g.age,g.wind,g.end),finish=ease(ramp(g.age,g.end,g.end+g.recover));
    const flash=Math.max(0,1-(g.age-(g.hitAt??-1))/.15);
    const tint=armored?blue:jade, edge=armored?red:gold;
    const turns=q*(armored?4:3);
    const a=wind?-.25-load*1.05:open?(armored?-1:1)*1.30*(1-finish)+finish*.62:
      -Math.cos(turns*Math.PI)*1.30;
    const angle=reduced?(wind?-.82:open?.54:0):a;
    const pose=wind?(load<.22?4:5):open?(finish<.7?7:4):6;
    const wrist=armored?[[25,-10],[31,-12],[64,-24],[20,-8]]:[[28,-22],[43,-14],[66,-27],[31,-9]];
    const [wx,wy]=wrist[pose-4];
    const lean=reduced?0:wind?-.08*load:open?-.065*(1-finish):.05*Math.sin(turns*Math.PI);
    miner(c,armored,pose,state.x,state.y+design.height/2,state.dir,1,lean);
    c.save();c.translate(state.x,state.y);c.scale(state.dir,1);
    const point=(v,k=1)=>[mirrorX+mirrorRX*Math.cos(v)*k,mirrorRY*Math.sin(v)*k];
    const band=(lo,hi,k,col,width)=>{
      c.beginPath();c.ellipse(mirrorX,0,mirrorRX*k,mirrorRY*k,0,lo,hi);
      c.strokeStyle=col;c.lineWidth=width;c.stroke();
    };
    const bottom=Math.PI*.49;
    if(wind){
      c.setLineDash([7,6]);band(-bottom,bottom,1,gold+'9e',2);c.setLineDash([]);
      band(-bottom,-bottom+2*bottom*load,1,gold,3);
      if(!leanFX)for(let j=-2;j<=2;j++){
        const v=j*.54;
        Art.line(c,[point(v,1.38-load*.3),point(v,1.22-load*.29)],'#ffebbd',2);
      }
    }else if(!open){
      c.beginPath();c.ellipse(mirrorX,0,mirrorRX,mirrorRY,0,-bottom,bottom);
      c.fillStyle=tint+'21';c.fill();
      band(-bottom,bottom,1,ink,9);
      band(-bottom,bottom,1,tint,5);
      band(-bottom,bottom,.99,'#faffff',1.6);
      if(!leanFX)band(-bottom,bottom,1.09,tint+'80',1.7);
      for(let i=-2;i<=2;i++){
        const v=i*.58;
        Art.line(c,[point(v-.08,1.14),point(v,1.22),point(v+.08,1.14)],edge,3);
      }
      if(!reduced){
        // Taper the wake into the previous part of the same swing.
        const side=Math.floor(turns)%2?1:-1;
        const prev=clamp(a+side*1.52,-1.30,1.30);
        const steps=leanFX?8:16,outer=[],inner=[];
        for(let i=0;i<=steps;i++){
          const f=i/steps,v=prev+(a-prev)*f;
          outer.push(point(v,1+f*.24));inner.push(point(v,1-f*.16));
        }
        Art.poly(c,outer.concat(inner.reverse()),edge+'bb',null);
        Art.line(c,outer,'#fffadd',2.4);
        if(!leanFX)Art.line(c,inner,tint,2);
      }
      if(flash>0){
        const px=g.hitX,py=g.hitY;
        Art.oval(c,px,py,21-14*flash,21-14*flash,'#ffffff00',gold,2);
        if(!reduced)flare(c,px,py,44*flash,'#fffad4');
      }
    }
    // Position the claw on the sweep and join it back to the glove.
    const [tx,ty]=point(angle,wind?.55+.45*load:open?1-.68*finish:1);
    const hx=wx*Math.cos(lean)+(72.5-wy)*Math.sin(lean);
    const hy=72.5+wx*Math.sin(lean)+(wy-72.5)*Math.cos(lean);
    const theta=Math.atan2(ty-hy,tx-hx);
    const reach=Math.hypot(tx-hx,ty-hy);
    c.translate(hx,hy);
    guardClaw(c,theta,q,tint,flash,reach);
    Art.oval(c,0,0,5.5,5.5,'#493233',gold,1.5);
    Art.oval(c,0,0,2.6,2.6,tint,null);
    c.restore();
  }
  function guardHUD(c,g){
    const wind=g.age<g.wind,open=g.age>=g.end;
    const col=wind?gold:open?jade:'#ff667c';
    const left=wind?g.wind-g.age:open?g.end+g.recover-g.age:g.end-g.age;
    const ratio=left/(wind?g.wind:open?g.recover:g.end-g.wind);
    c.save();c.textAlign='center';
    Art.poly(c,[[300,5],[677,5],[659,75],[282,75]],'#161626',col,2);
    c.fillStyle='#fff9e7';c.font='italic 1000 21px system-ui';
    c.fillText(wind?'HAUL DEFLECT':open?'GUARD DOWN':g.hits?'DEFLECT  × '+g.hits:'DEFLECT',480,30);
    c.font='bold 14px system-ui';c.fillStyle=col;
    c.fillText((wind?'STOP FIRING':open?'FIRE NOW':'DODGE RETURN SHOTS')+'   /   '+(Math.ceil(left*10)/10).toFixed(1)+'s',480,53);
    c.fillStyle='#3c3541';c.fillRect(327,62,306,5);
    c.fillStyle=col;c.fillRect(327,62,306*ratio,5);c.restore();
  }

  function move(dt) {
    if(!((boss.plan?.height||0)>0 && boss.plan.locked) && guardStep(dt)){Footwork.interrupt(boss);boss.counterStep=true;return;}
    const s=boss.swing;
    if (s) {
      s.age+=dt;
      const {p,travel,dir,after}=swingFrame(s);
      const point=arc(s,p);
      const rise=clamp(Math.min((s.age-.14)/(s.wind-.14),1-after/.32),0,1);
      const lift=rise*rise*(3-2*rise);
      boss.dir=dir;
      boss.x=point.x;
      boss.y=FLOOR-design.height/2+(point.y-FLOOR+design.height/2)*lift;
      if (boss.frenzy) kickContact(s,dt,travel);
      if (after>=.32) {
        boss.swing=null;
        boss.landing=.23;
        if (!reduced) burst(boss.x,FLOOR-3,boss.frenzy?jade:gold,12,146);
      }
      return;
    }
    if (boss.landing>0) {
      boss.landing=Math.max(0,boss.landing-dt);
      return;
    }
    if (boss.action) return;
    Footwork.step(boss,dt);
  }

  function launchGrab() {
    const dir=player.x<boss.x?-1:1;
    const grab={artId:design.id,source:boss,dir,phase:'windup',age:0,duration:quiz.warning,
      x:boss.x+dir*29,y:boss.y+9,grip:{heroY:-10,tolerance:34},color:gold};
    grab.startX=grab.x; grab.startY=grab.y;
    grab.endX=clamp(player.x+dir*48,20,940);
    grab.endY=player.y-10;
    boss.grab=grab;
    boss.action=null;
    boss.dir=dir;
    grabTimer=boss.frenzy?8.5:9.6;
    attackTimer=Math.max(attackTimer,2.7);
    moveText='Haul Claw · Jump or dodge!';
    moveTextTime=1.4;
    return grab;
  }
  function advanceGrab(grab,dt) {
    grab.age+=dt;
    if (grab.phase==='windup' && grab.age>=grab.duration) {
      grab.phase='lunge'; grab.age=0;
      grab.duration=Math.max(.22,Math.hypot(grab.endX-grab.x,grab.endY-grab.y)/1010);
    } else if (grab.phase==='lunge') {
      const last={x:grab.x,y:grab.y};
      const p=Math.min(1,grab.age/grab.duration);
      grab.x=grab.startX+(grab.endX-grab.startX)*p;
      grab.y=grab.startY+(grab.endY-grab.startY)*p;
      if (player.grabGuard<=0 && playerInGrip(grab,last,grab)) {
        grab.phase='reel';
        grab.age=0;
        grab.fromX=player.x; grab.fromY=player.y;
        grab.toX=player.x+(boss.x-player.x)*.52;
        grab.duration=reduced ? .12 : .46;
        return false;
      }
      if (p===1) recoverFromGrab(grab);
    } else if (grab.phase==='reel') {
      const p=Math.min(1,grab.age/grab.duration);
      player.x=grab.fromX+(grab.toX-grab.fromX)*p*p*(3-2*p);
      player.y=grab.fromY+(421-grab.fromY)*p-(reduced?0:26*Math.sin(Math.PI*p));
      grab.x=player.x; grab.y=player.y-10;
      if (p===1) return true;
    } else if (grab.phase==='recover') {
      const p=Math.min(1,dt/Math.max(dt,grab.duration-grab.age+dt));
      grab.x+=(grab.startX-grab.x)*p;
      grab.y+=(grab.startY-grab.y)*p;
      if (grab.age>=grab.duration) boss.grab=null;
    }
    return false;
  }
  function latch(grab) {
    grab.phase='hold';
    grab.x=player.x; grab.y=player.y-10;
    player.vy=player.dash=player.knockback=player.glide=player.slashPose=0;
    player.trail=[];
    player.dir=-grab.dir;
  }

  // Brass twin jaws adapted from Geography Goldminer's canvas claw.
  function cable(c,x,y,tx,ty,closed=false) {
    c.save();
    const angle=Math.atan2(ty-y,tx-x);
    const tip=[tx-15*Math.cos(angle),ty-15*Math.sin(angle)];
    Art.line(c,[[x,y],tip],'#171625',7);
    Art.line(c,[[x,y],tip],gold,3.5);
    c.translate(...tip); c.rotate(angle-Math.PI/2);
    const jaw=closed?18:26;
    for (const side of [-1,1]) {
      const points=[[side*4,0],[side*16,7],[side*jaw,21],[side*(jaw-7),34]];
      Art.line(c,points,'#221b26',9);
      Art.line(c,points,'#f2cb84',5.25);
    }
    Art.oval(c,0,0,9,9,gold,ink,3);
    Art.oval(c,0,0,4,4,jade,ink);
    c.restore();
  }
  // Each atlas frame has an independent hip x and boot baseline. The
  // walking clock measures distance, so a stationary miner never cycles.
  const frames = {
    'hu-poses':     [[170,311],[163,310],[166,309],[158,309],[164,315],[148,316],[134,311],[158,313]],
    'hu-steps':     [[160,403],[157,403],[158,404],[155,403]],
    'rider-poses':  [[165,281],[162,284],[160,281],[157,283],[155,292],[153,291],[154,290],[154,291]],
    'rider-steps':  [[169,398],[165,398],[165,398],[163,398]],
    'rider-stunts': [[196,360],[195,312],[167,290],[195,372]]
  };
  const walk = [0,8,1,3,2,10,11,9];
  const scales = {'hu-poses':.478,'hu-steps':.38,'rider-poses':.558,'rider-steps':.4,'rider-stunts':.432};
  function miner(c,armored,pose,x,feet,dir,scale=1,lean=0) {
    const key=pose>=12?'rider-stunts':(armored?'rider':'hu')+(pose>=8?'-steps':'-poses');
    const id=pose>=8?pose%4:pose;
    const im=art[key];
    const cols=pose>=12?2:4;
    const [ax,ay]=frames[key][id];
    c.save(); c.translate(x,feet); c.scale(dir,1); c.rotate(lean);
    if (im?.naturalWidth) {
      const w=im.naturalWidth/cols, h=im.naturalHeight/(pose>=8 && pose<12?1:2);
      const k=scales[key]*scale;
      c.drawImage(im,(id%cols)*w,Math.floor(id/cols)*h,w,h,-ax*k,-ay*k,w*k,h*k);
    } else picture(c,'mrhu',0,-72*scale,145*scale);
    c.restore();
  }
  // Reconstruct the wake from the pendulum clock. It has the same length
  // at 30 and 60 fps and never jumps across the turn of a twin kick.
  function kickWake(c,s,pass) {
    const elapsed=s.age-s.wind-pass*s.pass;
    const duration=.21;
    const head=Math.min(.91,elapsed/s.pass);
    const tail=Math.max(.09,(elapsed-duration)/s.pass);
    if(head<=tail)return;
    const dir=pass?-s.dir:s.dir;
    const fade=clamp(1-(elapsed-.91*s.pass)/duration,0,1);
    const pos=q=>arc(s,pass?1-q:q);
    const from=pos(tail),to=pos(head);
    const main=pass?red:blue,edge=pass?blue:red;
    c.save();
    const opacity=c.globalAlpha*fade;
    for(let i=1;i<=3;i+=leanFX?2:1){
      const q=head-(head-tail)*i/4,pt=pos(q);
      c.globalAlpha=opacity*(.34-i*.08);
      miner(c,true,14,pt.x,pt.y+42,dir);
    }
    c.globalAlpha=opacity;
    const points=Array.from({length:19},(_,i)=>pos(tail+(head-tail)*i/18));
    const tip=dir*64;
    for(const [height,thick,color] of [[-24,8,edge],[0,18,main],[0,4,'#fffbe3'],[17,4,gold]]){
      const g=c.createLinearGradient(from.x+tip,from.y,to.x+tip,to.y);
      g.addColorStop(0,color+'00');g.addColorStop(.54,color+'ad');g.addColorStop(1,color);
      const side=sign=>points.map((pt,i)=>[pt.x+tip,pt.y+15+(height+sign*thick)*i/18]);
      Art.poly(c,[...side(-1),...side(1).reverse()],g,null);
    }
    for(let i=2;i<17;i+=leanFX?6:3){
      const pt=points[i],sign=i%2?1:-1;
      const y=pt.y+12+sign*(20+(i*7)%22);
      Art.line(c,[[pt.x+tip-dir*21,y-sign*7],[pt.x+tip,y]],sign>0?main:edge,2.5);
      WinterArt.crystal(c,pt.x+tip,y,3+i%4,i%2?gold:jade);
    }
    c.restore();
  }
  function kickFlare(c,x,y,dir,s){
    const color=s.age>s.wind+s.pass?red:blue;
    c.save();c.translate(x+dir*79,y+9);c.scale(dir,1);
    Art.glow(c,0,0,52,color);
    if(!reduced){
      const pulse=1+.1*Math.sin(s.age*32);
      c.scale(pulse,pulse);
      for(const side of [-1,1]){
        Art.poly(c,[[20,0],[-9,side*26],[-62,side*32],[-19,side*14]],color+'bb',null);
        Art.line(c,[[-55,side*32],[-11,side*22],[17,0]],'#fffbd9',2.4);
      }
      c.beginPath();c.ellipse(-5,0,20,35,0,-1.35,1.35);
      c.strokeStyle=gold;c.lineWidth=3;c.stroke();
      flare(c,9,0,28,gold);
    }
    c.restore();
  }
  function drawBoss(c,state,t) {
    const {x,y,dir,action,grab,swing:s}=state;
    const changing=state.transform>0;
    const armored=transformed(state);
    const feet=y+design.height/2;
    const step=(state.stride||0)/13;
    let pose=4, lean=0, offset=0;
    c.save();
    if (armored && !reduced) {
      Art.glow(c,x+dir*16,y-14,91,'#287dff');
      Art.glow(c,x-dir*24,y+6,66,'#ff374b');
      for(let i=0;i<6;i+=leanFX?2:1) {
        const a=t*1.7+i*2.4;
        WinterArt.crystal(c,x+Math.cos(a)*54,feet-6-((t*66+i*24)%140),3+i%3,i%2?jade:gold);
      }
    }
    if(state.guard){
      drawGuard(c,state,armored);
      c.restore();
      return;
    }
    if (changing) pose=armored?15:5;
    else if (s) {
      const {p,after,kick}=swingFrame(s);
      if (s.age<s.wind) {
        c.setLineDash([9,7]);
        const path=Array.from({length:33},(_,i)=>{const pt=arc(s,i/32);return [pt.x,pt.y];});
        Art.line(c,path,'#fff4b7eb',3); c.setLineDash([]);
      }
      if(armored&&!reduced){
        kickWake(c,s,0);
        if(s.back)kickWake(c,s,1);
      }
      if (armored&&kick) {
        pose=14; offset=-30;
      } else if (armored && (s.age<.17 || after>.24)) pose=12;
      else if (armored) { pose=13; offset=-9; }
      else { pose=7; lean=.15*(p-.5); }
      if (after<.25) cable(c,x+dir*(pose===13?37:pose===14?-34:24),y-(pose===13?63:pose===14?8:0),s.anchor,s.top,true);
    } else if (grab) {
      pose=grab.phase==='windup' && grab.age<.48?5:7;
      if (!reduced && grab.phase==='reel') lean=-.075*Math.sin(Math.PI*grab.age/grab.duration);
    } else if (action) {
      const dt=action.age-action.release;
      pose=dt<-.08?5:dt<.28?6:4;
      if (!reduced) lean=pose===5?-.075*Math.sin(Math.PI*action.age/action.release):pose===6?.082*Math.sin(Math.PI*(dt+.08)/.36):0;
      if (pose===6 && !reduced) {
        const hand=x+dir*69;
        Art.glow(c,hand,y-25,37,gold);
        for (let j=0;j<4;j++) Art.line(c,[[hand-dir*41,y-32+j*5],[hand+dir*18,y-31+j*2]],'#ffedabad',2);
      }
    } else if (state.landing>0) {
      pose=armored?12:4;
      const p=1-state.landing/.23;
      if (!reduced){
        Art.oval(c,x,feet,32+92*p,5+9*p,'#ffffff00',jade,3*(1-p));
        if(armored)for(const side of [-1,1]){
          const end=x+side*(30+126*p);
          Art.line(c,[[x,feet-2],[end,feet-5],[end+side*14,feet-21]],side<0?red:blue,5*(1-p));
          WinterArt.crystal(c,end,feet-8-26*Math.sin(Math.PI*p),10*(1-p),gold);
        }
      }
    } else if (state.plan?.kind==='vault' && state.plan.stage==='move') {
      pose=armored?13:7;
      if(!reduced)lean=.18*Math.sin((state.plan.age-state.plan.wind)*Math.PI*2/state.plan.run);
    } else if (state.stride>0) {
      pose=walk[Math.floor(step)%8];
      if (!reduced) {
        const f=(step%4)/4;
        lean=.017*Math.sin(step*Math.PI/2);
        for(let i=0;i<4;i++) {
          const dust=x-dir*(12+f*(27+8*i));
          Art.oval(c,dust,feet-2-11*Math.sin(f*Math.PI)*i/3,3-f*2,1.9-f,'#b5e9ffae',null);
        }
      }
    }
    miner(c,armored,pose,x,feet+offset,dir,1,lean);
    if(pose===14)kickFlare(c,x,y,dir,s);
    if (grab) {
      if (grab.phase==='windup') {
        c.setLineDash([8,6]);
        Art.line(c,[[grab.x,grab.y],[grab.endX,grab.endY]],gold,3);
        c.setLineDash([]);
        Art.oval(c,grab.endX,grab.endY,19,19,'#ed95433a',gold,2);
      }
      cable(c,x+dir*(pose===5?40:22),y-6,grab.x,grab.y,grab.phase==='hold'||grab.phase==='reel');
    }
    c.restore();
  }
  function portrait(c,grab) {
    c.fillStyle=ink; c.fillRect(0,0,360,142);
    miner(c,grab.source.frenzy,7,80,136,1,.87);
    WinterArt.hero(c,267,91,.98,0,'held',equippedArmor);
    cable(c,105,77,267,83,true);
  }
  function banner(c,top,title,subtitle) {
    c.save();
    c.fillStyle='#061928ed';
    c.beginPath(); c.roundRect(103,top,754,118,18); c.fill();
    c.strokeStyle=gold; c.lineWidth=2; c.stroke();
    c.textAlign='center'; c.fillStyle=gold; c.font='bold 22px system-ui';
    c.fillText(title,480,top+37);
    c.fillStyle='#fff8ea'; c.font='bold 30px system-ui';
    c.fillText(subtitle,480,top+83,705);
    c.restore();
  }
  // Time is normalized to the frozen battle clock. The score, armor masks and
  // body poses all stop together when the game is paused.
  const cues = [
    [.036,'rail',50], [.082,'tick',74], [.18,'snare',69], [.31,'rail',74],
    [.39,'jingle',77], [.46,'jingle',81], [.535,'kick',62], [.645,'crash',86],
    [.718,'kick',50], [.75,'rail',69], [.79,'jingle',74]
  ];
  function changeAudio(from,to) {
    for (const [time,drum,pitch] of cues) {
      if(from<=time && time<to) Chiptune.clasp(drum,pitch);
    }
  }
  function transformed(state) {
    return state.frenzy && (!(state.transform>0) || state.transform<=state.transformDuration*.465);
  }

  // Per-frame waist and floor registration inside each 512 px cell.
  const origins=[[278,235,494],[265,235,493],[237,235,493],[261,233,492],[272,223,492],[249,230,492]];
  function changePose(c,id,x,feet,k) {
    const [waist,,floor]=origins[id];
    const sheet=art['prism-change'];
    if (sheet.naturalWidth) {
      c.drawImage(sheet,id%3*512,Math.floor(id/3)*512,512,512,x-waist*k,feet-floor*k,512*k,512*k);
    } else miner(c,id>=3,[4,5,6,6,4,15][id],x,feet,1,k*3);
  }
  const ramp=(p,a,b)=>clamp((p-a)/(b-a),0,1);
  const ease=q=>q*q*(3-2*q);
  const red='#ff4159', blue='#39cdff';
  function flare(c,x,y,r,color) {
    Art.glow(c,x,y,r,color);
    Art.poly(c,[[x-r,y],[x-r*.09,y-3],[x,y-r*.38],[x+r*.09,y-3],
      [x+r,y],[x+r*.09,y+3],[x,y+r*.38],[x-r*.09,y+3]],'#fffadd',null);
  }
  function prismSeal(c,x,y,t,rad) {
    c.save(); c.translate(x,y); c.rotate(t*2);
    for(const side of [-1,1]) {
      const col=side===1?blue:red;
      c.rotate(Math.PI);
      for (let i=0;i<3;i++) {
        const a=i*Math.PI/3;
        c.beginPath();c.arc(0,0,rad,a+.045,a+Math.PI/3-.045);
        c.lineWidth=6;c.strokeStyle=col;c.stroke();
        c.beginPath();c.arc(0,0,rad-10,a+.12,a+.82);
        c.lineWidth=1.5;c.strokeStyle='#fff6da';c.stroke();
        c.save();c.rotate(a);
        Art.poly(c,[[rad-23,0],[rad,-10],[rad+22,0],[rad,10]],col,'#fffacf',1.6);
        Art.poly(c,[[rad-18,0],[rad,-6],[rad+13,0]],'#1c2554',null);
        for(let j=1;j<12;j++){
          c.rotate(Math.PI/36);
          c.fillStyle=j%3?'#fff9d478':gold;
          c.fillRect(rad+8,0,j%3?5:12,2);
        }
        c.restore();
      }
    }
    const points=Array.from({length:6},(_,i)=>[Math.cos(i*Math.PI/3)*(rad-17),Math.sin(i*Math.PI/3)*(rad-17)]);
    Art.poly(c,points,'#07194158','#ffdd93a0',2);
    for(let i=0;i<2;i++)Art.poly(c,[points[i],points[i+2],points[i+4]],'#2367ae16','#ffdd9377',1.4);
    c.restore();
  }
  function forge(c,x,y,p) {
    const bg=art['prism-cavern'];
    c.fillStyle='#07122b'; c.fillRect(0,0,960,540);
    if(bg.naturalWidth)c.drawImage(bg,0,0,960,540);
    c.fillStyle='#020722a8'; c.fillRect(0,0,960,540);
    Art.glow(c,x-128,y,324,red); Art.glow(c,x+128,y,324,blue);
    const time=reduced?0:p;
    const blast=Math.sin(Math.PI*ramp(time,.535,.69));
    prismSeal(c,x,y,time,186+blast*80);
    if(reduced) return;
    for(let i=0;i<55;i++) {
      const a=i*2.4;
      const d=75+((i*91+time*610)%460);
      const dx=Math.cos(a),dy=Math.sin(a);
      const len=26+blast*155;
      const color=dx>0?blue:red;
      Art.line(c,[[x+dx*d,y+dy*d],[x+dx*(d+len),y+dy*(d+len)]],color+'88',1+i%3);
      if (i%2 && d>140) {
        c.save(); c.translate(x+dx*d,y+dy*d); c.rotate(a+time*5);
        const s=3+i%9;
        Art.poly(c,[[0,-s*1.8],[s,0],[0,s*1.3],[-s,0]],color,'#ffefcc',1);
        Art.poly(c,[[0,-s*1.8],[s,0],[0,s*1.3]],'#17257b99',null);
        c.restore();
      }
    }
  }
  function riderTitle(c,q) {
    c.save();
    c.translate(501+490*(1-q),22); c.rotate(-.085);
    Art.poly(c,[[5,138],[480,138],[480,386],[-33,386]],'#030e2beb',null);
    Art.poly(c,[[0,134],[358,134],[338,170],[-7,170]],gold,null);
    c.textAlign='left'; c.textBaseline='alphabetic';
    c.font='900 20px system-ui';c.fillStyle='#111933';c.fillText('MR. HU    /    PHASE  02',28,159);
    c.font='italic 1000 111px Arial, sans-serif'; c.lineJoin='round';
    for(const [word,dx,dy,color] of [['PRISM',7,267,'#fffbe8'],['RIDER',-5,359,'#ffd251']]) {
      c.lineWidth=10;c.strokeStyle='#061028';c.strokeText(word,dx,dy,399);
      c.fillStyle=word==='PRISM'?blue:red;c.fillText(word,dx-1,dy+5,399);
      c.fillStyle=color;c.fillText(word,dx,dy,399);
    }
    Art.line(c,[[-33,383],[426,383]],gold,3);
    c.restore();
  }
  function transform(c) {
    const p=clamp(1-boss.transform/boss.transformDuration,0,1);
    const finish=reduced ? +(p>=.718) : ease(ramp(p,.685,.785));
    const zoom=reduced?0:1-ease(ramp(p,.065,.205));
    const k=.91+1.48*zoom;
    const x=480-179*finish, y=252+34*zoom;
    const feet=y+258*k;
    const pose=p<.18?0:p<.31?1:p<.535?2:p<.645?3:p<.718?4:5;
    c.save();
    if(!reduced) {
      // Shutter opens on the buckle and closes on the armored boss in the arena.
      const h=280*Math.min(ease(ramp(p,0,.054)),1-ease(ramp(p,.932,1)));
      c.beginPath(); c.rect(0,270-h,960,2*h); c.clip();
    }
    forge(c,x,y,p);
    Art.oval(c,x,feet-4,173,14,'#010619b0',null);
    if(!reduced && p>=.39 && p<.535) {
      // The gold fronts radiate from the clasp. Both poses have the same
      // outstretched arm, so each new plate meets the moving edge.
      const r=303*ease(ramp(p,.39,.535));
      for(const side of [-1,1]) {
        c.save(); c.beginPath();
        const start=y+side*r;
        c.rect(0,start,960,side*560);c.clip();
        changePose(c,2,x,feet,k);c.restore();
        Art.glow(c,x,start,99,side<0?blue:red);
      }
      c.save();c.beginPath();c.rect(0,y-r,960,2*r);c.clip();
      changePose(c,3,x,feet,k);c.restore();
      for(const side of [-1,1]) {
        const row=y+side*r;
        Art.line(c,[[x-203,row],[x+203,row]],side<0?blue:red,7);
        Art.line(c,[[x-196,row],[x+196,row]],'#fffde5',2);
        flare(c,x,row,57,gold);
      }
    } else changePose(c,pose,x,feet,k);
    if(!reduced) {
      const [,waist,floor]=origins[pose], buckleY=feet-(floor-waist)*k;
      const pulse=Math.max(0,1-Math.abs(p-.08)*16,1-Math.abs(p-.39)*13,1-Math.abs(p-.718)*20);
      if(pulse>0) {
        const r=28+123*pulse;
        flare(c,x,buckleY,r,'#ffab28');
        Art.oval(c,x,buckleY,1.1*r,.59*r,'#ffba250f','#ffea94',2);
      }
      if(p>=.31 && p<.39) {
        const u=ramp(p,.31,.39);
        flare(c,x+181*k*(1-u),y-215*k*(1-u),49,blue);
      }
      if(p>=.535 && p<.718) {
        const u=ramp(p,.535,.645);
        const headY=feet-422*k;
        for(let i=0;i<12;i++) {
          const a=i*Math.PI/6+p*6, d=(1-u)*196+12+ramp(p,.645,.718)*580;
          WinterArt.crystal(c,x+d*Math.cos(a),headY+d*Math.sin(a),9+i%4,i%2?gold:blue);
        }
        flare(c,x,headY,16+138*Math.max(0,1-Math.abs(p-.645)*22),jade);
      }
      if(p>=.718) flare(c,x+16*k,feet-424*k,21+54*Math.max(0,1-Math.abs(p-.79)*13),jade);
    }
    if(finish>0) riderTitle(c,finish);
    for (const side of [-1,1]) {
      const y0=side===1?526:14;
      c.fillStyle='#060b23';c.fillRect(0,y0,960,side*14);
      c.fillStyle=side===1?red:blue;c.fillRect(0,y0,960,side*3);
    }
    c.restore();
  }

  function retreat(c,elapsed) {
    const p=reduced?0:clamp((elapsed-3.75)/2.3,0,1);
    const x=boss.x+(480-boss.x)*p;
    const landing=reduced?1:Math.min(1,elapsed/.38);
    const feet=FLOOR+(boss.y+design.height/2-FLOOR)*(1-landing*landing)-(FLOOR+48)*p*p;
    c.save();
    if (elapsed<.72 && !reduced) {
      for (let i=0;i<12;i++) {
        const a=i*Math.PI/6;
        WinterArt.crystal(c,x+Math.cos(a)*elapsed*141,feet-74+Math.sin(a)*elapsed*145,8,i%2?jade:gold);
      }
    }
    if (p>0 && feet>65) cable(c,x+boss.dir*20,feet-72,480,20,true);
    if (elapsed<.4 || p>0) miner(c,elapsed<.4,elapsed<.4?12:7,x,feet,boss.dir);
    else {
      c.save();c.translate(x,feet);c.scale(boss.dir,1);
      picture(c,'christmas-miner-cheer',0,-72,151);
      c.restore();
    }
    c.restore();
    c.save();
    c.globalAlpha=reduced ? 1 : clamp((4.63-elapsed)/.56,0,1);
    banner(c,132,'MR. HU   /   “WELL PLAYED!”',farewell);
    c.restore();
  }
  return {design,quiz,review,song,prepare,noteShot,intercept,drawReturn,moveReturn,guardHUD,cavern,move,updateHazard,drawHazard,drawBoss,
    launchGrab,advanceGrab,latch,portrait,transform,transformed,changeAudio,retreat,exitDuration,farewell};
})();
