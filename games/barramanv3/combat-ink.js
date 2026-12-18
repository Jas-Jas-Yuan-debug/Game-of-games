// Visual timing follows the simulation. No extra game loop, timers, collision
// geometry or DOM readbacks. Bake the three weapon styles once per session.
const CombatInk = (() => {
  'use strict';
  const palette={
    classic:['#42f0dd','#64c9ff','#f2fff5'],
    aurora:['#70fff5','#b48dff','#fff3b5'],
    prism:['#ff4748','#4199ff','#ffda60']
  };
  const bolts=new Map();
  function boltShape(suit) {
    if (bolts.has(suit)) return bolts.get(suit);
    const [a,b,gold]=palette[suit], isBeam=suit!=='classic';
    const image=document.createElement('canvas');
    image.width=222;image.height=72;
    const c=image.getContext('2d');
    c.scale(2,2);c.translate(92,18);
    const length=isBeam?82:38;
    const line=c.createLinearGradient(-length,0,0,0);
    line.addColorStop(0,a+'00');line.addColorStop(.7,a+'8a');line.addColorStop(1,a);
    c.fillStyle=line;
    c.beginPath();c.moveTo(-length,0);c.lineTo(-5,-8);c.lineTo(5,0);c.lineTo(-5,8);c.fill();
    if(isBeam){
      Art.poly(c,[[-85,-3],[-20,-6],[4,0],[-26,0]],a,null);
      Art.poly(c,[[-86,4],[-20,6],[4,0],[-24,0]],b,null);
      Art.poly(c,[[-72,0],[-13,-2],[5,0],[-13,2]],'#fffef6',null);
      Art.line(c,[[-53,-6],[-43,-6],[-32,-10]],gold,1.3);
      Art.line(c,[[-67,8],[-46,8]],b,1);
    }else{
      Art.poly(c,[[-31,0],[-4,-3],[5,0],[-4,3]],'#f7fff6',null);
    }
    Art.glow(c,0,0,16,a);
    Art.poly(c,[[-9,0],[-2,-6],[6,0],[-2,6]],gold,'#16233e',1);
    Art.poly(c,[[-6,0],[-2,-3],[4,0],[-2,3]],'#fff',null);
    if(isBeam)Art.line(c,[[-15,-6],[-9,0],[-15,6]],'#fcfffa',1.6);
    bolts.set(suit,image);
    return image;
  }
  function projectile(c,s) {
    c.save();
    c.translate(s.x,s.y);
    if (s.vx<0)c.scale(-1,1);
    const suit=s.laser?(s.col==='#ff9275'?'prism':'aurora'):'classic';
    c.drawImage(boltShape(suit),-92,-18,111,36);
    c.restore();
  }
  function flare(c,p) {
    const u=1-p.life/p.max, k=1-u;
    const [a,b,gold]=palette[p.suit];
    c.translate(p.x,p.y);c.scale(p.dir,1);
    if(!leanFX)Art.glow(c,0,0,25*k+6,a);
    c.beginPath(); c.ellipse(4+u*13,0,3+u*3,5+u*16,0,0,2*Math.PI);
    c.strokeStyle=b;c.lineWidth=1.7;c.stroke();
    Art.poly(c,[[-6,0],[3,-4],[0,-13*k],[9,-4],[24*k,0],[8,3],[0,13*k],[3,4]],gold,null);
    Art.poly(c,[[-2,0],[5,-2],[18*k,0],[5,2]],'#ffffff',null);
  }
  function kick(x,landing) {
    if(reduced || leanFX)return;
    const duration=landing?.24:.19;
    fx.push({kind:'kick',x,y:FLOOR-2,landing,life:duration,max:duration,suit:equippedArmor});
  }
  function spray(c,p) {
    const u=1-p.life/p.max, run=1-(1-u)*(1-u);
    const [a,b]=palette[p.suit];
    const spread=(p.landing?62:37)*run+5;
    c.translate(p.x,p.y);
    c.beginPath();c.ellipse(0,0,spread,spread*.084,0,0,Math.PI*2);
    c.lineWidth=2.5-u*2;c.strokeStyle='#fff6d7';c.stroke();
    if(leanFX)return;
    for(let i=0;i<2;i++){
      c.scale(-1,1);
      const glow=14*Math.sin(Math.PI*u);
      Art.poly(c,[[7,1],[13+spread*.35,-glow*.43],[spread*1.2,-glow],[spread*.75,-2],[spread,1]],i?b:a,null);
      c.fillStyle='#faffff';
      c.fillRect(spread*.91,-glow*1.2,3,2);c.fillRect(spread*1.22,-glow*.51,2,2);
    }
  }
  function shield(c,state,design,t) {
    c.save();
    c.translate(state.x,state.y);
    const w=design.width*.58,h=design.height*.61;
    const strength=state.recoil>0?state.recoil/.16:0;
    const speed=design.gait==='tread'?.37:design.gait==='glide'?1.1:.62;
    const angle=t*speed;
    c.lineWidth=1.25;c.strokeStyle=design.color+'7d';
    c.beginPath();c.ellipse(0,0,w,h,0,0,Math.PI*2);c.stroke();
    if(leanFX||reduced){
      c.restore();return;
    }
    c.lineWidth=1.85;c.lineCap='round';c.strokeStyle=design.color;
    c.beginPath();
    for (let i=0;i<3;i++){
      const f=angle+i*2.094395;
      c.moveTo(w*Math.cos(f),h*Math.sin(f));
      c.ellipse(0,0,w,h,0,f,f+.68);
    }c.stroke();
    if(strength>0) {
      const f=player.x<state.x?Math.PI:0;
      c.globalAlpha=.72*strength;
      c.strokeStyle='#fffded';c.lineWidth=2.5;
      c.beginPath();c.ellipse(0,0,w,h,0,f-.66,f+.66);c.stroke();
    }
    c.restore();
  }
  function contact(c,x,y,age,dir,color) {
    const k=age/.12;
    if(leanFX) {Arenas.star(c,x,y,22,k);return;}
    c.save();c.translate(x,y);c.scale(dir,1);
    c.globalAlpha*=k;
    Art.glow(c,0,0,34,color);
    c.rotate(.25-.5*k);
    const d=11+16*k;
    Art.poly(c,[[-d,0],[-4,-4],[3,-d],[4,-3],[d*.71,0],[3,3],[-5,d],[-5,4]],'#fffee7',null);
    c.strokeStyle=color;c.lineWidth=1.8;c.beginPath();
    c.ellipse(-12*(1-k),0,6+5*(1-k),22*(1.5-k),0,-1.35,1.35);c.stroke();
    c.restore();
  }
  // Contrails are keyed to displacement, including each boss's actual facing.
  function wake(c,design,b,t,charging){
    const v=Math.abs(b.dx||0);
    if(leanFX||v<90&&!charging)return;
    const d=charging?b.dir:Math.sign(b.dx);
    const fly=design.gait==='glide'||design.gait==='orbit';
    const power=charging?1:Math.min(1,v/415);
    const y=fly?b.height*.06:b.height*.5-3;
    const x=-(fly?.35:.29)*b.width;
    c.save(); c.scale(d,1);c.translate(x,y);
    const f=power*(.91+.09*Math.cos(t*37));
    c.globalAlpha=.52+power*.25;
    if(fly){
      const len=18+59*f;
      Art.poly(c,[[6,-7],[-len,-2],[-len*.49,0],[-len*.77,5],[6,7]],design.color,null);
      Art.poly(c,[[3,-4],[-len*.5,0],[3,4]],'#fff9df',null);
    }else{
      const u=(t*4.5)%1;
      const size=14+31*f;
      c.fillStyle=design.color;c.globalAlpha=.62*(1-u);
      c.beginPath();c.moveTo(8,2);c.lineTo(-size*u,-2);
      c.lineTo(-size*(1+u),-12*f);c.lineTo(-size*.7,1);c.fill();
    }
    c.restore();
  }
  return {projectile,flare,kick,spray,shield,contact,wake};
})();
