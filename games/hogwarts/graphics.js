import { LakeVisibility, clipLakeMirror } from './lake-visibility.js';
import { FrameSampler } from './frame-sampler.js';
import { RayLighting } from './ray-lighting.js';
import { AutoQuality } from './auto-quality.js';

// Budgets are relative to the previous release. Scaling both axes by sqrt(gain)
// applies the same pixel multiplier to the scene, shadow maps and lake reflection.
function preset(pixelGain, base) {
  const linearGain = Math.sqrt(pixelGain);
  return {
    ...base,
    pixelGain,
    scale: base.scale * linearGain,
    maxRatio: base.maxRatio * linearGain,
    pixels: base.pixels * pixelGain,
    sun: Math.round(base.sun * linearGain),
    lamp: Math.round(base.lamp * linearGain),
    mirror: Math.round(base.mirror * linearGain)
  };
}

const PRESETS = {
  low: preset(1.5, {
    scale:.76, maxRatio:.9, pixels:1.05e6, sun:0, lamp:256, mirror:0,
    mirrorMs:Infinity, sunMs:1500, lampMs:100, aniso:2
  }),
  medium: preset(2, {
    scale:1, maxRatio:1.4, pixels:2.5e6, sun:1536, lamp:512, mirror:384,
    mirrorMs:100, sunMs:900, lampMs:33, aniso:8
  }),
  high: preset(2.5, {
    scale:1.4, maxRatio:2, pixels:5.6e6, sun:3072, lamp:1024, mirror:768,
    mirrorMs:32, sunMs:420, lampMs:16, aniso:16
  }),
  ultra: preset(3, {
    scale:2.2, maxRatio:3, pixels:12e6, sun:4096, lamp:2048, mirror:1536,
    mirrorMs:0, sunMs:120, lampMs:0, aniso:16
  })
};
const preference = 'hogwarts.graphics.v1';
const maps = ['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap','alphaMap','bumpMap'];

function savedSelection() {
  try {
    const saved=localStorage.getItem(preference);
    if(Object.hasOwn(PRESETS,saved))return saved;
  } catch {}
  return 'auto';
}

// These authored scenery subtrees have no animated transforms. A moved parent
// still invalidates the cached matrices (for example when reusing a scene).
export function cacheStaticTransforms(root){
  root.updateWorldMatrix(true,true);
  root.traverse(o=>{o.matrixAutoUpdate=false;});
  const update=root.updateMatrixWorld, parentMatrix=root.parent?.matrixWorld.clone();
  root.updateMatrixWorld=function(force){
    if(this.matrixWorldNeedsUpdate || !parentMatrix || !this.parent?.matrixWorld.equals(parentMatrix)){
      update.call(this,true);
      if(parentMatrix && this.parent)parentMatrix.copy(this.parent.matrixWorld);
    }
  };
}

function releaseShadow(shadow) {
  shadow.dispose();
  shadow.map=null;shadow.mapPass=null;
}

function configureShadow(light,size,maxSize) {
  light.castShadow=size>0;
  const side=Math.min(maxSize,size);
  if(!side||side!==light.shadow.mapSize.x)releaseShadow(light.shadow);
  if(side)light.shadow.mapSize.set(side,side);
  light.shadow.needsUpdate=Boolean(side);
}

export class Graphics {
  constructor(renderer,resize) {
    this.renderer=renderer;this.resize=resize;
    this.sampler=new FrameSampler(renderer);
    this.rays=new RayLighting(renderer);
    const gl=renderer.getContext();
    const targetLimit=Math.min(renderer.capabilities.maxTextureSize,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
    const [viewportWidth,viewportHeight]=gl.getParameter(gl.MAX_VIEWPORT_DIMS);
    this.maxWidth=Math.min(targetLimit,viewportWidth);
    this.maxHeight=Math.min(targetLimit,viewportHeight);
    this.auto=new AutoQuality(gl);
    this.selection=savedSelection();
    this.key=this.selection==='auto'?this.hardwarePreset():this.selection;
    this.textures=new Set();this.shoreDetail=new Set();
    const canvas=renderer.domElement;
    canvas.addEventListener('webglcontextlost',()=>{
      this.auto.limitAfterLoss(this.selection==='auto'?this.key:null);
      // Detach old framebuffer disposal handlers before a recovered context
      // resizes the shadow maps or lake reflection for a different preset.
      if(this.lighting)for(const light of [this.lighting.sun,this.lighting.spot,this.lighting.searchlight]){
        releaseShadow(light.shadow);light.shadow.needsUpdate=light.castShadow;
      }
      this.lake?.material.uniforms.mirrorSampler.value.renderTarget.dispose();
      this.lastReflection=-Infinity;
    });
    canvas.addEventListener('webglcontextrestored',()=>{
      this.auto.restoreContext();
      this.renderer.shadowMap.needsUpdate=true;
      if(this.selection==='auto')this.applyPreset(this.hardwarePreset());
      else this.showSelection();
    });
    this.dialog=document.getElementById('graphics');
    document.getElementById('graphics-close').onclick=()=>this.dialog.close();
    this.dialog.addEventListener('change',event=>{
      if(event.target.name==='quality')this.select(event.target.value);
    });
    this.dialog.addEventListener('click',e=>{
      if(e.target!==this.dialog)return;
      const r=this.dialog.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)this.dialog.close();
    });
    this.showSelection();
  }
  get profile(){return PRESETS[this.key];}
  hardwarePreset(){
    const canvas=this.renderer.domElement;
    return this.auto.initial(canvas.clientWidth,canvas.clientHeight,window.devicePixelRatio||1);
  }
  showSelection(){
    this.dialog.querySelector('input[value="'+this.selection+'"]').checked=true;
    const {gpu,threads}=this.auto.hardware;
    document.getElementById('auto-device').textContent=gpu+(threads?' · '+threads+' logical CPU cores':'');
    document.getElementById('auto-tier').textContent=this.selection==='auto'?' · '+this.key[0].toUpperCase()+this.key.slice(1):'';
    this.renderer.domElement.dataset.qualityMode=this.selection;
    this.renderer.domElement.dataset.quality=this.key;
  }
  size(width,height,dpr){
    const p=this.profile;
    return Math.min(p.scale*dpr,p.maxRatio,Math.sqrt(p.pixels/(width*height)),this.maxWidth/width,this.maxHeight/height);
  }
  textureLevel(){
    // Keep sampler settings stable as Auto changes the render resolution.
    // A needsUpdate on every map re-uploads the entire castle mid-walk.
    const preset=this.selection==='auto'?PRESETS[this.hardwarePreset()]:this.profile;
    return Math.min(preset.aniso,this.renderer.capabilities.getMaxAnisotropy());
  }
  async registerResident(root,camera,scene){
    // Sharing a model also shares its texture promises. A single queue keeps
    // five newly visible residents from uploading all their maps at once.
    this.register(root);
    this.residentMaps??=new WeakMap();
    this.uploads??=[];
    const tasks=new Set();
    if(this.renderer.compileAsync)tasks.add(this.renderer.compileAsync(root,camera,scene));
    root.traverse(o=>{
      if(!o.material)return;
      for(const material of [].concat(o.material)){
        for(const key of maps){
          const texture=material[key];
          if(!texture)continue;
          if(!this.residentMaps.has(texture)){
            this.residentMaps.set(texture,new Promise(resolve=>{
              this.uploads.push({texture,resolve});
              if(this.uploads.length===1)requestAnimationFrame(()=>this.uploadResidents());
            }));
          }
          tasks.add(this.residentMaps.get(texture));
        }
      }
    });
    await Promise.all(tasks);
  }
  uploadResidents(){
    const {texture,resolve}=this.uploads.shift();
    try{this.renderer.initTexture(texture);}
    catch(error){console.warn('Texture will be uploaded at draw time',error);}
    resolve();
    if(this.uploads.length)requestAnimationFrame(()=>this.uploadResidents());
  }
  register(root){
    this.rays.register(root);
    const level=this.textureLevel();
    root.traverse(obj=>{
      if(obj.userData.shoreDetail){this.shoreDetail.add(obj);obj.visible=this.key!=='low';}
      if(!obj.material)return;
      for(const material of Array.isArray(obj.material)?obj.material:[obj.material]){
        for(const k of maps){
          const texture=material[k];
          if(!texture||this.textures.has(texture))continue;
          this.textures.add(texture);
          if(texture.anisotropy!==level){texture.anisotropy=level;texture.needsUpdate=true;}
        }
      }
    });
  }
  attach(lighting,lake,scenery){
    this.lighting=lighting;this.lake=lake;
    const daylight=document.getElementById('light-mode');
    daylight.setAttribute("aria-pressed",String(lighting.lightMode));daylight.disabled=false;
    daylight.onclick=()=>{
      lighting.setLightMode(!lighting.lightMode);
      daylight.setAttribute("aria-pressed",String(lighting.lightMode));
      this.rays.last=-Infinity;this.lastReflection=-Infinity;
    };
    if(lake){
      this.textures.add(lake.material.uniforms.normalSampler.value);
      const reflect=lake.onBeforeRender;
      const visible=new LakeVisibility(lake.geometry);
      const target=lake.material.uniforms.mirrorSampler.value.renderTarget;
      scenery?.setLakeMirror(target);
      lake.onBeforeRender=(...args)=>{
        const p=this.profile,now=performance.now();
        const movingInWater=lake.material.uniforms.wakeStrength.value>.015;
        const mirrorMs=movingInWater?Math.min(p.mirrorMs,1000/60):p.mirrorMs;
        if(p.mirror&&!this.sampler.additionalPass&&now-this.lastReflection>=mirrorMs &&
            visible.intersects(lake,args[2],this.sampler.width,this.sampler.height,scenery?.waterHidden(args[2]))){
          // Lower presets reuse the mirror while the camera moves; they need
          // the complete texture. Ultra refreshes it for every displayed frame.
          if(p.mirrorMs===0)clipLakeMirror(target,lake,args[2],this.sampler.width,this.sampler.height);
          else target.scissorTest=false;
          this.lastReflection=now;reflect.apply(lake,args);
        } else lake.material.uniforms.eye.value.setFromMatrixPosition(args[2].matrixWorld);
      };
    }
    this.configure();
  }
  select(choice){
    if(choice!=='auto'&&!Object.hasOwn(PRESETS,choice))return;
    try {localStorage.setItem(preference,choice);} catch {}
    this.selection=choice;
    this.auto.reset();
    this.applyPreset(choice==='auto'?this.hardwarePreset():choice);
  }
  applyPreset(key){
    const changed=this.key!==key;
    this.key=key;this.showSelection();
    if(changed){this.auto.reset();this.configure();this.resize();}
  }
  configure(){
    const p=this.profile,lim=Math.min(this.maxWidth,this.maxHeight);
    this.rays.configure(this.key);
    const aniso=this.textureLevel();
    for(const obj of this.shoreDetail)obj.visible=this.key!=='low';
    for(const texture of this.textures){
      if(texture.anisotropy!==aniso){texture.anisotropy=aniso;texture.needsUpdate=true;}
    }
    if(this.lighting){
      configureShadow(this.lighting.sun,p.sun,lim);
      configureShadow(this.lighting.spot,p.lamp,lim);
      configureShadow(this.lighting.searchlight,p.lamp,lim);
      this.lighting.sunInterval=p.sunMs;this.lighting.lampInterval=p.lampMs;
      this.lighting.lastShadow=0;this.lighting.lastLamp=0;
      this.renderer.shadowMap.needsUpdate=true;
    }
    if(this.lake){
      const mat=this.lake.material, target=mat.uniforms.mirrorSampler.value.renderTarget;
      const width=Math.min(p.mirror||1,lim),height=p.mirror?Math.round(width*2/3):1;
      target.setSize(width,height);
      mat.uniforms.reflectionTexel.value.set(1/width,1/height);
      if(!p.mirror)mat.defines.LAKE_SKY_REFLECTION=1;
      else delete mat.defines.LAKE_SKY_REFLECTION;
      mat.needsUpdate=true;this.lastReflection=-Infinity;
    }
  }
}
