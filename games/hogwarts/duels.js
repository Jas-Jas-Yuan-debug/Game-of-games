import {THREE} from './vendor.js';

const violet=0xbd86ff, gold=0xffd475, ice=0x6edeff, rose=0xff727b, mint=0x79ffcf;
const clock=t=>Math.max(0,t).toFixed(1)+'s';
const storageKey='grounds.freed.v1';
const offset=(point,y)=>point.clone().add(new THREE.Vector3(0,y,0));

function glyph(parent,radius,color,ring=false,opacity=1){
  const geometry=ring?new THREE.TorusGeometry(radius,radius*.032,6,44):new THREE.SphereGeometry(radius,16,10);
  const material=new THREE.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,side:THREE.DoubleSide,toneMapped:false});
  const node=new THREE.Mesh(geometry,material);
  parent.add(node);
  return node;
}

export class Duels {
  constructor(roster,outside,camera){
    this.roster=roster;
    this.camera=camera;
    this.forward=new THREE.Vector3();
    this.freed=new Set();
    try{this.freed=new Set(JSON.parse(localStorage.getItem(storageKey) || '[]'));}catch{}
    this.marks=new Map();
    this.active=null;
    this.available=false;
    this.phase=this.delay=this.charge=this.interrupted=this.flight=this.cooldown=0;
    this.shield=this.recharge=this.slow=this.frozen=this.grace=this.duration=0;
    for(const actor of roster.actors.values()){
      if(!actor.info.hex||this.freed.has(actor.info.id))continue;
      actor.cursed=true;
      const mark=glyph(actor.root,.37,violet,true);
      for(let i=0;i<4;i++){
        const star=glyph(mark,i===0?.052:.034,gold);
        star.position.set(.37*Math.cos(i*Math.PI/2),.37*Math.sin(i*Math.PI/2),0);
      }
      this.marks.set(actor,mark);
    }
    this.bolt=glyph(outside,.115,ice);
    this.bolt.visible=false;
    for(let i=1;i<=6;i++)glyph(this.bolt,.095-i*.012,0xffffff).position.z=-i*.14;
    this.dome=glyph(outside,.63,ice,false,.085);
    this.dome.visible=false;
    for(let i=0;i<2;i++)glyph(this.dome,.30+i*.019,ice,true,.72-i*.39).position.z=-.51;
    this.traces=Array.from({length:3},()=>{
      const n=glyph(outside,.066,gold);n.visible=false;return n;
    });
    this.card=document.createElement('section');
    this.card.id='duel';
    this.card.hidden=true;
    this.card.setAttribute('aria-label','Defence spells');
    this.card.innerHTML='<strong></strong><div class="duel-tip"></div><div class="duel-keys"></div>';
    this.title=this.card.children[0];this.cue=this.card.children[1];
    this.buttons=['Protego','Expelliarmus','Stupefy','Finite'].map((name,i)=>{
      const button=document.createElement('button');
      button.textContent=(i+4)+'  '+name;
      button.onclick=()=>{this.cast(i+4);button.blur();};
      this.card.lastElementChild.append(button);
      return button;
    });
    document.getElementById('stage').append(this.card);
  }
  get factor(){return this.frozen>0?0:this.slow>0?.42:1;}
  get aimed(){
    if(!this.active)return false;
    const chest=offset(this.active.root.position,1.26);
    const delta=chest.clone().sub(this.camera.position);
    this.camera.getWorldDirection(this.forward);
    const ring=offset(delta,.87).normalize();
    return delta.length()<=15&&Math.max(delta.normalize().dot(this.forward),ring.dot(this.forward))>.90&&this.roster.sight(this.camera.position,chest);
  }
  trace(a,b,tint){
    const n=this.traces.find(node=>!node.visible)??this.traces[0];
    n.position.copy(a);n.lookAt(b);
    n.userData={age:0,start:a,end:b};
    n.scale.set(1,1,2.8);n.material.color.setHex(tint);n.material.opacity=1;n.visible=true;
  }
  stop(){
    this.charge=this.flight=0;this.bolt.visible=false;
  }
  interrupt(kind,seconds){
    this.stop();this.effect=kind;this.interrupted=seconds;this.delay=.65;this.duration=0;
  }
  tell(s,seconds=1.6){this.message=s;this.duration=seconds;}
  cast(key){
    if(!this.available||this.roster.talking)return;
    if(key===4){
      if(this.recharge<=0){
        this.shield=2.6;this.recharge=4.2;
        this.tell('Protego   ·   Shield raised',1);
      }
      return;
    }
    if(key===7&&(this.frozen>0||this.slow>0)){
      this.frozen=this.slow=0;this.grace=1;
      this.tell('Finite   ·   You can move freely');
      return;
    }
    if(!this.aimed){this.tell('Face a violet ring within 15 m');return;}
    const actor=this.active;
    const start=new THREE.Vector3(.26,-.20,-.75).applyQuaternion(this.camera.quaternion).add(this.camera.position);
    const end=offset(actor.root.position,1.26);
    if(key===7){
      if(this.interrupted<=0){this.tell('Use 5 to disarm or 6 to stun first');return;}
      this.trace(start,end,mint);
      const mark=this.marks.get(actor);
      mark.removeFromParent();
      mark.traverse(n=>{n.geometry.dispose();n.material.dispose();});
      this.marks.delete(actor);
      this.freed.add(actor.info.id);
      actor.duelling=actor.cursed=false;
      this.active=null;this.interrupted=0;this.stop();
      this.tell(actor.info.name+' is free   ·   Walk closer and press E',4);
      try{localStorage.setItem(storageKey,JSON.stringify([...this.freed]));}
      catch{this.tell(actor.info.name+' is free for this session',4);}
    }else if(this.cooldown<=0){
      this.cooldown=.6;
      this.trace(start,end,key===5?gold:rose);
      this.interrupt(key===5?'Disarmed':'Stunned',key===5?6:4.5);
    }
  }
  update(dt,available){
    this.available=available;
    this.phase+=dt;
    const eye=this.camera.position;
    this.camera.getWorldDirection(this.forward);
    let next=null;
    for(const [actor,mark] of this.marks){
      actor.duelling=false;
      mark.position.y=2.13+.065*Math.sin(this.phase*3);
      mark.rotation.set(Math.PI/2+.23,.14,this.phase*1.85);
      mark.material.color.setHex(violet);
      if(!available||!actor.body||actor.root.position.distanceToSquared(eye)>256)continue;
      const chest=offset(actor.root.position,1.26),delta=chest.clone().sub(eye);
      if(delta.length()<=15&&(this.active===actor||delta.normalize().dot(this.forward)>.68)&&this.roster.sight(eye,chest))next=actor;
    }
    for(const n of this.traces){
      if(!n.visible)continue;
      const t=n.userData.age+=dt;
      n.position.lerpVectors(n.userData.start,n.userData.end,Math.min(1,t/.18));
      if(t>.18){n.scale.setScalar(1+(t-.18)*12);n.material.opacity=Math.max(0,1-(t-.18)/.23);}
      if(t>=.41||!available)n.visible=false;
    }
    if(!available){
      this.active=null;this.stop();this.dome.visible=false;this.card.hidden=true;
      this.shield=this.recharge=this.duration=this.interrupted=this.slow=this.frozen=0;
      return;
    }
    for(const key of ['cooldown','shield','recharge','slow','frozen','duration','grace'])this[key]-=dt;
    this.dome.visible=this.shield>0;
    this.dome.position.copy(eye);this.dome.quaternion.copy(this.camera.quaternion);
    if(this.active!==next){
      this.active=next;this.interrupted=0;this.stop();this.delay=1.5;this.duration=0;
    }
    this.card.hidden=!next&&this.duration<=0&&this.shield<=0&&this.slow<=0&&this.frozen<=0;
    if(this.card.hidden)return;
    let title='Counter-spells',cue='';
    if(next){
      const frost=next.info.hex==='freeze',tint=frost?ice:violet;
      const chest=offset(next.root.position,1.26),distance=eye.distanceTo(chest);
      const travel=Math.min(1.45,Math.max(.48,distance/9));
      this.interrupted-=dt;this.delay-=dt;
      next.duelling=!(this.interrupted>0&&this.effect==='Disarmed');
      if(next.duelling)next.root.rotation.y=Math.atan2(eye.x-chest.x,eye.z-chest.z);
      const mark=this.marks.get(next);
      if(this.interrupted>0){
        this.delay=.65;mark.material.color.setHex(mint);
      }else if(this.flight>0){
        this.flight=Math.max(0,this.flight-dt);
        this.bolt.position.lerpVectors(this.origin,this.target,1-this.flight/this.total);
        if(this.flight<=0){
          this.bolt.visible=false;this.delay=3.3;
          if(this.target.distanceTo(offset(eye,-.2))>.95)this.tell('Dodged');
          else if(this.shield>0){this.trace(this.target,this.origin,ice);this.interrupt('Reflected',4.5);}
          else if(this.grace<=0){
            if(frost)this.frozen=2.6;else this.slow=4;
            this.grace=4.5;
          }
        }
      }else if(this.charge>0){
        this.charge=Math.max(0,this.charge-dt);
        if(this.charge<=0){
          this.origin=chest;this.target=offset(eye,-.20);this.flight=this.total=travel;
          this.bolt.position.copy(chest);this.bolt.lookAt(this.target);
          this.bolt.material.color.setHex(tint);this.bolt.visible=true;
        }
      }else if(this.delay<=0)this.charge=2;
      if(this.charge>0){
        next.gesture=.2;
        mark.material.color.setHex(tint).lerp(new THREE.Color(0xffffff),.5+.5*Math.sin(14*this.phase));
      }
      title=next.info.name+'   ·   '+(frost?'Frost':'Slow')+' hex   ·   '+Math.round(distance)+' m';
      if(!this.aimed)cue='Turn to face the violet ring';
      else if(this.interrupted>0)cue=this.effect+'  '+clock(this.interrupted)+'   ·   7  Finite to free them';
      else if(this.flight>0||this.charge>0)cue='Incoming in '+clock(this.flight>0?this.flight:this.charge+travel)+'   ·   Shield or sidestep';
      else cue='5  Disarm, then 7  Finite';
    }
    if(this.duration>0&&this.interrupted<=0)cue=this.message;
    if(this.frozen>0||this.slow>0)cue=(this.frozen>0?'Frozen  ':'Slowed  ')+clock(Math.max(this.frozen,this.slow))+'   ·   7  Finite to recover';
    else if(this.shield>0)title+='   ·   Shield '+clock(this.shield);
    this.title.textContent=title;this.cue.textContent=cue;
    this.buttons[0].textContent='4  '+(this.recharge>0?clock(this.recharge):'Protego');
    this.buttons[0].disabled=this.recharge>0;
    this.buttons[3].classList.toggle('ready',this.frozen>0||this.slow>0||this.interrupted>0);
  }
}
