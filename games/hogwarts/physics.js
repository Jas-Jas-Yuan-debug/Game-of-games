import { THREE, RAPIER } from './vendor.js';
import { waveHeight } from './lake-surface.js';

export const STEP = 1 / 60;
// Rapier measures a capsule's half segment between its two round caps.
const STANDING = {half:.48, radius:.18, eye:.51};
const TUCKED = {half:.255, radius:.095, eye:.24};
const halfSize = p => p.half + p.radius;
const SWIM_EYE = .41;
export const BALL_RADIUS = .18;
const BALL_MASS = .55, G = 9.81, WATER_DENSITY = 1000;
const BALL_AREA = Math.PI*BALL_RADIUS**2, BALL_VOLUME = 4*Math.PI*BALL_RADIUS**3/3;
const UP = {x:0,y:1,z:0}, DOWN = {x:0,y:-1,z:0}, IDENTITY = {x:0,y:0,z:0,w:1};
const FIXED = RAPIER.QueryFilterFlags.ONLY_FIXED;
const SPEEDS = {walk:[4,8], swim:[2,6], fly:[50,100]};
export const movementSpeed = (mode,fast,sprint=false) => mode==='walk' && sprint ? 14 : SPEEDS[mode][fast ? 1 : 0];
const vec = a => new THREE.Vector3(...a);
const clamp = THREE.MathUtils.clamp;

// Sample a dry contour of the actual terrain, including curved shorelines.
// Deck landings are also supplied by the boathouse viewpoint.
function shoreContour(points, indices, height, landings) {
  const tri = [new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()];
  for (let i=0;i<indices.length;i+=3) {
    for (let j=0;j<3;j++) tri[j].fromArray(points,3*indices[i+j]);
    const edges=[];
    for(let j=0;j<3;j++) {
      const a=tri[j], b=tri[(j+1)%3];
      if ((a.y < height) !== (b.y < height))
        edges.push(a.clone().lerp(b,(height-a.y)/(b.y-a.y)));
    }
    if(edges.length!==2) continue;
    const steps=Math.max(1,Math.ceil(edges[0].distanceTo(edges[1])/3));
    for(let k=0;k<steps;k++) landings.push(edges[0].clone().lerp(edges[1],(k+.5)/steps));
  }
}

// Adjacent closed rectangles with matching sides describe the same water.
// Join horizontal strips first, then join strips with the same X extent.
function compactWaterCells(cells) {
  for (const fixed of [1, 0]) {
    const sweep = 1 - fixed;
    const sorted = [...cells].sort((a, b) => a[fixed] - b[fixed]
      || a[fixed + 2] - b[fixed + 2] || a[sweep] - b[sweep]);
    const merged = [];
    for (const cell of sorted) {
      const previous = merged.at(-1);
      if (previous && previous[fixed] === cell[fixed] && previous[fixed + 2] === cell[fixed + 2]
          && cell[sweep] <= previous[sweep + 2]) {
        previous[sweep + 2] = Math.max(previous[sweep + 2], cell[sweep + 2]);
      } else {
        merged.push([...cell]);
      }
    }
    cells = merged;
  }
  const area = r => (r[2] - r[0]) * (r[3] - r[1]);
  return cells.sort((a, b) => area(b) - area(a));
}

export class CastlePhysics {
  constructor(meta, buffer) {
    this.waterY = meta.water;
    this.waterCells = compactWaterCells(meta.waterCells);
    this.profiles = meta.contactMaterials;
    this.surfaceByHandle = new Map();
    this.shore = [];
    this.trackEdges = [];
    this.world = new RAPIER.World({x:0,y:-G,z:0});
    this.world.timestep = STEP;
    this.world.maxCcdSubsteps=4;
    this.elapsed=0;
    this.addSurfaces(meta.colliders,buffer);
    for (const key of ['boathouse','lake']) {
      if(meta.locations[key]) this.shore.push(vec(meta.locations[key].ground));
    }
    this.world.step();
    this.player = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0,400,0));
    this.posture = STANDING;
    this.shapes = new Map([STANDING,TUCKED].map(p=>[p,new RAPIER.Capsule(p.half,p.radius)]));
    this.capsule = this.world.createCollider(RAPIER.ColliderDesc.capsule(STANDING.half,STANDING.radius),this.player);
    this.controller = this.world.createCharacterController(.018);
    this.controller.setUp(UP);
    this.controller.enableAutostep(.39,.24,false);
    this.controller.setMaxSlopeClimbAngle(Math.PI*.27);
    this.controller.setMinSlopeSlideAngle(Math.PI*.30);
    this.controller.enableSnapToGround(.32);
    this.controller.setApplyImpulsesToDynamicBodies(true);
    this.controller.setCharacterMass(72);
    this.balls = [];
    this.ballShape = new RAPIER.Ball(BALL_RADIUS);
    this.immersion = new WeakMap();
    this.waterEntries = [];
    this.vertical = 0; this.grounded = false;
    this.eye = new THREE.Vector3(); this.next = new THREE.Vector3();
    this.walkingVelocity = new THREE.Vector3();
    this.heading = new THREE.Vector3(); this.side = new THREE.Vector3(); this.motion = new THREE.Vector3();
    this.probe = new THREE.Vector3(); this.clearance = new THREE.Vector3();
    this.lastFooting = null; this.tuckDirection = new THREE.Vector3();
  }
  addSurfaces(items,buffer) {
    for(const item of items) {
      const vertices=new Float32Array(buffer,item.offset,item.vertices*3);
      const indices=new Uint32Array(buffer,item.offset+vertices.byteLength,item.triangles*3);
      const source=this.profiles.sources[item.name]||item.name;
      const key=this.profiles.colliders[item.name] || item.surface || this.profiles.defaultSurface;
      const material=this.profiles.materials[key];
      // The bundled Rapier's internal-edge mode discards reverse-face hits.
      // Castle masonry and the cliff shell can be approached from either side in flight.
      const flags=key==='stone'||key==='rock'?RAPIER.TriMeshFlags.MERGE_DUPLICATE_VERTICES:RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES;
      const desc=RAPIER.ColliderDesc.trimesh(vertices,indices,flags)
        .setFriction(material.mu).setRestitution(material.restitution);
      if(item.pose){
        const [x,z,y,w]=item.pose;
        desc.setTranslation(x,0,z).setRotation({x:0,y,z:0,w});
      }
      const collider=this.world.createCollider(desc);
      this.surfaceByHandle.set(collider.handle,material);
      if(source.startsWith('Highland terrain | shores')) shoreContour(vertices,indices,this.waterY+.60,this.shore);
    }
  }
  canSeeResident(position,head){
    const delta=head.clone().sub(position),length=delta.length();
    if(length<=.15)return true;
    return !this.world.castRay(new RAPIER.Ray(position,delta.normalize()),length-.15,true,FIXED);
  }
  walkingApproach(start,end) {
    const dx=end[0]-start[0],dz=end[2]-start[2],span=Math.hypot(dx,dz);
    if(span<.12)return Math.abs(start[1]-end[1])<.85?[end]:null;
    const steps=Math.ceil(span/.8),points=[start];
    let last=start;
    for(let i=1;i<=steps;i++){
      const x=start[0]+dx*i/steps,z=start[2]+dz*i/steps,top=last[1]+.8;
      const floor=this.world.castRay(new RAPIER.Ray({x,y:top,z},DOWN),1.6,true,FIXED);
      if(!floor)return null;
      const y=top-floor.timeOfImpact;
      if(y<this.waterY+.1&&this.inLake(x,z))return null;
      const step=new THREE.Vector3(x-last[0],y-last[1],z-last[2]);
      const ray=new RAPIER.Ray({x:last[0],y:last[1]+.65,z:last[2]},step.clone().normalize());
      if(this.world.castRay(ray,step.length(),true,FIXED))return null;
      last=[x,y,z];
      if(i%4===0&&i<steps)points.push(last);
    }
    return Math.abs(last[1]-end[1])<.85?[...points,end]:null;
  }
  inLake(x,z) {
    return this.waterCells.some(([x0,z0,x1,z1])=>x>=x0 && x<=x1 && z>=z0 && z<=z1);
  }
  litSurface(eye,direction) {
    const hit=this.world.castRayAndGetNormal(new RAPIER.Ray(eye,direction),26,true,FIXED);
    if(!hit)return 0;
    const cosine=Math.max(0,-direction.dot(hit.normal));
    return cosine/Math.max(.12,hit.timeOfImpact**2);
  }
  // A partly immersed sphere accelerates some of the surrounding water. Carry
  // that added inertia through buoyancy and drag, and shed it as the ball rises.
  fluidForces(ball) {
    const p=ball.translation(), v=ball.linvel(), r=BALL_RADIUS;
    const inWaterArea=p.y+Math.min(0,v.y)*STEP<this.waterY+r+.75 && this.inLake(p.x,p.z);
    const level=inWaterArea ? this.waterY+waveHeight(p.x,p.z,this.elapsed) : this.waterY;
    const depth=level+r-p.y;
    let state=this.immersion.get(ball);
    if(inWaterArea && !state) {
      state={x:p.x,y:p.y,z:p.z,gap:-depth,vy:v.y,wet:false,added:0,sideAdded:0};
      this.immersion.set(ball,state);
    }
    if(!inWaterArea && state){this.immersion.delete(ball);state=null;}
    if(state) {
      if(!state.wet && depth>=0 && state.gap>0) {
        const f=state.gap/(state.gap+depth);
        const x=state.x+(p.x-state.x)*f, z=state.z+(p.z-state.z)*f;
        if(state.vy<-.45 || Math.hypot(v.x,v.z)>2.4) {
          const time=this.elapsed-STEP*(1-f);
          this.waterEntries.push({x,y:this.waterY+waveHeight(x,z,time),z,time,vx:v.x,vy:state.vy,vz:v.z});
        }
        state.wet=true;
      }
      if(depth<-.035)state.wet=false;
      Object.assign(state,{x:p.x,y:p.y,z:p.z,gap:-depth,vy:v.y});
    }
    if(!inWaterArea || depth<=0) {
      if(state){state.added=0;state.sideAdded=0;}
      const speed=Math.hypot(v.x,v.y,v.z), factor=1/(1+.5*1.2*.47*BALL_AREA*speed*STEP/BALL_MASS);
      ball.applyImpulse({x:BALL_MASS*(factor-1)*v.x,y:BALL_MASS*(factor-1)*v.y,z:BALL_MASS*(factor-1)*v.z},false);
      return;
    }
    const h=clamp(depth,0,2*r), volume=Math.PI*h*h*(r-h/3);
    const wetRadius=h>=r?r:Math.sqrt(h*(2*r-h));
    const area=Math.PI*wetRadius**2, fraction=volume/BALL_VOLUME;
    const added=.5*WATER_DENSITY*BALL_VOLUME*(wetRadius/r)**3;
    const sideAdded=.5*WATER_DENSITY*volume;
    const verticalMass=BALL_MASS+added, sideMass=BALL_MASS+sideAdded;
    const surfaceSpeed=(level-this.waterY-waveHeight(p.x,p.z,this.elapsed-STEP))/STEP;
    // Incoming momentum entrains resting water. Outflow carries its own momentum away.
    let vertical=(v.y-surfaceSpeed)*(1-Math.max(0,added-state.added)/verticalMass);
    const lateralKeep=1-Math.max(0,sideAdded-state.sideAdded)/sideMass;
    state.added=added;state.sideAdded=sideAdded;
    const buoyancy=(WATER_DENSITY*volume-BALL_MASS)*G;
    vertical+=buoyancy/verticalMass*STEP;
    const slosh=1.5*Math.sqrt(WATER_DENSITY*G*area*verticalMass)*Math.min(1,h/r);
    vertical/=1+(slosh+.5*WATER_DENSITY*.82*area*Math.abs(vertical))*STEP/verticalMass;
    const horizontal=Math.hypot(v.x,v.z)*lateralKeep;
    const sideArea=r*r*Math.acos(clamp((r-h)/r,-1,1))-(r-h)*Math.sqrt(Math.max(0,h*(2*r-h)));
    const lateral=lateralKeep/(1+.5*WATER_DENSITY*.65*sideArea*horizontal*STEP/sideMass);
    // Rapier integrates gravity after this impulse, including contact/CCD resolution.
    ball.applyImpulse({x:BALL_MASS*v.x*(lateral-1),y:BALL_MASS*(vertical+surfaceSpeed+G*STEP-v.y),z:BALL_MASS*v.z*(lateral-1)},false);
    const spin=ball.angvel(), spinKeep=1/(1+4*Math.sqrt(fraction)*STEP);
    ball.setAngvel({x:spin.x*spinKeep,y:spin.y*spinKeep,z:spin.z*spinKeep},false);
  }
  rollingResistance(ball) {
    const collider=ball.collider(0), velocity=ball.linvel();
    const inertia=.4*BALL_MASS*BALL_RADIUS**2;
    this.world.contactPairsWith(collider,other=>{
      const surface=this.surfaceByHandle.get(other.handle);
      if(!surface)return;
      this.world.contactPair(collider,other,manifold=>{
        if(!manifold.numSolverContacts())return;
        const n=manifold.normal(), normalSpeed=velocity.x*n.x+velocity.y*n.y+velocity.z*n.z;
        if(Math.abs(normalSpeed)>.45)return;
        let load=0;
        for(let i=0;i<manifold.numContacts();i++)load+=manifold.contactImpulse(i);
        if(load<=0)return;
        const w=ball.angvel(), spin=w.x*n.x+w.y*n.y+w.z*n.z;
        const x=w.x-spin*n.x,y=w.y-spin*n.y,z=w.z-spin*n.z;
        const roll=Math.hypot(x,y,z);
        // Contact deformation resists rolling. For a solid rolling sphere the
        // effective inertia about the contact is I + mR² (parallel-axis rule).
        const moment=surface.rolling*load*BALL_RADIUS*1.4;
        const damping=roll>0 ? Math.min(inertia,moment/roll) : 0;
        const twist=Math.sign(spin)*Math.min(inertia*Math.abs(spin),surface.mu*load*.008);
        ball.applyTorqueImpulse({x:-damping*x-twist*n.x,y:-damping*y-twist*n.y,z:-damping*z-twist*n.z},false);
      });
    });
  }
  step() {
    this.elapsed+=STEP;
    while(this.waterEntries.length && this.waterEntries[0].time<this.elapsed-1.5)this.waterEntries.shift();
    for(const ball of this.balls)if(!ball.isSleeping())this.fluidForces(ball);
    this.world.step();
    for(const ball of this.balls)if(!ball.isSleeping())this.rollingResistance(ball);
  }
  placeEye(eye) {
    this.walkingVelocity.set(0,0,0);
    const center=eye.clone();center.y-=this.posture.eye;
    this.player.setTranslation(center,true);this.player.setNextKinematicTranslation(center);
    this.vertical=0;this.grounded=false;
    this.world.propagateModifiedBodyPositionsToColliders();
    return this.readEye();
  }
  startOnGround(record) {
    this.setPosture(STANDING);
    const p=vec(record.ground),origin=p.clone();origin.y+=2.2;
    const hit=this.world.castRay(new RAPIER.Ray(origin,DOWN),65,true,FIXED);
    if(hit)p.y=origin.y-hit.timeOfImpact;
    p.y+=halfSize(STANDING)+STANDING.eye+.045;
    return this.placeEye(p);
  }
  ashore() {
    const pos=this.player.translation();
    const distance=p=>(p.x-pos.x)**2+(p.z-pos.z)**2;
    for(const p of this.shore.slice().sort((a,b)=>distance(a)-distance(b))) {
      // Cast from above the castle to reject a bank covered by a cliff or roof.
      const origin={x:p.x,y:520,z:p.z};
      const hit=this.world.castRayAndGetNormal(new RAPIER.Ray(origin,DOWN),530,true,FIXED);
      if(!hit||hit.normal.y<.74)continue;
      const y=origin.y-hit.timeOfImpact;
      if(y<this.waterY+.15||Math.abs(y-p.y)>.65)continue;
      const center=new THREE.Vector3(p.x,y+halfSize(STANDING)+.06,p.z);
      if(!this.fits(center,STANDING))continue;
      this.setPosture(STANDING);
      center.y+=STANDING.eye;
      return this.placeEye(center);
    }
    return null;
  }
  readEye() {
    this.eye.copy(this.player.translation());this.eye.y+=this.posture.eye;return this.eye;
  }
  fits(center,posture) {
    return !this.world.intersectionWithShape(center,IDENTITY,this.shapes.get(posture),undefined,undefined,this.capsule);
  }
  setPosture(posture) {
    if(this.posture===posture)return;
    this.posture=posture;this.capsule.setShape(this.shapes.get(posture));
  }
  changeOnFoot(posture) {
    if(this.posture===posture)return true;
    const center=this.probe.copy(this.player.translation());
    center.y+=halfSize(posture)-halfSize(this.posture);
    if(!this.fits(center,posture))return false;
    this.setPosture(posture);
    this.player.setTranslation(center,true);this.player.setNextKinematicTranslation(center);
    this.world.propagateModifiedBodyPositionsToColliders();
    return true;
  }
  landFromFlight(fallback) {
    const eye=this.readEye().clone();
    for(const [dx,dz] of [[0,0],[.5,0],[-.5,0],[0,.5],[0,-.5],[1.2,0],[-1.2,0],[0,1.2],[0,-1.2]]) {
      const from=eye.clone().add(new THREE.Vector3(dx,.06,dz));
      const hit=this.world.castRayAndGetNormal(new RAPIER.Ray(from,DOWN),10000,true,FIXED);
      const floor=hit?from.y-hit.timeOfImpact:-Infinity;
      if(this.inLake(from.x,from.z)&&floor<this.waterY-.45) {
        // The lake's outline also lies beneath the castle foundations. Test the
        // actual shoreline and lakebed before surfacing a pilot in that column.
        const sky={x:from.x,y:Math.max(from.y,600),z:from.z};
        const bed=this.world.castRay(new RAPIER.Ray(sky,DOWN),10000,true,FIXED);
        const top=bed?sky.y-bed.timeOfImpact:-Infinity;
        if(top<this.waterY-.45&&eye.y>=top-.1){
          this.setLocomotion('swim');from.y=this.waterY+SWIM_EYE;this.placeEye(from);return 'swim';
        }
      }
      if(!hit||hit.normal.y<.64)continue;
      for(const posture of [STANDING,TUCKED]) {
        from.y=floor+halfSize(posture)+.035;
        if(!this.fits(from,posture))continue;
        this.setLocomotion('walk');this.setPosture(posture);from.y+=posture.eye;
        this.placeEye(from);return 'walk';
      }
    }
    this.setLocomotion('walk');
    if(this.lastFooting){
      const center=this.lastFooting.clone();center.y+=halfSize(STANDING)+.035;
      if(this.fits(center,STANDING)){
        this.setPosture(STANDING);center.y+=STANDING.eye;this.placeEye(center);return 'walk';
      }
    }
    this.startOnGround(fallback);
    return 'walk';
  }
  setLocomotion(mode) {
    this.walkingVelocity.set(0,0,0);
    this.vertical=0;this.grounded=false;
    if(mode==='walk')this.controller.enableSnapToGround(.32);
    else this.controller.disableSnapToGround();
    this.capsule.setEnabled(mode==='walk'||mode==='swim');
    if(mode==='swim')this.setPosture(STANDING);
  }
  climbPlatform(p) {
    const feetY=p.y-halfSize(STANDING),radius=STANDING.radius;
    for(const [a,b] of this.trackEdges){
      const dx=b[0]-a[0],dz=b[2]-a[2],length=Math.hypot(dx,dz);
      const tx=dx/length,tz=dz/length,nx=-tz,nz=tx;
      const along=(p.x-a[0])*tx+(p.z-a[2])*tz;
      const outside=-((p.x-a[0])*nx+(p.z-a[2])*nz);
      const inward=this.motion.x*nx+this.motion.z*nz;
      const rise=a[1]-feetY;
      if(inward<=0 || outside<0 || outside>radius+.05+inward ||
         along<radius || along>length-radius || rise<=.1 || rise>1.65)continue;

      // Sweep up from the track, then onto the deck. Low roofs and train cars
      // participate in both checks, including cars with kinematic bodies.
      const shape=this.shapes.get(STANDING),lift=rise+.04;
      if(this.world.castShape(p,IDENTITY,UP,shape,0,lift,false,undefined,undefined,this.capsule))continue;
      this.probe.copy(p);this.probe.y+=lift;
      const shift=outside+radius+.06;
      this.clearance.set(nx,0,nz);
      if(this.world.castShape(this.probe,IDENTITY,this.clearance,shape,0,shift,false,undefined,undefined,this.capsule))continue;
      this.next.copy(this.probe).addScaledVector(this.clearance,shift);
      if(!this.fits(this.next,STANDING))continue;
      this.player.setNextKinematicTranslation(this.next);this.vertical=0;
      return true;
    }
    return false;
  }
  move(mode,view,input) {
    this.walkingVelocity.set(0,0,0);
    this.heading.copy(view);if(mode!=='fly')this.heading.y=0;
    this.heading.normalize();this.side.set(-view.z,0,view.x).normalize();
    this.motion.copy(this.heading).multiplyScalar(input.forward).addScaledVector(this.side,input.strafe);
    if(mode==='fly')this.motion.y+=input.rise;
    this.motion.normalize().multiplyScalar(movementSpeed(mode,input.fast,input.sprint)*(input.pace??1)*STEP);
    if(mode==='fly'){
      this.next.copy(this.player.translation()).add(this.motion);
      this.player.setNextKinematicTranslation(this.next);
      return 'fly';
    }
    if(mode==='walk'){
      if(input.crouch)this.changeOnFoot(TUCKED);
      else if(this.posture===TUCKED){
        // Keep tucked until both the head and shoulders have cleared the opening.
        this.clearance.copy(this.player.translation()).addScaledVector(this.tuckDirection,.30);
        this.clearance.y+=halfSize(STANDING)-halfSize(TUCKED);
        if(this.fits(this.clearance,STANDING))this.changeOnFoot(STANDING);
      }
    }
    let p=this.player.translation();
    if(mode==='walk') {
      if(this.grounded && !input.jump && this.posture===STANDING && this.climbPlatform(p))return 'walk';
      if(input.jump && this.grounded)this.vertical=5.5;
      this.vertical=Math.max(-62,this.vertical-G*STEP);
      this.motion.y=this.vertical*STEP;
    } else if(mode==='swim') {
      // Keep the swimmer's eyes above the surface, with a capped vertical correction.
      const level=this.waterY+waveHeight(p.x,p.z,this.elapsed);
      this.motion.y=clamp((level+SWIM_EYE-this.posture.eye-p.y)*6,-2,5)*STEP;
    }
    this.controller.computeColliderMovement(this.capsule,this.motion);
    let actual=this.controller.computedMovement();
    const wanted=Math.hypot(this.motion.x,this.motion.z);
    if(mode==='walk'&&this.posture===STANDING&&wanted>.001&&
       Math.hypot(actual.x,actual.z)<wanted*.45){
      this.tuckDirection.set(this.motion.x,0,this.motion.z).normalize();
      this.clearance.copy(p).addScaledVector(this.tuckDirection,.29);
      // A contact on a paving seam can shorten one step even in the open.
      // Only crouch if there is an actual obstruction at standing height.
      const lowOpening=!this.fits(this.probe.copy(this.clearance).addScaledVector(UP,.035),STANDING);
      this.clearance.y+=halfSize(TUCKED)-halfSize(STANDING);
      const blocked=this.world.castShape({x:p.x,y:this.clearance.y,z:p.z},IDENTITY,this.tuckDirection,
        this.shapes.get(TUCKED),0,.29,true,undefined,undefined,this.capsule);
      if(lowOpening&&!blocked&&this.fits(this.clearance,TUCKED)&&this.changeOnFoot(TUCKED)){
        p=this.player.translation();this.controller.computeColliderMovement(this.capsule,this.motion);
        actual=this.controller.computedMovement();
      }
    }
    if(mode==='walk' && this.vertical>0 && actual.y+.001<this.motion.y)this.vertical=0;
    this.grounded=this.controller.computedGrounded();
    if(this.grounded && this.vertical<0)this.vertical=-.45;
    this.next.copy(p).add(actual);
    this.walkingVelocity.set(actual.x,0,actual.z).clampLength(0,wanted).divideScalar(STEP);
    if(mode==='walk'&&this.grounded&&this.posture===STANDING) {
      if(!this.lastFooting)this.lastFooting=new THREE.Vector3();
      this.lastFooting.copy(this.next);this.lastFooting.y-=halfSize(STANDING);
    }
    let result=mode;
    if(mode==='swim') {
      if(!this.inLake(this.next.x,this.next.z) || (this.grounded && this.next.y>this.waterY+.24))result='walk';
    } else if(this.next.y<=this.waterY && this.inLake(this.next.x,this.next.z)) {
      result='swim';
      this.next.y=Math.max(this.next.y,this.waterY+SWIM_EYE-STANDING.eye);
    }
    this.player.setNextKinematicTranslation(this.next);
    if(result!==mode)this.setLocomotion(result);
    return result;
  }
  throwBall(eye,view) {
    const side=new THREE.Vector3(-view.z,0,view.x).normalize();
    if(side.lengthSq()<.01)side.set(1,0,0);
    let offset=null;
    // Sweep the whole ball along the hand path. In a recess the hand can
    // release close to the body or to either side of the camera.
    for(const [forward,lateral,drop] of [[.58,-.32,.22],[.63,0,.12],[.24,.29,.16],[.24,-.29,.16],[-.2,.28,.12],[-.2,-.28,.12]]) {
      const reach=view.clone().multiplyScalar(forward).addScaledVector(side,lateral);
      reach.y-=drop;
      const distance=reach.length(), direction=reach.divideScalar(distance);
      const hit=this.world.castShape(eye,IDENTITY,direction,this.ballShape,0,distance,true,undefined,undefined,this.capsule);
      const free=hit?Math.min(distance,hit.time_of_impact-.012):distance;
      if(free<.07)continue;
      const p=eye.clone().addScaledVector(direction,free);
      if(!this.world.intersectionWithShape(p,IDENTITY,this.ballShape,undefined,undefined,this.capsule) &&
        (!this.capsule.isEnabled() || !this.capsule.intersectsShape(this.ballShape,p,IDENTITY))) {offset=p;break;}
    }
    if(!offset)return null;
    // Aim from the free hand toward the crosshair. The hand torch sits on
    // the right, so the hand and ball do not start in the centre of its beam.
    const aim=eye.clone().addScaledVector(view,8).sub(offset).normalize();
    const launch=aim.multiplyScalar(13).add(this.walkingVelocity);
    const spin=new THREE.Vector3(-view.z,0,view.x).normalize().multiplyScalar(4.8);
    const desc=RAPIER.RigidBodyDesc.dynamic().setTranslation(offset.x,offset.y,offset.z)
      .setLinvel(launch.x,launch.y+2.4,launch.z).setAngvel({x:spin.x,y:.65,z:spin.z}).setCcdEnabled(true);
    const body=this.world.createRigidBody(desc);
    const leather=this.profiles.materials[this.profiles.ballMaterial];
    const skin=RAPIER.ColliderDesc.ball(BALL_RADIUS).setMass(BALL_MASS).setFriction(leather.mu)
      .setRestitution(.79*leather.restitution).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Multiply)
      .setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Multiply);
    this.world.createCollider(skin,body);this.balls.push(body);return body;
  }
}
