import { THREE } from './vendor.js';
import { WaterSplashes } from './water-splashes.js';

// Heights in metres. These two long waves also drive the buoyancy calculation.
export function waveHeight(x,z,t) {
  return .011*Math.sin(1.42*x+.48*z-.97*t)+.007*Math.sin(-.57*x+2.03*z-1.71*t);
}

const fragment = `
uniform sampler2D mirrorSampler, normalSampler, lakeDepth;
uniform vec3 eye, waterColor, sunColor, sunDirection;
uniform float time, waterAmbient;
uniform vec4 rings[8];
// World-space swimmer position (xz) and unit travel direction.
uniform vec4 swimWake;
uniform float wakeStrength;
uniform vec2 reflectionTexel;
varying vec4 mirrorCoord, worldPosition;
#include <common>
#include <packing>
#include <bsdfs>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>

vec2 surfaceSlope(vec2 p) {
  vec2 t=vec2(time*.014,-time*.009);
  vec2 longSlope=.011*vec2(1.42,.48)*cos(dot(p,vec2(1.42,.48))-.97*time)
                +.007*vec2(-.57,2.03)*cos(dot(p,vec2(-.57,2.03))-1.71*time);
  vec2 footprint=fwidth(p);
  longSlope*=1.0-smoothstep(.4,2.5,max(footprint.x,footprint.y));
  vec2 wind=(texture2D(normalSampler,p*.074+t).rg-.5)*.73;
  vec2 crossWave=(texture2D(normalSampler,mat2(.8,.6,-.6,.8)*p*.27-t*1.6).rg-.5)*.45;
  vec2 slope=longSlope+wind+crossWave;
  for(int i=0;i<8;i++){
    float age=time-rings[i].z;
    if(age<0.0||age>5.0)continue;
    vec2 delta=p-rings[i].xy;
    float reach=.10+1.13*age;
    if(max(abs(delta.x),abs(delta.y))>reach+.95)continue;
    float radius=length(delta), front=radius-reach;
    if(abs(front)>.95||radius<.015)continue;
    float spread=.14+.08*age;
    float envelope=exp(-.5*front*front/(spread*spread)-.77*age);
    slope+=rings[i].w*envelope*(9.0*cos(9.0*front)-front/(spread*spread)*sin(9.0*front))*delta/radius;
  }
  vec2 offset=p-swimWake.xy;
  if(wakeStrength>.002 && max(abs(offset.x),abs(offset.y))<3.5){
    vec2 forward=swimWake.zw, side=vec2(-forward.y,forward.x);
    float aft=.82-dot(offset,forward), across=dot(offset,side);
    if(aft>0.0 && aft<3.0){
      float ridge=abs(across)-(.14+.42*aft);
      float fade=smoothstep(0.0,.35,aft)*(1.0-smoothstep(.9,3.0,aft));
      float crest=exp(-16.0*ridge*ridge)*sin(12.0*ridge+1.4*aft);
      float lateral=across/sqrt(across*across+.018);
      slope+=wakeStrength*fade*crest*(lateral*side+.42*forward);
    }
  }
  return slope;
}

// Dielectric GGX highlight, including the incoming cosine. Fresh water has F0 ≈ .0204.
float specularWater(vec3 n,vec3 v,vec3 l) {
  float nv=max(.001,dot(n,v)),nl=max(0.0,dot(n,l));
  vec3 h=normalize(v+l);
  float nh=clamp(dot(n,h),0.,1.),vh=clamp(dot(v,h),0.,1.);
  float a2=.0121,d=nh*nh*(a2-1.0)+1.0;
  float distribution=a2/(3.141593*d*d);
  float vis=.5/max(.001,nl*sqrt(nv*nv*(1.0-a2)+a2)+nv*sqrt(nl*nl*(1.0-a2)+a2));
  return nl*distribution*vis*(.0204+.9796*pow(1.0-vh,5.0));
}

void main(){
  #include <logdepthbuf_fragment>
  vec2 p=worldPosition.xz, slope=surfaceSlope(p);
  vec3 n=normalize(vec3(-slope.x,1.,-slope.y));
  vec3 v=normalize(eye-worldPosition.xyz);
  float nv=clamp(dot(n,v),0.,1.),f=.0204+.9796*pow(1.-nv,5.);
  float depth=12.*texture2D(lakeDepth,(p-vec2(-1800.,-260.))/vec2(3600.,2160.)).r;
  float underCos=sqrt(1.-(1.-nv*nv)/1.777);
  float absorbed=1.-exp(-depth*.57/max(.6,underCos));
  float alpha=f+(1.-f)*absorbed;
  vec3 reflected;
  #ifdef LAKE_SKY_REFLECTION
    vec3 r=reflect(-v,n);
    reflected=waterAmbient*mix(vec3(.075,.10,.125),vec3(.17,.23,.30),smoothstep(0.,.75,r.y));
  #else
    vec2 uv=mirrorCoord.xy/mirrorCoord.w;
    vec2 offset=clamp(n.xz*vec2(.038,.019),vec2(-.009),vec2(.009));
    uv=clamp(uv+offset,reflectionTexel,1.-reflectionTexel);
    vec2 blur=reflectionTexel*vec2(1.65,.85);
    reflected=texture2D(mirrorSampler,uv).rgb*.5
             +(texture2D(mirrorSampler,uv+blur).rgb+texture2D(mirrorSampler,uv-blur).rgb)*.25;
  #endif
  float solarVisibility=1.0;
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    DirectionalLightShadow ss=directionalLightShadows[0];
    if(receiveShadow)solarVisibility=getShadow(directionalShadowMap[0],ss.shadowMapSize,ss.shadowIntensity,ss.shadowBias,ss.shadowRadius,vDirectionalShadowCoord[0]);
  #endif
  vec3 bodyColor=vec3(.009,.024,.022);
  vec3 inWater=bodyColor*(vec3(waterAmbient)+sunColor*max(0.,sunDirection.y)*solarVisibility)*.31831;
  vec3 radiance=f*reflected+(1.-f)*absorbed*inWater;
  radiance+=sunColor*specularWater(n,v,sunDirection)*solarVisibility;
  #if NUM_SPOT_LIGHTS > 0
    vec3 pos=(viewMatrix*worldPosition).xyz;
    vec3 viewN=normalize(mat3(viewMatrix)*n),viewV=normalize(-pos);
    IncidentLight light;
    float shade;
    #if defined(USE_SHADOWMAP) && NUM_SPOT_LIGHT_SHADOWS > 0
      SpotLightShadow localShadow;
    #endif
    #pragma unroll_loop_start
    for(int i=0;i<NUM_SPOT_LIGHTS;i++){
      getSpotLightInfo(spotLights[ i ],pos,light);
      if(light.visible){
        shade=1.0;
        #if defined(USE_SHADOWMAP) && (UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS)
          localShadow=spotLightShadows[ i ];
          if(receiveShadow)shade=getShadow(spotShadowMap[ i ],localShadow.shadowMapSize,localShadow.shadowIntensity,localShadow.shadowBias,localShadow.shadowRadius,vSpotLightCoord[ i ]);
        #endif
        radiance+=light.color*shade*(specularWater(viewN,viewV,light.direction)
          +(1.-f)*absorbed*bodyColor*.037*max(0.,dot(viewN,light.direction)));
      }
    }
    #pragma unroll_loop_end
  #endif
  gl_FragColor=vec4(radiance/max(.01,alpha),alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// Each expanding ring originates at a measured body-water contact or swimming stroke.
export class LakeSurface {
  constructor(lake,depth,parent) {
    const m=lake.material,u=m.uniforms;
    this.splashes=new WaterSplashes(parent);
    depth.flipY=false;depth.wrapS=depth.wrapT=THREE.ClampToEdgeWrapping;
    depth.minFilter=THREE.LinearFilter;depth.generateMipmaps=false;depth.needsUpdate=true;
    this.rings=Array.from({length:8},()=>new THREE.Vector4(0,0,-100,0));
    u.rings={value:this.rings};u.lakeDepth={value:depth};u.waterAmbient={value:1};
    u.reflectionTexel={value:new THREE.Vector2(1,1)};
    m.fragmentShader=fragment;m.transparent=true;m.depthWrite=false;m.needsUpdate=true;
    const mirror=u.mirrorSampler.value;
    mirror.renderTarget.dispose();mirror.type=THREE.HalfFloatType;
    mirror.minFilter=THREE.LinearMipmapLinearFilter;mirror.generateMipmaps=true;mirror.needsUpdate=true;
    lake.receiveShadow=true;this.uniforms=u;this.index=0;
    u.swimWake={value:new THREE.Vector4(0,0,0,-1)};u.wakeStrength={value:0};
    this.swimming=false;this.lastUpdate=0;this.strokeTravel=0;this.strokeSide=1;
    this.tracked=new WeakMap();
  }
  ring(x,z,t,amplitude) {
    this.rings[this.index].set(x,z,t,amplitude);this.index=(this.index+1)%this.rings.length;
  }
  update(t,swimming,eye,sim) {
    this.uniforms.time.value=t;
    const wake=this.uniforms.swimWake.value,strength=this.uniforms.wakeStrength;
    const dt=Math.max(0,t-this.lastUpdate);
    let speed=0;
    if(swimming){
      const dx=eye.x-wake.x,dz=eye.z-wake.y,distance=Math.hypot(dx,dz);
      if(!this.swimming||distance>Math.max(2,dt*8)){
        this.ring(eye.x,eye.z,t,.023);this.strokeTravel=0;strength.value=0;
      }else if(distance>.00001&&dt>0){
        speed=distance/dt;wake.z=dx/distance;wake.w=dz/distance;
        // Stroke rate follows speed, while the bow wave moves every frame.
        this.strokeTravel+=Math.min(distance,dt*3.2);
        if(this.strokeTravel>=.48){
          this.strokeTravel%=.48;this.strokeSide*=-1;
          this.ring(eye.x+.62*wake.z-.29*this.strokeSide*wake.w,
            eye.z+.62*wake.w+.29*this.strokeSide*wake.z,t,.016);
        }
      }
      wake.x=eye.x;wake.y=eye.z;
    }
    strength.value=THREE.MathUtils.damp(strength.value,Math.min(1,speed/3)*.22,10,dt);
    this.lastUpdate=t;this.swimming=swimming;
    for(const entry of sim.waterEntries){
      const impact=Math.max(0,-entry.vy)+.15*Math.hypot(entry.vx,entry.vz);
      this.ring(entry.x,entry.z,entry.time,Math.min(.095,.018+.009*impact));
      this.splashes.emit(entry);
    }
    sim.waterEntries.length=0;
    this.splashes.update(t);
    for(const ball of sim.balls){
      if(ball.isSleeping())continue;
      const p=ball.translation(),v=ball.linvel();
      if(Math.hypot(v.x,v.z)<.38 || Math.abs(p.y-sim.waterY)>.21 || !sim.inLake(p.x,p.z))continue;
      const last=this.tracked.get(ball);
      if(last!==undefined && t-last>.72)this.ring(p.x,p.z,t,.008);
      if(last===undefined || t-last>.72)this.tracked.set(ball,t);
    }
  }
}
