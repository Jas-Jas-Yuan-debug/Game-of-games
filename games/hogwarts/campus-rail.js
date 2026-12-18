import { setupCampusAccess, galleryRaySource } from './campus-paths.js';
import { THREE } from './vendor.js';
import { VisibleGroup } from './visible-group.js';
import { CastlePhysics } from './physics.js';
import { Railway } from './railway.js';
import { cacheStaticTransforms } from './graphics.js';

const mod=THREE.MathUtils.euclideanModulo;
const dwell=10,acceleration=.55,braking=.72,limit=12;

export function loopTimetable(line){
  let period=0,chainage=line.stops[0].s;
  const legs=line.stops.map((stop,i)=>{
    const next=line.stops[(i+1)%line.stops.length],distance=mod(next.s-stop.s,line.length);
    const peak=Math.min(limit,Math.sqrt(2*distance/(1/acceleration+1/braking)));
    const up=peak/acceleration,down=peak/braking,cruise=Math.max(0,(distance-.5*peak*(up+down))/peak);
    const start=period,departure=chainage;
    period+=dwell+up+cruise+down;chainage+=distance;
    return {start,end:period,departure,distance,peak,up,down,cruise};
  });
  // Express services on the odd-numbered ring make two laps before the
  // original calling pattern repeats. Keep the wheel travel continuous at both seams.
  const laps=Math.round((chainage-line.stops[0].s)/line.length),cycleDistance=laps*line.length;
  function at(time){
    const phase=mod(time,period);
    let start=0,end=legs.length-1;
    while(start<end){const mid=(start+end)>>>1;if(phase<legs[mid].end)end=mid;else start=mid+1;}
    const from=start,l=legs[from],to=(from+1)%legs.length;
    const t=phase-l.start-dwell,remaining=l.end-phase;
    let moved=0,velocity=0;
    if(t>=0&&t<l.up){velocity=acceleration*t;moved=.5*velocity*t;}
    else if(t>=l.up&&t<l.up+l.cruise){velocity=l.peak;moved=l.peak*(t-.5*l.up);}
    else if(t>=l.up+l.cruise){velocity=braking*remaining;moved=l.distance-.5*velocity*remaining;}
    const travel=l.departure+moved+Math.floor(time/period)*cycleDistance;
    return {s:mod(line.stops[from].s+moved,line.length),travel,from,to,velocity,
      stopped:t<0,departsIn:Math.max(0,-t),arrivesIn:remaining};
  }
  function eta(time,stationIndex){
    const s=at(time);
    if(s.stopped&&s.from===stationIndex)return 0;
    return mod(legs[stationIndex].start-mod(time,period),period);
  }
  return {at,eta,period,secondTrainPhase:period/(2*laps)};
}

async function unpackAsset(url) {
    const response = await fetch(url + '.pack');
    if (!response.ok) throw new Error(url + ' ' + response.status);
    return new Response(response.body.pipeThrough(new DecompressionStream('gzip')));
}

export class CampusRail {
  constructor(scene,exterior,metadata,loader,trainData,trainTemplate,materials,graphics) {
    this.data=metadata;this.loader=loader;this.trainData=trainData;this.template=trainTemplate;this.materials=materials;
    this.graphics=graphics;this.stations=new Map(metadata.stations.map(s=>[s.id,s]));
    this.root=new VisibleGroup();this.root.visible=false;scene.add(this.root);
    this.nearbySurface=setupCampusAccess(metadata.stations);
    this.lines=metadata.lines.map(line=>({...line,timer:loopTimetable(line),indices:new Map(line.stops.map((stop,i)=>[stop.id,i]))}));
    this.time=0;this.trains=[];this.active=false;this.selected=1;this.waiting=false;this.exitNext=false;
    const ambient=new THREE.HemisphereLight(0xffe3bb,0x9aabae,2.0);
    this.keyLight=new THREE.DirectionalLight(0xffddab,2.4);this.keyLight.position.set(2,7,3);
    this.root.add(ambient,this.keyLight,this.keyLight.target);
  }
  async load(){
    if(this.physics)return;
    this.loading??=(async()=>{
      const url='./assets/metro/';
      const [asset,buffer]=await Promise.all([this.loader.loadAsync(url+'metro.glb'),unpackAsset(url+'metro.bin').then(r=>{if(!r.ok)throw Error('Station surfaces '+r.status);return r.arrayBuffer();})]);
      const sim=new CastlePhysics({water:-1e5,waterCells:[],locations:{},contactMaterials:this.materials,colliders:this.data.colliders},buffer);
      sim.setLocomotion('orbit');this.root.add(asset.scene);asset.scene.userData.rayZone='metro';
      asset.scene.traverse(o=>{if(o.isMesh){o.castShadow=o.receiveShadow=true;}});
      cacheStaticTransforms(asset.scene);this.graphics.register(asset.scene);
      for(const line of this.lines)for(const phase of [0,line.timer.secondTrainPhase]){
        const data={...line,stations:line.stops,cars:this.trainData.cars};
        const train=new Railway(this.root,sim,data,this.template.clone(true),null,null,{timer:line.timer,phase});
        train.line=line;train.phase=phase;this.trains.push(train);
      }
      this.graphics.register(this.root);this.graphics.rays.addZone(galleryRaySource(asset.scene,this.data));this.physics=sim;
    })().catch(e=>{this.loading=null;throw e;});
    await this.loading;
  }
  enter(id,lineId){
    this.root.visible=true;this.active=true;this.station=this.stations.get(id);
    this.selected=this.station.lines.includes(lineId)?lineId:this.station.lines[0];
    this.riding=null;this.waiting=false;this.exitNext=false;
    for(const t of this.trains)t.sample(this.time+t.phase,true);
    this.physics.world.step();
  }
  leave(){this.root.visible=false;this.active=false;this.riding=null;this.waiting=false;this.exitNext=false;}
  tick(dt){
    this.time+=dt;
    if(this.active)for(const train of this.trains)train.sample(this.time+train.phase,false,true);
  }
  platformAt(eye){
    let station=null,nearest=38**2;
    const data=this.data,[cx,cz]=data.ring.center;
    const count=data.stations.length,angle=Math.atan2(eye.z-cz,eye.x-cx);
    const center=Math.round(angle*count/(2*Math.PI));
    for(let k=-1;k<=1;k++){
      const s=data.stations[mod(center+k,count)];
      const stop=this.stop(s.id,s.lines[0]);
      const d=(eye.x-stop.boardPoint[0])**2+(eye.z-stop.boardPoint[2])**2;
      if(d<nearest){nearest=d;station=s;}
    }
    return station;
  }
  stop(id,lineId=this.selected){const line=this.lines[lineId-1];return line.stops[line.indices.get(id)];}
  nextStation(id,lineId) {
    const line=this.lines[lineId-1],index=line.indices.get(id);
    return this.stations.get(line.stops[(index+1)%line.stops.length].id);
  }
  departureLabel(id,lineId) {
    return lineId+' · '+this.lines[lineId-1].name+' → '+this.nextStation(id,lineId).label;
  }
  skipWait() {
    if(!this.active||this.riding||!this.waiting)return;
    const {eta}=this.service(this.station.id);
    if(eta<=0)return;
    this.time+=eta+.001;
    for(const train of this.trains)train.sample(this.time+train.phase,true);
    this.physics.world.step();
  }
  service(id,lineId=this.selected){
    const line=this.lines[lineId-1],index=line.indices.get(id);
    if(index===undefined)return null;
    let earliest=null;
    for(const train of this.trains)if(train.line===line){
      const eta=line.timer.eta(this.time+train.phase,index);
      if(!earliest||eta<earliest.eta)earliest={train,eta,index};
    }
    return earliest;
  }
  nearbyCars(eye){
    // The ray pass asks for the nearest train once per tracing update.
    const trains=this.trains;
    let nearest=null,gap=Infinity;
    for(const t of trains){const d=t.coach.root.position.distanceToSquared(eye);if(d<gap){gap=d;nearest=t;}}
    return nearest?.cars||[];
  }
  atBoardPoint(eye){
    if(!this.station)return false;
    const stop=this.stop(this.station.id);if(!stop)return false;
    const [x,y,z]=stop.boardPoint;
    return Math.abs(eye.y-y)<2.7 && Math.hypot(eye.x-x,eye.z-z)<4.7;
  }
}
