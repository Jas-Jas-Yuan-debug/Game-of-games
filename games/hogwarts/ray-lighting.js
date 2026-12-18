import { fullPlantGeometry } from './scenery-detail.js';
import { THREE } from './vendor.js';
import { shadeReceiver, traceFragment } from './ray-shaders.js';
import { RayReceivers, receiverNormal, receiverVertex } from './ray-receivers.js';

const layer=29;
const settings={
  high:{side:192, rays:2, reach:12, interval:110},
  ultra:{side:288, rays:5, reach:24, interval:75}
};
const opaque=m=>m && !m.transparent && !m.alphaTest && !m.transmission &&
  (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial);

function geometryPayload(roots,cars) {
  const meshes=[],transfers=[];
  const positions=new Map(),indices=new Map(),matrix=new THREE.Matrix4();
  function collect(root,zone,inverse) {
    root.updateWorldMatrix(true,true);
    root.traverse(obj=>{
      if(!obj.isMesh || obj.isSkinnedMesh)return;
      let group=zone;
      for(let p=obj;p;p=p.parent){
        if(p.userData.water || p.userData.dynamicBall)return;
        if(p.userData.schoolRoom||p.userData.rayZone)group=p.userData.schoolRoom||p.userData.rayZone;
      }
      const geo=fullPlantGeometry.get(obj)||obj.geometry,attr=geo.attributes.position;
      const materials=Array.isArray(obj.material)?obj.material:[obj.material];
      if(!attr || !materials.some(opaque))return;
      if(!positions.has(attr)){
        const data=new Float32Array(attr.count*3);
        if(!attr.isInterleavedBufferAttribute && attr.array instanceof Float32Array && attr.itemSize===3)data.set(attr.array);
        else for(let i=0;i<attr.count;i++){data[3*i]=attr.getX(i);data[3*i+1]=attr.getY(i);data[3*i+2]=attr.getZ(i);}
        positions.set(attr,data);transfers.push(data.buffer);
      }
      const index=geo.index;
      if(index && !indices.has(index)){const data=index.array.slice();indices.set(index,data);transfers.push(data.buffer);}
      const available=index?index.count:attr.count;
      const ranges=Array.isArray(obj.material)?geo.groups:[{start:0,count:available,materialIndex:0}];
      matrix.copy(obj.matrixWorld);if(inverse)matrix.premultiply(inverse);
      for(const range of ranges){
        if(!opaque(materials[range.materialIndex]))continue;
        const start=Math.max(range.start,geo.drawRange.start);
        const end=Math.min(available,range.start+range.count,geo.drawRange.start+geo.drawRange.count);
        if(end-start>=3)meshes.push({zone:group,positions:positions.get(attr),indices:indices.get(index),matrix:matrix.toArray(),start,count:end-start});
      }
    });
  }
  for(const root of roots)collect(root,'exterior',null);
  for(const car of cars){
    car.root.updateWorldMatrix(true,true);
    collect(car.root,car.node,car.root.matrixWorld.clone().invert());
  }
  return {meshes,transfers};
}

function dataTexture(data,width,integer) {
  const tex=new THREE.DataTexture(data,width,data.length/(width*4),
    integer?THREE.RGBAIntegerFormat:THREE.RGBAFormat,integer?THREE.UnsignedShortType:THREE.FloatType);
  tex.minFilter=tex.magFilter=THREE.NearestFilter;tex.generateMipmaps=false;tex.needsUpdate=true;
  return tex;
}

export class RayLighting {
  constructor(renderer) {
    this.renderer=renderer;this.materials=new Set();this.patched=new WeakSet();this.profile=null;
    this.feedback=document.getElementById('ray-status');
    this.camera=new THREE.PerspectiveCamera();this.camera.layers.set(layer);
    this.camera.userData.rayReceiver=true;
    this.camera.matrixAutoUpdate=false;this.camera.matrixWorldAutoUpdate=false;
    this.ballDistances=new Float64Array(16);
    this.candidateProjection=new THREE.Matrix4();
    this.sunSample=new THREE.Vector4();this.lampSample=new THREE.Vector4();this.beamSample=new THREE.Vector4();
    this.savedScissor=new THREE.Vector4();
    this.savedColor=new THREE.Color();this.scratch=new THREE.Vector3();this.lastEye=new THREE.Vector3();
    this.receiver={rtProjection:{value:new THREE.Matrix4()},rtVisibilityMap:{value:null},rtSelectedLamp:{value:new THREE.Vector3()}};
    this.trace={
      rtRepeatingGallery:{value:new THREE.Vector3()},rtDepthOnly:{value:false},rtNodes:{value:null},rtFaces:{value:null},rtTree:{value:new THREE.Vector2()},
      rtBalls:{value:Array.from({length:16},()=>new THREE.Vector4())},rtBallCount:{value:0},
      rtCarTrees:{value:new Int32Array(6)},
      rtCarInverse:{value:Array.from({length:3},()=>new THREE.Matrix4())},
      rtCars:{value:Array.from({length:3},()=>new THREE.Vector4())},rtCarCount:{value:0},
      rtSun:{value:new THREE.Vector4()},rtLamp:{value:new THREE.Vector4()},rtBeam:{value:new THREE.Vector4()}
    };
    renderer.domElement.addEventListener('webglcontextlost',()=>this.release());
    renderer.domElement.addEventListener('webglcontextrestored',()=>requestAnimationFrame(()=>this.configure(this.key)));
  }
  status(state,message) {
    this.renderer.domElement.dataset.rayTracing=state;
    this.feedback.hidden=state==='off';this.feedback.textContent=message;
  }
  register(root) {
    root.traverse(o=>{
      if(!o.isMesh)return;
      const list=Array.isArray(o.material)?o.material:[o.material];
      if(!list.every(opaque))return;
      o.layers.enable(layer);
      for(const m of list){
        this.materials.add(m);
        if(this.active)this.useMaterial(m,true);
      }
    });
  }
  useMaterial(mat,on) {
    if(on && !this.patched.has(mat)){
      const previous=mat.onBeforeCompile,key=mat.customProgramCacheKey();
      const receiver=this.receiver;
      mat.onBeforeCompile=function(shader,renderer){
        previous.call(this,shader,renderer);
        if(this.defines?.HOGWARTS_RAYS)shadeReceiver(shader,receiver);
      };
      mat.customProgramCacheKey=()=>key+'|world-ray-visibility';
      this.patched.add(mat);
    }
    if(Boolean(mat.defines?.HOGWARTS_RAYS)===on)return;
    mat.defines??={};
    if(on)mat.defines.HOGWARTS_RAYS=1;else delete mat.defines.HOGWARTS_RAYS;
    mat.needsUpdate=true;
  }
  setWorld(roots,cars) {this.roots=roots;this.cars=cars;this.configure(this.key);}
  addZone(root){
    if(this.roots.includes(root))return;
    if(root.userData.repeatingGallery)this.repeatingGallery=root.userData.repeatingGallery;
    this.release();this.roots.push(root);this.configure(this.key);
  }
  configure(key) {
    this.key=key;this.profile=settings[key];
    if(!this.profile){this.release();return;}
    if(!this.roots)return;
    this.last=-Infinity;
    if(this.material){
      this.material.defines={RT_AO_RAYS:this.profile.rays,RT_CONTACT_RANGE:this.profile.reach.toFixed(1)};
      this.receivers?.configure(this.material.defines);
      this.material.needsUpdate=true;
      return;
    }
    if(this.worker)return;
    this.status('building','Ray tracing · Preparing castle geometry…');
    try{
      const worker=this.worker=new Worker(new URL('./ray-bvh-worker.js',import.meta.url),{type:'module'});
      worker.onmessage=event=>{
        if(worker!==this.worker)return;
        worker.terminate();this.worker=null;
        try{
          if(event.data.error)throw Error(event.data.error);
          this.prepare(event.data);
        }catch(e){this.fail(e);}
      };
      worker.onerror=e=>{if(worker===this.worker)this.fail(Error(e.message));};
      const {meshes,transfers}=geometryPayload(this.roots,this.cars);
      worker.postMessage({meshes,maxTextureSize:this.renderer.capabilities.maxTextureSize},transfers);
    }catch(e){this.fail(e);}
  }
  fail(error) {
    console.warn('Ray tracing unavailable',error.message);
    this.release();this.status('unavailable','Ray tracing unavailable · Using shadow maps');
  }
  prepare({nodes,faces,width,trees}) {
    this.trees=trees;
    this.trace.rtNodes.value=dataTexture(nodes,width,false);
    this.trace.rtFaces.value=dataTexture(faces,width,true);
    this.target=new THREE.WebGLRenderTarget(1,1,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,stencilBuffer:false,depthBuffer:true});
    this.receiver.rtVisibilityMap.value=this.target.texture;
    const mat=this.material=new THREE.MeshNormalMaterial({side:THREE.DoubleSide,blending:THREE.NoBlending});
    mat.defines={RT_AO_RAYS:this.profile.rays,RT_CONTACT_RANGE:this.profile.reach.toFixed(1)};
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,this.trace);
      shader.vertexShader=receiverVertex(shader.vertexShader);
      shader.fragmentShader='#define RT_ATLAS_WIDTH '+width+'u\n'+receiverNormal+traceFragment+`
        uniform bool rtDepthOnly;
        void main(){
          if(rtDepthOnly){gl_FragColor=vec4(0.);return;}
          gl_FragColor=visibility(receiverSurface(mat3(viewMatrix)*rtSun.xyz),rtViewPoint);
        }`;
    };
    if(this.renderer.extensions.has('EXT_color_buffer_float')){
      this.receivers=new RayReceivers(this.trace,width);
      this.receivers.configure(mat.defines);
    }
    this.last=-Infinity;
  }
  release() {
    this.worker?.terminate();this.worker=null;
    if(this.active)for(const m of this.materials)this.useMaterial(m,false);
    this.active=false;this.trees=null;
    this.material?.dispose();this.material=null;
    this.receivers?.dispose();this.receivers=null;
    this.target?.dispose();this.target=null;this.receiver.rtVisibilityMap.value=null;
    for(const name of ['rtNodes','rtFaces']){this.trace[name].value?.dispose();this.trace[name].value=null;}
    this.status('off','');
  }
  syncLightInputs(lighting,reach){
    const u=this.trace,sun=lighting.sun;
    const lamp=lighting.searchlight.intensity>0?lighting.searchlight:lighting.spot;
    const dir=this.scratch,pos=this.receiver.rtSelectedLamp.value;
    this.sunSample.set(0,0,0,0);this.lampSample.set(0,0,0,0);this.beamSample.set(0,0,0,0);
    if(sun.visible && sun.intensity>.001){
      dir.subVectors(sun.position,sun.target.position).normalize();
      this.sunSample.set(dir.x,dir.y,dir.z,reach);
    }
    lamp.getWorldPosition(pos);
    if(lamp.intensity>0){
      this.lampSample.set(pos.x,pos.y,pos.z,lamp.shadow.camera.far);
      lamp.target.getWorldPosition(dir).sub(pos).normalize();
      this.beamSample.set(dir.x,dir.y,dir.z,Math.cos(lamp.angle));
    }
    const same=this.sunSample.equals(u.rtSun.value) && this.lampSample.equals(u.rtLamp.value) && this.beamSample.equals(u.rtBeam.value);
    u.rtSun.value.copy(this.sunSample);u.rtLamp.value.copy(this.lampSample);u.rtBeam.value.copy(this.beamSample);
    return same;
  }
  update(now,scene,camera,lighting,room,balls,movingCars=null,movingArea=null) {
    if(!this.target || !this.profile)return;
    const zone=room||'exterior',p=this.profile,r=this.renderer,rc=this.camera;
    const sameZone=zone===this.zone,hasMotion=movingArea && !movingArea.isEmpty();
    const scheduled=now-this.last>=p.interval || !sameZone || this.lastEye.distanceToSquared(camera.position)>=9;
    if(!scheduled && !hasMotion)return;
    const w=r.domElement.clientWidth,h=r.domElement.clientHeight,scale=p.side/Math.max(w,h,1);
    const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale));
    const sameView=this.candidateProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).equals(this.receiver.rtProjection.value)
      && this.lastEye.equals(camera.position) && this.target.width===width && this.target.height===height;
    const sameLight=this.syncLightInputs(lighting,p.reach);
    const overflow=balls.length>this.ballDistances.length;
    const sameSelection=!overflow && !this.overflow && this.lastMovingCars===movingCars;
    const sameInputs=Number.isFinite(this.last) && sameZone && sameView && sameLight && sameSelection;
    const full=scheduled || !sameInputs;
    this.overflow=overflow;this.lastMovingCars=movingCars;
    if(full){
      this.last=now;this.zone=zone;this.lastEye.copy(camera.position);
      // Outdoor motion is tracked below the camera frustum as well as inside
      // it, including casters within reach of a ray from a visible surface.
      if(sameInputs && zone==='exterior' && movingArea && !hasMotion)return;
    }
    if(this.target.width!==width || this.target.height!==height)this.target.setSize(width,height);
    rc.matrixWorld.copy(camera.matrixWorld);rc.matrixWorldInverse.copy(camera.matrixWorldInverse);
    rc.projectionMatrix.copy(camera.projectionMatrix);rc.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    rc.near=camera.near;rc.far=camera.far;
    this.receiver.rtProjection.value.multiplyMatrices(rc.projectionMatrix,rc.matrixWorldInverse);
    const u=this.trace;
    u.rtTree.value.fromArray(this.trees[zone]||[0,0]);
    if(zone==='metro'&&this.repeatingGallery)u.rtRepeatingGallery.value.fromArray(this.repeatingGallery);
    else u.rtRepeatingGallery.value.set(0,0,0);
    const centers=u.rtBalls.value,distances=this.ballDistances,eye=camera.position;
    let filled=0,farthest=0;
    for(const ball of balls){
      const b=ball.translation(),distance=(b.x-eye.x)**2+(b.y-eye.y)**2+(b.z-eye.z)**2;
      if(filled===centers.length && distance>=distances[farthest])continue;
      const slot=filled<centers.length?filled++:farthest;
      centers[slot].set(b.x,b.y,b.z,.18);distances[slot]=distance;
      if(slot!==farthest && distances[slot]>distances[farthest])farthest=slot;
      else if(slot===farthest)for(let j=0;j<filled;j++)if(distances[j]>distances[farthest])farthest=j;
    }
    u.rtBallCount.value=filled;
    const cars=movingCars||(room?[]:this.cars);
    u.rtCarCount.value=Math.min(3,cars.length);
    for(let i=0;i<u.rtCarCount.value;i++){
      const car=cars[i],world=car.root.matrixWorld;
      u.rtCarInverse.value[i].copy(world).invert();
      u.rtCarTrees.value.set(this.trees[car.node]||[0,0],i*2);
      this.scratch.setFromMatrixPosition(world);u.rtCars.value[i].set(this.scratch.x,this.scratch.y,this.scratch.z,9.);
    }
    const target=r.getRenderTarget(),override=scene.overrideMaterial,alpha=r.getClearAlpha();
    const face=r.getActiveCubeFace(),mip=r.getActiveMipmapLevel(),autoClear=r.autoClear;
    const colorWrite=this.material.colorWrite,scissorTest=this.target.scissorTest;
    this.savedScissor.copy(this.target.scissor);r.getClearColor(this.savedColor);
    const auto=r.shadowMap.autoUpdate,dirty=r.shadowMap.needsUpdate;
    try{
      r.shadowMap.autoUpdate=false;r.shadowMap.needsUpdate=false;
      scene.overrideMaterial=this.material;
      this.target.scissorTest=!full;
      if(!full){
        // Two extra texels cover filtering at the edge and rounding to pixels.
        // Keep the visibility and depth of stationary receivers outside this box.
        const {width,height}=this.target;
        const x=Math.max(0,Math.floor((movingArea.min.x*.5+.5)*width)-2);
        const y=Math.max(0,Math.floor((movingArea.min.y*.5+.5)*height)-2);
        const right=Math.min(width,Math.ceil((movingArea.max.x*.5+.5)*width)+2);
        const top=Math.min(height,Math.ceil((movingArea.max.y*.5+.5)*height)+2);
        this.target.scissor.set(x,y,Math.max(0,right-x),Math.max(0,top-y));
      }
      r.setClearColor(0x000000,0);
      if(this.receivers && zone==='exterior' && scene.background===null && autoClear){
        this.receivers.render(r,scene,rc,this.target);
      }else{
        r.setRenderTarget(this.target);
        if(full && zone==='exterior' && scene.background===null){
        // Both draws use the same linked vertex program and raster state.
        // Fill depth first so hidden fragments never traverse the ray trees.
        // LEQUAL keeps the original draw order for equal-depth surfaces.
          this.material.colorWrite=false;u.rtDepthOnly.value=true;
          r.render(scene,rc);
          this.material.colorWrite=colorWrite;u.rtDepthOnly.value=false;
          r.autoClear=false;
        }
        r.render(scene,rc);
      }
    }finally{
      this.material.colorWrite=colorWrite;u.rtDepthOnly.value=false;r.autoClear=autoClear;
      this.target.scissor.copy(this.savedScissor);this.target.scissorTest=scissorTest;
      scene.overrideMaterial=override;r.setRenderTarget(target,face,mip);r.setClearColor(this.savedColor,alpha);
      r.shadowMap.autoUpdate=auto;r.shadowMap.needsUpdate=dirty;
    }
    if(!this.active){this.active=true;for(const m of this.materials)this.useMaterial(m,true);}
    if(this.renderer.domElement.dataset.rayTracing!=='active' || this.displayKey!==this.key){
      this.displayKey=this.key;
      this.status('active','Ray tracing active · '+p.rays+' ambient rays per sample');
    }
  }
}
