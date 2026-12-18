import { THREE } from './vendor.js';

// Limits in triangles. A draw split pays for another material/state setup, so
// trim at the ends and permit at most one additional draw across a large gap.
const BLOCK=384, MIN_FACES=4096, MIN_GAP=4608;

export function staticDrawRanges(renderer) {
  const direct=renderer.renderBufferDirect, participants=new WeakMap(), geometryBounds=new WeakMap();
  const projection=new THREE.Matrix4(),frustum=new THREE.Frustum();
  const lastProjection=new THREE.Matrix4(),lastView=new THREE.Matrix4();
  let hasCamera=false;
  const firstGroup={start:0,count:0},lastGroup={start:0,count:0};

  function buildBounds(geometry) {
    if(geometryBounds.has(geometry))return geometryBounds.get(geometry);
    const p=geometry.attributes.position,index=geometry.index,local=[];
    for(let begin=0;begin<index.count;begin+=3*BLOCK){
      const end=Math.min(index.count,begin+3*BLOCK),box=new THREE.Box3();
      const lo=box.min,hi=box.max;
      for(let j=begin;j<end;j++){
        const id=index.getX(j),x=p.getX(id),y=p.getY(id),z=p.getZ(id);
        lo.x=Math.min(lo.x,x);lo.y=Math.min(lo.y,y);lo.z=Math.min(lo.z,z);
        hi.x=Math.max(hi.x,x);hi.y=Math.max(hi.y,y);hi.z=Math.max(hi.z,z);
      }
      local.push(box);
    }
    geometryBounds.set(geometry,local);return local;
  }

  function register(root,include){
    root.traverse(object=>{
      if(include&&!include(object))return;
      const geometry=object.geometry,material=object.material;
      if(!object.isMesh||object.isSkinnedMesh||object.isInstancedMesh||object.isBatchedMesh||Array.isArray(material)||
          !material?.isMeshStandardMaterial||material.transparent||material.transmission||material.displacementMap||
          object.customDepthMaterial||object.customDistanceMaterial||object.morphTargetInfluences||
          !geometry?.index||geometry.index.count<3*MIN_FACES||geometry.drawRange.start!==0||
          geometry.drawRange.count<geometry.index.count||geometry.groups.length)return;
      for(let p=object;p;p=p.parent)if(p.userData.water||p.userData.dynamicBall)return;
      const local=buildBounds(geometry);
      const index=geometry.index,position=geometry.attributes.position;
      participants.set(object,{local,world:local.map(()=>new THREE.Box3()),matrix:null,
        geometry,source:material,index,indexVersion:index.version,position,
        positionVersion:(position.data||position).version});
    });
  }

  function worldBounds(record,matrix){
    if(record.matrix?.equals(matrix))return;
    if(!record.matrix)record.matrix=matrix.clone();else record.matrix.copy(matrix);
    for(let i=0;i<record.local.length;i++){
      const b=record.world[i].copy(record.local[i]).applyMatrix4(matrix),l=b.min,h=b.max;
      // Matrix arithmetic in the actual vertex shader uses float32. Keep a
      // world-space margin at the frustum edges even for far-away scenery.
      b.expandByScalar(.04+.00002*Math.max(Math.abs(l.x),Math.abs(l.y),Math.abs(l.z),Math.abs(h.x),Math.abs(h.y),Math.abs(h.z)));
    }
  }

  renderer.renderBufferDirect=function(camera,scene,geometry,material,object,group){
    const record=participants.get(object);
    if(!record||group||geometry!==record.geometry||object.material!==record.source||
        geometry.index!==record.index||geometry.index.version!==record.indexVersion||
        geometry.attributes.position!==record.position||(record.position.data||record.position).version!==record.positionVersion||
        geometry.drawRange.start!==0||geometry.drawRange.count<geometry.index.count||material.wireframe||material.displacementMap){
      return direct.call(this,camera,scene,geometry,material,object,group);
    }
    worldBounds(record,object.matrixWorld);
    // Called with the camera that issues this draw. This includes the lamp,
    // directional shadow, water reflection and reduced-size ray targets.
    if(!hasCamera||!lastProjection.equals(camera.projectionMatrix)||!lastView.equals(camera.matrixWorldInverse)){
      lastProjection.copy(camera.projectionMatrix);lastView.copy(camera.matrixWorldInverse);hasCamera=true;
      projection.multiplyMatrices(lastProjection,lastView);
      frustum.setFromProjectionMatrix(projection);
    }
    let first=-1,last=-1,gapStart=0,gapSize=0;
    for(let i=0;i<record.world.length;i++){
      if(!frustum.intersectsBox(record.world[i]))continue;
      if(first<0)first=i;
      else if(i-last-1>gapSize){gapStart=last+1;gapSize=i-last-1;}
      last=i;
    }
    if(first<0)return;
    if(first===0&&last+1===record.world.length&&gapSize*BLOCK<MIN_GAP){
      return direct.call(this,camera,scene,geometry,material,object,group);
    }
    const begin=first*BLOCK*3,end=Math.min((last+1)*BLOCK*3,geometry.index.count);
    firstGroup.start=begin;
    if(gapSize*BLOCK<MIN_GAP){
      firstGroup.count=end-begin;
      return direct.call(this,camera,scene,geometry,material,object,firstGroup);
    }
    firstGroup.count=gapStart*BLOCK*3-begin;
    direct.call(this,camera,scene,geometry,material,object,firstGroup);
    lastGroup.start=(gapStart+gapSize)*BLOCK*3;lastGroup.count=end-lastGroup.start;
    direct.call(this,camera,scene,geometry,material,object,lastGroup);
  };
  return register;
}
