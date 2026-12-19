import {THREE,cloneSkinned} from './vendor.js';

const vector=position=>new THREE.Vector3(...position);
const headHeight={student:1.65,teacher:1.78,chef:1.72,parent:1.72,owl:.68,fox:.70,rabbit:.62,badger:.49,hedgehog:.32,wren:.41};

export class GroundsResidents {
  constructor(data,outside,loadModel,register,sight){
    this.loadModel=loadModel;
    this.models=new Map();
    this.register=register;
    this.sight=sight;
    this.actors=new Map();
    this.pairs=data.pairs;
    this.nextPair=0;
    this.wait=1;
    for(const info of data.actors){
      const root=new THREE.Group();
      root.name=info.name;
      root.position.fromArray(info.position);
      root.rotation.y=info.yaw;
      outside.add(root);
      this.actors.set(info.id,{info,root,path:info.path.map(vector),next:1,step:1,pause:info.pause ?? 2});
    }
    this.bubble=document.getElementById('resident-speech');
    this.name=this.bubble.querySelector('strong');
    this.message=this.bubble.querySelector('p');
    this.choices=this.bubble.querySelector('.resident-choices');
    this.focus=null;
    this.talking=null;
    this.farewell=null;
    this.projected=new THREE.Vector3();
    this.look=new THREE.Vector3();
  }
  async load(actor){
    if(actor.loading||actor.body||performance.now()<(actor.retryAt??0))return;
    actor.loading=true;
    try{
      const name=actor.info.model;
      if(!this.models.has(name)){
        this.models.set(name,this.loadModel(name).catch(error=>{this.models.delete(name);throw error;}));
      }
      const template=await this.models.get(name);
      const body=cloneSkinned(template.scene);
      if(actor.info.faceScale)body.getObjectByName('Face')?.scale.multiplyScalar(actor.info.faceScale);
      actor.mixer=new THREE.AnimationMixer(body);
      if(actor.info.home)actor.mixer.timeScale=.94+[...actor.info.id].reduce((v,c)=>v+c.charCodeAt(0),0)%16*.01;
      actor.clips=new Map(template.animations.map(clip=>[clip.name.toLowerCase(),actor.mixer.clipAction(clip)]));
      actor.action=actor.clips.get('idle');
      actor.action?.play();
      actor.root.scale.setScalar(actor.info.scale ?? 1);
      await this.register(body);
      actor.root.add(body);
      actor.body=body;
    }catch(error){
      actor.retryAt=performance.now()+30000;
      console.warn('Could not load resident '+actor.info.name,error);
    }finally{actor.loading=false;}
  }
  head(actor,target){
    target.copy(actor.root.position);
    target.y+=actor.info.headHeight??headHeight[actor.info.kind]??1.65;
    return target;
  }
  wildlife(actor,camera,dt,canTalk){
    if(!actor.clips.has('alert')||this.talking===actor||actor===this.farewell?.actor||
       this.ambient?.pair.actors.includes(actor.info.id))return;
    const distance=actor.root.position.distanceTo(camera.position);
    const face=(a,position)=>{
      const d=position.clone().sub(a.root.position);
      a.root.rotation.y=Math.atan2(d.x,d.z);
    };
    const begin=(a,activity)=>{
      a.activity=activity;
      a.pause=a.clips.get(activity).getClip().duration/a.mixer.timeScale;
    };
    if(distance>5)actor.wary=false;
    if(canTalk&&distance<3.2&&!actor.wary){
      actor.wary=true;
      begin(actor,'alert');
    }else if(actor.pause<=0&&actor.path.length>1){
      actor.activity=null;
      return;
    }else if(!actor.activity||actor.pause<=0){
      const sequence=['forage','play','groom','greet','forage','groom','play'];
      actor.turn??=[...actor.info.id].reduce((n,c)=>n+c.charCodeAt(0),0);
      let activity=sequence[actor.turn++%sequence.length];
      if(activity==='greet'){
        const family=actor.info.parents??actor.info.offspring??[];
        let near=8,other;
        for(const id of family){
          const relative=this.actors.get(id);
          const d=relative.root.position.distanceTo(actor.root.position);
          if(d<near&&relative.body){near=d;other=relative;}
        }
        if(other){
          face(actor,other.root.position);
          if(other!==this.talking&&other!==this.farewell?.actor&&other.activity!=='alert'&&
             !this.ambient?.pair.actors.includes(other.info.id)){
            face(other,actor.root.position);
            begin(other,'greet');
          }
        }else activity='play';
      }
      begin(actor,activity);
    }
    if(actor.activity==='alert')face(actor,camera.position);
    actor.pause-=dt;
    return actor.clips.get(actor.activity);
  }
  stroll(actor,dt){
    if(actor.path.length<2||actor===this.talking||actor===this.farewell?.actor||this.ambient?.pair.actors.includes(actor.info.id))return;
    if(actor.pause>0){
      actor.pause-=dt;
      if(actor.inspectYaw!=null){
        const delta=actor.inspectYaw-actor.root.rotation.y;
        actor.root.rotation.y+=Math.atan2(Math.sin(delta),Math.cos(delta))*Math.min(1,dt*4);
      }
      return;
    }
    const point=actor.path[actor.next],p=actor.root.position;
    const d=p.distanceTo(point),stride=dt*(actor.info.speed??(actor.info.kind==='fox'?.85:.63));
    if(d<=stride){
      p.copy(point);
      const check=actor.info.inspection?.stops.find(pair=>pair.includes(actor.next));
      if(check){
        // Look out over the parapet at each measuring point.
        const [a,b]=check;
        const other=actor.path[actor.next===a?b:a];
        actor.inspectYaw=Math.atan2(p.x-other.x,p.z-other.z);
      }else actor.inspectYaw=null;
      if(actor.next===0||actor.next===actor.path.length-1)actor.step*=-1;
      actor.next+=actor.step;actor.pause=check?4.5:actor.info.pause??1.6;
    }else{
      const yaw=Math.atan2(point.x-p.x,point.z-p.z);
      actor.root.rotation.y+=Math.atan2(Math.sin(yaw-actor.root.rotation.y),Math.cos(yaw-actor.root.rotation.y))*Math.min(1,dt*6);
      p.lerp(point,stride/d);
      return true;
    }
  }
  update(dt,camera,zoneVisible,canTalk){
    this.focus=null;
    let shortest=Infinity;
    camera.getWorldDirection(this.look);
    for(const actor of this.actors.values()){
      const distance=camera.position.distanceTo(actor.root.position);
      actor.root.visible=zoneVisible&&distance<85;
      if(!actor.root.visible)continue;
      if(!actor.body){void this.load(actor);continue;}
      actor.mixer.update(dt);
      const activity=this.wildlife(actor,camera,dt,canTalk);
      const check=actor.info.inspection;
      if(check){
        if(distance>8)actor.greeted=false;
        if(canTalk&&!actor.cursed&&!actor.greeted&&distance<4.5&&!this.talking&&!this.farewell&&
           !this.ambient&&this.sight(camera.position,this.head(actor,this.projected))){
          actor.greeted=true;
          actor.pause=4.5;
          actor.inspectYaw=null;
          const index=actor.greetingIndex??0;
          this.welcome={actor,text:check.lines[index],time:4};
          actor.greetingIndex=(index+1)%check.lines.length;
        }
        if(this.welcome?.actor===actor){
          const p=actor.root.position;
          actor.inspectYaw=Math.atan2(camera.position.x-p.x,camera.position.z-p.z);
          if(!canTalk||distance>5.5||this.talking||(this.welcome.time-=dt)<=0){
            this.welcome=null;actor.inspectYaw=null;
          }
        }
      }
      const moving=!actor.duelling&&!activity&&this.stroll(actor,dt);
      actor.gesture=(actor.gesture??0)-dt;
      const pose=activity||(moving&&actor.clips.get('walk'))||(actor.gesture>0&&actor.clips.get('talk'))||actor.clips.get('idle');
      if(pose&&pose!==actor.action){
        pose.reset().play();
        actor.action?.crossFadeTo(pose,.2,false);
        actor.action=pose;
      }
      if(canTalk&&!actor.cursed&&distance<4.5){
        const head=this.head(actor,this.projected);
        const aim=head.clone();
        if(check)aim.y=THREE.MathUtils.clamp(camera.position.y,actor.root.position.y+.75,head.y);
        const facing=aim.sub(camera.position).normalize().dot(this.look);
        const score=distance+8*(1-facing);
        if(facing>.80&&score<shortest&&this.sight(camera.position,head)){
          shortest=score;this.focus=actor;
        }
      }
    }
    const speaker=this.talking&&this.head(this.talking,this.projected).project(camera);
    if(!canTalk||this.talking&&(this.talking.root.position.distanceTo(camera.position)>5.5||
      speaker.z>1||speaker.z< -1||Math.abs(speaker.x)>1.1||speaker.y< -1.25||speaker.y>1.25&&!this.talking.info.inspection)){
      this.talking=null;this.farewell=null;
    }
    if(!canTalk){this.ambient=null;this.welcome=null;this.show(null);return;}
    if(this.talking){
      this.talking.root.rotation.y=Math.atan2(camera.position.x-this.talking.root.position.x,camera.position.z-this.talking.root.position.z);
      this.show(this.talking,this.reply,true,camera);
      return;
    }
    if(this.farewell?.actor.root.position.distanceTo(camera.position)>7)this.farewell=null;
    if(this.farewell){
      this.farewell.time-=dt;
      if(this.farewell.time>0){
        this.show(this.farewell.actor,this.farewell.actor.info.goodbye,false,camera);
        return;
      }
      this.farewell=null;
    }
    if(this.welcome){
      const {actor,text}=this.welcome;
      if(actor.root.visible&&this.sight(camera.position,this.head(actor,this.projected))){
        this.show(actor,text,false,camera);return;
      }
      this.welcome=null;
    }
    this.wait-=dt;
    if(this.ambient&&this.wait<=0){
      if(++this.ambient.index===this.ambient.pair.lines.length){
        this.ambient=null;
        this.wait=11;
      }else this.wait=4.2;
    }
    if(!this.ambient&&this.wait<=0){
      this.wait=.7;
      for(let offset=0;offset<this.pairs.length;offset++){
        const i=(this.nextPair+offset)%this.pairs.length,pair=this.pairs[i];
        const members=pair.actors.map(id=>this.actors.get(id));
        if(!members.every(a=>a?.body&&a.root.position.distanceTo(camera.position)<13))continue;
        if(!this.sight(camera.position,this.head(members[0],this.projected)))continue;
        this.nextPair=(i+1)%this.pairs.length;
        this.ambient={pair,index:0};this.wait=4.2;
        for(const [a,b] of [members,[members[1],members[0]]]){
          const d=b.root.position.clone().sub(a.root.position);
          a.root.rotation.y=Math.atan2(d.x,d.z);
        }
        break;
      }
    }
    const line=this.ambient?.pair.lines[this.ambient.index],actor=this.actors.get(line?.speaker);
    if(actor&&actor.root.position.distanceTo(camera.position)>14)this.ambient=null;
    this.show(this.ambient&&this.sight(camera.position,this.head(actor,this.projected))?actor:null,line?.text,false,camera);
  }
  show(actor,text,interactive=false,camera){
    if(!actor){this.bubble.hidden=true;return;}
    if(this.message.textContent!==text)actor.gesture=Math.min(3.2,Math.max(1.1,text.length*.055));
    const position=this.head(actor,this.projected);
    position.y+=.18;
    position.project(camera);
    if(actor.info.inspection)position.y=Math.min(position.y,.76);
    if(position.z< -1||position.z>1||Math.abs(position.x)>1.05||Math.abs(position.y)>1.05){
      this.bubble.hidden=true;return;
    }
    this.bubble.hidden=false;
    const title=actor.info.familyRole ? actor.info.name+' · '+actor.info.role : actor.info.name;
    if(this.name.textContent!==title)this.name.textContent=title;
    if(this.message.textContent!==text)this.message.textContent=text;
    this.choices.hidden=!interactive;
    const x=(position.x+1)*.5*innerWidth,y=(1-position.y)*.5*innerHeight;
    const half=this.bubble.offsetWidth/2;
    this.bubble.style.left=Math.round(Math.max(half+6,Math.min(innerWidth-half-6,x)))+'px';
    this.bubble.style.top=Math.round(Math.max(this.bubble.offsetHeight+8,Math.min(innerHeight-8,y)))+'px';
  }
  talk(){
    if(this.talking){this.end();return true;}
    if(!this.focus)return false;
    this.talking=this.focus;this.farewell=null;
    this.ambient=null;
    const actor=this.talking;
    this.reply=actor.recall??actor.info.greeting;
    this.options=[...(actor.recall?actor.info.topics:actor.info.questions)];
    actor.recall=null;
    this.refreshChoices();
    return true;
  }
  refreshChoices(){
    const buttons=this.options.slice(0,2).map(({ask},index)=>{
      const button=document.createElement('button');
      button.textContent=(index+1)+'. '+ask;
      button.onclick=()=>this.answer(index);
      return button;
    });
    const goodbye=document.createElement('button');goodbye.textContent='3. Goodbye';goodbye.onclick=()=>this.end();
    this.choices.replaceChildren(...buttons,goodbye);
  }
  answer(index){
    if(!this.talking||index<0||index>=Math.min(2,this.options.length))return;
    const [question]=this.options.splice(index,1);
    this.reply=question.reply;
    if(question.follow){
      this.talking.recall=question.recall;
      this.options=[question.follow,...this.talking.info.topics];
    }
    this.refreshChoices();
  }
  end(){
    this.wait=9;
    if(this.talking)this.farewell={actor:this.talking,time:2.7};
    this.talking=null;
  }
}
