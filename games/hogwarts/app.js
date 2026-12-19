import { finishCourtyard } from './courtyard.js';
import { THREE, OrbitControls, GLTFLoader, DRACOLoader, RAPIER, Water } from './vendor.js';
import { VisibleGroup } from './visible-group.js';
import { CastlePhysics, STEP, movementSpeed } from './physics.js';
import { installCampusDestinations, installGuideposts } from './campus-paths.js';
import { CampusRail } from './campus-rail.js';
import { Railway } from './railway.js';
import { Duels } from './duels.js';
import { GroundsResidents } from './residents.js';
import { Footpaths } from './footpaths.js';
import { GroundsMap } from './map.js';
import { Spellbook } from './spellbook.js';
import { School } from './school.js';
import { installSearchlightUI } from './searchlight-ui.js';
import { ShenzhenLighting } from './lighting.js';
import { Graphics, cacheStaticTransforms } from './graphics.js';
import { installScenery,loadDistanceMeshes,plantBeds } from './scenery-detail.js';
import { installGroundDetail, loadGroundDetail } from './ground-detail.js';
import { installLocomotiveDetails } from './locomotive-details.js';
import { FrameMeter } from './frame-meter.js';
import { MovingShadows } from './moving-shadows.js';
import { Quaffles } from './quaffles.js';
import { LakeSurface } from './lake-surface.js';

const $ = id => document.getElementById(id);
const frameMeter = new FrameMeter($('fps-value'), $('low-fps-value'));
const canvas = $('world'), help = $('help'), choosePlace = $('places');
let contextLost = false;
canvas.addEventListener('webglcontextlost',()=>{contextLost=true;frameMeter.reset();});
canvas.addEventListener('webglcontextrestored',()=>{
  contextLost=false;
  if(graphics)requestAnimationFrame(()=>{graphics.sampler.singlePassLimit=Infinity;resize();});
});
const camera = new THREE.PerspectiveCamera(44, 1, .055, 9000);
camera.rotation.order = 'YXZ';
const scene = new THREE.Scene();
const outside=new VisibleGroup();scene.add(outside);
const movingShadows=new MovingShadows();
let school, spellbook, footpaths, residents, duels, outsideSim, insideSim, campus;
let stationTicket=0;
const fog = new THREE.FogExp2(0x9cbad4, .00046);
scene.fog = fog;
const keys = new Set(), pressedByTouch = new Set();
const sharedMovement = new Set(['KeyW','KeyA','KeyS','KeyD','KeyR','AltLeft','AltRight','ShiftLeft','ShiftRight']);
const previousSwimEye = new THREE.Vector3();
const direction = new THREE.Vector3(), lookRotation = new THREE.Euler(0, 0, 0, 'YXZ');
const mouse = { x:0, y:0, active:false, moved:false };
let renderer, orbit, simulation, meta, quaffles, lake, lakeSurface, railway, groundsMap, lighting, graphics;
let sceneryDetail;
const flightRooms=new Map();
let boardRequest=-1, exitRequested=false, crossingDoor=false, portalUntil=0;
const lastCoachRotation=new THREE.Quaternion(), turnOnTrack=new THREE.Quaternion();

const touchUI=matchMedia('(pointer:coarse)').matches;
const modalOpen=()=>help.open||$('map-dialog').open||$('spellbook').open||$('graphics').open;
let mode = 'orbit', place = 'castle', ready = false, jumpPending = false, toastTimer;
let destination = place;
let accumulator = 0, clock = 0, lastHud = 0;
const vector = a => new THREE.Vector3(...a);
const has = code => keys.has(code) || pressedByTouch.has(code);
function toast(message) {
  $('notice').textContent = message;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('notice').textContent = '', 2600);
}
function syncHud() {
  camera.getWorldDirection(direction);
  const heading = (Math.atan2(direction.x, -direction.z) * 180 / Math.PI + 360) % 360;
  const cardinal = ['N','NE','E','SE','S','SW','W','NW'][Math.round(heading/45)%8];
  $('needle').style.transform = 'rotate(' + (-heading) + 'deg)';
  if(mode==='orbit')$('reading').textContent=cardinal+' · '+Math.round(heading)+'°';
  else if(mode==='ride')$('reading').textContent=Math.round(Math.abs((campus?.riding||railway).state.velocity)*3.6)+' km/h';
  else if(mode==='seat'||mode==='practice')$('reading').textContent=mode==='seat'?'Seated':'Practice';
  else $('reading').textContent=(movementSpeed(mode,has('ShiftLeft')||has('ShiftRight'),has('KeyR')||has('AltLeft')||has('AltRight'))*(mode==='walk'?(duels?.factor??1):1)).toFixed(1)+' m/s';
  if(railway)updateInteraction();
  spellbook?.present();
  if(lighting){
    const live=lighting.torchOutput;
    if(!$('torch-menu').hidden){
      $('torch-output').textContent=mode==='orbit'?'Switch to first person to use a torch':
        lighting.torchOn?Math.round(live.lumens)+' lm · '+Math.round(live.candela)+' cd':'Torch off';
      $('torch-power').textContent=lighting.torchOn?'Turn off':'Turn on';
      for(const b of document.querySelectorAll('[data-torch]'))b.setAttribute('aria-pressed',String(b.dataset.torch===lighting.torchProfile));
    }
    if(lighting.status && help.open){
      const st=lighting.status;
      const time=lighting.lightMode?'Light Mode · Shenzhen noon':st.time+' · '+st.phase;
      $('sky-detail').textContent=time+' · Sun '+st.altitude.toFixed(1)+'° above horizon · '+st.weatherSource;
    }
  }
  footpaths?.update(camera.position,Math.atan2(direction.x,-direction.z),mode,campus?.active||school?.room);
  syncTravel();
  groundsMap?.update(campus?.active?vector(campus.station.surfaceGround):school?.room?vector(school.rooms[school.room].entry):mode==='orbit'?orbit.target:camera.position,Math.atan2(direction.x,-direction.z),campus?.active?'metro':school?.room?'classroom':mode);

}
function resize() {
  const width=Math.max(1,canvas.clientWidth),height=Math.max(1,canvas.clientHeight);
  const ratio=graphics.size(width,height,window.devicePixelRatio||1);
  const sampler=graphics.sampler;
  sampler.setSize(width,height,ratio);
  const sampling=sampler.samples>1?` · ${sampler.samples}× SSAA`:'';
  $('graphics-resolution').textContent=`${sampler.width} × ${sampler.height} px${sampling} · ${graphics.profile.pixelGain}× previous pixel budget`;
  camera.aspect = width / height;
  updateProjection();
}
function updateProjection() {
  camera.fov = mode === 'orbit' ? THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(THREE.MathUtils.degToRad(25))/Math.min(camera.aspect, 1.62))) : 68;
  camera.updateProjectionMatrix();
}
function input() {
  const down = key => Number(has(key));
  const state = {
    forward:down('KeyW')-down('KeyS'), strafe:down('KeyD')-down('KeyA'),
    rise:Number(has('KeyE')||has('Space'))-Number(has('KeyQ')||has('ControlLeft')),
    fast:has('ShiftLeft')||has('ShiftRight'), sprint:has('KeyR')||has('AltLeft')||has('AltRight'), pace:mode==='walk'?(duels?.factor??1):1, jump:jumpPending&&!(duels?.frozen>0),crouch:has('KeyX')||has('ControlLeft')||has('ControlRight')
  };
  jumpPending = false;
  return state;
}
function look(dx,dy) {
  if (!ready || mode==='orbit' || modalOpen()) return;
  lookRotation.setFromQuaternion(camera.quaternion,'YXZ');
  lookRotation.y -= dx*.0021;
  lookRotation.x = THREE.MathUtils.clamp(lookRotation.x-dy*.0021, -Math.PI*.485, Math.PI*.485);
  lookRotation.z = 0; camera.quaternion.setFromEuler(lookRotation);
}
function tryLock() {
  if (matchMedia('(pointer:coarse)').matches || document.pointerLockElement || !canvas.requestPointerLock) return;
  try { const pending = canvas.requestPointerLock(); if(pending) pending.catch(() => {}); } catch {}
}
function closePlaces() { choosePlace.hidden=true; $('location').setAttribute('aria-expanded','false'); }
function release() {
  keys.clear(); pressedByTouch.clear(); jumpPending=false; mouse.active=false;
  if (document.pointerLockElement===canvas) document.exitPointerLock();
}
function relocate() {
  const record=meta.locations[place];
  if(mode==='walk'){
    camera.position.copy(simulation.startOnGround(record));camera.lookAt(vector(record.lookAt));
  }else{
    camera.position.copy(vector(record.overview));camera.lookAt(vector(record.target));
    if(mode==='orbit'){orbit.target.copy(vector(record.target));orbit.update();}
    else simulation.placeEye(camera.position);
  }
  camera.updateMatrixWorld();syncHud();
}
function presentMode(next){
  const orbitChanged=(mode==='orbit')!==(next==='orbit');
  mode=next;
  if(next==='swim')previousSwimEye.copy(simulation.readEye());
  const surface=['walk','swim','ride','seat','practice'].includes(mode);
  orbit.enabled=mode==='orbit';
  for(const b of document.querySelectorAll('nav button[data-mode]'))
    b.setAttribute('aria-pressed',String(b.dataset.mode==='walk'?surface:b.dataset.mode===mode));
  $('surface-label').textContent=mode==='swim'?'Swim':mode==='ride'?'Ride':mode==='seat'?'Seated':mode==='practice'?'Practice':'Walk';
  $('surface-icon').className=mode==='swim'?'swimmer':mode==='ride'?'passenger':'footsteps';
  canvas.dataset.mode=mode;$('crosshair').hidden=mode==='orbit';
  const moveTouch=touchUI&&['walk','fly','swim'].includes(mode);
  document.querySelector('.touch-move').hidden=!moveTouch;
  document.querySelector('.touch-alt').hidden=!touchUI||mode==='orbit';
  document.querySelector('[data-key=ShiftLeft]').hidden=!moveTouch;
  document.querySelector('[data-key=KeyQ]').hidden=mode!=='fly';
  document.querySelector('[data-key=Space]').hidden=!moveTouch||mode==='swim';
  const hints={orbit:touchUI?'Drag to orbit · Pinch to zoom':'Drag to orbit · Scroll to zoom',
    walk:'WASD move · Shift run · R or ⌥ sprint · Space jump · F throw',swim:'WASD swim · Shift fast · F throw · E 上岸',
    fly:'WASD fly through walls · Shift boost · Q / E descend / rise · F throw',ride:'Look around · M map · E alight at a station',seat:'Drag to look · F throw · Esc releases pointer',practice:'Follow the movement · F throw'};
  $('hint').textContent=touchUI && mode!=='orbit' ? (mode==='ride'?'Drag to look around':'Drag to look · Arrows to move') : hints[mode];
  if(orbitChanged)updateProjection();
  syncHud();
}
function switchMode(next,capture=false){
  if(!ready)return;
  closePlaces();closeTorches();const previous=mode;
  if(next===previous){if(capture&&next!=='orbit')tryLock();return;}
  if(campus?.active&&next==='orbit')leaveCampus(false);
  if(campus?.active&&mode==='ride'&&next==='fly'){toast('Alight at a station to fly');return;}
  if(school?.room){
    if(next==='orbit')exitClass();
    else if(next==='walk'&&previous!=='fly'){school.stand();return;}
    else if(next==='fly'&&(previous==='seat'||previous==='practice')){
      const eye=camera.position.clone(),rotation=camera.quaternion.clone();
      school.stand();camera.position.copy(eye);camera.quaternion.copy(rotation);
    }
  }
  if(next==='walk'&&(mode==='swim'||mode==='ride')){interact();return;}
  boardRequest=-1;exitRequested=false;jumpPending=false;
  const keepMovement=next!=='orbit'&&['walk','swim','fly'].includes(previous);
  for(const held of [keys,pressedByTouch]){
    for(const code of held)if(!keepMovement||!sharedMovement.has(code))held.delete(code);
  }
  if(previous==='fly'&&next==='walk'){
    const fallback=campus?.active?campus.station:school.room?{ground:school.rooms[school.room].spawn}:meta.locations[place];
    next=simulation.landFromFlight(fallback);camera.position.copy(simulation.readEye());
  }else simulation.setLocomotion(next);
  presentMode(next);
  if(next==='orbit'){footpaths?.clear();release();relocate();}
  else if(previous==='orbit'&&next==='walk'){if(place==='castle')setPlace('mainGate');relocate();}
  else if(next==='fly')simulation.placeEye(camera.position);
  canvas.focus({preventScroll:true});if(capture&&next!=='orbit')tryLock();
}
function syncTravel(){
  const stop=footpaths?.active?.key===destination;
  const button=$('place-navigate'),label=stop?'End route':'Navigate';
  if(button.textContent!==label)button.textContent=label;
  button.title=stop?'Stop walking directions':mode==='orbit'?'Walk from the Main Gate':'Walk from here';
}
function setPlace(id){
  place=id;
  selectDestination(footpaths?.active?.key??id);
}
function selectDestination(id){
  destination=id;
  $('place-name').textContent=meta.locations[id].label;
  syncTravel();
  for(const b of $('place-options').children)b.classList.toggle('active',b.dataset.place===id);
}
function choose(id,fromMap=false){
  stationTicket++;if(campus?.active)leaveCampus(false);
  boardRequest=-1;exitRequested=false;closePlaces();
  footpaths?.clear();
  if(school.rooms[id]){enterClass(id);return;}
  if(school.room)exitClass();
  setPlace(id);
  const visitOnFoot=meta.locations[id].walkOnVisit||id==='mainGate'||railway.stations.some(s=>s.id===id);
  if(mode==='swim'||mode==='ride'||(fromMap&&visitOnFoot)){
    simulation.setLocomotion('walk');presentMode('walk');
  }
  relocate();canvas.focus({preventScroll:true});
}
function classPose(next,position,lookAt){
  if(!crossingDoor)release();simulation.setLocomotion(next==='walk'?'walk':'ride');
  if(next==='walk')camera.position.copy(simulation.startOnGround({ground:position}));
  else camera.position.fromArray(position);
  camera.lookAt(vector(lookAt));camera.updateMatrixWorld(true);presentMode(next);
}
function walkDoorway(){
  if(mode!=='walk'||performance.now()<portalUntil||modalOpen())return;
  const fw=Number(has('KeyW'))-Number(has('KeyS')),sideways=Number(has('KeyD'))-Number(has('KeyA'));
  if(!fw&&!sideways)return;
  const incoming=camera.getWorldDirection(new THREE.Vector3());incoming.y=0;incoming.normalize();
  const velocity=incoming.clone().multiplyScalar(fw).addScaledVector(new THREE.Vector3(-incoming.z,0,incoming.x),sideways).normalize();
  const indoors=Boolean(school.room),key=school.room||school.entrance(camera.position);
  if(!key)return;
  const r=school.rooms[key],a=vector(r.entryTrigger),b=vector(r.exitTrigger);
  const outward=vector(r.returnGround).sub(a),inward=vector(r.spawn).sub(b);
  outward.y=inward.y=0;outward.normalize();inward.normalize();
  const from=indoors?b:a,to=indoors?a:b,approach=(indoors?inward:outward).clone().negate(),away=indoors?outward:inward;
  const off=camera.position.clone().sub(from),height=off.y;off.y=0;
  const right=new THREE.Vector3(-approach.z,0,approach.x),lat=off.dot(right),distance=-off.dot(approach);
  if(Math.abs(height)>1.25||Math.abs(lat)>.88||distance< -1.55||distance>1.0||velocity.dot(approach)<.38)return;
  const target=to.clone().addScaledVector(away,1.15).addScaledVector(new THREE.Vector3(-away.z,0,away.x),lat);
  target.y=indoors?r.returnGround[1]:r.spawn[1];
  const rotation=camera.quaternion.clone(),angle=Math.atan2(away.x,away.z)-Math.atan2(approach.x,approach.z);
  crossingDoor=true;
  try{
    if(indoors)exitClass();else enterClass(key);
    camera.position.copy(simulation.startOnGround({ground:target.toArray()}));
    camera.quaternion.copy(rotation).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),angle));
  }finally{crossingDoor=false;portalUntil=performance.now()+140;}
}
function flightPose(position,rotation){
  simulation.setLocomotion('fly');simulation.placeEye(position);
  camera.position.copy(position);camera.quaternion.copy(rotation);presentMode('fly');
}
function enterClass(id,flight=null){
  if(!crossingDoor)portalUntil=0;
  if(school.room===id)return;
  if(school.room)exitClass();
  const room=school.rooms[id];boardRequest=-1;exitRequested=false;
  outsideSim.setLocomotion('orbit');simulation=insideSim;outside.visible=false;
  scene.fog=null;lighting.sky.visible=false;lighting.sun.visible=false;lighting.hemi.visible=false;
  insideSim.lastFooting=null;
  void school.enter(id);spellbook?.indoors();setPlace(id);
  if(flight)flightPose(flight.position,flight.rotation);else classPose('walk',room.spawn,room.lookAt);
}
function exitClass(flight=null){
  if(!crossingDoor)portalUntil=0;
  if(!school?.room)return;
  const key=school.room,room=school.rooms[key];school.leave();insideSim.setLocomotion('orbit');
  simulation=outsideSim;outside.visible=true;scene.fog=fog;lighting.sky.visible=lighting.sun.visible=lighting.hemi.visible=true;
  lighting.lastSecond=NaN;lighting.update(Date.now(),'walk',lake);
  setPlace(key);
  if(flight)flightPose(flight.position,flight.rotation);else classPose('walk',room.returnGround,room.returnLookAt);
}
// Furnished rooms use local coordinates. Carry position and orientation through
// their entire envelope during flight, including walls, floors and ceilings.
const roomProbe=new THREE.Vector3();
function flyAcrossRooms(){
  const eye=simulation.readEye();
  if(school.room){
    const door=flightRooms.get(school.room);
    if(door.bounds.containsPoint(eye))return;
    exitClass({position:eye.clone().applyMatrix4(door.out),rotation:camera.quaternion.clone().premultiply(door.turnOut)});
    return;
  }
  for(const [id,door] of flightRooms){
    if(!door.bounds.containsPoint(roomProbe.copy(eye).applyMatrix4(door.into)))continue;
    enterClass(id,{position:roomProbe.clone(),rotation:camera.quaternion.clone().premultiply(door.turnIn)});
    return;
  }
}
function closeTorches(){$('torch-menu').hidden=true;$('torch-open').setAttribute('aria-expanded','false');}
function openMap(){
  if(!ready)return;
  if(groundsMap.dialog.open){groundsMap.dialog.close();return;}
  if(help.open)help.close();if($('spellbook').open)$('spellbook').close();release();closePlaces();closeTorches();groundsMap.open(destination);syncHud();
}
function toggleTorch(){
  if(!lighting)return;
  lighting.toggleTorch();syncHud();
  toast(lighting.torchOn?(mode==='orbit'?'Torch ready for first person':'Torch on'):'Torch off');
}
function selectTorch(key){
  if(!lighting)return;
  lighting.selectTorch(key);syncHud();
  const labels={wide:'Wide · 500 lm / 300 cd',spot:'Spot · 50 lm / 100 cd',flicker:'Variable · 25–175 lm / cd'};
  toast(labels[key]);
}
function platformPose(stop){
  classPose('walk',stop.ground,stop.lookAt);canvas.focus({preventScroll:true});
}
async function enterCampus(id,lineId){
  const station=campus.stations.get(id);if(!station)return;
  const ticket=++stationTicket;
  if(!campus.physics)toast('Opening the underground station…');
  try{await campus.load();}catch(error){toast('Could not open the station · try again');console.error(error);return;}
  if(ticket!==stationTicket)return;
  release();closePlaces();boardRequest=-1;exitRequested=false;
  if(school.room)exitClass();
  outsideSim.setLocomotion('orbit');outside.visible=false;campus.enter(id,lineId);simulation=campus.physics;
  for(const [mesh] of school.roomMeshes)mesh.visible=false;
  scene.fog=null;lighting.sky.visible=lighting.sun.visible=lighting.hemi.visible=false;
  spellbook.indoors();spellbook.ground=campus.root;spellbook.sim=simulation;
  document.body.dataset.underground='';setPlace(id);
  const stop=campus.stop(id);
  platformPose(lineId===campus.selected?stop:station.platforms[stop.level]);
  toast(station.label+' · Underground');
}
function leaveCampus(atExit=true){
  if(!campus?.active)return;
  const station=campus.station;stationTicket++;release();campus.physics.setLocomotion('orbit');
  campus.leave();simulation=outsideSim;outside.visible=true;scene.fog=fog;
  lighting.sky.visible=lighting.sun.visible=lighting.hemi.visible=true;lighting.lastSecond=NaN;
  for(const [mesh,id] of school.roomMeshes)mesh.visible=id==='exterior';
  spellbook.indoors();spellbook.ground=outside;spellbook.sim=outsideSim;
  $('rail-panel').hidden=true;delete document.body.dataset.underground;
  if(atExit&&school.rooms[station.id]){enterClass(station.id);return;}
  classPose('walk',station.surfaceGround,station.surfaceLookAt);
}
function useCampusTrain(){
  if(campus.riding){
    if(campus.riding.state.stopped){
      const s=campus.riding.stations[campus.riding.state.from],station=campus.stations.get(s.id);
      campus.station=station;campus.riding=null;campus.exitNext=false;setPlace(station.id);platformPose(s);
    }else campus.exitNext=!campus.exitNext;
    return;
  }
  const stop=campus.stop(campus.station.id),service=campus.service(campus.station.id);
  if(!service||!stop)return;
  if(!campus.atBoardPoint(camera.position)){platformPose(stop);campus.waiting=false;return;}
  if(service.eta>0){campus.waiting=!campus.waiting;return;}
  const train=service.train;campus.riding=train;campus.waiting=false;campus.exitNext=false;
  release();simulation.setLocomotion('ride');presentMode('ride');train.seat(camera.position);
  camera.lookAt(train.coach.root.localToWorld(train.coach.seat.clone().add(new THREE.Vector3(-.95,0,-1.35))));
  lastCoachRotation.copy(train.coach.root.quaternion);
}
function railHud(){
  const riding=campus.riding,station=campus.station;
  const line=riding?riding.line:campus.lines[campus.selected-1];
  const state=riding?.state,stop=riding?riding.stations[state.stopped?state.from:state.to]:null;
  const service=riding?null:campus.service(station.id),at=campus.atBoardPoint(camera.position);
  const next=line.stops[((riding?state.from:service.index)+1)%line.stops.length].id;
  const title=riding?'Line '+line.id+' · '+line.name:station.label;
  const detail=riding?(state.stopped?'At ':'Next · ')+campus.stations.get(stop.id).label+' · '+Math.ceil(state.stopped?state.departsIn:state.arrivesIn)+' s':
    'Next · '+campus.stations.get(next).label+' · '+(service.eta<.001?'At platform':Math.ceil(service.eta)+' s');
  const action=riding?(state.stopped?'Alight':campus.exitNext?'Cancel stop request':'Alight at next stop'):
    !at?'Go to platform':service.eta<.001?'Board train':campus.waiting?'Cancel waiting':'Wait and board';
  const select=$('rail-select');
  if(select.dataset.station!==station.id){
    select.replaceChildren();for(const n of station.lines){
      const option=document.createElement('option');option.value=n;option.textContent=campus.departureLabel(station.id,n);select.append(option);
    }select.dataset.station=station.id;
  }
  select.value=campus.selected;$('rail-line-label').hidden=Boolean(riding);$('rail-exit').hidden=Boolean(riding);
  $('rail-skip').hidden=Boolean(riding)||!campus.waiting||!at||service.eta<=0;
  $('rail-title').textContent=title;$('rail-service').textContent=detail;$('rail-action-label').textContent=action;
  $('rail-panel').hidden=false;$('interaction').hidden=true;
}
$('rail-select').onchange=e=>{campus.selected=Number(e.target.value);campus.waiting=false;syncHud();};
$('rail-board').onclick=()=>{useCampusTrain();syncHud();};$('rail-exit').onclick=()=>leaveCampus();
$('rail-skip').onclick=()=>{campus.skipWait();syncHud();};
$('station-access').onclick=e=>{void enterCampus(e.currentTarget.dataset.station);};
function board(index){
  const station=railway.stations[index];setPlace(station.id);boardRequest=-1;exitRequested=false;
  simulation.setLocomotion('ride');keys.clear();jumpPending=false;presentMode('ride');
  const root=railway.coach.root;
  railway.seat(camera.position);
  // Look out a passenger window with the front of the coach still in view.
  camera.lookAt(root.localToWorld(railway.coach.seat.clone().add(new THREE.Vector3(-1.3,0,-.62))));
  lastCoachRotation.copy(root.quaternion);toast('On board · '+railway.stations[1-index].label);
}
function alight(index){
  const station=railway.stations[index];setPlace(station.id);exitRequested=false;boardRequest=-1;
  simulation.setLocomotion('walk');keys.clear();jumpPending=false;presentMode('walk');
  camera.position.copy(simulation.startOnGround({ground:station.boardPoint}));
  camera.lookAt(vector(station.lookAt));toast(station.label);
}
function updateInteraction(){
  const access=$('station-access');access.hidden=true;
  if(campus?.active){railHud();return;}
  $('rail-panel').hidden=true;
  const entrance=school?.room||((mode==='walk'||mode==='swim')&&campus?.nearbySurface(camera.position));
  if(entrance&&campus?.stations.has(entrance)){access.dataset.station=entrance;access.hidden=false;access.textContent='Underground · '+campus.stations.get(entrance).label;}
  const state=railway.state,at=mode==='walk'?railway.occupiedStation(camera.position):-1;
  let action='',status='';
  if(school?.room){
    if(mode==='walk'&&school.nearExit(camera.position))action='Leave classroom';
    else if(mode==='walk'&&school.state?.stage==='watch')action='Take a seat';
  }else if(mode==='walk'&&school?.entrance(camera.position)){
    action='Enter '+school.rooms[school.entrance(camera.position)].label;
  }else if(mode==='swim'){action='上岸';}
  else if(mode==='ride'){
    const stopped=state.stopped,st=railway.stations[stopped?state.from:state.to];
    status=st.label+' · '+Math.ceil(stopped?state.departsIn:state.arrivesIn)+' s';
    action=stopped?'下车':exitRequested?'取消下车':'下站下车';
  }else if(at>=0){
    status=railway.stations[at].label+' · '+(state.stopped&&state.from===at?'at platform':Math.ceil(railway.eta(at))+' s');
    action=state.stopped&&state.from===at?'上车':boardRequest===at?'取消候车':'到站上车';
  }else if(mode==='orbit'&&railway.stations.some(s=>s.id===place))action='去站台';
  if(residents?.talking)action='';
  else if(mode==='walk'&&residents?.focus)action='Talk to '+residents.focus.info.name;
  $('interaction').hidden=!action;$('interaction-status').textContent=status;$('interact-label').textContent=action;
}
function interact(){
  if(!ready||modalOpen())return;
  if(residents?.talking){residents.end();syncHud();return;}
  if(campus.active){useCampusTrain();syncHud();return;}
  if(school?.room){
    if(mode==='walk'&&school.nearExit(camera.position))exitClass();
    else if(mode==='walk'&&school.state?.stage==='watch')school.sit();
    return;
  }
  if(mode==='walk'&&residents?.talk()){release();syncHud();return;}
  const door=mode==='walk'&&school?.entrance(camera.position);
  if(door){enterClass(door);return;}
  const state=railway.state;
  if(mode==='swim'){
    const eye=simulation.ashore();if(!eye){toast('Move closer to the bank');return;}
    simulation.setLocomotion('walk');camera.position.copy(eye);presentMode('walk');toast('已上岸');return;
  }
  if(mode==='ride'){
    if(state.stopped)alight(state.from);
    else {exitRequested=!exitRequested;syncHud();}
    return;
  }
  const at=railway.occupiedStation(camera.position);
  if(mode==='walk'&&at>=0) {
    if(state.stopped&&state.from===at)board(at);
    else boardRequest=boardRequest===at?-1:at;
  }else if(mode==='orbit'&&railway.stations.some(s=>s.id===place))choose(place,true);
  syncHud();
}
let loadBall;
async function throwBall() {
  if(!ready||mode==='orbit')return;
  if(!quaffles){
    const world=simulation,room=school.room;
    try{await loadBall();}
    catch(error){toast('Quaffle could not load · try again');console.error(error);return;}
    if(world!==simulation || room!==school.room || mode==='orbit' || modalOpen())return;
  }
  const ball=simulation.throwBall(camera.position,camera.getWorldDirection(direction));
  if(!ball){toast('No room to release the Quaffle here · move clear of the wall');return;}
  quaffles.add(ball,simulation,campus?.active?'metro':school.room);
}
$('guide').onclick=()=>{release();closePlaces();closeTorches();help.showModal();syncHud();};
$('map-open').onclick=openMap;
$('graphics-open').onclick=()=>{
  if(!graphics)return;
  release();closePlaces();closeTorches();graphics.dialog.showModal();
  graphics.dialog.querySelector('input[name="quality"]:checked').focus({preventScroll:true});
};
$('interact').onclick=()=>{interact();canvas.focus({preventScroll:true});};
$('torch-open').onclick=()=>{const wasOpen=!$('torch-menu').hidden;closePlaces();release();$('torch-menu').hidden=wasOpen;$('torch-open').setAttribute('aria-expanded',String(!wasOpen));syncHud();};
$('torch-power').onclick=toggleTorch;
for(const b of document.querySelectorAll('[data-torch]'))b.onclick=()=>selectTorch(b.dataset.torch);
$('close-help').onclick=()=>help.close();
help.addEventListener('click', e=>{const b=help.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)help.close();});
$('fullscreen').onclick=async()=>{ try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{toast('Fullscreen is unavailable in this window');} };
$('place-go').onclick=()=>{
  if(!ready)return;
  release();choose(destination,true);
};
$('place-navigate').onclick=()=>{
  if(!ready)return;
  const key=destination;
  if(footpaths.active?.key===key){footpaths.clear();syncTravel();return;}
  if(mode==='seat'||mode==='practice')school.stand();
  const origin=footpaths.origin();
  if(origin===false){toast('Return to the grounds in Walk mode for directions.');return;}
  if(key===school.room){toast('You are already here.');return;}
  const route=footpaths.network.route(key,origin);
  if(!route){toast('No walking route from here. Return to a marked path on land.');return;}
  release();footpaths.startRoute(key,route,Array.isArray(origin));
  if(!footpaths.active)toast('You are already here.');
  canvas.focus({preventScroll:true});
};
$('location').onclick=()=>{if(!ready)return;const open=choosePlace.hidden;choosePlace.hidden=!open;$('location').setAttribute('aria-expanded',String(open));if(open)$('places').querySelector('.active')?.focus();};
for(const button of document.querySelectorAll('[data-mode]')) button.onclick=()=>switchMode(button.dataset.mode,true);
window.addEventListener('keydown',e=>{
  // Chrome owns Command shortcuts. During an Option sprint use physical
  // keys, since the characters generated by macOS depend on the layout.
  if(!ready || e.metaKey)return;
  if(e.altKey && (mode!=='walk' || !(sharedMovement.has(e.code) || e.code==='KeyQ' || /^Digit[1-7]$/.test(e.code))))return;
  if($('graphics').open)return;
  if(e.code==='KeyH'&&!e.repeat&&!modalOpen()&&!(e.target instanceof HTMLInputElement)){
    $('stage').classList.toggle('cinema');e.preventDefault();return;
  }
  if(['Escape','KeyE','KeyB','KeyM'].includes(e.code))$('stage').classList.remove('cinema');
  if(e.code==='KeyB'&&!e.repeat&&!help.open&&!$('map-dialog').open){e.preventDefault();spellbook.toggle();return;}
  if(e.code==='KeyM'&&!e.repeat){e.preventDefault();openMap();return;}
  if(modalOpen()||e.target instanceof HTMLInputElement)return;
  if(residents?.talking&&['Digit1','Digit2','Digit3','Escape'].includes(e.code)){
    e.preventDefault();
    if(!e.repeat){if(e.code==='Escape'||e.code==='Digit3')residents.end();else residents.answer(e.code==='Digit1'?0:1);}
    return;
  }
  if(/^Digit[4567]$/.test(e.code)&&mode==='walk'&&!school?.room&&!residents?.talking&&!campus?.active){
    e.preventDefault();
    if(!e.repeat)duels?.cast(Number(e.code.slice(-1)));
    return;
  }
  if(e.code==='KeyC'&&!e.repeat){e.preventDefault();void spellbook.cast();return;}
  if(e.code==='KeyT'&&!e.repeat){e.preventDefault();toggleTorch();return;}
  if(['Digit1','Digit2','Digit3'].includes(e.code)){e.preventDefault();if(!e.repeat)selectTorch({Digit1:'wide',Digit2:'spot',Digit3:'flicker'}[e.code]);return;}
  if(e.code==='KeyE'&&mode!=='fly'){e.preventDefault();if(!e.repeat)interact();return;}
  if(e.code==='Escape'){release();closePlaces();closeTorches();return;}
  if(['Space','Enter'].includes(e.code) && document.activeElement?.tagName==='BUTTON')return;
  if(e.code==='KeyV' && !e.repeat){switchMode(mode==='fly'?'walk':'fly',false); return;}
  if(e.code==='KeyF'&&mode!=='orbit'){e.preventDefault();if(!e.repeat)throwBall();return;}
  if(['orbit','seat','practice'].includes(mode))return;
  if(!sharedMovement.has(e.code)&&!['KeyQ','KeyE','Space','ControlLeft','ControlRight','KeyX'].includes(e.code))return;
  e.preventDefault(); keys.add(e.code);
  if(e.code==='Space'&&!e.repeat)jumpPending=true;
});
window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',release);
document.addEventListener('visibilitychange',()=>{release();clock=0;accumulator=0;frameMeter.reset();graphics?.auto.reset();});
document.addEventListener('resume',()=>{frameMeter.reset();graphics?.auto.reset();});
document.addEventListener('pointerlockchange',()=>{keys.clear();mouse.active=false;});
window.addEventListener('pointerdown',e=>{if(!e.target.closest('.location'))closePlaces();if(!e.target.closest('#torch-menu,#torch-open'))closeTorches();});
canvas.addEventListener('pointerdown',e=>{
  if(!ready||mode==='orbit'||e.button!==0)return;
  mouse.x=e.clientX;mouse.y=e.clientY;mouse.active=true;mouse.moved=false;
  if(!document.pointerLockElement){canvas.setPointerCapture(e.pointerId);}
});
window.addEventListener('pointermove',e=>{
  if(document.pointerLockElement===canvas){look(e.movementX,e.movementY);return;}
  if(!mouse.active)return;
  const dx=e.clientX-mouse.x,dy=e.clientY-mouse.y;
  if(Math.abs(dx)+Math.abs(dy)>1)mouse.moved=true;
  look(dx,dy);mouse.x=e.clientX;mouse.y=e.clientY;
});
canvas.addEventListener('pointerup',e=>{
  if(mouse.active&&!mouse.moved&&e.pointerType==='mouse'&&mode!=='orbit')tryLock();
  mouse.active=false;
});
$('touch-throw').onclick=()=>{throwBall();canvas.focus({preventScroll:true});};
canvas.addEventListener('pointercancel',()=>{mouse.active=false;});
for(const b of document.querySelectorAll('[data-key]')){
  const k=b.dataset.key;
  b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);pressedByTouch.add(k);if(k==='Space')jumpPending=true;};
  b.onpointerup=b.onpointercancel=()=>pressedByTouch.delete(k);
}
function setupWater(object, waterY,depth) {
  const pixels = new Uint8Array(128*128*4);
  let random=991;
  const rand=()=>{random=(Math.imul(1664525,random)+1013904223)>>>0;return random/4294967296;};
  const waves=Array.from({length:32},()=>({u:1+Math.floor(rand()*15),v:Math.floor(rand()*19)-9,phase:rand()*Math.PI*2,weight:.014+rand()*.031}));
  for(let j=0;j<128;j++)for(let i=0;i<128;i++){
    const n=4*(j*128+i),a=i/128*2*Math.PI,b=j/128*2*Math.PI;
    let x=0,y=0;
    for(const wave of waves){const d=wave.weight*Math.cos(wave.u*a+wave.v*b+wave.phase),len=Math.hypot(wave.u,wave.v);x+=d*wave.u/len;y+=d*wave.v/len;}
    pixels[n]=128+x*170;pixels[n+1]=128+y*170;pixels[n+2]=251;pixels[n+3]=255;
  }
  const normals=new THREE.DataTexture(pixels,128,128);
  normals.wrapS=normals.wrapT=THREE.RepeatWrapping;normals.minFilter=THREE.LinearMipMapLinearFilter;normals.magFilter=THREE.LinearFilter;normals.generateMipmaps=true;normals.needsUpdate=true;
  // Put the original lake outline into the reflector's local XY plane.
  const geom=object.geometry.clone().applyMatrix4(object.matrixWorld);
  geom.translate(0,-waterY,0);geom.rotateX(Math.PI/2);
  lake=new Water(geom,{ textureWidth:640,textureHeight:384,waterNormals:normals,
    sunDirection:new THREE.Vector3(-.63,.76,.40).normalize(),sunColor:0xffebbc,waterColor:0x324b48,distortionScale:1.7,fog:true });
  lake.rotation.x=-Math.PI/2;lake.position.y=waterY;lake.material.uniforms.size.value=5.5;
  lakeSurface=new LakeSurface(lake,depth,outside);
  object.visible=false;outside.add(lake);
}
function frame(now) {
  requestAnimationFrame(frame);
  if(document.hidden||!ready||contextLost) return;
  const dt=clock?Math.min(.2,(now-clock)/1000):0;clock=now;
  if(orbit.enabled)orbit.update();
  accumulator+=dt;
  while(accumulator>=STEP){
    railway.tick(STEP,true);campus.tick(STEP);
    if(!school.room)spellbook.update(STEP);
    if(['walk','swim','fly'].includes(mode)){
      if(mode==='swim')previousSwimEye.copy(simulation.readEye());
      const next=simulation.move(mode,camera.getWorldDirection(direction),input());
      if(next!==mode){presentMode(next);if(next==='swim')toast('Swim · E 上岸');}
    }
    simulation.step();
    if(simulation!==outsideSim)outsideSim.step();
    if(simulation!==insideSim&&insideSim.balls.some(b=>!b.isSleeping()))insideSim.step();
    if(mode==='fly'&&!campus.active)flyAcrossRooms();
    if(campus.active){
      if(campus.riding&&campus.exitNext&&campus.riding.state.stopped)useCampusTrain();
      else if(campus.waiting){
        if(!campus.atBoardPoint(simulation.readEye()))campus.waiting=false;
        else if(campus.service(campus.station.id).eta===0)useCampusTrain();
      }
    }else if(mode==='walk'&&boardRequest>=0){
      const at=railway.occupiedStation(simulation.readEye());
      if(at!==boardRequest)boardRequest=-1;
      else if(railway.state.stopped&&railway.state.from===at)board(at);
    }else if(mode==='ride'&&exitRequested&&railway.state.stopped)alight(railway.state.from);
    accumulator-=STEP;
  }
  if(outside.visible)railway.finishPose();
  if(campus.active)for(const train of campus.trains)train.finishPose();
  if(mode==='ride'){
    const service=campus.riding||railway,rotation=service.coach.root.quaternion;
    turnOnTrack.copy(lastCoachRotation).invert().premultiply(rotation);
    camera.quaternion.premultiply(turnOnTrack);lastCoachRotation.copy(rotation);service.seat(camera.position);
  }else if(['walk','fly','swim'].includes(mode)){
    if(mode==='swim')camera.position.lerpVectors(previousSwimEye,simulation.readEye(),accumulator/STEP);
    else camera.position.copy(simulation.readEye());
    if(mode!=='fly'){
      if(campus.active){
        if(camera.position.y < -275)platformPose(campus.stop(campus.station.id));
        const station=campus.platformAt(camera.position);
        if(station&&station!==campus.station){
          campus.station=station;campus.waiting=false;setPlace(station.id);
          if(!station.lines.includes(campus.selected))campus.selected=station.lines[0];
        }
      }else if(school.room){const room=school.rooms[school.room];if(camera.position.y<room.bounds[0][1]-2)classPose('walk',room.spawn,room.lookAt);}
      else if(camera.position.y < -38 || Math.hypot(camera.position.x,camera.position.z)>6500)relocate();
    }
  }
  if(!campus.active)walkDoorway();camera.updateMatrixWorld(true);
  const zone=campus.active?'metro':school.room;
  duels?.update(dt,!zone&&mode==='walk'&&!modalOpen()&&!residents.talking);
  residents?.update(dt,camera,!zone,!zone&&mode==='walk'&&!modalOpen());

  if(lakeSurface&&!zone)lakeSurface.update(Math.max(0,outsideSim.elapsed-STEP+accumulator),mode==='swim',camera.position,outsideSim);
  lighting.update(Date.now(),mode,lake);
  movingShadows.begin(camera,lighting,graphics.rays);
  const visibleBalls=quaffles?.update(camera.position,zone,movingShadows) ?? [];
  if(campus.active){for(const train of campus.trains)train.trackShadows(movingShadows);}
  else if(!school.room)railway.trackShadows(movingShadows);
  const movingArea=movingShadows.finish(lighting);
  if(campus.active){
    lighting.handheldHighlights.value=0;scene.environmentIntensity=.26;renderer.toneMappingExposure=.98;lighting.surroundExposure.value=.98;
  }else if(school.room){
    lighting.handheldHighlights.value=0;scene.environmentIntensity=.24;school.setSun(lighting.status.altitude);school.update(dt,camera.position);
    renderer.toneMappingExposure=lighting.surroundExposure.value=school.exposure;
  }else lighting.adaptOutside(simulation,mode,dt);
  if(now-lastHud>120){syncHud();lastHud=now;}
  // Bones, train parts and balls share a single simulation pose across the
  // light, reflection and supersampling passes. Each camera keeps its own projection.
  scene.updateMatrixWorld();scene.matrixWorldAutoUpdate=false;
  sceneryDetail.beginFrame(outside.visible);
  const auto=graphics.selection==='auto'?graphics.auto:null;
  const nextQuality=auto?.beginFrame(now,graphics.key,zone||'exterior',
    modalOpen() || crossingDoor || (school.room && !school.live),canvas.dataset.rayTracing);
  try{
    graphics.rays.update(now,scene,camera,lighting,zone,visibleBalls,campus.active?campus.nearbyCars(camera.position):null,movingArea);
    graphics.sampler.render(scene,camera);
  }finally{auto?.endFrame();scene.matrixWorldAutoUpdate=true;}
  if(!contextLost){
    frameMeter.record(now);
    if(nextQuality)graphics.applyPreset(nextQuality);
  }
}
async function main() {
  renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  graphics=new Graphics(renderer,()=>{resize();frameMeter.reset();});
  graphics.auto.measureDisplay(()=>!ready);
  renderer.setClearColor(0xbac7c3);renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
  orbit=new OrbitControls(camera,canvas);orbit.enableDamping=true;orbit.dampingFactor=.09;orbit.minDistance=5;orbit.maxDistance=1750;orbit.maxPolarAngle=Math.PI*.493;orbit.zoomToCursor=false;
  resize();window.addEventListener('resize',()=>{graphics.auto.reset();resize();});
  const decoder=new DRACOLoader();decoder.setDecoderPath('./assets/draco/');decoder.setDecoderConfig({type:'wasm'});decoder.setWorkerLimit(3);
  const gltf=new GLTFLoader();gltf.setDRACOLoader(decoder);
  async function unpackAsset(url) {
    const response = await fetch(url + '.pack');
    if (!response.ok) throw new Error(url + ' ' + response.status);
    return new Response(response.body.pipeThrough(new DecompressionStream('gzip')));
}
const response=async url=>{const r=url.endsWith('.bin') ? await unpackAsset(url) : await fetch(url);if(!r.ok)throw new Error(url+' '+r.status);return r;};
  const groundDetail=loadGroundDetail(renderer);
  const studies=['architecture','landscape','ridges','great-hall','boathouse','pitch-halt'];
  const [model, config, surfaces, sky, route, scenery, train, trackSurfaces, mapBounds, classInfo, classSurfaces, classBuilding, curriculum, voiceTimes, speechMotion, paths, pathSurfaces, pathModel, depth, shore, shoreModel, shoreSurfaces, campusData, guideposts, riverGuards, groundsStudies, engineDetails, distancePack, forestHomes, homeContacts, homeSurfaces]=await Promise.all([
    gltf.loadAsync('./assets/hogwarts.glb',e=>{if(e.total)$('progress').value=12+58*e.loaded/e.total;}),
    response('./assets/world.json').then(r=>r.json()),response('./assets/surfaces.bin').then(r=>r.arrayBuffer()),
    new THREE.TextureLoader().loadAsync('./assets/sky.jpg'),
    response('./assets/rail.json').then(r=>r.json()),gltf.loadAsync('./assets/rail-static.glb'),gltf.loadAsync('./assets/train.glb'),
    response('./assets/rail-surfaces.bin').then(r=>r.arrayBuffer()),response('./assets/map.json').then(r=>r.json()),
    response('./assets/school/rooms.json').then(r=>r.json()),response('./assets/school/rooms.bin').then(r=>r.arrayBuffer()),
    gltf.loadAsync('./assets/school/rooms.glb'),response('./assets/school/lessons.json').then(r=>r.json()),
    response('./assets/school/voices.json').then(r=>r.json()),
    response('./assets/school/speech-motion.json').then(r=>r.json()),
    response('./assets/paths/paths.json').then(r=>r.json()),response('./assets/paths/paths.bin').then(r=>r.arrayBuffer()),
    gltf.loadAsync('./assets/paths/paths.glb'),new THREE.TextureLoader().loadAsync('./assets/lake-depth.png'),
    response('./assets/shore.json').then(r=>r.json()),gltf.loadAsync('./assets/shore.glb'),response('./assets/shore.bin').then(r=>r.arrayBuffer()),response('./assets/metro/metro.json').then(r=>r.json()),gltf.loadAsync('./assets/metro/wayfinding.glb'),gltf.loadAsync('./assets/river-guards.glb'),
    Promise.all(studies.map(name=>gltf.loadAsync('./assets/highlands/'+name+'.glb'))),gltf.loadAsync('./assets/highlands/locomotive.glb'),
    loadDistanceMeshes(),
    gltf.loadAsync('./assets/residents/forest-homes.glb'),response('./assets/residents/forest-homes.json').then(r=>r.json()),
    response('./assets/residents/forest-homes.bin').then(r=>r.arrayBuffer()),RAPIER.init()
  ]);
  const castleInterior=await gltf.loadAsync('./assets/paths/castle-interior.glb');
  pathModel.scene.add(castleInterior.scene,forestHomes.scene);
  // Reflective safety panels retain their display contrast at midday exposure.
  riverGuards.scene.traverse(o=>{if(o.material?.isMeshBasicMaterial)o.material.toneMapped=false;});
  installGuideposts(guideposts.scene);pathModel.scene.add(guideposts.scene,riverGuards.scene);
  const replaced=new Set(paths.replaces),oldNodes=[];
  for(const name of ['Herb beds 1','Herb beds 2','Herb beds 3'])replaced.add(name);
  model.scene.traverse(obj=>{if(replaced.has(obj.userData.name)||replaced.has(obj.name))oldNodes.push(obj);});
  for(const obj of oldNodes)obj.removeFromParent();
  config.colliders=config.colliders.filter(c=>!replaced.has(c.name));
  Object.assign(config.locations,{mainGate:paths.mainGate},paths.locations);
  installGroundDetail(pathModel.scene,await groundDetail);
  // Plant geometry is only visible at close range. Keep the greenhouse
  // structure and collisions on the main map at all distances.
  let updateBeds, loadingBeds=false, retryBeds=0;
  const glasshouse=vector(config.locations.greenhouses.ground);
  function stepBeds(eye){
    if(updateBeds)return updateBeds(eye);
    if(loadingBeds || performance.now()<retryBeds || eye.distanceToSquared(glasshouse)>185**2)return;
    loadingBeds=true;
    gltf.loadAsync('./assets/detail/glasshouse.glb').then(({scene:root})=>{
      const update=plantBeds(root);
      root.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true;});
      outside.add(root);
      cacheStaticTransforms(root);
      lighting.registerOutdoorMaterials(root);
      graphics.register(root);
      graphics.rays.addZone(root);
      renderer.shadowMap.needsUpdate=true;
      updateBeds=update;
    }).catch(error=>{
      loadingBeds=false;retryBeds=performance.now()+30000;
      console.warn('Glasshouse detail unavailable',error);
    });
  }
  for(const study of groundsStudies)pathModel.scene.add(study.scene);
  pathModel.scene.traverse(o=>{if(o.isMesh){o.castShadow=!o.userData.enamelLettering;o.receiveShadow=true;}});
  shoreModel.scene.traverse(o=>{if(o.isMesh){o.receiveShadow=true;o.castShadow=!o.userData.shoreDetail;}});
  outside.add(pathModel.scene,shoreModel.scene);
  outside.add(model.scene);model.scene.updateMatrixWorld(true);let waterObject;
  model.scene.traverse(o=>{
    if(o.userData.dynamicBall){o.visible=false;return;}
    if(!o.isMesh)return;
    o.receiveShadow=true;
    // The alpha-blended glass transmits sunlight. Its iron mullions cast the frame silhouettes.
    o.castShadow=!(o.material.transparent&&o.material.name.endsWith('Horticultural glass'));
    if(o.userData.water || o.parent?.userData.water) waterObject=o;
  });
  let pendingBall;
  loadBall=()=>pendingBall??=gltf.loadAsync('./assets/quaffle.glb').then(({scene:root})=>{
    let template;
    root.traverse(o=>{if(o.isMesh){o.castShadow=o.receiveShadow=true;template=o;}});
    if(!template)throw Error('Missing Quaffle');
    lighting.registerOutdoorMaterials(root,true);
    graphics.register(root);
    quaffles=new Quaffles(scene,template,graphics);
  }).catch(error=>{pendingBall=null;throw error;});
  if(waterObject)setupWater(waterObject,config.water,depth);
  meta=config;$('progress').value=77;$('load-label').textContent='Preparing the walking surfaces…';
  await new Promise(r=>requestAnimationFrame(r));simulation=new CastlePhysics(meta,surfaces);
  finishCourtyard(pathModel.scene,paths,pathSurfaces,simulation);
  simulation.addSurfaces(paths.colliders,pathSurfaces);
  simulation.addSurfaces(shore.colliders,shoreSurfaces);
  simulation.addSurfaces(homeContacts.colliders,homeSurfaces);
  outsideSim=simulation;
  campus=new CampusRail(scene,outside,campusData,gltf,route,train.scene.clone(true),meta.contactMaterials,graphics);
  installLocomotiveDetails(train.scene,engineDetails.scene);
  railway=new Railway(outside,simulation,route,train.scene,scenery.scene,trackSurfaces);
  for(const station of railway.stations)meta.locations[station.id]=station;
  simulation.addSurfaces(classInfo.colliders.filter(c=>c.room==='exterior'),classSurfaces);
  insideSim=new CastlePhysics({water:-1e5,waterCells:[],locations:{},contactMaterials:meta.contactMaterials,
    colliders:classInfo.colliders.filter(c=>c.room!=='exterior')},classSurfaces);
  insideSim.setLocomotion('orbit');
  school=new School(scene,gltf,classInfo,classBuilding,curriculum,voiceTimes,speechMotion,{pose:classPose,exit:exitClass,hud:syncHud,
    learn:id=>spellbook.learned(id),learnedLabel:id=>spellbook.label(id),materials:root=>graphics.register(root),
    building:root=>{
      cacheStaticTransforms(root);
      graphics.register(root);
      graphics.rays.addZone(root);
      renderer.shadowMap.needsUpdate=true;
    }});
  spellbook=new Spellbook(school,outside,outsideSim,camera,{mode:()=>mode,walk:()=>switchMode('walk'),notify:toast,
    release:()=>{release();closePlaces();closeTorches();}});
  for(const [key,r] of Object.entries(classInfo.rooms)){
    const target=vector(r.entryLookAt),overview=vector(r.entry).add(new THREE.Vector3(10,8,11));
    meta.locations[key]={classroom:true,label:r.label+' classroom',ground:r.entry,lookAt:r.entryLookAt,target:target.toArray(),overview:overview.toArray()};
    const a=vector(r.entryTrigger),b=vector(r.exitTrigger);
    const exterior=a.clone().sub(vector(r.returnGround)),interior=vector(r.spawn).sub(b);
    const angle=Math.atan2(interior.x,interior.z)-Math.atan2(exterior.x,exterior.z);
    const turnIn=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),angle);
    const into=new THREE.Matrix4().makeTranslation(b.x,b.y,b.z).multiply(new THREE.Matrix4().makeRotationY(angle))
      .multiply(new THREE.Matrix4().makeTranslation(-a.x,-a.y,-a.z));
    flightRooms.set(key,{into,out:into.clone().invert(),turnIn,turnOut:turnIn.clone().invert(),
      bounds:new THREE.Box3(vector(r.bounds[0]),vector(r.bounds[1]))});
  }
  installCampusDestinations(paths,meta.locations,campusData.stations);
  footpaths=new Footpaths(paths,mapBounds,meta.locations,()=>choose('mainGate',true),outside,()=>{
    if(mode==='orbit')return null;
    if(mode!=='walk'||campus.active)return false;
    if(school.room)return school.rooms[school.room].returnGround;
    return [camera.position.x,camera.position.y-1.55,camera.position.z];
  },syncHud,(a,b)=>outsideSim.walkingApproach(a,b),toast,selectDestination);
  groundsMap=new GroundsMap(mapBounds,meta.locations,railway,id=>choose(id,true),footpaths,campus,enterCampus);
  lighting=new ShenzhenLighting(scene,camera,renderer,sky);installSearchlightUI(lighting,toast);
  lighting.registerOutdoorMaterials(train.scene,true);
  lighting.registerOutdoorMaterials(outside);lighting.registerOutdoorMaterials(lighting.sky);
  lighting.update(Date.now(),mode,lake);
  const staticRoots=[model.scene,pathModel.scene,shoreModel.scene,scenery.scene,classBuilding.scene];
  for(const root of staticRoots)cacheStaticTransforms(root);
  const assets=[['hogwarts.glb',model],...studies.map((name,i)=>['highlands/'+name+'.glb',groundsStudies[i]]),
    ['paths/paths.glb',pathModel],['shore.glb',shoreModel],['rail-static.glb',scenery],['school/rooms.glb',classBuilding]];
  sceneryDetail=installScenery(renderer,scene,camera,assets,staticRoots,distancePack,stepBeds);
  graphics.register(scene);graphics.attach(lighting,lake,sceneryDetail);
  graphics.rays.setWorld([model.scene,pathModel.scene,shoreModel.scene,scenery.scene,classBuilding.scene],railway.cars);
  async function refreshWeather(){
    try{
      const url='https://api.open-meteo.com/v1/forecast?latitude=22.5431&longitude=114.0579&current=cloud_cover,direct_normal_irradiance,diffuse_radiation&timezone=Asia%2FShanghai&timeformat=unixtime';
      const r=await fetch(url,{signal:AbortSignal.timeout(6500)});if(!r.ok)throw Error('Weather unavailable');
      const current=(await r.json()).current;if(current)current.source='Open-Meteo · model estimate';lighting.setWeather(current);
    }
    catch{lighting.setWeather(null);}
  }
  void refreshWeather();setInterval(refreshWeather,12*60*1000);
  for(const [key,record] of Object.entries(meta.locations)){
    if(record.railWaypoint)continue;
    const b=document.createElement('button');b.textContent=record.label;b.dataset.place=key;b.classList.toggle('active',key===place);b.onclick=()=>{
      selectDestination(key);closePlaces();$('location').focus({preventScroll:true});
    };$('place-options').append(b);
  }
  const stationMenu=$('viewpoint-station');
  for(const station of [...campus.stations.values()].sort((a,b)=>a.label.localeCompare(b.label,'en',{numeric:true}))){
    stationMenu.add(new Option(station.label,station.id));
  }
  stationMenu.onchange=()=>{
    const id=stationMenu.value;stationMenu.value='';
    if(id){closePlaces();void enterCampus(id,1);}
  };
  void response('./assets/residents/encounters.json').then(r=>r.json()).then(data=>{
    residents=new GroundsResidents(data,outside,model=>gltf.loadAsync('./assets/residents/'+model+'.glb'),
      root=>{lighting.registerOutdoorMaterials(root,true);return graphics.registerResident(root,camera,scene);},
      (a,b)=>outsideSim.canSeeResident(a,b));
    duels=new Duels(residents,outside,camera);
  }).catch(error=>console.warn('Could not load grounds encounters',error));
  relocate();$('progress').value=92;$('load-label').textContent='Lighting the castle…';
  if(renderer.compileAsync)await renderer.compileAsync(scene,camera);
  ready=true;simulation.setLocomotion('orbit');presentMode('orbit');$('progress').value=100;$('loading').hidden=true;
  $('frame-stats').hidden=false;
  const arriving=new URLSearchParams(location.hash.slice(1));
  const requested=arriving.get('place'), next=arriving.get('mode');
  if (requested && Object.hasOwn(meta.locations,requested)) choose(requested,true);
  if (!school.room && ['walk','fly','swim'].includes(next)) {
    switchMode(next==='fly'?'fly':'walk');
    const pose=arriving.get('pose')?.split(',').map(Number);
    if (pose?.length===6 && pose.every(Number.isFinite) && Math.abs(pose[0])<6000 && Math.abs(pose[2])<6000 && pose[1]>-25 && pose[1]<4500) {
      camera.position.fromArray(pose);
      camera.lookAt(camera.position.clone().add(new THREE.Vector3(...pose.slice(3))));
      simulation.placeEye(camera.position);
    }
  }
  requestAnimationFrame(frame);
}
main().catch(err=>{console.error(err);$('load-label').textContent='The 3D scene could not open.';$('progress').hidden=true;$('retry').hidden=false;});

// Both renderers use the authored viewpoint identifiers.
$('godot-switch').addEventListener('click', event => {
  const params=new URLSearchParams({place:school?.room || place || 'castle',mode});
  if (!school?.room && !campus?.active && ['walk','fly','swim'].includes(mode)) {
    params.set('pose',[...camera.position.toArray(),...camera.getWorldDirection(new THREE.Vector3()).toArray()].map(v=>v.toFixed(5)).join(','));
  }
  event.currentTarget.hash=params.toString();
});
