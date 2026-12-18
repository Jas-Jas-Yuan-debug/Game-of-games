'use strict';

// Each landmark owns its cast and clock. Released shots join the hazard
// list so the counter skill can deflect them and a reset clears both.
const Monuments=(()=>{
  const images={};
  const gold='#ffd27a',mint='#68ffeb',red='#ff7957';
  const smooth=p=>{p=clamp(p,0,1);return p*p*(3-2*p);};
  function prepare(){
    if(images.pyramid)return;
    for(const name of ['granite','pyramid','rushmore','face-0','face-1','face-2','face-3','mummy-0','mummy-1','mummy-2','mummy-3',
      'statue-0','statue-1','statue-2','statue-3','sarsen-0','sarsen-1','sarsen-2']){
      const im=new Image();
      im.src=WinterArt.imagePath(['rushmore','pyramid'].includes(name)?'model-'+name:name);
      images[name]=im;
    }
  }
  function summon(name){
    prepare();
    const stone=name==='stonehenge',mount=name==='rushmore';
    const x=stone?clamp(player.x,350,610):player.x<480?657:303;
    const h=telegraph('monument',x,FLOOR,0,stone?6.25:mount?11.6:9.75,
      {name,age:0,units:[],spawned:0,parts:[],nextAttack:0});
    if(!stone)h.openers=shuffled(mount?['charge','boulder','quake','slam']:['pounce','curse','dig']);
    if(stone){
      // Front two stones form the tallest gate. The outer pairs recede.
      for(const [i,offset] of [-114,114,-294,294].entries()){
        h.parts.push({x:x+offset,y:FLOOR,w:i<2?92:73,h:i<2?311:218,at:1.12+i*.58,art:i%2});
      }
      for(const [i,offset] of [-204,204,0].entries()){
        h.parts.push({x:x+offset,y:FLOOR-(i===2?298:208),w:i===2?340:232,h:i===2?78:56,at:3.42+i*.55,art:2});
      }
    }
    return h;
  }
  function spawn(h){
    const stone=h.name==='rushmore',i=h.spawned++;
    const x=stone?h.x+[-137,-32,59,155][i]:h.x-37;
    const height=stone?117:78, hp=stone?18:12;
    h.units.push({minion:true,stone,i,age:0,hp,maxHp:hp,dir:player.x<x?-1:1,
      origin:x,x,y:FLOOR-height/2,width:stone?76:48,height,step:0,ready:false,flash:0,
      speed:stone?146+i*12:207+i*15,cool:0,action:null,last:null,
      opener:h.openers[i],range:(stone?[98,342,217,135]:[82,288,158])[i]});
    burst(x,FLOOR-22,stone?gold:mint,9,135);
  }
  function hit(u,amount){
    if(!targetable(u))return;
    u.hp=Math.max(0,u.hp-amount);u.flash=.13;
    const color=u.stone?gold:mint;
    burst(u.x,u.y,color,u.hp?6:16,156);
    if(!u.hp)ring(u.x,u.y,color);
    else if(u.stone && u.hp<=12 && !u.vaulted)u.pressured=true;
  }
  function fighters(){
    const h=hazards.find(h=>h.kind==='monument');
    return h?h.units.filter(targetable):[];
  }
  function targetable(u){return u.ready && u.hp>0 && !buried(u);}
  // Each unit opens with a different signature. Subsequent choices depend on
  // distance. Lock aim when the warning starts so stepping away really works.
  const moves={
    pounce: {name:'Scarab Leap',wind:.44,travel:.68,radius:59,damage:9},
    curse:  {name:'Scarab Volley',wind:.63,damage:7},
    dig:    {name:'Sand Ambush',wind:.46,travel:.62,radius:56,damage:10},
    lash:   {name:'Bandage Whip',wind:.50,reach:154,damage:9},
    charge: {name:'Granite Charge',wind:.72,damage:12},
    boulder:{name:'Boulder Toss',wind:.63,damage:12},
    quake:  {name:'Fault Waves',wind:.74,damage:10},
    slam:   {name:'Summit Slam',wind:.55,travel:.78,radius:82,damage:14},
    fist:   {name:'Granite Fist',wind:.52,reach:103,damage:12}
  };
  function buried(u){
    const a=u.action;
    return a?.kind==='dig' && a.t>=0 && a.t<a.travel;
  }
  function choose(u,d){
    if(!u.last)return u.opener;
    let choices;
    if(u.stone){
      choices=d<98?['fist','quake','slam']:d<220?['charge','slam','quake']:['boulder','quake','slam','charge'];
    }else{
      choices=d<138?['lash','dig','pounce']:['curse','dig','pounce'];
    }
    choices=choices.filter(k=>k!==u.last);
    return choices[Math.floor((predicting ? .5 : Math.random())*choices.length)];
  }
  function begin(h,u){
    const dx=player.x-u.x;
    u.dir=dx<0?-1:1;
    const kind=choose(u,Math.abs(dx)), spec=moves[kind];
    const a=u.action={...spec,kind,t:-spec.wind,start:u.x,target:player.x,travel:spec.travel||0};
    if(kind==='charge'){
      a.target=clamp(player.x+u.dir*98,44,916);
      a.travel=Math.max(.25,Math.abs(a.target-u.x)/690);
    }
    if(kind==='pounce'||kind==='dig'||kind==='slam')a.target=clamp(player.x+u.dir*(u.stone?58:39),42,918);
    if(kind==='curse'||kind==='boulder'){
      const x=u.x+u.dir*u.width*.48,y=u.y-3;
      const speed=kind==='curse'?390:465;
      const flight=clamp(Math.hypot(dx,player.y-y)/speed,.6,1.48);
      const g=kind==='curse'?0:725;
      const endY=kind==='curse'?player.y-12:FLOOR-21;
      a.shot={x,y,vx:(a.target-x)/flight,vy:(endY-y)/flight-g*flight/2,g,flight};
    }
    u.last=kind;
    // Share a short attack window. New arrivals can act before repeat attacks.
    h.nextAttack=h.age+(boss.frenzy?.81:.95);
    moveText=spec.name;moveTextTime=.88;
  }
  function missile(h,a,x,y,vx,vy,g,r){
    telegraph('relic',x,y,0,Math.min(3,h.life-.16),
      {style:a.kind,vx,vy,g,r,damage:a.damage,age:0});
  }
  function advanceMissile(m,dt){
    m.age+=dt;
    m.x+=m.vx*dt;
    m.y+=m.vy*dt+m.g*dt*dt*.5;
    m.vy+=m.g*dt;
    const ground=m.style==='boulder'&&m.y+m.r>=FLOOR;
    if(player.inv<=0 && Math.abs(player.x-m.x)<m.r+12 && Math.abs(player.y-12-m.y)<m.r+23){
      hurt(m.damage);m.life=0;
    }
    if(ground||m.life<=0){
      burst(m.x,m.y,m.style==='curse'?mint:gold,9,132);
      m.life=0;
    }
  }
  function release(h,u,a){
    if(a.shot){
      const {x,y,vx,vy,g}=a.shot;
      missile(h,a,x,y,vx,vy,g,g?21:12);
      // A second scarab skims high, leaving a gap above the low shot.
      if(!g)missile(h,a,x,y,vx,vy-118,0,10);
    }else if(a.kind==='quake'){
      for(const side of [-1,1])missile(h,a,u.x,FLOOR-16,side*348,0,0,16);
      burst(u.x,FLOOR,gold,14,190);
    }else if(a.reach){
      const dx=(player.x-u.x)*u.dir;
      if(dx>=-14&&dx<=a.reach+13&&player.y>FLOOR-u.height-5)hurt(a.damage);
      burst(u.x+u.dir*a.reach,u.y,u.stone?gold:mint,6,106);
    }else if(a.kind==='dig')burst(u.x,FLOOR-10,gold,12,167);
  }
  function act(h,u,dt){
    const a=u.action,prev=a.t;
    a.t+=dt;
    if(a.t<0)return;
    if(prev<0)release(h,u,a);
    // Under sustained fire a statue can vault behind the player once.
    // Let its announced attack finish first. The vault has no contact damage.
    if(u.pressured && !a.travel && h.life>1.1 && a.t>.05){
      u.vaulted=true;u.pressured=false;
      const side=player.x<u.x?-1:1;
      const dest=clamp(player.x+side*140,48,912);
      u.dir=dest<u.x?-1:1;
      u.action={kind:'vault',t:0,start:u.x,target:dest,travel:.74};
      burst(u.x,FLOOR-3,gold,9,115);
      return;
    }
    if(prev<a.travel && a.travel>0){
      const p=Math.min(1,a.t/a.travel);
      const ground=FLOOR-u.height/2;
      u.x=a.start+(a.target-a.start)*p;
      if(a.kind==='charge'){
        u.step+=dt*630;
        if(!a.hit && Math.abs(player.x-u.x)<49&&player.y>FLOOR-103){
          a.hit=true;
          if(player.inv<=0){hurt(a.damage);player.knockback=280*u.dir;}
        }
      }else if(a.kind!=='dig'){
        u.y=ground-(a.kind==='slam'||a.kind==='vault'?194:149)*4*p*(1-p);
      }
      if(p===1){
        u.y=ground;
        if(a.radius){
          if(Math.abs(player.x-u.x)<a.radius+12&&player.y>FLOOR-85)hurt(a.damage);
          burst(u.x,FLOOR-5,u.stone?gold:mint,15,193);
          if(!reduced&&u.stone)shake=Math.max(shake,3);
        }
        u.dir=player.x<u.x?-1:1;
      }
    }
    if(u.pressured && a.travel && a.t>a.travel+.04 && a.kind!=='vault'){
      // Melee attackers already crossed the firing line. Save the vault
      // for their next stationary move.
      u.pressured=false;
    }
    if(a.t>=a.travel+.3){
      u.action=null;
      u.cool=(u.stone?1.17:.95)+(predicting ? .5 : Math.random())*.48;
    }
  }
  function reposition(h,u,dt){
    const dx=player.x-u.x,side=dx>0?-1:1;
    const target=clamp(player.x+side*u.range,43,917);
    let vx=clamp((target-u.x)*5,-u.speed,u.speed);
    for(const v of h.units){
      if(v===u||!v.ready||v.hp<=0||buried(v)||Math.abs(u.y-v.y)>65)continue;
      const gap=u.x-v.x;
      const overlap=u.width*1.24-Math.abs(gap);
      if(overlap>0)vx+=(Math.sign(gap)||Math.sign(u.i-v.i))*overlap*6;
    }
    const delta=clamp(vx,-u.speed,u.speed)*dt;
    u.x=clamp(u.x+delta,42,918);
    u.step+=Math.abs(delta);
    u.dir=Math.abs(vx)>16?Math.sign(vx):-side;
  }
  function advanceUnit(h,u,dt){
    u.age+=dt;u.flash=Math.max(0,u.flash-dt);
    const emerge=u.stone?.82:.56;
    if(u.age<emerge){
      const f=smooth(u.age/emerge);
      u.x=u.origin+u.dir*f*(u.stone?28:48);
      u.y=FLOOR-u.height/2-(u.stone?(1-f)*[269,239,213,207][u.i]:0);
      u.step=f*60;
      return;
    }
    if(!u.ready){u.ready=true;u.y=FLOOR-u.height/2;}
    if(u.action)return act(h,u,dt);
    u.cool-=dt;
    if(u.cool<=0 && h.age>=h.nextAttack && h.life>2.15){
      begin(h,u);
    }else reposition(h,u,dt);
  }

  function update(h,dt){
    h.age+=dt;
    if(h.name==='stonehenge'){
      for(const s of h.parts){
        const time=h.age-s.at;
        if(time>=0&&!s.landed){
          s.landed=true;
          if(!reduced)shake=Math.max(shake,s.art===2?4:2.6);
          burst(s.x,s.y-4,gold,16,220);
          if(s.art!==2 && Math.abs(player.x-s.x)<s.w*.47+14)hurt(15);
        }
        if(s.art===2 && time>=0 && time<.56 && !s.hit && player.y>433 &&
           Math.abs(player.x-s.x)<s.w*.46 && player.inv<=0) {
          s.hit=true;hurt(12);
        }
      }
      return;
    }
    const mount=h.name==='rushmore';
    if(h.age>=1.1&&!h.open){
      h.open=true;burst(h.x,FLOOR-4,gold,26,214);
      if(!reduced)shake=3;
    }
    if(h.spawned<(mount?4:3) && h.age>=1.22+h.spawned*(mount?1.27:1.16))spawn(h);
    h.units=h.units.filter(u=>u.hp>0);
    // New arrivals get first choice, then the guard waiting longest.
    h.units.sort((a,b)=>Number(!!a.last)-Number(!!b.last)||a.cool-b.cool);
    for(const u of h.units)advanceUnit(h,u,dt);
    if(h.spawned===(mount?4:3)&&!h.units.length)h.life=Math.min(h.life,.64);
  }

  function stoneCircle(c,h){
    for(const s of h.parts) {
      const time=h.age-s.at;
      if(time<-.96)continue;
      const cross=s.art===2;
      if(time<0 || (cross&&time<.56)){
        const cover=clamp((time+.96)/.96,0,1);
        const y=FLOOR-(cross?58:382);
        const g=c.createLinearGradient(0,y,0,FLOOR);
        g.addColorStop(0,'#ff744100');g.addColorStop(1,time<0?'#ff753e85':'#ff6136d9');
        c.fillStyle=g;c.fillRect(s.x-s.w*.5,y,s.w,FLOOR-y);
        Art.line(c,[[s.x-s.w*.5,FLOOR-2],[s.x+s.w*.5,FLOOR-2]],red,5);
        if(!cross){
          c.setLineDash([9,7]);
          for(const sign of [-1,1])Art.line(c,[[s.x+sign*s.w*.5,90],[s.x+sign*s.w*.5,FLOOR]],'#ffad69c9',2);
          c.setLineDash([]);
        }
        for(const d of [-1,0,1]){
          const x=s.x+d*s.w*.28,dir=cross?-1:1;
          const yy=FLOOR-32+dir*12*cover;
          Art.line(c,[[x-8,yy-8*dir],[x,yy],[x+8,yy-8*dir]],'#fff4b8',3);
        }
      }
      const fall=clamp(1+time/.63,0,1);
      const bottom=s.y-(s.y-65)*(1-fall*fall);
      if(bottom<80)continue;
      const im=images['sarsen-'+s.art];
      c.save();
      c.translate(s.x,bottom-s.h/2);
      c.rotate((cross?Math.PI/2:0)+(reduced?0:.14*(1-fall)*(s.x>h.x?1:-1)));
      const w=cross?s.h:s.w,height=cross?s.w:s.h;
      if(im.naturalWidth)c.drawImage(im,-w*.609,-height*.511,w*1.22,height*1.022);
      else c.fillRect(-w/2,-height/2,w,height);
      c.restore();
      if(time>=0&&time<.38&&!reduced)Art.glow(c,s.x,s.y,96*(1-time/.38),gold);
      if(cross && time>=0 && time<.56) {
        for(let i=-2;i<=2;i++){
          const x=s.x+i*s.w*.19;
          Art.line(c,[[x,s.y],[x+10,s.y+68],[x-9,FLOOR-100],[x+6,FLOOR-2]],'#ffde7999',3);
        }
      }
    }
  }

  function landmark(c,h){
    const mount=h.name==='rushmore';
    const f=smooth(h.age/1.1);
    const width=mount?502:522;
    const bottom=FLOOR+(1-f)*399;
    const im=images[h.name];
    if(!reduced)Art.glow(c,h.x,bottom-157,318,mount?'#5ed9ff':gold);
    if(im.naturalWidth)c.drawImage(im,h.x-width/2,bottom-width*.89,width,width);
    if(!mount) {
      const x=h.x-37;
      for(const [w,height,color] of [[100,134,'#44251b'],[91,130,gold],[78,123,'#9b551e'],[67,116,'#080f21']]){
        c.fillStyle=color;c.fillRect(x-w/2,bottom-height,w,height);
      }
      Art.glow(c,x,bottom-57,58,mint);
      Art.oval(c,x,bottom-140,16,16,'#113749',gold,4);
      Art.poly(c,[[x,bottom-151],[x+7,bottom-141],[x,bottom-130],[x-7,bottom-141]],mint,null);
      for(const dir of [-1,1])for(let i=0;i<4;i++) {
        const xx=x+dir*42,y=bottom-18-i*27;
        Art.line(c,[[xx-5,y],[xx+5,y]],gold,3);
      }
    } else {
      for(let i=0;i<4;i++){
        const delay=h.age-1.22-i*1.27;
        if(delay<-.6||delay>.8)continue;
        const x=h.x+[-137,-32,59,155][i],y=bottom-[295,271,244,238][i];
        Art.glow(c,x,y,93,gold);
        for(const dir of [-1,1])Art.line(c,[[x,y],[x+dir*28,y+25],[x+dir*17,y+43],[x+dir*38,y+95]],'#ffedb1',3);
      }
    }
    if(!reduced&&f<1)for(let i=0;i<22;i+=leanFX?3:1){
      const x=h.x+Math.sin(i*12.33)*247;
      WinterArt.crystal(c,x,FLOOR-((h.age*147+i*23)%97),6+i%6,gold);
    }
  }
  function draw(c,h){
    c.save();c.beginPath();c.rect(0,80,960,FLOOR-80);c.clip();
    c.globalAlpha*=clamp(h.life/.65,0,1);
    Art.oval(c,h.x,FLOOR-3,h.name==='stonehenge'?340:264,18,'#ee8f3130',gold,2);
    if(h.name==='stonehenge')stoneCircle(c,h);
    else landmark(c,h);
    c.restore();
  }
  function lane(c,from,to,color){
    const dir=to<from?-1:1;
    c.save();
    const fade=c.createLinearGradient(0,FLOOR-68,0,FLOOR);
    fade.addColorStop(0,color+'00');fade.addColorStop(1,color+'9e');
    c.fillStyle=fade;c.fillRect(from,FLOOR-68,to-from,68);
    Art.line(c,[[from,FLOOR-3],[to,FLOOR-3]],color,4);
    for(let d=22;d<Math.abs(to-from);d+=52){
      const x=from+dir*d;
      Art.line(c,[[x-dir*8,FLOOR-28],[x,FLOOR-20],[x-dir*8,FLOOR-12]],'#fff8da',3);
    }
    c.restore();
  }
  function marker(c,x,r,progress,color){
    c.save();c.translate(x,FLOOR-6);
    Art.oval(c,0,0,r,12,'#280d21c7',color,3);
    Art.oval(c,0,0,r*(1-progress),10*(1-progress),'#ff725478',null);
    for(const side of [-1,1]){
      const edge=side*r;
      Art.line(c,[[edge,-4],[edge,-61]],color,3);
      Art.line(c,[[edge-side*16,-33],[edge,-20],[edge,-38]],'#ffefc1',3);
    }
    const y=-108+progress*58;
    Art.poly(c,[[-13,y],[0,y+16],[13,y],[0,y+6]],'#fff2bf','#bd301e',2);
    c.restore();
  }
  function warning(c,u){
    const a=u.action;
    if(!a)return;
    const color=u.stone?gold:mint;
    if(a.t<0){
      const f=clamp(1+a.t/a.wind,0,1);
      if(a.shot){
        const {x,y,vx,vy,g,flight}=a.shot;
        c.save();c.setLineDash([7,8]);
        for(const lift of g?[0]:[0,118]){
          const path=Array.from({length:25},(_,i)=>{
            const t=i*flight/24;
            return [x+vx*t,y+(vy-lift)*t+g*t*t*.5];
          });
          Art.line(c,path,'#0d1029',5);
          Art.line(c,path,color,2.5);
        }
        c.restore();
        if(g)marker(c,a.target,32,f,red);
        Art.glow(c,x,y,20+32*f,color);
      }else if(a.kind==='quake'){
        lane(c,u.x,5,gold);lane(c,u.x,955,gold);
      }else if(!a.radius)lane(c,u.x,a.reach?u.x+u.dir*a.reach:a.target,red);
    }
    if(a.radius){
      if(a.t<a.travel){
        marker(c,a.target,a.radius,(a.t+a.wind)/(a.travel+a.wind),red);
      }else{
        const p=clamp((a.t-a.travel)/.3,0,1);
        c.save();c.globalAlpha*=1-p;
        Art.oval(c,a.target,FLOOR-4,a.radius*(.45+.65*p),10+12*p,'#ffc43b77',color,4);
        for(let i=-3;i<=3;i++)WinterArt.crystal(c,a.target+a.radius*i/3,FLOOR-9-(i%2?27:47)*p,9,color);
        c.restore();
      }
    }
  }
  function drawMissile(c,m){
    c.save();c.translate(m.x,m.y);
    const dir=m.vx<0?-1:1;
    c.scale(dir,1);
    const r=m.r;
    if(m.style==='quake'){
      for(let i=3;i>=0;i--){
        const x=-i*11,top=-r*(1.65-i*.4);
        Art.poly(c,[[x-10,14],[x-5,top],[x+10,14]],i?'#f76c28':'#ffeb82','#882717',2);
        Art.line(c,[[x-5,top],[x+10,14]],'#fffddb',2);
      }
    }else if(m.style==='boulder'){
      if(!reduced)c.rotate(m.age*7);
      Art.oval(c,0,0,r,r,'#4a2d27',gold,3);
      const im=images.granite;
      if(im.naturalWidth)c.drawImage(im,-r*1.23,-r*1.23,r*2.46,r*2.46);
    }else{
      c.rotate(Math.atan2(m.vy,Math.abs(m.vx)));
      Art.glow(c,0,0,33,mint);
      const wing=reduced?12:12+Math.sin(38*m.age)*5;
      for(const sign of [-1,1]){
        Art.poly(c,[[4,0],[-4,sign*wing],[-22,sign*wing],[-10,0]],mint,'#024154',2);
      }
      Art.oval(c,0,0,r,r*.76,'#083340',gold,2);
      Art.line(c,[[-7,0],[8,0]],mint,3);
      Art.oval(c,7,0,3,3,'#fff1a6',null);
    }
    c.restore();
  }
  function attackEffect(c,u,height){
    const a=u.action;
    if(!a||a.t<0)return;
    const col=u.stone?gold:mint;
    if(a.reach){
      const end=a.reach*(1-.42*smooth(a.t/.3));
      if(a.kind==='lash'){
        for(let j=-1;j<=1;j++){
          const path=Array.from({length:18},(_,i)=>{
            const f=i/17;
            return [24+(end-24)*f,-height*.54+j*(4+f*11)+4*Math.sin(8*f-a.t*25)];
          });
          Art.line(c,path,'#39273c',9);Art.line(c,path,'#ffebbf',6);
        }
        Art.glow(c,end,-height*.53,26,mint);
      }else{
        Art.line(c,[[17,-height*.58],[end,-height*.58]],'#fff099',7);
        Art.glow(c,end,-height*.58,41,col);
      }
    }else if(a.t<a.travel&&!reduced){
      for(let i=0;i<5;i++){
        const y=-height*(.24+i*.13);
        Art.line(c,[[-37-i*9,y],[4,y]],col+'cc',3);
      }
    }
  }
  function drawUnits(c,h){
    c.save();
    c.globalAlpha=clamp(h.life/.55,0,1);
    for(const u of h.units)if(u.hp>0)warning(c,u);
    for(const u of h.units){
      if(u.hp<=0)continue;
      const a=u.action;
      if(buried(u)){
        for(let i=-3;i<=3;i++)Art.oval(c,u.x+i*8,FLOOR-5,8,5+3*Math.cos(i+a.t*24),gold,null);
        continue;
      }
      const scale=u.ready?1:.35+.65*smooth(u.age/(u.stone?.82:.56));
      const height=u.height*scale;
      const winding=a&&a.t<0;
      const flying=a&&a.t>=0&&a.t<a.travel;
      const frame=winding||flying&&a.kind!=='charge'?1:a?3:[0,1,2,1][Math.floor(u.step/19)%4];
      const im=images[(u.stone?'statue-':'mummy-')+frame];
      const feet=u.y+u.height/2;
      c.save();
      Art.oval(c,u.x,FLOOR-2,height*.34,5,'#000719b9',null);
      c.translate(u.x,feet);c.scale(u.dir,1);
      if(winding||flying)Art.glow(c,0,-height*.54,height*.78,winding?red:u.stone?gold:mint);
      attackEffect(c,u,height);
      if(im.naturalWidth){
        c.save();
        if(!reduced&&a){
          if(winding)c.rotate(-.16*smooth(1+a.t/a.wind));
          else if(flying)c.rotate(a.kind==='charge'?.24:.47*(a.t/a.travel-.5));
          else if(a.radius)c.translate(0,8*(1-smooth((a.t-a.travel)/.3)));
        }
        const hh=height*(u.stone?1.066:1.095),w=hh*im.naturalWidth/im.naturalHeight;
        // The ground ellipse supplies the shadow for each summon.
        if(u.flash>0)c.globalAlpha*=.62;
        const left=-w*.5+(frame===3?height*.21:0);
        c.drawImage(im,left,-hh*.96,w,hh);
        const face=images['face-'+u.i];
        if(u.stone && face.naturalWidth){
          const cx=left+w*[.603,.576,.586,.511][frame];
          const cy=hh*[-.80,-.804,-.79,-.745][frame];
          const side=height*.448;
          c.drawImage(face,cx-side*.5,cy-side*.5,side,side);
        }
        c.restore();
      } else WinterArt.crystal(c,0,-height*.5,24,gold);
      if(u.ready){
        c.scale(u.dir,1);
        const top=-height-(u.stone?19:12);
        c.fillStyle='#071426';c.fillRect(-24,top,48,winding?13:8);
        c.fillStyle=u.stone?gold:mint;c.fillRect(-22,top+2,44*u.hp/u.maxHp,4);
        if(winding){
          c.fillStyle=red;c.fillRect(-22,top+8,44*(1+a.t/a.wind),3);
          c.font='bold 20px system-ui';c.textAlign='center';
          c.strokeStyle='#380d08';c.lineWidth=4;c.strokeText('!',0,top-4);
          c.fillStyle='#fff2b6';c.fillText('!',0,top-4);
        }
      }
      c.restore();
    }
    c.restore();
  }

  return {prepare,images,summon,update,advanceMissile,draw,drawUnits,drawMissile,fighters,targetable,hit};
})();
