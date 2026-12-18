// The static stage is rasterized only on entry, on art decode, or after a
// graphics change. All coordinates below use the same 960 x 540 combat space.
const Arenas = (() => {
  'use strict';
  const scenes = {
    scalar:   ['Clockwork Noel',       '#ffcc5f','#ba7038', 'brass',    20,  16],
    vector:   ['Northwind Skyport',    '#6dffcd','#398dcc', 'wing',    141, -17],
    inertia:  ['Permafrost Lock',      '#b4ebff','#518fea', 'ice',     -35,  23],
    plot:     ['Neon Data Opera',      '#ff86cf','#7c78ff', 'data',      0, -29],
    friction: ['Ember Skateworks',     '#ff9550','#6fe4ff', 'split',    16, -45],
    force:    ['Piston Citadel',       '#ffd371','#fc5153', 'brass',     7,  26],
    gravity:  ['Tidal Observatory',    '#dfa7ff','#7661e9', 'orbit',    11, -11],
    momentum: ['Midnight Viaduct',     '#ff8269','#f9bc58', 'rail',   -172,  12],
    apeman:   ['The Atom Vault',       '#77f6d8','#f3b85b', 'stone',     9, -25],
    roygbiv:  ['Spectrum Fleet',       '#a7e9ff','#bf73ff', 'spectrum',-41, 13],
    mrhu:     ['The Mineral Archive',  '#ffce7a','#76cfcb', 'stone',   -12, 15],
    prism:    ['Heart of the Geode',   '#ff6475','#58bfff', 'split',    12,-38]
  };
  const spectrum = ['#ff6671','#ff995e','#ffda64','#68f2ab','#56dfff','#838dff','#d17bff'];
  const tau = Math.PI*2;
  const buffer = document.createElement('canvas');
  const pen = buffer.getContext('2d',{alpha:false});
  // A single pre-rendered sparkle is reused at different brightnesses.
  const spark = document.createElement('canvas');
  spark.width=spark.height=64;
  const ink=spark.getContext('2d');
  const edge=ink.createRadialGradient(32,32,0,32,32,32);
  edge.addColorStop(0,'#fffdea');edge.addColorStop(.22,'#fffceaa0');edge.addColorStop(1,'#ccedff00');
  ink.fillStyle=edge;ink.fillRect(0,0,64,64);
  ink.fillStyle='#fffcf2';
  ink.beginPath();ink.moveTo(32,1);ink.lineTo(35,29);ink.lineTo(63,32);ink.lineTo(35,35);
  ink.lineTo(32,63);ink.lineTo(29,35);ink.lineTo(1,32);ink.lineTo(29,29);ink.fill();
  const images=new Map();
  let baked='', lastTitle='', speed=1, lastTick=0, clock=0;
  function resize(scale) {
    buffer.width=960*scale;
    buffer.height=540*scale;
    pen.setTransform(scale,0,0,scale,0,0);
    baked='';
  }
  function request(id) {
    let item=images.get(id);
    if (item) return item;
    const image=new Image();
    item={image,ready:false};
    images.set(id,item);
    if(images.size>3) images.delete(images.keys().next().value);
    image.decoding='async';
    image.onload=async()=>{
      try { await image.decode?.(); } catch {}
      item.ready=!!image.naturalWidth;
    };
    image.onerror=()=>{item.failed=true;};
    image.src=WinterArt.imagePath('arena-'+id);
    return item;
  }
  function prepare(id) {
    if (images.get(id)?.failed) images.delete(id);
    request(id);
    if (id==='mrhu') prepare('prism');
  }
  function title(id) {
    if(lastTitle===id)return;
    lastTitle=id;
    const el=document.getElementById('arena-place');
    el.textContent=scenes[id][0];
    el.style.color=scenes[id][1];
  }
  function grad(c,y0,y1,...colors) {
    const g=c.createLinearGradient(0,y0,0,y1);
    colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));
    return g;
  }
  function deck(c,id) {
    const [,a,b,type]=scenes[id];
    const metal=c.createLinearGradient(0,0,960,0);
    if(type==='spectrum') spectrum.forEach((col,i)=>metal.addColorStop(i/6,col));
    else {
      metal.addColorStop(0,a);
      metal.addColorStop(type==='split'?.41:.22,a);
      metal.addColorStop(.5,type==='split'?'#fff6d9':b);
      metal.addColorStop(type==='split'?.59:.78,type==='split'?b:a);
      metal.addColorStop(1,type==='split'?b:a);
    }
    c.fillStyle='#090e20';c.fillRect(0,FLOOR,960,54);
    c.fillStyle=metal;c.fillRect(0,FLOOR,960,52);
    c.fillStyle=grad(c,FLOOR,540,'#0b1124a8','#090e23df','#040818f5');
    c.fillRect(0,FLOOR,960,52);
    const prism=type==='split'||type==='ice';
    for(let i=-1;i<17;i++){
      const x=60*i, t=480+(x-480)*.9;
      c.beginPath(); c.moveTo(t,FLOOR+2); c.lineTo(x,540);
      c.lineTo(x+59,540); c.lineTo(t+53,FLOOR+2); c.closePath();
      c.fillStyle=i%2?'#0d041021':'#9ee8ff09'; c.fill();
      c.strokeStyle='#060a178c'; c.lineWidth=1.3;c.stroke();
      c.fillStyle=metal;
      if(prism){
        c.globalAlpha=.1;
        c.beginPath();c.moveTo(t,FLOOR+2);c.lineTo(t+52,FLOOR+2);
        c.lineTo(x+(i%2?8:49),506+(i*7%24));c.closePath();c.fill();
      }
      c.globalAlpha=.53;
      if(type==='data'){
        for(let k=0;k<5;k++)c.fillRect(x+7+k*9,532,6,-3-Math.abs((i*13+k*7)%18));
      } else if(type==='wing'||type==='rail'){
        c.strokeStyle=metal;c.lineWidth=2.5;
        c.beginPath();
        for(let k=0;k<3;k++){
          const u=x+16+k*10,v=type==='wing'?1:-1;
          c.moveTo(u,519);c.lineTo(u+v*7,524);c.lineTo(u,529);
        }c.stroke();
      } else if(type==='brass'||type==='stone'){
        c.strokeStyle=metal;c.lineWidth=1;
        c.beginPath();c.moveTo(x,524);c.lineTo(x+17,524);
        c.lineTo(x+30,518);c.lineTo(x+43,524);c.lineTo(x+30,530);c.lineTo(x+17,524);
        c.moveTo(x+43,524);c.lineTo(x+60,524);c.stroke();
        c.fillRect(x+28,522,4,4);
      } else {
        c.fillRect(x+8,524,39,1.5); c.fillRect(x+49,524,3,1.5);
      }
      c.globalAlpha=1;
    }
    if(type==='rail'||type==='stone'||type==='spectrum'){
      c.fillStyle='#0a1021';c.fillRect(0,510,960,4);
      c.fillStyle=metal;c.globalAlpha=.55;c.fillRect(0,509,960,1);c.globalAlpha=1;
    }
    if(type==='orbit'){
      c.strokeStyle=metal;c.globalAlpha=.28;
      for(let i=0;i<3;i++){
        c.beginPath();c.ellipse(480,507,142+i*108,13+i*8,0,0,tau);c.stroke();
      }c.globalAlpha=1;
    }
    c.fillStyle=grad(c,476,509,'#05081900','#040818aa','#05081900');
    c.fillRect(0,476,960,33);
    c.fillStyle=metal;c.fillRect(0,FLOOR-1,960,4);
    c.fillStyle='#fffde4da';c.fillRect(0,FLOOR-1,960,1.4);
    c.fillStyle=metal;c.globalAlpha=.5;c.fillRect(0,FLOOR+5,960,1);
    c.globalAlpha=1;
    c.fillStyle='#04091acc';c.fillRect(374,498,212,18);
  }
  function bake(id,img) {
    const c=pen;
    c.fillStyle=grad(c,0,500,'#111422','#17294c','#11122a');
    c.fillRect(0,0,960,540);
    if(img){
      // Keep the skyline and the upper landmarks below the status bar.
      c.drawImage(img,0,65,960,540);
      c.save();c.translate(0,65);c.scale(1,-1);c.drawImage(img,0,0,960,540);c.restore();
      c.fillStyle=grad(c,0,84,'#090923fa','#0a0a23de','#08092100');c.fillRect(0,0,960,84);
    }
    c.fillStyle=grad(c,80,FLOOR,'#08102c36','#080a2238','#08091e71','#070d24b5','#070c2090');
    c.fillRect(0,80,960,410);
    const falloff=c.createLinearGradient(0,0,960,0);
    falloff.addColorStop(0,'#03061b66');falloff.addColorStop(.19,'#03061b00');
    falloff.addColorStop(.81,'#03061b00');falloff.addColorStop(1,'#03061b66');
    c.fillStyle=falloff;c.fillRect(0,0,960,490);
    deck(c,id);
  }
  function star(c,x,y,s,alpha) {
    c.globalAlpha=alpha;
    c.drawImage(spark,x-s,y-s,s*2,s*2);
  }
  const nodes=[[146,132],[310,195],[486,139],[649,175],[840,122]];
  const gems=[[70,115],[291,174],[825,176],[217,276],[528,293],[769,303]];
  // Distinct ambient motions run on a visual clock, never the attack clock.
  function signature(c,id,t,a,b) {
    const beat=.5+.5*Math.sin(t*2.2);
    switch(id){
      case 'scalar': {
        const k=t*.18;
        for(let i=0;i<3;i++){
          const v=k+tau*i/3;
          star(c,481+176*Math.cos(v),194+42*Math.sin(v),11,.6);
        }
        star(c,481,191,18+beat*12,.62);break;
      }
      case 'vector': {
        c.globalAlpha=.17+beat*.09;c.fillStyle=a;
        c.beginPath(); c.moveTo(51,122);c.lineTo(244,83+beat*28);c.lineTo(232,106+beat*26);c.closePath();c.fill();
        star(c,51,122,13,.7);break;
      }
      case 'inertia':
        star(c,198,211,12,.2+beat*.5); star(c,750,217,12,.2+beat*.5);break;
      case 'plot': {
        const u=(t*.74)%4, i=Math.floor(u),k=u-i;
        const p=nodes[i],q=nodes[i+1];
        star(c,p[0]+k*(q[0]-p[0]),p[1]+k*(q[1]-p[1]),14,.92);break;
      }
      case 'friction':
        for(let i=0;i<11;i++){
          const u=(t*.95+i*.347)%1;
          c.globalAlpha=.86*(1-u);
          c.fillStyle=i%2?a:'#ffd488';
          c.fillRect(219-u*(55+i*8),198+u*u*156+i*4,1.5,3+u*4);
        }break;
      case 'force':
        for(let i=0;i<6;i++){
          const x=[190,294,420,539,668,769][i];
          star(c,x,351,10+beat*4,.3+beat*.35);
        }star(c,480,146,12+beat*6,.6);break;
      case 'gravity':
        for(let i=0;i<4;i++){
          const v=t*.39+tau*i/4;
          const x=281*Math.cos(v),y=43*Math.sin(v);
          star(c,480+x,175+y-x*.22,8+4*Math.sin(v),.61);
        }break;
      case 'momentum':
        c.globalAlpha=.34+beat*.56;Art.glow(c,70,180,21,a);Art.glow(c,888,194,21,a);
        star(c,228,259,16,.54+beat*.25); break;
      case 'apeman':
        for(let i=0;i<3;i++){
          const v=t*(i%2?1.4:-1.35)+i*2.05,x=82*Math.cos(v),y=22*Math.sin(v),r=i*1.05+.48;
          star(c,481+x*Math.cos(r)-y*Math.sin(r),188+x*Math.sin(r)+y*Math.cos(r),9,.85);
        }break;
      case 'roygbiv':
        star(c,355,181,18+beat*9,.72);
        for(let i=0;i<7;i++){
          const u=(t*.36+i*.253)%1;
          star(c,465+u*314,172-u*(84-18*i),7,.55);
        }break;
      case 'mrhu': {
        const i=Math.floor(t*.92)%gems.length;
        star(c,gems[i][0],gems[i][1],18,Math.sin((t*.92%1)*Math.PI)*.8);
        star(c,481,144,11+beat*6,.7);break;
      }
      case 'prism':
        for(let i=0;i<5;i++){
          const v=i*tau/5+t*.58;
          star(c,480+161*Math.cos(v),177+52*Math.sin(v),8,.76);
        }star(c,480,180,22+beat*14,.8);break;
    }
  }
  function draw(c,index,time,still,phaseTwo) {
    const id=phaseTwo?'prism':bosses[index].id;
    const scene=scenes[id], art=request(id);
    const key=art.ready?id:'pending-'+id;
    if(baked!==key){
      bake(id,art.ready?art.image:null);
      baked=key;
    }
    c.drawImage(buffer,0,0,960,540);
    if(c===ctx)title(id);
    if(still) return;
    const dt=Math.max(0,Math.min(.05,time-lastTick));lastTick=time;
    const rush=!!(mode!=='ready'&&boss?.frenzy), target=rush?1.46:1;
    speed+=(target-speed)*Math.min(1,dt*2);
    clock+=dt*speed;
    const t=clock, a=scene[1], b=scene[2], vx=scene[4],vy=scene[5];
    if(leanFX&&adapting) return;
    if(!leanFX) signature(c,id,t,a,b);
    const count=leanFX?6:22;
    for(let i=0;i<count;i++){
      const speed=1+(i%6)*.19;
      const x=((i*137.17+t*vx*speed)%970+970)%970;
      const y=84+((i*85.77+t*vy*speed)%388+388)%388;
      c.globalAlpha=(i%3+1)*.105;
      c.fillStyle=i%3===0?a:i%3===1?b:'#ecf8ff';
      const size=i%4===0?2:1;
      c.fillRect(x,y,Math.abs(vx)>100?size*6:size,id==='plot'?6:size*1.3);
    }
    c.globalAlpha=1;
  }
  return {draw,resize,prepare,scenes,star};
})();
