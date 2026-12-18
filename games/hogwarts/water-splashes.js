import { THREE } from './vendor.js';

const GRAVITY = 9.81, TAU = Math.PI * 2;
const EVENTS = 4, DROPS = 82, PATCHES = 7, COLUMNS = 14;
const levels = [0, .22, .57, .85, 1, .955];
const flare = [-.36, -.14, .24, .67, 1, .96];
const ROWS = levels.length;
const up = new THREE.Vector3(0, 1, 0);
const clamp = THREE.MathUtils.clamp;

function smooth(t) {
  const u = clamp(t, 0, 1);
  return u*u*(3-2*u);
}

function generator(seed) {
  let n=seed>>>0;
  return () => {
    n=(Math.imul(1664525,n)+1013904223)>>>0;
    return n/4294967296;
  };
}

function movingAttribute(count, size) {
  return new THREE.BufferAttribute(new Float32Array(count*size),size).setUsage(THREE.DynamicDrawUsage);
}

function makeCrown(material) {
  const count=PATCHES*COLUMNS*ROWS, faces=[];
  for(let arc=0;arc<PATCHES;arc++) {
    for(let col=0;col<COLUMNS-1;col++) {
      for(let row=0;row<ROWS-1;row++) {
        const a=(arc*COLUMNS+col)*ROWS+row, b=a+ROWS;
        faces.push(a,a+1,b,b,a+1,b+1);
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setIndex(faces);
  g.setAttribute('position',movingAttribute(count,3));
  g.setAttribute('normal',movingAttribute(count,3));
  g.setAttribute('color',movingAttribute(count,4));
  const mesh=new THREE.Mesh(g,material);
  mesh.name='Broken water-entry sheet';mesh.frustumCulled=false;
  mesh.visible=false;mesh.renderOrder=2;
  return mesh;
}

function shapeAt(e,age,s) {
  const u=clamp(age/e.duration,0,1), rise=1-Math.exp(-9*u);
  s.radius=.13+(.29+.83*e.strength)*(.09+.91*(1-Math.exp(-2.35*u)));
  s.width=(.060+.135*e.strength)*(.45+.58*Math.sin(Math.PI*u));
  s.height=(.15+.88*e.strength)*1.61*rise*(1-u)**1.25;
  s.advection=.42*(1-Math.exp(-age/.42));
  s.curl=.18+1.04*u;
  s.opacity=smooth(age/.024)*(1-smooth((u-.51)/.49));
}

function prepareCrown(e,random) {
  let turn=random()*TAU, total=0;
  for(let a=0;a<PATCHES;a++) {
    e.spans[a]=.62+random()*.94;
    total+=e.spans[a];
  }
  const colors=e.mesh.geometry.attributes.color.array;
  for(let a=0;a<PATCHES;a++) {
    const sector=TAU*e.spans[a]/total;
    const coverage=.66+.27*random(), start=turn+sector*(1-coverage)*.5;
    const finger1=.21+.16*random(), finger2=.57+.20*random();
    const width1=.070+.055*random(), width2=.080+.065*random();
    const tall1=.28+.44*random(), tall2=.20+.46*random();
    const twist=(random()-.5)*.20, wave=random()*TAU, scale=.76+.36*random();
    for(let j=0;j<COLUMNS;j++) {
      const i=a*COLUMNS+j, c=e.columns[i], t=j/(COLUMNS-1);
      c.theta=start+sector*coverage*t;
      const p1=(t-finger1)/width1, p2=(t-finger2)/width2;
      const tip1=Math.exp(-p1*p1), tip2=Math.exp(-p2*p2);
      const end=smooth(Math.min(t,1-t)/.20);
      const facing=e.headingX*Math.cos(c.theta)+e.headingZ*Math.sin(c.theta);
      const crest=Math.max(tip1,tip2);
      c.top=(.09+.91*end)*(.32+.08*Math.sin(wave+4*t)+tall1*tip1+tall2*tip2)
        *scale*(1+.28*e.oblique*facing);
      c.radius=1+.105*e.oblique*facing+.038*Math.sin(3*c.theta+e.phase)+.021*Math.cos(7*c.theta-e.phase);
      c.twist=twist+.044*Math.sin(5*t+wave);
      c.tip=crest;
      for(let row=0;row<ROWS;row++) {
        const k=i*ROWS+row, h=levels[row];
        const bubbles=(row===0?.08:row===1?.13:row===2?.10:row===3?.21:row===4?.57:.43)
          *(.48+.46*crest+.13*Math.sin(13*t+wave));
        colors[k*4]=.055+.60*bubbles;
        colors[k*4+1]=.119+.60*bubbles;
        colors[k*4+2]=.132+.54*bubbles;
        e.alpha[k]=(.29+.20*h+.35*bubbles)*(.20+.80*smooth(Math.min(t,1-t)/.11));
      }
    }
    turn+=sector;
  }
}

function updateCrown(e,age,s) {
  const mesh=e.mesh, g=mesh.geometry;
  const positions=g.attributes.position.array, normals=g.attributes.normal.array, colors=g.attributes.color.array;
  mesh.visible=age<e.duration;
  if(!mesh.visible) return;
  shapeAt(e,age,s);
  mesh.position.set(e.x+e.driftX*s.advection,e.y,e.z+e.driftZ*s.advection);
  for(let i=0;i<e.columns.length;i++) {
    const c=e.columns[i];
    for(let row=0;row<ROWS;row++) {
      const k=i*ROWS+row, h=levels[row], angle=c.theta+c.twist*s.curl*h;
      const r=s.radius*c.radius+s.width*flare[row]*(.82+.32*c.tip);
      positions[k*3]=r*Math.cos(angle);
      positions[k*3+1]=.006+h*s.height*c.top;
      positions[k*3+2]=r*Math.sin(angle);
      colors[k*4+3]=e.alpha[k]*s.opacity;
    }
  }
  // Difference along the sheet and along the rim gives a liquid highlight
  // that follows each narrowing ligament and the little fold over its lip.
  for(let i=0;i<e.columns.length;i++) {
    const j=i%COLUMNS;
    for(let row=0;row<ROWS;row++) {
      const k=i*ROWS+row, a=(k-(j?ROWS:0))*3, b=(k+(j<COLUMNS-1?ROWS:0))*3;
      const lo=(k-(row?1:0))*3, hi=(k+(row<ROWS-1?1:0))*3;
      const tx=positions[b]-positions[a], ty=positions[b+1]-positions[a+1], tz=positions[b+2]-positions[a+2];
      const hx=positions[hi]-positions[lo], hy=positions[hi+1]-positions[lo+1], hz=positions[hi+2]-positions[lo+2];
      const nx=hy*tz-hz*ty, ny=hz*tx-hx*tz, nz=hx*ty-hy*tx;
      const inv=1/Math.max(1e-12,Math.hypot(nx,ny,nz));
      normals[k*3]=nx*inv;normals[k*3+1]=ny*inv;normals[k*3+2]=nz*inv;
    }
  }
  g.attributes.position.needsUpdate=true;g.attributes.normal.needsUpdate=true;g.attributes.color.needsUpdate=true;
}

function prepareDrops(e,random,s) {
  e.count=Math.min(DROPS,Math.round(19+63*Math.sqrt(e.strength)));
  e.lifetime=e.duration;
  for(let i=0;i<e.count;i++) {
    const drop=e.drops[i];
    // Spray sheds from the drawn rim, preferentially from its tall fingers.
    let c=e.columns[Math.floor(random()*e.columns.length)];
    const alternative=e.columns[Math.floor(random()*e.columns.length)];
    if(alternative.tip>c.tip && random()<.72) c=alternative;
    drop.delay=e.duration*(.035+.44*random()**1.65);
    shapeAt(e,drop.delay,s);
    const a=c.theta+c.twist*s.curl+(random()-.5)*.055;
    const cx=Math.cos(a), cz=Math.sin(a);
    const r=s.radius*c.radius+s.width*(.82+.32*c.tip);
    drop.x=e.x+e.driftX*s.advection+cx*r;
    drop.y=e.y+.006+s.height*c.top;
    drop.z=e.z+e.driftZ*s.advection+cz*r;
    const radial=(.48+.83*random()+1.82*e.strength*random())*(.82+.22*c.tip);
    const sideways=(random()-.5)*(.32+.69*e.strength), carry=.63+.40*random();
    drop.vx=e.driftX*carry+cx*radial-cz*sideways;
    drop.vz=e.driftZ*carry+cz*radial+cx*sideways;
    drop.vy=.79+(.94+3.55*e.strength)*(.16+.84*random())+.57*c.tip;
    drop.radius=(.0039+.0160*random()**2.2)*(.84+.38*e.strength);
    const air=random()**2;
    drop.red=.14+.38*air;drop.green=.24+.39*air;drop.blue=.27+.34*air;
    drop.flight=(drop.vy+Math.sqrt(drop.vy*drop.vy+2*GRAVITY*(drop.y-e.y)))/GRAVITY;
    e.lifetime=Math.max(e.lifetime,drop.delay+drop.flight);
  }
}

export class WaterSplashes {
  constructor(parent) {
    this.root=new THREE.Group();this.root.name='Water entry spray';
    this.root.userData.water=true;this.root.visible=false;parent.add(this.root);
    this.sheetMaterial=new THREE.MeshPhysicalMaterial({
      color:0xffffff,vertexColors:true,transparent:true,depthWrite:false,side:THREE.DoubleSide,
      roughness:.19,metalness:0,ior:1.333
    });
    this.sheetMaterial.forceSinglePass=true;
    this.dropMaterial=new THREE.MeshPhysicalMaterial({
      color:0xffffff,transparent:true,opacity:.79,depthWrite:false,roughness:.16,metalness:0,ior:1.333
    });
    this.events=Array.from({length:EVENTS},()=>{
      const mesh=makeCrown(this.sheetMaterial);this.root.add(mesh);
      return {mesh,time:-Infinity,lifetime:0,count:0,spans:new Float32Array(PATCHES),
        alpha:new Float32Array(PATCHES*COLUMNS*ROWS),
        columns:Array.from({length:PATCHES*COLUMNS},()=>({})),drops:Array.from({length:DROPS},()=>({}))};
    });
    this.spray=new THREE.InstancedMesh(new THREE.SphereGeometry(1,8,6),this.dropMaterial,EVENTS*DROPS);
    this.spray.name='Ballistic water droplets';this.spray.frustumCulled=false;this.spray.renderOrder=3;
    this.spray.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.spray.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(EVENTS*DROPS*3),3)
      .setUsage(THREE.DynamicDrawUsage);
    this.spray.count=0;this.spray.visible=false;this.root.add(this.spray);
    this.form={};this.transform=new THREE.Object3D();this.direction=new THREE.Vector3();
    this.serial=0;this.lastTime=-Infinity;
  }

  emit({x,y,z,time,vx,vy,vz}) {
    if(!Number.isFinite(x+y+z+time+vx+vy+vz)) return;
    const lateral=Math.hypot(vx,vz), down=clamp(-vy,0,20);
    const force=Math.hypot(down,.42*Math.min(12,lateral));
    if(force<.12) return;
    const e=this.events[this.serial%EVENTS];
    const random=generator(Math.imul(++this.serial,2246822519)^Math.floor(time*1000)^Math.floor(x*701+z*307));
    e.x=x;e.y=y;e.z=z;e.time=time;e.phase=random()*TAU;
    e.strength=1-Math.exp(-force/8.5);
    e.headingX=lateral>0?vx/lateral:0;e.headingZ=lateral>0?vz/lateral:0;
    e.oblique=lateral/Math.max(.1,lateral+down);
    const carry=.35*Math.min(lateral,11);
    e.driftX=e.headingX*carry;e.driftZ=e.headingZ*carry;
    e.duration=.40+.30*e.strength;
    prepareCrown(e,random);prepareDrops(e,random,this.form);
    this.root.visible=true;
  }

  update(time) {
    let visible=0, active=false;
    const m=this.transform, colors=this.spray.instanceColor.array;
    for(const e of this.events) {
      if(time<this.lastTime-.1 && e.time>time+.05) e.time=-Infinity;
      const age=time-e.time;
      if(age<0 || age>=e.lifetime || !Number.isFinite(age)) {e.mesh.visible=false;continue;}
      active=true;updateCrown(e,age,this.form);
      for(let i=0;i<e.count;i++) {
        const d=e.drops[i], a=age-d.delay;
        if(a<=0 || a>=d.flight) continue;
        const vy=d.vy-GRAVITY*a;
        m.position.set(d.x+d.vx*a,d.y+d.vy*a-.5*GRAVITY*a*a,d.z+d.vz*a);
        const speed=this.direction.set(d.vx,vy,d.vz).length();
        m.quaternion.setFromUnitVectors(up,this.direction.multiplyScalar(1/Math.max(speed,1e-8)));
        const stretch=1+Math.min(1.05,.18*speed);
        const radius=d.radius*smooth(a/.014)*smooth((d.flight-a)/.020);
        const width=radius/Math.sqrt(stretch);
        m.scale.set(width,radius*stretch,width);m.updateMatrix();
        this.spray.setMatrixAt(visible,m.matrix);
        colors[3*visible]=d.red;colors[3*visible+1]=d.green;colors[3*visible+2]=d.blue;
        visible++;
      }
    }
    this.spray.count=visible;this.spray.visible=visible>0;
    if(visible) {
      this.spray.instanceMatrix.clearUpdateRanges();this.spray.instanceMatrix.addUpdateRange(0,16*visible);
      this.spray.instanceColor.clearUpdateRanges();this.spray.instanceColor.addUpdateRange(0,3*visible);
      this.spray.instanceMatrix.needsUpdate=true;this.spray.instanceColor.needsUpdate=true;
    }
    this.root.visible=active;this.lastTime=time;
  }

  dispose() {
    this.root.removeFromParent();
    for(const e of this.events) e.mesh.geometry.dispose();
    this.spray.dispose();this.spray.geometry.dispose();
    this.sheetMaterial.dispose();this.dropMaterial.dispose();
  }
}
