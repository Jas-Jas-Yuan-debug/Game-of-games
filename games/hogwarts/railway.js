import {THREE,RAPIER} from './vendor.js';
const UP=new THREE.Vector3(0,1,0);
const DEFAULT_TIMING={acceleration:.45,braking:.65,maxSpeed:10,dwell:10};

// Distance is integrated analytically. Short lines use a triangular speed profile.
export function shuttleTimetable(stations,settings=DEFAULT_TIMING) {
  const a=settings.acceleration, b=settings.braking, dwell=settings.dwell;
  const length=stations[1].s-stations[0].s;
  const peak=Math.min(settings.maxSpeed,Math.sqrt(2*length/(1/a+1/b)));
  const accelTime=peak/a, brakeTime=peak/b, accelLength=peak*accelTime/2;
  const cruiseTime=Math.max(0,(length-accelLength-peak*brakeTime/2)/peak);
  const trip=accelTime+cruiseTime+brakeTime, halfCycle=trip+dwell;
  return {
    trip,period:2*halfCycle,
    at(time) {
      const phase=THREE.MathUtils.euclideanModulo(time,2*halfCycle);
      const from=phase<halfCycle?0:1, to=1-from, sign=to-from;
      const t=phase-from*halfCycle-dwell;
      let d=0,v=0;
      if(t>=0 && t<accelTime){v=a*t;d=a*t*t/2;}
      else if(t>=accelTime && t<accelTime+cruiseTime){v=peak;d=accelLength+peak*(t-accelTime);}
      else if(t>=accelTime+cruiseTime){const remaining=trip-t;v=b*remaining;d=length-b*remaining*remaining/2;}
      return {s:stations[from].s+sign*d,velocity:sign*v,stopped:t<0,from,to,
        departsIn:Math.max(0,-t),arrivesIn:trip-t};
    }
  };
}
const vector=a=>new THREE.Vector3(...a);
export class Railway {
  constructor(scene,sim,data,model,scenery,surfaces,service=null) {
    this.sim=sim;this.data=data;this.stations=data.stations;this.time=service?.phase||0;this.circular=Boolean(service);
    this.points=data.points.map(vector);this.distances=data.distances;
    this.segmentScale=(this.distances.length-1)/(this.distances.at(-1)-this.distances[0]);
    this.timer=service?.timer||shuttleTimetable(this.stations,data.timetable||DEFAULT_TIMING);
    if(surfaces){
      sim.addSurfaces(data.colliders,surfaces);
      for(const station of this.stations)if(station.trackEdge)sim.trackEdges.push(station.trackEdge);
    }
    if(scenery)scene.add(scenery);scene.add(model);
    this.cars=data.cars.map(car=>{
      const root=model.getObjectByName(car.node);
      if(!root)throw Error('Missing train car '+car.node);
      const body=sim.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
      for(const box of car.colliders){
        const material=sim.profiles.materials.wood;
        const shape=RAPIER.ColliderDesc.cuboid(...box.halfExtents).setTranslation(...box.center)
          .setFriction(material.mu).setRestitution(material.restitution);
        const collider=sim.world.createCollider(shape,body);sim.surfaceByHandle.set(collider.handle,material);
      }
      const wheels=car.wheels.map(w=>{const node=model.getObjectByName(w.node);return {...w,node,rest:node.quaternion.clone()};});
      const rods=car.rods.map(r=>{const node=model.getObjectByName(r.node);return {...r,node,rest:node.position.clone()};});
      return {...car,root,body,wheels,rods,seat:vector(car.eye)};
    });
    // A rigid axle's wheels have the same travel, radius and local rest pose.
    this.wheelGroups=[];
    for(const car of this.cars)for(const wheel of car.wheels){
      let group=this.wheelGroups.find(g=>g.radius===wheel.radius && g.rest.equals(wheel.rest));
      if(!group){group={radius:wheel.radius,rest:wheel.rest,nodes:[]};this.wheelGroups.push(group);}
      group.nodes.push(wheel.node);
    }
    this.coach=this.cars.find(c=>c.node==='CoachA');
    this.spareA=new THREE.Vector3();this.spareB=new THREE.Vector3();this.matrix=new THREE.Matrix4();
    this.wheelAxis=new THREE.Vector3(1,0,0);this.wheelTurn=new THREE.Quaternion();
    this.sample(this.time,true);
    for(const object of [scenery,model])object?.traverse(o=>{
      if(!o.isMesh)return;
      // The clear coach panes transmit light. An opaque depth silhouette for
      // transparent glass would blink across the varnished carriage as it moves.
      const materials=Array.isArray(o.material)?o.material:[o.material];
      o.castShadow=!materials.every(m=>m.transparent && m.opacity<.2);
      o.receiveShadow=true;
    });
    this.smoke=service?null:makeSteam(scene);
  }
  positionAt(s,out) {
    const d=this.distances;
    s=this.circular?THREE.MathUtils.euclideanModulo(s,d[d.length-1]):THREE.MathUtils.clamp(s,d[0],d[d.length-1]);
    const last=d.length-1;
    let low=Math.min(last-1,Math.floor((s-d[0])*this.segmentScale)),high=low+1;
    // Regular survey samples usually bracket s immediately. Keep binary lookup
    // for arbitrary spacing and for roundoff at an original sample boundary.
    if(!(d[low]<=s && (s<d[high] || high===last))){
      low=0;high=last;
      while(high-low>1){const mid=(low+high)>>1;if(d[mid]<=s)low=mid;else high=mid;}
    }
    return out.copy(this.points[low]).lerp(this.points[high],(s-d[low])/(d[high]-d[low]));
  }
  sample(time,initial=false,deferVisuals=false) {
    const last=this.state;this.state=this.timer.at(time);
    if(!initial && last?.stopped && this.state.stopped && last.s===this.state.s)return;
    for(const car of this.cars){
      const s=this.state.s+car.offset;
      this.positionAt(s,car.root.position);
      this.positionAt(s-.55,this.spareA);this.positionAt(s+.55,this.spareB);
      this.matrix.lookAt(this.spareA,this.spareB,UP);car.root.quaternion.setFromRotationMatrix(this.matrix);
      if(initial){car.body.setTranslation(car.root.position,true);car.body.setRotation(car.root.quaternion,true);}
      car.body.setNextKinematicTranslation(car.root.position);car.body.setNextKinematicRotation(car.root.quaternion);
    }
    this.visualsDirty=true;
    if(!deferVisuals)this.finishPose();
  }
  finishPose(){
    if(!this.visualsDirty)return;
    this.visualsDirty=false;
    const travel=(this.state.travel??this.state.s)-this.stations[0].s;
    for(const group of this.wheelGroups){
      this.wheelTurn.setFromAxisAngle(this.wheelAxis,-travel/group.radius).multiply(group.rest);
      for(const node of group.nodes)node.quaternion.copy(this.wheelTurn);
    }
    for(const car of this.cars){
      for(const rod of car.rods){
        const a=travel/(rod.driverRadius||.713),ph=rod.phase||0,r=rod.radius;
        rod.node.position.copy(rod.rest);rod.node.position.y+=r*(Math.cos(a+ph)-Math.cos(ph));
        rod.node.position.z-=r*(Math.sin(a+ph)-Math.sin(ph));
      }
      car.root.updateWorldMatrix(true,false);
    }
  }
  trackShadows(motion) {
    if(!this.state.stopped)for(const car of this.cars)motion.include(car.root.position,9,true);
  }
  tick(dt,deferVisuals=false) {
    this.time+=dt;this.sample(this.time,false,deferVisuals);
    this.smoke?.(dt,this.cars[0].root,this.state.velocity);
  }
  seat(out) {return this.coach.root.localToWorld(out.copy(this.coach.seat));}
  occupiedStation(eye) {
    return this.stations.findIndex(s=>Math.abs(eye.y-s.platformY-1.65)<1.25 &&
      Math.hypot(eye.x-s.boardPoint[0],eye.z-s.boardPoint[2])<7.6);
  }
  eta(index) {
    const v=this.state;
    return v.stopped && v.from===index ? 0 : v.to===index ? v.arrivesIn : v.arrivesIn+DEFAULT_TIMING.dwell+this.timer.trip;
  }
}
// Small puffs at the real chimney remain in world space while the engine moves away.
function makeSteam(scene) {
  const graphic=document.createElement('canvas');graphic.width=graphic.height=64;
  const c=graphic.getContext('2d'),gradient=c.createRadialGradient(32,32,1,32,32,31);
  gradient.addColorStop(0,'rgba(228,223,209,.66)');gradient.addColorStop(.5,'rgba(216,214,205,.38)');gradient.addColorStop(1,'rgba(216,214,205,0)');
  c.fillStyle=gradient;c.fillRect(0,0,64,64);
  const texture=new THREE.CanvasTexture(graphic),puffs=[];
  for(let i=0;i<18;i++){
    const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthWrite:false,color:0xc7c4bd}));
    sprite.visible=false;scene.add(sprite);puffs.push({sprite,age:10});
  }
  let elapsed=0,index=0;
  return(dt,root,speed)=>{
    elapsed+=dt;
    if(elapsed>(Math.abs(speed)>.5?.15:.45)){
      const puff=puffs[index++%puffs.length];elapsed=0;puff.age=0;puff.sprite.visible=true;
      root.localToWorld(puff.sprite.position.set(0,3.61,-2.98));
    }
    for(const puff of puffs) {
      if(!puff.sprite.visible)continue;
      puff.age+=dt;puff.sprite.visible=puff.age<2.2;
      puff.sprite.position.y+=dt*1.38;puff.sprite.position.x+=dt*.33;
      puff.sprite.scale.setScalar(.42+.86*puff.age);puff.sprite.material.opacity=.52*(1-puff.age/2.2);
    }
  };
}
