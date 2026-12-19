import { THREE } from './vendor.js';
import { WalkNetwork } from './walk-routing.js';
import { WalkingGPS, turnsAlong, nextInstruction } from './walking-gps.js';
const $=id=>document.getElementById(id);
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
export class Footpaths {
  constructor(data,bounds,locations,startWalking,outside,origin,refreshHUD,approach,notice,selectDestination) {
    this.data=data;this.bounds=bounds;this.locations=locations;this.startWalking=startWalking;this.active=null;
    this.lamps=(data.lights||[]).map(l=>({...l,pos:new THREE.Vector3(...l.position)}));
    this.nearbyLights=Array.from({length:Math.min(3,this.lamps.length)},()=>{
      const light=new THREE.PointLight(0xffdab3,0,14,2);light.name='Passage lantern';outside.add(light);return light;
    });
    this.selectDestination=selectDestination;this.notice=notice;this.network=new WalkNetwork(data,approach);this.origin=origin;this.refreshHUD=refreshHUD;
    const c=$('map-trails');c.width=bounds.width;c.height=bounds.height;this.context=c.getContext('2d');
    const walkingMap=new Image();walkingMap.src='assets/walking-map.webp';
    this.gps=new WalkingGPS($('walk-gps'),bounds,walkingMap);
    $('walk-guide-close').onclick=()=>this.clear();
    $('map-walk').onclick=()=>{
      if(!this.preview)return;
      $('map-dialog').close();this.startRoute(this.selection,this.preview,this.fromHere);
    };
    $('guide').addEventListener('click',()=>{
      const origin=this.origin();
      $('visit-route-note').textContent=origin===null?'Walking routes start at the Main Gate in Orbit mode.':
        origin===false?'Return to the grounds in Walk mode to use walking directions.':'';
    });
    for(const button of document.querySelectorAll('[data-guide-to]')){
      button.onclick=()=>{
        const key=button.dataset.guideTo,origin=this.origin();
        const route=origin===false?null:this.network.route(key,origin);
        if(!route){
          $('visit-route-note').textContent=origin===false?'Return to the grounds in Walk mode to start this route.':'No walking route from here. Return to a marked path on land.';
          return;
        }
        $('visit-route-note').textContent='';$('help').close();
        this.startRoute(key,route,Array.isArray(origin));
      };
    }
  }
  startRoute(key,route,fromHere){
    if(!fromHere)this.startWalking();
    this.selectDestination?.(key);
    const feet=this.origin();
    this.active=route.length>0||(feet&&dist(feet,route.pts[0])>2.1)
      ?{key,route,i:0,label:this.locations[key].label,turns:turnsAlong(route)}:null;
    if(this.active)this.refreshHUD();else this.showDirections(false);
  }
  path(points){
    const b=this.bounds,p=new Path2D();
    for(const [i,co] of points.entries())p[i?'lineTo':'moveTo']((co[0]-b.minX)/(b.maxX-b.minX)*b.width,(co[2]-b.minZ)/(b.maxZ-b.minZ)*b.height);
    return p;
  }
  select(key){
    this.selection=key;const ctx=this.context,b=this.bounds;ctx.clearRect(0,0,b.width,b.height);ctx.lineCap=ctx.lineJoin='round';
    ctx.lineWidth=3.3;ctx.strokeStyle='#6f695cbb';
    for(const e of this.data.edges)ctx.stroke(this.path(e.points));
    const origin=this.origin();
    this.fromHere=Array.isArray(origin);
    const route=this.preview=origin===false?null:this.network.route(key,origin);
    $('map-walk').hidden=!route;$('map-walk').textContent=this.fromHere?'Guide me from here':'Walk from gate';
    $('map-route-length').textContent=route?Math.round(route.length)+(this.fromHere?' m from here':' m from Main Gate'):(this.fromHere?'No walking route from here. Return to a marked path on land.':'');
    if(!route)return;
    const p=this.path(route.pts);ctx.lineWidth=10;ctx.strokeStyle='#f7e8a9';ctx.stroke(p);ctx.lineWidth=5;ctx.strokeStyle='#435b3c';ctx.stroke(p);
  }
  lightPassages(eye,mode,room){
    if(mode==='orbit'||room){for(const light of this.nearbyLights)light.intensity=0;return;}
    const nearest=this.lamps.map(l=>[l,l.pos.distanceToSquared(eye)]).sort((a,b)=>a[1]-b[1]);
    this.nearbyLights.forEach((light,i)=>{
      const [lamp,squared]=nearest[i];light.position.copy(lamp.pos);light.color.setHex(lamp.color);
      light.distance=lamp.distance;light.intensity=squared<(lamp.distance+5)**2?lamp.intensity:0;
    });
  }
  showDirections(visible){
    $('walk-guide').hidden=!visible;
    $('route-caption').hidden=!visible;
    $('route-pointer').hidden=!visible;
  }
  clear(){this.active=null;this.showDirections(false);}
  update(eye,heading,mode,room){
    this.lightPassages(eye,mode,room);
    const active=this.active;if(!active)return;
    if(room===active.key){this.clear();return;}
    if(typeof room==='string'&&mode==='walk'){
      this.showDirections(true);$('walk-guide-arrow').hidden=true;$('route-pointer').hidden=true;
      $('walk-guide-name').textContent=this.locations[active.key].label;
      $('walk-gps').hidden=true;$('walk-guide-distance').textContent='Walking route';
      $('walk-guide-turn').textContent='Leave through the classroom door';
      $('route-maneuver').textContent=$('walk-guide-turn').textContent;
      $('route-remaining').textContent=active.label;return;
    }
    $('walk-gps').hidden=false;$('walk-guide-arrow').hidden=false;
    this.showDirections(!room&&mode!=='orbit');if($('walk-guide').hidden)return;
    const {pts,lengths,length}=active.route,p=[eye.x,eye.y-1.55,eye.z];
    let i=active.i,entry=pts[i],progress=lengths[i],gap=dist(p,entry);
    // Project onto nearby segments so long stretches advance smoothly between nodes.
    for(let j=Math.max(1,i-8);j<pts.length&&lengths[j-1]<lengths[active.i]+30;j++){
      const a=pts[j-1],d=pts[j].map((v,k)=>v-a[k]);
      const t=Math.max(0,Math.min(1,d.reduce((n,v,k)=>n+v*(p[k]-a[k]),0)/(lengths[j]-lengths[j-1])**2));
      const q=a.map((v,k)=>v+d[k]*t),off=dist(p,q);
      if(off<=gap){i=j;entry=q;gap=off;progress=lengths[j-1]+t*(lengths[j]-lengths[j-1]);}
    }
    if(gap>3&&(!active.lastPlanFoot||dist(active.lastPlanFoot,p)>2)){
      const replanned=this.network.route(active.key,p);
      if(!replanned){this.clear();this.notice('No walking route from here. Return to a marked path on land.');return;}
      Object.assign(active,{route:replanned,i:0,turns:turnsAlong(replanned),lastPlanFoot:p});
      this.update(eye,heading,mode,room);
      return;
    }
    active.i=i;
    if(i===pts.length-1&&dist(p,pts[i])<2.1){this.clear();return;}
    let target=i;
    while(target<pts.length-1&&lengths[target]<progress+5)target++;
    const [x,,z]=gap>6?entry:pts[target],angle=Math.atan2(x-eye.x,eye.z-z)-heading;
    $('route-pointer').style.setProperty('--route-angle',angle+'rad');
    $('walk-guide-name').textContent=active.label;
    $('walk-guide-distance').textContent=Math.max(1,Math.ceil(length-progress+gap))+' m remaining';
    $('walk-guide-turn').textContent=nextInstruction(active,progress,gap,angle);
    const direction=Math.cos(angle)<-0.65?'Turn around':Math.sin(angle)>0.38?'Head right':Math.sin(angle)<-0.38?'Head left':'Continue ahead';
    const instruction=$('walk-guide-turn').textContent;
    const turnIcon=instruction.startsWith('Turn right')?'↱':instruction.startsWith('Turn left')?'↰':
      /^(Turn around|Double back)/.test(instruction)?'↶':null;
    const bannerArrow=$('walk-guide-arrow');
    bannerArrow.textContent=turnIcon??'↑';
    bannerArrow.style.transform=turnIcon?'none':'rotate('+angle+'rad)';
    $('route-maneuver').textContent=instruction.startsWith('Turn around')?instruction:direction+' · '+instruction;
    $('route-remaining').textContent=active.label+' · '+$('walk-guide-distance').textContent;
    this.gps.draw(p,heading,active.route,entry,i);
  }
}
