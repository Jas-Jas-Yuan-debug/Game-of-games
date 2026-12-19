import { makeNotes } from './lesson-notes.js';
import { VisibleGroup } from './visible-group.js';
import { THREE, cloneSkinned } from './vendor.js';

const $ = id => document.getElementById(id);
async function unpackAsset(url) {
    const response = await fetch(url + '.pack');
    if (!response.ok) throw new Error(url + ' ' + response.status);
    return new Response(response.body.pipeThrough(new DecompressionStream('gzip')));
}

const base = './assets/school/';
const storageKey = 'hogwarts.school.term.v1';
const teacherNames = {charms:'Professor Ellison',potions:'Professor Vale',herbology:'Professor Rowan'};
const studentNames = {
  charms:['Ada','Miles','Jun','Tobin','Clara','Ren'],
  potions:['Iris','Kit','Mina','Jules','Nell','Kai'],
  herbology:['Hazel','Robin','Mei','Ash','Wren','Theo']
};
const v = a => new THREE.Vector3(...a);
const sum = list => list.reduce((a,b)=>a+b,0);
const mod = (a,b) => (a % b + b) % b;
function savedRegister() {
  try {return JSON.parse(localStorage.getItem(storageKey)) || {};} catch {return {};}
}
function actionButton(label,fn,key,muted=false) {
  const b=document.createElement('button');
  b.type='button';b.textContent=label;b.dataset.lessonAction=key;
  if(muted)b.classList.add('secondary');
  b.onclick=fn;$('lesson-actions').append(b);
}
function words(ctx,str,x,y,max,lineHeight) {
  let row='';
  for(const word of str.split(' ')) {
    const next=row?row+' '+word:word;
    if(row && ctx.measureText(next).width>max){ctx.fillText(row,x,y);y+=lineHeight;row=word;}
    else row=next;
  }
  if(row)ctx.fillText(row,x,y);
  return y+lineHeight;
}
function makeBoard(record) {
  const canvas=document.createElement('canvas');canvas.width=1200;canvas.height=Math.round(1200*record.height/record.width);
  const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(record.width*.94,record.height*.92),
    new THREE.MeshBasicMaterial({map:tex,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-2}));
  const n=v(record.normal),up=v(record.up);mesh.position.copy(v(record.center)).addScaledVector(n,.025);
  mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up,n).normalize(),up,n));
  return {mesh,draw(subject,topic,phase) {
    const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
    c.fillStyle='#233935';c.fillRect(0,0,w,h);
    c.strokeStyle='#677e6d';c.lineWidth=2;c.strokeRect(12,12,w-24,h-24);
    c.fillStyle='#e8d8a8';c.font='26px Georgia';c.fillText(subject.toUpperCase(),48,55);
    c.fillStyle='#f5f0d8';c.font='italic 58px Georgia';let y=words(c,topic.title,48,131,w-96,58);
    c.strokeStyle='#8a9a85';c.beginPath();c.moveTo(50,y-25);c.lineTo(w-50,y-25);c.stroke();
    c.font='40px Georgia';c.fillStyle='#e3ebd8';y+=27;
    for(const line of phase.board)y=words(c,line,52,y,w-104,48)+9;
    tex.needsUpdate=true;
  }};
}
function makeActor(prototype,placement) {
  const root=new THREE.Group(),body=cloneSkinned(prototype.scene);root.add(body);
  root.name=placement.id;root.position.fromArray(placement.position);root.rotation.y=THREE.MathUtils.degToRad(placement.yaw);
  const mouthParts=[],identityParts=[],palettes=new Map();
  body.traverse(o=>{
    if(!o.isMesh)return;
    if(o.isSkinnedMesh){
      // GLTF clothing, eyes and skin may reference the same armature.
      // SkeletonUtils.clone gives each part its own copy of that palette.
      const rig=o.skeleton,shared=palettes.get(rig.boneInverses);
      if(shared && shared.bones.length===rig.bones.length && rig.bones.every((bone,i)=>bone===shared.bones[i]))o.skeleton=shared;
      else palettes.set(rig.boneInverses,rig);
    }
    const look=placement.wardrobe;
    if(look){
      if(!look.details && /Portrait[_ ]details/.test(o.name+' '+o.parent.name))o.visible=false;
      const label=o.material.name;
      const tint=label.includes('Tailored wool')?look.coat:label.includes('Hair fibres')?look.hair:null;
      if(tint){
        o.material=o.material.clone();
        o.material.color.multiply(new THREE.Color().setRGB(...tint,THREE.SRGBColorSpace));
      }
    }
    o.castShadow=true;o.receiveShadow=true;
    const shapes=o.morphTargetDictionary;
    if(shapes && ('jaw' in shapes || 'purse' in shapes))mouthParts.push(o);
    if(placement.portraitShape && shapes && 'CheekLine' in shapes)identityParts.push(o);
  });
  const mixer=new THREE.AnimationMixer(body),actions=new Map();
  for(const clip of prototype.animations) {
    const name=clip.name.toLowerCase().split('|').pop().trim();
    if(name==='invite'){
      // The wand grip looks like a claw with an empty hand. Borrow the
      // relaxed wrist and fingers without modifying the shared character.
      const rest=prototype.animations.find(c=>c.name==='idle');
      const relaxed=new Map(rest?.tracks.map(t=>[t.name,t]));
      const tracks=clip.tracks.map(t=>t.name.startsWith('RightHand')?relaxed.get(t.name)??t:t);
      actions.set(name,mixer.clipAction(new THREE.AnimationClip(name,clip.duration,tracks)));
    }else actions.set(name,mixer.clipAction(clip));
  }
  const teacher=placement.prototype.startsWith('teacher');
  const studentIndex=teacher?-1:Number(placement.prototype.slice(-2))-1;
  const neck=body.getObjectByName('Neck'),baseNeck=new THREE.Quaternion();
  const parentRotation=new THREE.Quaternion(),turn=new THREE.Quaternion(),up=new THREE.Vector3();
  let appliedLook=false,lookYaw=0;
  let previous='',active=null;
  // Consecutive student IDs must produce different starting poses and tempos.
  const hash=Array.from(placement.id).reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619),2166136261);
  const timingSeed=(hash^(hash>>>16))>>>0;
  const phaseOffset=(timingSeed%983)/983;
  const cadence=.965+((timingSeed>>>9)%71)/1000;
  function play(move) {
    if(previous===move)return;
    const found=actions.get(move) || [...actions].find(([k])=>k.endsWith('_'+move)||k.endsWith('.'+move))?.[1] || actions.get('idle') || [...actions.values()][0];
    if(!found)return;
    previous=move;
    if(active===found)return;
    found.reset();
    if(move==='ask'||move==='invite'){found.setLoop(THREE.LoopOnce,1);found.clampWhenFinished=true;}
    // An invitation starts with eye contact, while ongoing desk work can start mid-gesture.
    const ongoing=move==='idle'||move==='practise';
    found.time=ongoing?phaseOffset*found.getClip().duration:0;
    found.setEffectiveTimeScale(cadence).setEffectiveWeight(1).play();
    if(active)active.crossFadeTo(found,.32,false);
    active=found;
  }
  play(placement.action);
  return {root,mixer,placement,play,teacher,studentIndex,head:body.getObjectByName('Head'),
    get writing(){return previous==='write'?active:null;},
    animate(dt,lookAt){
      if(appliedLook)neck.quaternion.copy(baseNeck);
      mixer.update(dt);
      if(neck){
        let target=0;
        if(lookAt){
          const dx=lookAt.x-root.position.x,dz=lookAt.z-root.position.z;
          const yaw=Math.atan2(-dx,-dz)-root.rotation.y;
          target=THREE.MathUtils.clamp(Math.atan2(Math.sin(yaw),Math.cos(yaw)),-.54,.54);
        }
        lookYaw=THREE.MathUtils.damp(lookYaw,target,4+phaseOffset*2,dt);
        appliedLook=Math.abs(lookYaw)>.0001;
        if(appliedLook){
          baseNeck.copy(neck.quaternion);
          neck.parent.getWorldQuaternion(parentRotation);
          up.set(0,1,0).applyQuaternion(parentRotation.invert());
          neck.quaternion.premultiply(turn.setFromAxisAngle(up,lookYaw));
        }
      }
      for(const mesh of identityParts){
        mesh.morphTargetInfluences[mesh.morphTargetDictionary.CheekLine]=placement.portraitShape[0];
        mesh.morphTargetInfluences[mesh.morphTargetDictionary.NoseProfile]=placement.portraitShape[1];
      }
    },
    articulate(jaw,purse){
      for(const mesh of mouthParts){
        const targets=mesh.morphTargetDictionary;
        if('jaw' in targets)mesh.morphTargetInfluences[targets.jaw]=jaw;
        if('purse' in targets)mesh.morphTargetInfluences[targets.purse]=purse;
      }
    },
    resetPosition(){
      root.position.fromArray(placement.position);root.rotation.y=THREE.MathUtils.degToRad(placement.yaw);
      if(appliedLook)neck.quaternion.copy(baseNeck);
      appliedLook=false;lookYaw=0;
    }
  };
}
export function makeDemo(gltf,topic,anchor) {
  const template=gltf.scene.getObjectByName(topic.demo.root);
  const clip=THREE.AnimationClip.findByName(gltf.animations,topic.demo.clip);
  if(!template||!clip)throw Error('Missing classroom demonstration '+topic.id);
  const root=new VisibleGroup(),model=template.clone(true);root.add(model);root.position.fromArray(anchor);
  const mixer=new THREE.AnimationMixer(root);
  const action=mixer.clipAction(clip);action.setLoop(THREE.LoopOnce,1);action.clampWhenFinished=true;action.play();action.paused=true;
  return {root,sample(seconds){action.time=THREE.MathUtils.clamp(seconds,0,Math.max(0,clip.duration-.0001));mixer.update(0);}};
}

export class School {
  constructor(scene,loader,metadata,roomsModel,curriculum,voiceTimes,speechMotion,hooks) {
    this.scene=scene;this.loader=loader;this.rooms=metadata.rooms;this.course=curriculum.subjects;this.voices=voiceTimes;
    this.hooks=hooks;this.room=null;this.cache=new Map();this.models=new Map();this.roomMeshes=[];
    this.outlooks=[];this.night=null;this.register=savedRegister();this.state=null;this.loadNumber=0;this.revision=0;this.listening=false;
    this.talk=new Audio();this.talk.preload='auto';this.sayId='';
    this.speechFps=speechMotion.fps;
    this.speechCurves=new Map(Object.entries(speechMotion.lines).map(([id,b64])=>[id,Uint8Array.from(atob(b64),c=>c.charCodeAt(0))]));
    // Meter the room once. The torch may light a face without dimming the windows.
    this.exposure=.78;
    this.litMaterials=new WeakSet();
    this.interiors=new Map();
    this.installBuilding(roomsModel);
    this.scheduled=new Map();
    for(const [key,subject] of Object.entries(this.course)){
      let elapsed=0;
      const topics=subject.topics.map(topic=>{
        const start=elapsed,phases=topic.phases.map(phase=>{const at=elapsed;elapsed+=phase.seconds;return at;});
        return {start,phases};
      });
      this.scheduled.set(key,{period:elapsed,topics});
    }
    $('class-leave').onclick=()=>this.hooks.exit();
    $('class-stand').onclick=()=>this.stand();
    $('class-sound').onclick=()=>{
      this.listening=!this.listening;this.stopVoice();this.revision++;
      $('class-sound').setAttribute('aria-pressed',String(this.listening));
      $('class-sound').textContent=this.listening?'Mute voices':'Listen';
    };
    $('class-fold').onclick=()=>{
      const folded=$('classroom').classList.toggle('folded');
      $('class-fold').setAttribute('aria-expanded',String(!folded));$('class-fold').textContent=folded?'Show lesson':'Hide lesson';
    };
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.stopVoice();});
    $('cast-progress').oninput=e=>{
      if(this.state?.stage!=='cast')return;
      this.state.stroke=Number(e.target.value)/100;
      this.renderStroke();
    };
    $('cast-progress').onchange=()=>{if(this.state?.stage==='cast' && this.state.stroke>=.995)this.finishStroke();};
  }
  inView(id) {
    return this.room ? id===this.room || id===this.rooms[this.room].layout : id==='exterior';
  }
  installBuilding(roomsModel) {
    this.prepareLights(roomsModel.scene);
    this.scene.add(roomsModel.scene);
    const first=this.roomMeshes.length;
    roomsModel.scene.traverse(o=>{if(o.isMesh){const key=o.userData.schoolRoom || o.parent?.userData.schoolRoom;
      // The old Charms notes were four solid bars per sheet.
      if(key==='charms'&&o.material.name==='School | Ink and nibs'){o.visible=false;return;}
      this.roomMeshes.push([o,key]);o.visible=this.inView(key);o.castShadow=o.receiveShadow=true;}});
    const seen=new Set();
    for(const [mesh] of this.roomMeshes.slice(first)){
      for(const mat of (Array.isArray(mesh.material)?mesh.material:[mesh.material])){
        if(seen.has(mat)||!mat.name.startsWith('School outlook | '))continue;
        seen.add(mat);const key=mat.name.split(' | ').pop(),item={mat,day:mat.emissiveMap,night:null};this.outlooks.push(item);
        new THREE.TextureLoader().load(base+key+'-night.jpg',texture=>{
          texture.flipY=false;texture.colorSpace=THREE.SRGBColorSpace;item.night=texture;
          if(this.night)item.mat.emissiveMap=texture;
        });
      }
    }
  }
  loadBuilding(name) {
    if(!this.interiors.has(name)){
      // A slow request may finish after a different classroom was selected.
      // installBuilding checks the current room for each new mesh.
      const ready=this.load(name+'.glb').then(model=>{
        this.installBuilding(model);
        this.hooks.building(model.scene);
      }).catch(error=>{this.interiors.delete(name);throw error;});
      this.interiors.set(name,ready);
    }
    return this.interiors.get(name);
  }
  prepareLights(root){
    root.traverse(o=>{
      if(!o.isMesh)return;
      for(const mat of [].concat(o.material)){
        if(!mat.isMeshStandardMaterial||this.litMaterials.has(mat))continue;
        this.litMaterials.add(mat);
        const prior=mat.onBeforeCompile,cache=mat.customProgramCacheKey();
        mat.customProgramCacheKey=()=>cache+'|class-beam';
        mat.onBeforeCompile=function(shader,renderer){
          prior.call(this,shader,renderer);
          // Soft knee on the spot contribution, before surface shading and
          // shadows. At a desk the uncapped beam can exceed 1000 lux.
          shader.fragmentShader=shader.fragmentShader.replace('#include <lights_pars_begin>',`
            #include <lights_pars_begin>
            #if NUM_SPOT_LIGHTS > 0
              void classSpot(const in SpotLight spot, const in vec3 p, out IncidentLight light) {
                getSpotLightInfo(spot,p,light);
                float peak=max(light.color.r,max(light.color.g,light.color.b));
                light.color*=4.5/(4.5+peak);
              }
              #define getSpotLightInfo classSpot
            #endif`);
        };
      }
    });
  }
  setSun(altitude){
    const night=altitude < -3;
    if(this.night===night)return;this.night=night;
    for(const o of this.outlooks)o.mat.emissiveMap=night&&o.night?o.night:o.day;
  }
  save(){try{localStorage.setItem(storageKey,JSON.stringify(this.register));}catch{}}
  currentRecord(key) {
    if(!this.register[key] || !Number.isFinite(this.register[key].epoch)){
      this.register[key]={epoch:Date.now(),passed:[],completed:[]};this.save();
    }
    return this.register[key];
  }
  resolve(key,now) {
    const table=this.scheduled.get(key);
    const t=mod((now-this.currentRecord(key).epoch)/1000,table.period);
    const i=table.topics.findLastIndex(topic=>topic.start<=t);
    const j=table.topics[i].phases.findLastIndex(at=>at<=t);
    return {i,j,elapsed:t-table.topics[i].phases[j]};
  }
  setClock(i,j=0) {
    const row=this.scheduled.get(this.room).topics[i];
    this.currentRecord(this.room).epoch=Date.now()-row.phases[j]*1000;this.save();
  }
  async load(path) {
    if(!this.models.has(path))this.models.set(path,unpackAsset(base+path).then(async response =>
        this.loader.parseAsync(await response.arrayBuffer(), new URL('.', new URL(base+path, document.baseURI)).href)).catch(error=>{this.models.delete(path);throw error;}));
    return this.models.get(path);
  }
  async prepare(key) {
    if(this.cache.has(key))return this.cache.get(key);
    const room=this.rooms[key],subject=this.course[key];
    const [demo,...people]=await Promise.all([this.load('demos.glb'),...room.people.map(p=>this.load('people/'+p.prototype+'.glb'))]);
    if(this.cache.has(key))return this.cache.get(key);
    const group=new VisibleGroup();group.name=room.label+' class';group.visible=false;
    const board=makeBoard(room.board);group.add(board.mesh);
    const actors=room.people.map((p,i)=>makeActor(people[i],p));
    const layout=room.layout??key;
    for(const a of actors){
      group.add(a.root);
      if(!a.teacher){
        a.notes=makeNotes(a,layout,studentNames[layout][a.studentIndex]);
        group.add(a.notes.mesh);
      }
    }
    const demos=subject.topics.map(topic=>{
      const front=makeDemo(demo,topic,room.demo.center),peer=makeDemo(demo,topic,room.practiceSpot.anchor);
      group.add(front.root,peer.root);front.root.visible=peer.root.visible=false;
      return {front,peer};
    });
    const lamps=new THREE.Group();
    for(const lamp of room.lights) {
      const light=new THREE.PointLight(lamp.color,lamp.intensity,lamp.distance,2);
      light.position.fromArray(lamp.position);lamps.add(light);
    }
    lamps.add(new THREE.HemisphereLight((this.rooms[key].layout??key)==='herbology'?0xe1e9dc:0xffe5c8,0xb8a58a,1.02));
    group.add(lamps);this.prepareLights(group);this.scene.add(group);this.hooks.materials?.(group);
    const teacher=actors.find(actor=>actor.teacher);
    const students=actors.filter(actor=>!actor.teacher).sort((a,b)=>a.studentIndex-b.studentIndex);
    const result={group,board,actors,demos,teacher,students,observer:v(room.spawn)};
    this.cache.set(key,result);return result;
  }
  entrance(eye) {
    return Object.entries(this.rooms).find(([,r])=>eye.distanceToSquared(v(r.entryTrigger))<10.24)?.[0];
  }
  nearExit(eye) {return this.room&&eye.distanceToSquared(v(this.rooms[this.room].exitTrigger))<4.4;}
  stopVoice(){this.talk.pause();this.sayId='';}
  speak(id,elapsed,slotDuration) {
    if(!this.listening||document.hidden||this.sayId===id)return;
    this.sayId=id;this.talk.pause();this.talk.src=base+'voices/'+id+'.mp3';
    const length=this.voices[id]||slotDuration;
    this.talk.playbackRate=Math.min(1.35,Math.max(1,length/Math.max(.5,slotDuration-.22)));
    const offset=elapsed*this.talk.playbackRate;
    if(offset<length-.15){this.talk.currentTime=Math.max(0,offset);this.talk.play().catch(()=>{});}
  }
  async enter(key) {
    if(this.room)this.leave();
    const ticket=++this.loadNumber;
    this.room=key;this.live=null;this.state={stage:'loading'};this.lastDraw='';this.lastBoard='';
    this.currentRecord(key);this.revision++;
    for(const [mesh,id] of this.roomMeshes)mesh.visible=id===key||id===this.rooms[key].layout;
    const room=this.rooms[key];
    $('classroom').dataset.stage='loading';delete $('classroom').dataset.topic;delete $('classroom').dataset.phase;
    $('classroom').hidden=false;$('classroom').classList.remove('folded');
    $('class-fold').textContent='Hide lesson';$('class-fold').setAttribute('aria-expanded','true');
    $('class-subject').textContent=room.label;$('class-topic').textContent='Opening the classroom…';
    $('class-phase').textContent='';$('class-person').textContent='';$('class-caption').textContent='';
    $('lesson-task').hidden=true;$('lesson-actions').replaceChildren();$('class-stand').hidden=true;
    document.body.dataset.classroom=key;
    try {
      const [live]=await Promise.all([
        this.prepare(key),this.loadBuilding('room-'+(room.layout??key)),
        room.layout ? this.loadBuilding('studies') : null
      ]);
      if(ticket!==this.loadNumber)return;
      this.live=live;live.group.visible=true;
      this.state={stage:'watch',follow:null,inviteAt:performance.now()+1500,ignored:false,feedback:''};
      this.update(0);this.hooks.hud();
    } catch(error) {
      if(ticket!==this.loadNumber)return;
      console.error(error);$('class-topic').textContent='The class could not open';
      actionButton('Retry',()=>this.enter(key),'retry');
    }
  }
  leave() {
    if(!this.room)return;
    ++this.loadNumber;
    if(this.live){this.live.group.visible=false;for(const a of this.live.actors)a.resetPosition();}
    this.live=null;this.room=null;this.state=null;this.stopVoice();this.lastDraw='';this.lastBoard='';
    for(const [mesh,key] of this.roomMeshes)mesh.visible=key==='exterior';
    delete document.body.dataset.classroom;$('classroom').hidden=true;$('practice-stroke').hidden=true;
  }
  position(now) {
    const state=this.state;
    if(!state.follow)return this.resolve(this.room,now);
    const f=state.follow;
    if(state.stage==='attend' && now-f.at>=this.course[this.room].topics[f.i].phases[f.j].seconds*1000) {
      if(f.j===0){f.j=1;f.at=now;}
      else {this.openQuestion();return this.position(now);}
    }
    return {i:f.i,j:f.j,elapsed:Math.max(0,(now-f.at)/1000)};
  }
  get topic(){return this.course[this.room].topics[this.state.follow?.i??this.resolve(this.room,Date.now()).i];}
  get partner() {return this.live.actors.find(a=>a.placement.id===this.rooms[this.room].practiceSpot.partnerId);}
  name(placementId){const p=this.rooms[this.room].people.find(p=>p.id===placementId);return studentNames[this.rooms[this.room].layout??this.room][Number(p.prototype.slice(-2))-1];}
  phase(j) {
    const f=this.state.follow;f.j=j;f.at=Date.now();this.stopVoice();this.revision++;this.update(0);
  }
  sit() {
    if(!this.live)return;
    const s=this.state,rec=this.rooms[this.room];const i=s.follow?.i??this.resolve(this.room,Date.now()).i;
    this.stopVoice();this.partner.resetPosition();
    Object.assign(s,{stage:'attend',follow:{i,j:0,at:Date.now()},feedback:'',step:0,stroke:0});
    this.hooks.pose('seat',rec.playerSeat.eye,rec.playerSeat.lookAt);this.revision++;this.update(0);
  }
  stand() {
    if(!this.live || !this.state.follow)return;
    const rec=this.rooms[this.room],practice=['select','cast','done'].includes(this.state.stage);
    this.partner.resetPosition();this.stopVoice();
    this.state={stage:'watch',follow:null,inviteAt:performance.now()+4500,ignored:false,feedback:''};
    this.hooks.pose('walk',practice?rec.practiceSpot.ground:rec.playerSeat.standGround,rec.lookAt);
    this.revision++;this.update(0);
  }
  openQuestion(){
    this.state.stage='quiz';this.state.feedback='';this.state.follow.j=2;this.state.follow.at=Date.now();
    this.stopVoice();this.revision++;
  }
  answer(i){
    const s=this.state,t=this.topic;s.feedback=t.check.choices[i].feedback;
    if(i===t.check.correct){
      const rec=this.currentRecord(this.room);if(!rec.passed.includes(t.id))rec.passed.push(t.id);this.save();
      s.stage='partner';s.follow.j=3;s.follow.at=Date.now();
    }
    this.revision++;this.update(0);
  }
  startPractice(){
    const s=this.state,rec=this.rooms[this.room],spot=rec.practiceSpot;
    Object.assign(s,{stage:'select',step:0,stroke:0,feedback:''});
    const anchor=v(spot.anchor),eye=v(spot.ground);eye.y+=1.52;
    const partner=this.partner,home=partner.placement.position;
    const direction=v(spot.ground).sub(anchor);direction.y=0;direction.normalize();
    const side=new THREE.Vector3(-direction.z,0,direction.x);
    const partnerPos=spot.partnerGround?v(spot.partnerGround):anchor.clone().addScaledVector(direction,-.86).addScaledVector(side,.75);
    partnerPos.y=home[1];partner.root.position.copy(partnerPos);
    partner.root.rotation.y=Math.atan2(partnerPos.x-eye.x,partnerPos.z-eye.z);
    this.hooks.pose('practice',eye.toArray(),spot.lookAt);this.revision++;this.update(0);
  }
  selectStep(correct){
    const s=this.state,step=this.topic.practice.steps[s.step];
    if(correct){s.stage='cast';s.stroke=0;s.feedback='';$('cast-progress').value=0;}
    else s.feedback=step.whyWrong;
    this.revision++;this.update(0);
  }
  renderStroke(){
    const s=this.state,step=this.topic.practice.steps[s.step];
    this.live.demos[s.follow.i].peer.sample(THREE.MathUtils.lerp(step.cue[0],step.cue[1],s.stroke));
    $('cast-value').textContent=Math.round(s.stroke*100)+'%';
  }
  finishStroke(){
    const s=this.state,t=this.topic;s.feedback=t.practice.steps[s.step].feedback;
    s.step++;s.stroke=0;
    if(s.step<t.practice.steps.length)s.stage='select';
    else {
      s.stage='done';s.follow.j=4;s.follow.at=Date.now();
      const rec=this.currentRecord(this.room);if(!rec.completed.includes(t.id))rec.completed.push(t.id);this.save();this.hooks.learn?.(t.id);
    }
    this.revision++;this.update(0);
  }
  nextLesson() {
    const i=(this.state.follow.i+1)%this.course[this.room].topics.length;
    this.setClock(i);this.state.follow.i=i;this.sit();
  }
  update(dt,playerPosition) {
    if(!this.live)return;
    if(playerPosition)this.live.observer.copy(playerPosition);
    const s=this.state,now=Date.now(),where=this.position(now),subjects=this.course[this.room],topic=subjects.topics[where.i];
    const phase=topic.phases[where.j],len=phase.seconds;
    const weights=phase.lines.map((l,i)=>Math.max(1.3,(this.voices[topic.id+'-'+phase.id+'-'+i]||l.text.length/15)+.55));
    const total=sum(weights);let line=0,start=0;
    while(line<weights.length-1 && where.elapsed>=start+len*weights[line]/total)start+=len*weights[line++]/total;
    const speaker=phase.lines[line],lineId=topic.id+'-'+phase.id+'-'+line;
    const seatId=this.rooms[this.room].playerSeat.partnerId,practiceId=this.rooms[this.room].practiceSpot.partnerId;
    const invite=s.stage==='watch'&&!s.ignored&&performance.now()>=s.inviteAt;
    const passive=s.stage==='watch'||s.stage==='attend';
    const inPractice=['select','cast','done'].includes(s.stage);
    const phaseRatio=THREE.MathUtils.clamp(where.elapsed/len,0,1);
    for(const [i,demo] of this.live.demos.entries()){
      demo.front.root.visible=i===where.i;demo.peer.root.visible=i===where.i&&inPractice;
      if(i!==where.i)continue;
      demo.front.sample(THREE.MathUtils.lerp(...phase.cue,phaseRatio));
      if(inPractice){
        const steps=topic.practice.steps,index=Math.min(s.step,steps.length-1),cue=steps[index].cue;
        demo.peer.sample(s.stage==='done'?cue[1]:THREE.MathUtils.lerp(...cue,s.stage==='cast'?s.stroke:0));
      }
    }
    const boardKey=topic.id+phase.id;
    if(this.lastBoard!==boardKey){this.live.board.draw(subjects.title,topic,phase);this.lastBoard=boardKey;}
    const lineDuration=len*weights[line]/total,lineElapsed=where.elapsed-start;
    if(passive)this.speak(lineId,lineElapsed,lineDuration);
    else if(this.sayId)this.stopVoice();
    const rate=THREE.MathUtils.clamp((this.voices[lineId]||lineDuration)/Math.max(.5,lineDuration-.22),1,1.35);
    const speechTime=this.sayId===lineId&&this.listening&&!this.talk.paused?this.talk.currentTime:lineElapsed*rate;
    const curve=this.speechCurves.get(lineId),frame=Math.max(0,speechTime*this.speechFps),index=2*Math.floor(frame);
    const mouth=channel=>THREE.MathUtils.lerp(curve[index+channel]||0,curve[index+channel+2]||0,frame%1)/255;
    const {teacher,students,observer}=this.live;
    // A volunteer puts a hand up before being called on. Keep speech tied to the audio.
    const next=phase.lines[line+1];
    const volunteer=passive && speaker.role==='teacher' && next?.role==='student' &&
      start+len*weights[line]/total-where.elapsed <= .74 ? next.student : -1;
    const studentSpeaker=passive&&speaker.role==='student'?students[speaker.student]:null;
    // Sometimes a second pupil knows the answer. Only the chosen speaker gets the voice.
    const otherHand=studentSpeaker && (where.i+where.j)%2===0 && where.elapsed-start<2.4
      ? 4+(speaker.student+where.i)%2 : -1;
    const previousLine=phase.lines[line-1];
    const answering=passive&&speaker.role==='teacher'&&previousLine?.role==='student'?students[previousLine.student]:null;
    const showing=phase.actions.teacher==='demonstrate';
    const front=this.live.demos[where.i].front.root.position;
    for(const actor of this.live.actors) {
      const p=actor.placement,idx=actor.studentIndex;
      let move=phase.actions.student;
      if(actor.teacher)move=passive&&speaker.role==='teacher'?phase.actions.teacher:'idle';
      else if(p.id===practiceId && inPractice)move='practise_standing';
      else if(idx===volunteer || idx===otherHand || actor===studentSpeaker)move='ask';
      else if(p.id===seatId&&invite&&performance.now()-s.inviteAt<3400)move='invite';
      else if(p.id===practiceId&&s.stage==='partner')move='idle';
      else if(move==='ask'||move==='idle'){
        // Rotate the note-takers by lesson and phase. A classmate's question draws everyone's eyes up.
        const turn=(idx+where.i+where.j)%students.length;
        move=!studentSpeaker&&(turn===0||(!showing&&turn===3))?'write':'idle';
      }
      let lookAt=null;
      if(move==='invite'||(move==='idle'&&p.id===practiceId&&s.stage==='partner'))lookAt=observer;
      else if(actor.teacher)lookAt=studentSpeaker?.root.position||answering?.root.position;
      else if(move==='ask')lookAt=teacher.root.position;
      else if(move==='idle')lookAt=studentSpeaker?.root.position||(showing?front:teacher.root.position);
      actor.play(move);actor.animate(dt,lookAt);
      actor.notes?.update(topic,actor.writing);
      const speaksNow=passive&&(actor.teacher?speaker.role==='teacher':speaker.role==='student'&&speaker.student===idx);
      if(speaksNow&&curve)actor.articulate(mouth(0),mouth(1));
      else if(!speaksNow)actor.articulate(0,0);
    }
    const draw=[this.room,where.i,where.j,line,s.stage,s.step,invite,this.revision].join('/');
    if(this.lastDraw===draw)return;
    this.lastDraw=draw;
    $('class-topic').textContent=topic.title;
    const record=this.currentRecord(this.room);
    $('class-phase').textContent='Lesson '+(where.i+1)+' of '+subjects.topics.length+'  ·  '+phase.title+(record.completed.includes(topic.id)?'  ✓':'');
    $('class-person').textContent=speaker.role==='teacher'?teacherNames[this.rooms[this.room].layout??this.room]:studentNames[this.rooms[this.room].layout??this.room][speaker.student??0];
    $('class-caption').textContent=speaker.text;
    $('classroom').dataset.topic=topic.id;$('classroom').dataset.phase=phase.id;$('classroom').dataset.stage=s.stage;
    $('class-stand').hidden=!s.follow;$('practice-stroke').hidden=s.stage!=='cast';
    $('lesson-actions').replaceChildren();$('lesson-task').hidden=false;
    $('class-feedback').textContent=s.feedback||'';
    const question=$('class-prompt'),by=$('class-task-person');
    if(s.stage==='watch' && invite){
      const name=this.name(seatId);by.textContent=name;question.textContent='There’s a seat next to me. Will you join our lesson?';
      actionButton('Sit with '+name,()=>this.sit(),'sit');
      actionButton('Keep watching',()=>{s.ignored=true;this.revision++;this.update(0);},'decline',true);
    }else if(s.stage==='watch'){
      $('lesson-task').hidden=true;actionButton('Take a seat',()=>this.sit(),'sit',true);
    }else if(s.stage==='attend'){
      by.textContent=teacherNames[this.rooms[this.room].layout??this.room];question.textContent=topic.goal;
      if(where.j===0)actionButton('Watch demonstration',()=>this.phase(1),'demonstrate');
      else actionButton('Answer the question',()=>{this.openQuestion();this.update(0);},'question');
    }else if(s.stage==='quiz'){
      by.textContent=teacherNames[this.rooms[this.room].layout??this.room];question.textContent=topic.check.prompt;
      topic.check.choices.forEach((choice,i)=>actionButton(choice.text,()=>this.answer(i),'answer-'+i,true));
      actionButton('Replay demonstration',()=>{s.stage='attend';s.feedback='';this.phase(1);},'replay',true);
    }else if(s.stage==='partner'){
      const name=this.name(practiceId);by.textContent=name;
      question.textContent='Shall we try it together? '+topic.practice.prompt;
      actionButton('Practise with '+name,()=>this.startPractice(),'partner');
      actionButton('Stay in my seat',()=>{s.stage='wait-partner';this.revision++;this.update(0);},'wait',true);
    }else if(s.stage==='wait-partner'){
      by.textContent=this.name(practiceId);question.textContent=topic.practice.prompt;
      actionButton('Join my partner',()=>this.startPractice(),'partner');
    }else if(s.stage==='select'||s.stage==='cast'){
      const step=topic.practice.steps[s.step];by.textContent=this.name(practiceId)+'  ·  '+(s.step+1)+' / '+topic.practice.steps.length;question.textContent=step.prompt;
      if(s.stage==='select'){
        const choices=[[step.action,true],[step.wrong,false]];
        if((s.step+where.i)%2===0)choices.reverse();
        choices.forEach(([label,correct],i)=>actionButton(label,()=>this.selectStep(correct),'step-'+i,true));
      }else{
        $('cast-label').textContent=step.action;$('cast-progress').value=Math.round(s.stroke*100);this.renderStroke();
      }
    }else if(s.stage==='done'){
      by.textContent=teacherNames[this.rooms[this.room].layout??this.room];question.textContent=topic.practice.success;
      const skill=this.hooks.learnedLabel?.(topic.id);
      if(skill)$('class-feedback').textContent=(s.feedback?s.feedback+' ':'')+'Added to your spellbook · '+skill+'.';
      actionButton('Begin next lesson',()=>this.nextLesson(),'next');
    }
    if(!passive){
      $('class-person').textContent='';$('class-caption').textContent='';
    }
  }
}
