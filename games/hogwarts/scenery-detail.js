import {THREE} from './vendor.js';
import {createCastleOcclusion} from './castle-occlusion.js';
import {lakeOccluders} from './lake-visibility.js';
import {staticDrawRanges} from './static-ranges.js';

export const fullPlantGeometry=new WeakMap();

export function plantBeds(root){
  const bySection=new Map();
  root.updateMatrixWorld(true);
  root.traverse(mesh=>{
    const {glasshouseSection:id,glasshouseLevel:k}=mesh.userData;
    if(!mesh.isMesh||!id)return;
    if(!bySection.has(id))bySection.set(id,[]);
    bySection.get(id)[k]=mesh;
  });
  const beds=[];
  for(const levels of bySection.values()){
    const [near,mid,far]=levels;
    if(!near||!mid||!far)throw Error('Missing glasshouse detail level');
    if(!near.matrixWorld.equals(mid.matrixWorld)||!near.matrixWorld.equals(far.matrixWorld))throw Error('Unaligned glasshouse leaves');
    mid.removeFromParent();far.removeFromParent();
    fullPlantGeometry.set(near,near.geometry);
    near.geometry.computeBoundingBox();
    beds.push({mesh:near,box:near.geometry.boundingBox.clone().applyMatrix4(near.matrixWorld),
      shapes:levels.map(o=>o.geometry),level:0});
  }
  return eye=>{
    for(const bed of beds){
      const d=bed.box.distanceToPoint(eye),old=bed.level;
      bed.level=d<(old===0?32:27)?0:d<(old===2?80:94)?1:2;
      bed.mesh.geometry=bed.shapes[bed.level];
    }
  };
}

function signature(geometry){
  const index=geometry.index,p=geometry.attributes.position;
  let hash=2166136261;
  const add=n=>{hash=Math.imul(hash^n,16777619);};
  add(p.count);add(index.count);
  for(let s=0;s<9;s++){
    const v=index.getX(Math.floor(s*(index.count-1)/8));add(v);
    add(Math.round(p.getX(v)*1024));add(Math.round(p.getY(v)*1024));add(Math.round(p.getZ(v)*1024));
  }
  return hash>>>0;
}

export async function loadDistanceMeshes(){
  try{
    const responses=await Promise.all(['lod.json','lod.bin.gz'].map(name=>fetch('./assets/detail/'+name)));
    if(responses.some(r=>!r.ok))return null;
    const [manifest,bytes]=await Promise.all([responses[0].json(),responses[1].arrayBuffer()]);
    const prefix=new Uint8Array(bytes,0,2);
    const buffer=prefix[0]===31&&prefix[1]===139?
      await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer():bytes;
    if(manifest.version!==1||manifest.encoding!=='delta'||buffer.byteLength!==manifest.bytes)return null;
    const restored=new Set(),records=new Map();
    for(const r of manifest.records){
      const Index=r.type===16?Uint16Array:Uint32Array;
      for(const c of r.chunks)for(const l of c.levels){
        if(l.offset<0||restored.has(l.offset))continue;
        const v=new Index(buffer,l.offset,l.count);
        for(let i=1;i<v.length;i++)v[i]+=v[i-1];
        restored.add(l.offset);
      }
      records.set([r.asset,r.mesh,r.primitive].join('/'),r);
    }
    return {records,buffer};
  }catch{return null;}
}

const box=a=>new THREE.Box3(new THREE.Vector3(...a.slice(0,3)),new THREE.Vector3(...a.slice(3)));

function planFor(geo,record,buffer){
  if(!record||record.indices!==geo.index.count||record.vertices!==geo.attributes.position.count||
      signature(geo)!==record.signature)return null;
  const Index=record.type===16?Uint16Array:Uint32Array;
  // Put consecutive pieces of one detail level next to each other. A contiguous
  // visible run then needs just one GPU draw, including on a long facade.
  const chunks=record.chunks.map(c=>({local:box(c.bounds),world:new THREE.Box3(),ranges:[],last:0}));
  const segments=[];let length=0;
  for(let k=0;k<3;k++){
    for(let i=0;i<chunks.length;i++){
      const l=record.chunks[i].levels[k],chunk=chunks[i];
      const original=k===0&&chunks.length===1;
      const same=record.chunks[i].levels.findIndex(v=>v.offset===l.offset&&v.count===l.count);
      if(same<k){chunk.ranges.push({...chunk.ranges[same],error:l.error});continue;}
      if(original){chunk.ranges.push({start:0,count:l.count,original:true,error:l.error});continue;}
      const array=l.offset===-1?geo.index.array:new Index(buffer,l.offset,l.count);
      chunk.ranges.push({start:length,count:l.count,original:false,error:l.error});
      segments.push(array);length+=l.count;
    }
  }
  let alt=null;
  if(length){
    const indices=new Index(length);let start=0;
    for(const s of segments){indices.set(s,start);start+=s.length;}
    alt=new THREE.BufferGeometry();
    for(const [name,attribute] of Object.entries(geo.attributes))alt.setAttribute(name,attribute);
    alt.setIndex(new THREE.BufferAttribute(indices,1));
  }
  return {chunks,alt,visible:new Array(chunks.length)};
}

function eligible(o){
  const g=o.geometry,m=o.material;
  return o.isMesh&&!o.isSkinnedMesh&&!o.isInstancedMesh&&!o.isBatchedMesh&&!o.morphTargetInfluences&&
    m?.isMeshStandardMaterial&&!m.transparent&&!m.transmission&&!m.displacementMap&&!m.wireframe&&
    !o.customDepthMaterial&&!o.customDistanceMaterial&&g?.index&&g.drawRange.start===0&&
    g.drawRange.count>=g.index.count&&!g.groups.length;
}

function toWorld(dst,local,matrix){
  dst.copy(local).applyMatrix4(matrix);
  const a=dst.min,b=dst.max;
  dst.expandByScalar(.04+.00002*Math.max(Math.abs(a.x),Math.abs(a.y),Math.abs(a.z),Math.abs(b.x),Math.abs(b.y),Math.abs(b.z)));
}

// Test actual pass cameras. A wall hiding a hill from the player can still
// leave it visible in the lake reflection or to a lamp's shadow camera.
export function installScenery(renderer,scene,eyeCamera,assets,roots,pack,updateBeds){
  const participants=new WeakMap(),blockers=createCastleOcclusion(roots);
  const direct=renderer.renderBufferDirect;
  const registerRanges=staticDrawRanges(renderer);
  const lakeWalls=createCastleOcclusion(roots,lakeOccluders);
  let waterOccluded=null,lakeMirror=null;
  const fallback=renderer.renderBufferDirect;
  // Draw planned index ranges directly, leaving the legacy clipping hook for
  // large, unpartitioned original meshes.
  const registered=new Set();
  for(const [asset,gltf] of assets){
    gltf.scene.traverse(o=>{
      if(registered.has(o)||!eligible(o)||fullPlantGeometry.has(o))return;
      const assoc=gltf.parser.associations.get(o);
      if(!assoc||assoc.meshes===undefined)return;
      for(let p=o;p;p=p.parent)if(p.userData.water||p.userData.dynamicBall)return;
      const geo=o.geometry,key=[asset,assoc.meshes,assoc.primitives??0].join('/');
      const plan=pack&&planFor(geo,pack.records.get(key),pack.buffer);
      if(!geo.boundingBox)geo.computeBoundingBox();
      const pos=geo.attributes.position,ix=geo.index;
      const data={geo,material:o.material,pos,ix,iv:ix.version,pv:(pos.data||pos).version,
        world:new THREE.Box3(),matrix:null,scale:1,plan};
      participants.set(o,data);registered.add(o);
    });
  }
  for(const root of roots)registerRanges(root,o=>!participants.get(o)?.plan&&!fullPlantGeometry.has(o));
  const view=new THREE.Frustum(),projection=new THREE.Matrix4(),viewMatrix=new THREE.Matrix4(),lastProjection=new THREE.Matrix4();
  const camPos=new THREE.Vector3(),viewport=new THREE.Vector4();
  let lastCamera=null,pixels=1,outputHeight=1,allowOcclusion=false;
  function beginFrame(exterior){
    lastCamera=null;allowOcclusion=exterior;
    outputHeight=renderer.domElement.clientHeight*Math.min(devicePixelRatio||1,2);
    waterOccluded=null;
    if(exterior){
      updateBeds(eyeCamera.position);blockers.update(eyeCamera,scene);
      if(lakeWalls.update(eyeCamera,scene))waterOccluded=lakeWalls.hidden;
    }
  }
  function setCamera(camera){
    if(lastCamera===camera&&lastProjection.equals(camera.projectionMatrix)&&viewMatrix.equals(camera.matrixWorldInverse))return;
    lastCamera=camera;
    viewMatrix.copy(camera.matrixWorldInverse);lastProjection.copy(camera.projectionMatrix);
    projection.multiplyMatrices(lastProjection,viewMatrix);
    if(lakeMirror?.scissorTest && renderer.getRenderTarget()===lakeMirror){
      // Only narrow CPU culling. Keep the original GPU projection, viewport
      // and pixel density, so texture derivatives and detail thresholds match.
      const scale=lakeMirror.height/Math.min(lakeMirror.height,lakeMirror.scissor.w+1),e=projection.elements;
      for(let i=0;i<16;i+=4)e[i+1]=scale*e[i+1]+(scale-1)*e[i+3];
    }
    view.setFromProjectionMatrix(projection,camera.coordinateSystem,camera.reversedDepth);
    camPos.setFromMatrixPosition(camera.matrixWorld);
    renderer.getCurrentViewport(viewport);
    const height=camera===eyeCamera?Math.min(outputHeight,viewport.w):viewport.w;
    pixels=Math.max(1,height)*Math.abs(lastProjection.elements[5])*.5;
  }
  function levelFor(chunk,camera,scale,primary){
    const bounds=chunk.world,d=bounds.distanceToPoint(camPos),old=primary?chunk.last:0;
    if(camera.isPerspectiveCamera&&d<28)return 0;
    // Closest possible depth in the box bounds the projected geometric error.
    const v=viewMatrix.elements,a=bounds.min,b=bounds.max;
    const z=-(v[2]*(v[2]>0?b.x:a.x)+v[6]*(v[6]>0?b.y:a.y)+v[10]*(v[10]>0?b.z:a.z)+v[14]);
    const factor=pixels*scale/(camera.isPerspectiveCamera?Math.max(camera.near,z):1);
    for(let k=2;k>0;k--){
      if(camera.isPerspectiveCamera&&d<(k===2?(old===2?86:96):(old>0?28:34)))continue;
      if(chunk.ranges[k].error*factor<=(k===old?1.35:1.1))return k;
    }
    return 0;
  }
  const groupRange={start:0,count:0};
  renderer.renderBufferDirect=function(camera,passScene,geometry,material,object,group){
    const r=participants.get(object);
    if(!r||group||geometry!==r.geo||object.material!==r.material||geometry.index!==r.ix||r.ix.version!==r.iv||
        geometry.attributes.position!==r.pos||(r.pos.data||r.pos).version!==r.pv||geometry.drawRange.start||
        geometry.drawRange.count<r.ix.count||material.wireframe||material.displacementMap){
      return fallback.call(this,camera,passScene,geometry,material,object,group);
    }
    if(!r.matrix?.equals(object.matrixWorld)){
      if(r.matrix)r.matrix.copy(object.matrixWorld);else r.matrix=object.matrixWorld.clone();
      toWorld(r.world,geometry.boundingBox,r.matrix);r.scale=r.matrix.getMaxScaleOnAxis();
      if(r.plan)for(const c of r.plan.chunks)toWorld(c.world,c.local,r.matrix);
    }
    const primary=camera===eyeCamera&&passScene===scene&&!scene.overrideMaterial&&!renderer.getRenderTarget();
    if(primary&&allowOcclusion&&blockers.hidden(r.world))return;
    const croppedMirror=lakeMirror?.scissorTest && renderer.getRenderTarget()===lakeMirror;
    if(croppedMirror||r.plan)setCamera(camera);
    if(croppedMirror&&!view.intersectsBox(r.world))return;
    if(!r.plan)return fallback.call(this,camera,passScene,geometry,material,object,group);
    const {chunks,alt,visible}=r.plan;
    // The ray tree contains the original triangles. A simplified receiver can
    // start its sunlight rays underneath the very hillside it is shading.
    const original=camera.userData.rayReceiver ||
      (primary&&allowOcclusion&&(blockers.usesSource(object)||lakeWalls.usesSource(object)));
    let used=0,full=true;
    for(const c of chunks){
      if(!view.intersectsBox(c.world)||(primary&&allowOcclusion&&blockers.hidden(c.world))){full=false;continue;}
      const k=original?0:levelFor(c,camera,r.scale,primary);
      if(primary)c.last=k;
      const range=c.ranges[k];if(range!==c.ranges[0]&&range.count!==c.ranges[0].count)full=false;
      visible[used++]=range;
    }
    if(!used)return;
    if(full)return direct.call(this,camera,passScene,geometry,material,object,null);
    for(let i=0;i<used;){
      const first=visible[i++];let end=first.start+first.count;
      while(i<used&&visible[i].original===first.original&&visible[i].start===end)end+=visible[i++].count;
      groupRange.start=first.start;groupRange.count=end-first.start;
      direct.call(this,camera,passScene,first.original?geometry:alt,material,object,groupRange);
    }
  };
  return {beginFrame,waterHidden:camera=>camera===eyeCamera?waterOccluded:null,
    setLakeMirror:target=>{lakeMirror=target;}};
}
