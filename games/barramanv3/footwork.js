// Movement owns position only between attacks. Each decision snapshots the player's
// observable motion. A committed endpoint stays fixed through takeoff and landing.
const Footwork = (() => {
  const limit=x=>clamp(x,100,860), unit=x=>clamp(x,0,1);
  const ease=x=>(x=unit(x),x*x*(3-2*x));
  const lerp=(a,b,u)=>a+(b-a)*u;
  const floor=b=>FLOOR-b.height/2;
  function interrupt(b) {
    b.plan=null;
    b.dx=0; b.stride=0;
    if(!b.pilots && !b.swing)b.y=floor(b);
  }
  function choose(b) {
    const i=selected, f=b.frenzy, n=b.beat||0, x=b.x, px=player.x;
    const side=px<x?-1:1, gap=Math.abs(px-x), speed=clamp(b.readSpeed||0,-270,270);
    const predict=t=>clamp(px+speed*t,30,930);
    const crowded=gap<225, wall=limit(x-side*130)===x || Math.abs(limit(x-side*130)-x)<64;
    const toward=(size,space)=>x+side*Math.min(size,Math.max(0,gap-space));
    const away=size=>x-side*size;
    const switchSide=dist=>px+side*dist;
    function route(kind,target,wind,run,rest,height=0) {
      target=limit(target);
      if(Math.abs(target-x)<48 && kind!=='fall'){
        const alt=limit(away(145));
        target=Math.abs(alt-x)>100?alt:limit(x+side*(gap<215?gap+144:152));
      }
      const cross=(target-px)*side>-100;
      if(cross)wind=Math.max(wind,f?.51:.62);
      const dir=target<x?-1:1;
      return {kind,start:x,target,dir,wind,run,rest,height,age:0,locked:true,
        stage:'load',cross,ground:floor(b),f};
    }
    b.beat=n+1;
    switch(i) {
      case 0: { // Magnitude: repeat one unit, then multiply the same stride.
        const units=f?[1,2,3][n%3]:[1,3][n%2], step=units*82;
        const dir=gap>step+124||wall?side:-side;
        const p=route('scale',x+dir*step,.18+.08*units,.24+.14*units,units===3?.61:.21,units*10);
        p.units=units;return p;
      }
      case 1: {
        const bank=f && (n%2===1||speed*side< -128);
        const aim=gap>277?predict(bank?.48:.36)-side*(bank?131:202):
          wall?switchSide(180):away(185);
        const p=route('intercept',aim,bank?.57:.49,.28+Math.abs(limit(aim)-x)/880,.55,bank?197:150);
        p.bank=bank;return p;
      }
      case 2: {
        // Price reversals, long stretches at the walls and unsafe stopping gaps.
        let best=-Infinity, target=x;
        const aim=predict(.16), coast=f?325:240;
        for(const at of [110,230,355,480,605,730,850,limit(aim-side*148)]) {
          const d=Math.abs(at-x), space=Math.abs(at-aim);
          const value=-Math.abs(space-148)*.9-Math.abs(d-coast)*.42-
            (d<106?220:0)-(space<115?250:0)-(Math.abs(at-480)>345?58:0)-
            ((at-px)*side>0?135:0)-((at-x)*b.dir<0?64:0);
          if(value>best){best=value;target=at}
        }
        const reversal=(b.coastDir||b.dir)*(target-x)<0;
        const p=route('coast',target,reversal?.5:.24,
          (f?.91:1.12)+Math.abs(target-x)/(f?325:263),.5);
        if(reversal&&f)p.drift=clamp(x-p.dir*48,100,860)-x;
        b.coastDir=p.dir;
        return p;
      }
      case 3: {
        const node=v=>110+148*clamp(Math.round((v-110)/148),0,5);
        const dest=node(gap<255?(wall?switchSide(155):away(220)):predict(.22)-side*177);
        const at=dest===node(x)?node(x+(wall?side:-side)*148):dest;
        const p=route('plot',at,.37,.52+Math.abs(at-x)/1180,.44,n%2?130:76);
        p.stairs=f&&Math.abs(p.target-x)>210;
        return p;
      }
      case 4: {
        const tile=hazards.findLast(h=>h.kind==='surface'&&h.warn<=0&&h.life>0&&Math.abs(x-h.x)<=h.width*.5);
        if(tile?.material==='grit'){
          // A stopped crawler must push off the grit before it can slide again.
          const exit=tile.x+(x>=tile.x?1:-1)*(tile.width*.5+114);
          const escape=limit(exit)===exit?exit:tile.x-Math.sign(exit-tile.x)*(tile.width*.5+114);
          const p=route('skate',escape,.24,.57,.19);
          p.launch=tile;return p;
        }
        const ice=hazards.find(h=>h.kind==='surface'&&h.material==='ice'&&h.life>0&&h.warn<=0&&
          (h.x-x)*side>=-h.width/2 && (h.x-x)*side<420);
        const aim=ice?ice.x+side*(ice.width/2+60):crowded?(wall?switchSide(166):away(220)):toward(352,107);
        const p=route('skate',aim,.32,.4+Math.abs(limit(aim)-x)/577,.46);
        p.slick=!!ice;
        p.zig=f&&n%2===0;return p;
      }
      case 5: {
        const p=route('piston',crowded&&!wall?away(186):gap<210?switchSide(150):toward(258,116),
          .43,.39,.5);
        p.fake=f||speed*side< -80;
        return p;
      }
      case 6: {
        const aim=gap<121&&n%2===1?px+(px<480?1:-1)*154:predict(.38);
        const p=route('fall',aim,.93,.48,.72,f?228:202);
        p.bounce=f && n%2===0;
        return p;
      }
      case 7: {
        const through=gap<465&&Math.abs(limit(switchSide(178))-px)>127;
        const aim=through?switchSide(f?244:177):gap<280?away(284):predict(.25)-side*162;
        const p=route('runup',aim,.55,.6+Math.abs(limit(aim)-x)/488,.58);
        p.heavy=f||b.lastPattern===1;return p;
      }
      case 8: {
        const leap=gap>337||n%3===2||wall;
        const lead=speed*side>104?.41:.24;
        const aim=leap?predict(lead)+side*(f?116:62):crowded?away(186):toward(164,112);
        const p=route(leap?'leap':'bound',aim,leap?.53:.21,leap?.78:.43,leap?.52:.2,leap?183:64);
        p.fake=f&&leap;p.hops=f?3:2;
        if(f&&leap&&speed*side<0){p.knuckle=true;p.run+=.22}
        return p;
      }
      case 9:
        return route('wave',crowded?(wall?switchSide(208):away(238)):predict(.25)-side*186,
          .22,1.14,.42,105);
      default: {
        if(hazards.some(h=>h.kind==='monument'&&h.life>0)){
          // Keep the lane open while the minions take point.
          const at=gap>374?toward(148,264):gap<235?away(135):x+(x>480?-1:1)*68;
          if(Math.abs(limit(at)-x)<48||Math.abs(limit(at)-px)<166)
            return {kind:'cover',start:x,target:x,dir:side,wind:0,run:.01,rest:.48,
              age:0,ground:floor(b),stage:'rest',locked:false};
          return route('fence',at,.19,.62,.7);
        }
        const retreat=b.counterStep||crowded||(b.volley>=2&&time-b.lastFire<.6);
        b.counterStep=false;
        const vault=(wall&&retreat)||(n%3===2&&gap<476)||(f&&speed*side< -95);
        const aim=vault?switchSide(179):retreat?away(162):toward(f?278:218,178);
        const p=route(vault?'vault':'fence',aim,vault?.54:.24,vault?.8:.53,.38,vault?172:0);
        p.fake=f&&!retreat;return p;
      }
    }
  }
  function sample(p,u) {
    const {kind,start:a,target:z,dir:d,height:h}=p;
    const arc=Math.sin(Math.PI*u);
    let q=ease(u),lift=0,offset=0;
    switch(kind) {
      case 'scale':lift=h*arc;break;
      case 'intercept':lift=h*(1-q);break;
      case 'coast':q=p.f?.55*q+.45*u*u*(2-u):q;break;
      case 'plot':{
        const k=p.stairs?2:1, leg=Math.min(k-1,Math.floor(u*k)),t=u*k-leg;
        q=(leg+ease((t-.24)/.56))/k;
        lift=h*(ease(t/.29)-ease((t-.74)/.26))*(leg?.68:1);break;
      }
      case 'skate':q=p.slick?u*(1.12-.12*u):u*(1.71-.71*u);break;
      case 'piston':q=ease(u/.72)+.065*Math.sin(Math.PI*unit((u-.72)/.28));break;
      case 'fall':
        q=1;lift=h*(1-u*u);break;
      case 'runup':{
        // Integrate a trapezoidal velocity profile. A heavy train brakes earlier.
        const r=p.heavy?.38:.46, k=p.heavy?.46:.33, area=1-(r+k)/2;
        q=(u<r?u*u/(2*r):u<1-k?u-r/2:area-(1-u)*(1-u)/(2*k))/area;break;
      }
      case 'bound':q=.52*u+.48*q;lift=h*Math.abs(Math.sin(Math.PI*u*p.hops));break;
      case 'leap':
        if(p.knuckle&&u<.23){q=.18*u/.23;lift=53*Math.sin(Math.PI*u/.23)}
        else{const v=p.knuckle?(u-.23)/.77:u;q=p.knuckle?.18+.82*v:v;lift=4*h*v*(1-v)}
        break;
      case 'wave':lift=h*arc*(.72+.28*Math.cos(u*Math.PI*3));break;
      case 'vault':lift=4*h*u*(1-u);offset=d*37*Math.sin(2*Math.PI*u);break;
      case 'fence':q=.67*ease(u/.42)+.33*ease((u-.55)/.45);lift=9*Math.abs(Math.sin(2*Math.PI*u));break;
    }
    const from=p.from??a;
    return [clamp(lerp(from,z,q)+offset,Math.min(from,94),Math.max(from,866)),p.ground-lift];
  }
  function load(p,t){
    const {kind,start:a,target:z,dir:d,height:h}=p;
    let x=a,lift=0;
    if(kind==='fall'){
      lift=h*ease(t/.59);
      x=lerp(a,z,ease((t-.23)/.54));
    }else if(kind==='intercept'){
      lift=h*ease(t/.88);x-=d*(p.bank?73:24)*ease(t);
      if(p.bank)x+=d*77*Math.sin(Math.PI*t);
    }else if(kind==='runup')x-=d*(p.heavy?134:92)*ease(t);
    else if(p.drift)x+=p.drift*t*(2-t);
    else if(kind==='piston'||p.fake||p.zig)x+=d*((p.fake||p.zig?28:0)*Math.sin(t*Math.PI*1.45)-31*ease(t));
    return [clamp(x,Math.min(94,a),Math.max(866,a)),p.ground-lift];
  }
  function step(b,dt) {
    b.readSpeed=lerp(b.readSpeed||0,clamp(player.glide,-270,270),1-Math.exp(-dt*9));
    if(b.action){
      b.dx=0;
      if(selected===5 && b.action.push){
        const r=b.action;
        b.x=clamp(r.origin-r.push*46*ease((r.age-r.release)/.25),94,866);
      }
      return;
    }
    const covering=selected===10&&hazards.some(h=>h.kind==='monument'&&h.life>0);
    if(!covering&&!b.plan&&(attackTimer<=.09||followupDelay!==null&&followupDelay<=.09||grabTimer<=0&&followupDelay===null)){
      b.dx=0;return;
    }
    const p=b.plan??=choose(b);
    let old=b.x;
    p.age+=dt;
    const t=p.age-p.wind;
    if(t<0){
      [b.x,b.y]=load(p,p.age/p.wind);
      b.dir=p.dir;
    }else if(t<p.run){
      if(p.stage==='load')p.from=load(p,1)[0];
      p.stage='move';
      let u=t/p.run;
      if(p.kind==='skate'){
        const patch=hazards.findLast(h=>h.kind==='surface'&&h.warn<=0&&h.life>0&&Math.abs(b.x-h.x)<=h.width*.5);
        if(patch?.material==='grit'&&patch!==p.launch&&!p.stop){
          p.stop={at:t,x:b.x};p.run=t+.16;
          p.target=limit(b.x+p.dir*Math.min(29,Math.abs(p.target-b.x)));
        }
        if(p.stop){
          b.x=lerp(p.stop.x,p.target,1-(1-unit((t-p.stop.at)/.16))**2);
        }else {
          p.ice=patch?.material==='ice';
          [b.x,b.y]=sample(p,u);
        }
      }else [b.x,b.y]=sample(p,u);
      b.dir=p.dir;
    }else{
      b.x=p.target; b.y=p.ground;
      b.dir=player.x<b.x?-1:1;
      const elapsed=t-p.run;
      p.stage='rest';
      if(p.bounce && elapsed<.35)b.y-=69*Math.sin(Math.PI*elapsed/.35);
      p.locked=elapsed<(p.bounce?.58:Math.min(.32,p.rest));
      if(elapsed>=p.rest)b.plan=null;
    }
    b.dx=(b.x-old)/Math.max(.001,dt);
    b.distance=(b.distance||0)+Math.abs(b.x-old);
    if(p.stage==='move'&&Math.abs(b.dx)>4&&p.kind!=='piston')b.dir=Math.sign(b.dx);
    b.stride=p.stage==='move'?b.distance:0;
  }
  function pilot(state,p,t) {
    // Adjacent pairs trade altitude as they swap lanes. Opposite wings take turns
    // moving into range. Each alien samples the player only at its own handoff.
    const i=p.index, offset=(i%3)*.16, cycle=Math.floor((t+offset)/2.42);
    if(p.turn!==cycle){
      p.turn=cycle;
      const lane=(i%2?13-i:i)+cycle;
      const slot=Math.min(lane%14,13-lane%14);
      const flank=slot%2?1:-1;
      const focus=clamp(player.x+player.glide*.18+flank*(140+slot*11),80,880);
      p.mark=lerp(91+slot*129,focus,.19);
      p.rank=(i+cycle*3)%7;
    }
    const low=p.rank<3;
    const x=p.mark+29*Math.sin(2.07*t+i*1.7);
    const crossing=Math.abs(x-p.x)>62;
    const y=(crossing?239+28*(i%3):low?425:223+(p.rank-3)*37)+Math.sin(t*2.5+i*1.66)*(low?16:24);
    return {x,y};
  }
  function draw(c,b) {
    const p=b.plan;if(!p||p.kind==='cover'||b.grab||b.action||b.guard||b.swing)return;
    const {target:x,wind,age,stage,dir:d,kind}=p;
    const col=bosses[selected].color||'#ffe08b';
    c.save();c.lineCap='round';c.lineJoin='round';
    if(stage==='rest'){
      if(!p.locked||reduced){c.restore();return}
      c.globalAlpha=.67;c.strokeStyle='#b3f7ff';c.lineWidth=2;
      c.beginPath();c.ellipse(b.x,FLOOR,47+92*(age-wind-p.run),6,0,0,Math.PI*2);c.stroke();
    }else {
      const warn=stage==='load';
      const y=FLOOR-4;
      c.globalAlpha=warn?1:.73;
      c.strokeStyle=col;c.lineWidth=2;
      if(warn&&!leanFX&&!reduced){
        c.beginPath();c.setLineDash([7,8]);c.lineDashOffset=-age*38;
        const from=load(p,1);c.moveTo(...from);
        if(kind==='fall')c.lineTo(x,y);
        else for(let k=1,preview={...p,from:from[0]};k<=15;k++){
          const [sx,sy]=sample(preview,k/15);
          c.lineTo(sx,sy);
        }
        c.globalAlpha=.65;c.stroke();c.setLineDash([]);c.globalAlpha=1;
      }
      if(kind==='scale'){
        for(let k=1;k<p.units;k++){
          const sx=lerp(p.start,x,k/p.units);
          c.fillStyle=col;c.fillRect(sx,y-12,3,11);
        }
      }
      if(kind==='fall'||kind==='leap'||kind==='intercept'||p.cross){
        c.fillStyle='#0a1434ad';c.beginPath();c.ellipse(x,y,48,8,0,0,Math.PI*2);c.fill();c.stroke();
        c.beginPath();c.moveTo(x-9,y-25);c.lineTo(x,y-15);c.lineTo(x+9,y-25);c.stroke();
      }
      const r=warn?16+40*(1-age/wind):16;
      for(const side of [-1,1]){
        c.beginPath();c.moveTo(x+side*r,y-12);c.lineTo(x+side*r,y);c.lineTo(x+side*(r-11),y);
        c.strokeStyle='#061329';c.lineWidth=6;c.stroke();c.strokeStyle=col;c.lineWidth=3;c.stroke();
      }
      if(warn){
        c.beginPath();c.arc(x,y-36,8,-Math.PI/2,Math.PI*(2*age/wind-.5));
        c.strokeStyle='#061329';c.lineWidth=6;c.stroke();c.strokeStyle='#fff';c.lineWidth=2.5;c.stroke();
      }
      if(!reduced&&!leanFX&&stage==='move'&&Math.abs(b.dx)>289){
        c.globalAlpha=.68;c.strokeStyle=p.ice?'#93edff':col;c.lineWidth=2;
        for(let k=0;k<3;k++){
          const sx=b.x-d*b.width*.36,sy=b.y+8+k*10;
          c.beginPath();c.moveTo(sx,sy);c.lineTo(sx-d*(k===1?62:36),sy);c.stroke();
        }
      }
    }
    c.restore();
  }
  return {step,interrupt,pilot,draw};
})();
