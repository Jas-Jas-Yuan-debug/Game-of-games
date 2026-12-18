import { THREE, RAPIER } from './vendor.js';
import { makeDemo } from './school.js';

const $=id=>document.getElementById(id);
const names={
  feather_lift:'Levitation Charm',key_turn:'Key-Turning Charm',quiet_bell:'Quieting Charm',mirror_mote:'Mirror Light',
  settling_ink:'Settle moon ink',spiral_current:'Guide a current',colour_threshold:'Find the silver endpoint',star_sieve:'Sieve star grit',
  root_turn:'Guide a root',wick_bed:'Lay a dew wick',dusk_bloom:'Open a dusk bloom',pollen_pair:'Transfer pollen'
};
const descriptions={
  feather_lift:'Aim at a loose Quaffle to lift, carry and land it. With an empty target, practise on a quill.',
  key_turn:'Guide the key into its lock and open a small travelling coffer.',
  quiet_bell:'Set down a handbell, then damp its swing and cut its chime at the rim.',
  mirror_mote:'Turn the mirror and send a point of light through the gate. It lights the ground as it travels.'
};
const aim=new THREE.Vector3(),eye=new THREE.Vector3(),delta=new THREE.Vector3(),up=new THREE.Vector3(0,1,0);
const fixed=RAPIER.QueryFilterFlags.ONLY_FIXED;
const selectionKey='hogwarts.school.selected.v1';
const v=a=>new THREE.Vector3(...a);
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};

function coffer() {
  const root=new THREE.Group(),lid=new THREE.Group();
  const wood=new THREE.MeshStandardMaterial({color:0x714738,roughness:.72});
  const brass=new THREE.MeshStandardMaterial({color:0xcba65c,metalness:.72,roughness:.29});
  const lining=new THREE.MeshStandardMaterial({color:0x2b3434,roughness:.93});
  function part(parent,dimensions,pos,mat) {
    const obj=new THREE.Mesh(new THREE.BoxGeometry(...dimensions),mat);obj.castShadow=obj.receiveShadow=true;obj.position.set(...pos);parent.add(obj);return obj;
  }
  part(root,[.44,.035,.3],[0,.017,0],lining);
  for(const z of [-.14,.14])part(root,[.44,.14,.025],[0,.09,z],wood);
  for(const x of [-.21,.21])part(root,[.025,.14,.29],[x,.09,0],wood);
  lid.position.set(0,.163,-.15);root.add(lid);part(lid,[.46,.04,.31],[0,0,.15],wood);
  for(const x of [-.155,.155])part(lid,[.025,.044,.314],[x,0,.15],brass);
  part(lid,[.05,.046,.018],[0,-.018,.306],brass);root.position.set(.57,.015,.25);
  return {root,lid};
}
export class Spellbook {
  constructor(school,ground,sim,camera,hooks){
    this.school=school;this.ground=ground;this.sim=sim;this.camera=camera;this.hooks=hooks;
    this.topics=new Map();this.effects=[];this.tickets=0;this.cooldown=0;this.selected='';this.audio=null;
    for(const [subject,course] of Object.entries(school.course))for(const topic of course.topics){this.topics.set(topic.id,{subject,topic});names[topic.id]??=course.title;}
    let stored;try{stored=localStorage.getItem(selectionKey);}catch{}
    if(this.knows(stored))this.selected=stored;
    else this.selected=[...this.topics.keys()].find(id=>this.knows(id))||'';
    $('book-open').onclick=()=>this.toggle();
    $('book-close').onclick=()=>$('spellbook').close();
    $('cast-field').onclick=()=>this.cast();
    $('field-sound').onchange=e=>{this.soundOn=e.target.checked;};
    this.refresh();
  }
  knows(id){
    const t=this.topics.get(id);return !!(t&&this.school.register[t.subject]?.completed?.includes(id));
  }
  learned(id){
    if(!this.selected)this.select(id);else this.refresh();
  }
  label(id){return names[id];}
  select(id) {
    if(!this.knows(id))return;
    this.selected=id;try{localStorage.setItem(selectionKey,id);}catch{}
    this.refresh();
  }
  toggle(){
    const dialog=$('spellbook');
    if(dialog.open){dialog.close();return;}
    this.hooks.release();this.refresh();dialog.showModal();
  }
  refresh(){
    const list=$('book-list');list.replaceChildren();
    const known=[...this.topics].filter(([id])=>this.knows(id));
    $('book-empty').hidden=known.length>0;
    for(const [key,subject] of Object.entries(this.school.course)){
      const rows=known.filter(([,entry])=>entry.subject===key);if(!rows.length)continue;
      const group=document.createElement('section'),title=document.createElement('h3');title.textContent=subject.title;group.append(title);
      for(const [id,{topic}] of rows){
        const b=document.createElement('button'),name=document.createElement('strong'),detail=document.createElement('span');
        b.type='button';b.dataset.spell=id;b.setAttribute('aria-pressed',String(this.selected===id));
        name.textContent=names[id];detail.textContent=descriptions[id]||topic.goal;b.append(name,detail);group.append(b);
        b.onclick=()=>{this.select(id);$('spellbook').close();this.hooks.notify(names[id]+' selected');};
      }
      list.append(group);
    }
    $('book-count').textContent=known.length+' / '+this.topics.size+' learned';
    const sel=this.topics.get(this.selected);
    $('cast-label-field').textContent=(sel?.subject==='charms'?'Cast ':'Use ')+(names[this.selected]||'');
    this.present();
  }
  present(){
    $('cast-field').hidden=!this.selected||!!this.school.room||this.hooks.mode()==='orbit';
  }
  target(){
    this.camera.getWorldPosition(eye);this.camera.getWorldDirection(aim);
    let reach=4.1;
    const hit=this.sim.world.castRayAndGetNormal(new RAPIER.Ray(eye,aim),12,true,fixed);
    if(hit && hit.timeOfImpact>1.15)reach=Math.min(hit.timeOfImpact,6);
    const anchor=eye.clone().addScaledVector(aim,reach);
    if(hit && hit.timeOfImpact<=6 && hit.normal.y>.62)return anchor.addScaledVector(up,.03);
    if(hit && hit.timeOfImpact<=6)anchor.addScaledVector(aim,-.58);
    const falls=this.sim.world.castRayAndGetNormal(new RAPIER.Ray({x:anchor.x,y:anchor.y+.11,z:anchor.z},{x:0,y:-1,z:0}),4,true,fixed);
    if(falls && falls.normal.y>.4)anchor.y=anchor.y+.125-falls.timeOfImpact;
    else anchor.y-=.32;
    if(this.sim.inLake(anchor.x,anchor.z))anchor.y=Math.max(anchor.y,this.sim.waterY+.03);
    return anchor;
  }
  aimedBall(){
    this.camera.getWorldDirection(aim);this.camera.getWorldPosition(eye);
    let best=null,nearest=19;
    for(const ball of this.sim.balls){
      delta.copy(ball.translation()).sub(eye);const along=delta.dot(aim);
      if(along<0||along>=nearest||delta.addScaledVector(aim,-along).length()>.32+.095*along)continue;
      const hit=this.sim.world.castRay(new RAPIER.Ray(eye,aim),along,true,fixed);if(hit)continue;
      best=ball;nearest=along;
    }
    return best;
  }
  ring(now) {
    if(!this.audio||this.audio.state!=='running')return;
    const c=this.audio;
    for(const [f,w] of [[728,.033],[1457,.011],[2018,.007]]){
      const osc=c.createOscillator(),gain=c.createGain();osc.frequency.value=f;
      gain.gain.setValueAtTime(.00001,now);gain.gain.exponentialRampToValueAtTime(w,now+.012);
      gain.gain.exponentialRampToValueAtTime(.00002,now+.8);osc.connect(gain).connect(c.destination);osc.start(now);osc.stop(now+.82);
    }
  }
  async cast(){
    if(!this.selected||!this.knows(this.selected)||this.school.room)return;
    if(this.hooks.mode()==='orbit')this.hooks.walk();
    if(performance.now()<this.cooldown)return;
    const id=this.selected,{topic}=this.topics.get(id),ticket=++this.tickets;
    this.cooldown=performance.now()+420;
    if(id==='quiet_bell'&&this.soundOn){try{this.audio||=new AudioContext();void this.audio.resume();}catch{}}
    const ball=id==='feather_lift'?this.aimedBall():null;
    if(ball){
      const previous=this.effects.find(e=>e.ball===ball);if(previous)this.remove(previous);
      this.camera.getWorldDirection(aim);aim.y=0;if(aim.lengthSq()<.001)aim.set(0,0,-1);aim.normalize();
      const origin=new THREE.Vector3().copy(ball.translation()),landing=origin.clone().addScaledVector(aim,1.4);
      const hit=this.sim.world.castRay(new RAPIER.Ray({x:landing.x,y:origin.y+.75,z:landing.z},{x:0,y:-1,z:0}),14,true,fixed);
      if(hit)landing.y=origin.y+.75-hit.timeOfImpact+.16;
      this.push({id,age:0,ball,origin,landing});this.result(id,'Quaffle');return;
    }
    const anchor=this.target();this.camera.getWorldPosition(eye);
    const yaw=Math.atan2(eye.x-anchor.x,eye.z-anchor.z);
    try{
      const asset=await this.school.load('demos.glb');if(ticket!==this.tickets||this.school.room)return;
      const demo=makeDemo(asset,topic,anchor.toArray());demo.root.rotation.y=yaw;this.ground.add(demo.root);
      const effect={id,age:0,demo};demo.root.name='Field · '+id;
      if(id==='key_turn'){effect.box=coffer();demo.root.add(effect.box.root);}
      if(id==='mirror_mote'){
        effect.lamp=new THREE.PointLight(0xffd98a,24,9,2);
        let mote;demo.root.traverse(n=>{if(!mote&&/(__|^)(light_)?mote/i.test(n.name))mote=n;});
        (mote||demo.root).add(effect.lamp);if(!mote)effect.lamp.position.set(0,.85,0);
      }
      this.push(effect);demo.sample(0);
      this.result(id,id==='feather_lift'?'Quill':names[id]);
    }catch(error){console.error(error);this.hooks.notify('The field model could not open. Cast again to retry.');}
  }
  result(id,target){
    $('field-result').textContent=names[id]+' · '+target;
    $('field-result').dataset.effect=id;
    if(this.hideResult)clearTimeout(this.hideResult);
    this.hideResult=setTimeout(()=>{$('field-result').textContent='';},3800);
  }
  push(effect){while(this.effects.length>=3)this.remove(this.effects[0]);this.effects.push(effect);}
  remove(effect){
    if(effect.demo)this.ground.remove(effect.demo.root);
    if(effect.box)effect.box.root.traverse(n=>{if(n.isMesh){n.geometry.dispose();n.material.dispose();}});
    effect.lamp?.dispose();this.effects.splice(this.effects.indexOf(effect),1);
  }
  indoors(){this.tickets++;for(const e of [...this.effects])this.remove(e);$('field-result').textContent='';this.present();}
  update(dt){
    for(const e of [...this.effects]){
      const previous=e.age;e.age+=dt;
      if(e.ball){
        if(!e.ball.isValid()||e.age>4.3){this.remove(e);continue;}
        const hover=e.origin.clone().addScaledVector(up,1.1),endHover=e.landing.clone();endHover.y=hover.y;
        const target=e.age<1.3?e.origin.clone().lerp(hover,smooth(e.age/1.3)):e.age<2.8?hover.lerp(endHover,smooth((e.age-1.3)/1.5)):endHover.lerp(e.landing,smooth((e.age-2.8)/1.5));
        const diff=target.sub(e.ball.translation()),vel=e.ball.linvel(),m=e.ball.mass();
        const force=diff.multiplyScalar(48).addScaledVector(vel,-11);force.y+=9.81;force.clampLength(0,120).multiplyScalar(dt*m);
        e.ball.applyImpulse(force,true);continue;
      }
      e.demo.sample(Math.min(12,e.age));
      if(e.box)e.box.lid.rotation.x=-1.26*smooth((e.age-7.1)/2.15);
      if(e.id==='quiet_bell'&&this.soundOn&&e.age<4 && Math.floor(e.age/.72)!==Math.floor(previous/.72))this.ring(this.audio?.currentTime||0);
      if(e.age>27)this.remove(e);
    }
  }
}
