import {THREE} from './vendor.js';

// Paper centres relative to the seated pupil, and paper dimensions in metres.
const sheets={
  charms:[0,.53,.767,.43,.29,.14],
  potions:[0,.42,.767,.36,.24,0],
  herbology:[-.17,.46,.776,.395,.27,.10]
};

// The two short reminders fit the two sweeps in the seated writing clip.
const reminders={
  feather_lift:['Stay level','Land softly'],key_turn:['Seat key','Then turn'],quiet_bell:['Still rim','Then lift'],
  mirror_mote:['Aim first','Check gate'],settling_ink:['Let settle','Skim blue'],spiral_current:['Stop early','Wait for rest'],
  colour_threshold:['One drop','Pale mint'],star_sieve:['Save stars','Pass pearls'],root_turn:['Mark shell','Watch tip'],
  wick_bed:['Wet wick','Touch moss'],dusk_bloom:['Shade one','Wait equally'],pollen_pair:['Brush first','Check cup'],
  penmanship:['Lift nib','Stay clear'],clockwork:['Turn back','Then pull'],acoustics:['Ring once','Then mute'],
  optics:['Small tilt','Check ring'],archives:['Let settle','Avoid grit'],currents:['Stop early','Watch pearl'],
  alchemy:['Let it rest','Still silver'],minerals:['Pass dust','Keep stars'],botany:['Mark shell','Track turn'],
  irrigation:['Wet wick','Tuck end'],nocturnals:['Light one','Compare'],apiary:['Brush tip','Gold inside']
};

export function makeNotes(actor,layout,name){
  const [dx,depth,y,w,h,angle]=sheets[layout];
  const paper=document.createElement('canvas');
  paper.width=640;paper.height=Math.round(640*h/w);
  const ctx=paper.getContext('2d'),tex=new THREE.CanvasTexture(paper);
  tex.colorSpace=THREE.SRGBColorSpace;
  const mat=new THREE.MeshStandardMaterial({map:tex,transparent:true,depthWrite:false,roughness:1,
    polygonOffset:true,polygonOffsetFactor:-1});
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),mat);
  mesh.name=name+' · lesson notes';
  mesh.position.fromArray(actor.placement.position).add({x:dx,y,z:-depth});
  mesh.rotation.set(-Math.PI/2,angle,0,'YXZ');
  mesh.updateMatrixWorld();
  const quill=actor.root.getObjectByName('Quill'),tip=new THREE.Vector3();
  const onSheet=(x,z)=>mesh.worldToLocal(tip.copy(mesh.position).add({x:x-dx,y:0,z:z+depth}));
  const rows=[-.45,-.423].map(z=>{
    const p=onSheet(-.071,z);
    return {x:.5+p.x/w,y:.5-p.y/h};
  });
  const ink=new THREE.Vector2(),centres=new THREE.Vector2(...rows.map(r=>r.y));
  // Reveal just the current strokes. Upload the texture once per lesson.
  mat.onBeforeCompile=shader=>{
    shader.uniforms.ink={value:ink};
    shader.uniforms.rows={value:centres};
    shader.fragmentShader='uniform vec2 ink, rows;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float line=1.-vMapUv.y;
      if ((abs(line-rows.x)<0.045 && vMapUv.x>ink.x) ||
          (abs(line-rows.y)<0.045 && vMapUv.x>ink.y)) discard;
    `);
  };
  let current=null;
  function page(topic){
    const W=paper.width,H=paper.height,i=actor.studentIndex;
    ctx.clearRect(0,0,W,H);
    const line=(s,x,y,size,width,color='#292037')=>{
      ctx.fillStyle=color;
      ctx.font='italic '+size+'px '+['Georgia','Palatino','Times New Roman'][i%3]+', serif';
      ctx.fillText(s,x,y,width);
    };
    line(topic.title,36,57,43,440,'#632916');
    line(name,505,55,29,100);
    const top=rows[0].y*H,board=topic.phases.at(-1).board;
    const start=top>250?117:top-65;
    line(board[0],36,start,31,570);
    line(board[1],46,top>250?start+51:rows[1].y*H+66,31,558);
    const words=reminders[topic.id]??topic.phases[0].board;
    rows.forEach((r,j)=>line(words[j],r.x*W,r.y*H+8,29,.078*W/w,'#1b2850'));
    current=topic;ink.set(0,0);tex.needsUpdate=true;
  }
  return {mesh,update(topic,writing){
    if(current!==topic)page(topic);
    if(!quill){ink.set(1,1);return;}
    if(!writing||writing.getEffectiveWeight()<.92)return;
    // Sample the animated nib in page coordinates. A lifted nib leaves no ink.
    quill.localToWorld(tip.set(0,-.048,0));mesh.worldToLocal(tip);
    if(Math.abs(tip.z)>.012)return;
    const u=.5+tip.x/w,v=.5-tip.y/h;
    const j=Math.abs(v-rows[0].y)<Math.abs(v-rows[1].y)?0:1;
    if(Math.abs(v-rows[j].y)>.046)return;
    const end=rows[j].x+.078/w;
    ink.setComponent(j,Math.max(ink.getComponent(j),u>=end-.012/w?1:u));
  }};
}
