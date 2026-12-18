import { THREE } from './vendor.js';

export const traceFragment = `
  precision highp usampler2D;
  uniform sampler2D rtNodes;
  uniform highp usampler2D rtFaces;
  uniform ivec2 rtTree, rtCarTrees[3];
  uniform vec4 rtCars[3], rtBalls[16], rtSun, rtLamp, rtBeam;
  uniform mat4 rtCarInverse[3];
  uniform vec3 rtRepeatingGallery;
  mat2 galleryRotation;
  uniform int rtCarCount, rtBallCount;

  // Both atlases have the width chosen by their builder. The integer
  // coordinates are exact, including a triangle spanning two rows.
  ivec2 address(int i){
    uint index=uint(i);
    return ivec2(index%RT_ATLAS_WIDTH,index/RT_ATLAS_WIDTH);
  }
  bool triangleHit(vec3 o,vec3 d,float limit,vec3 a,vec3 b,vec3 c){
    vec3 e=b-a, f=c-a, p=cross(d,f);
    float det=dot(e,p);
    if(abs(det)<1.e-9)return false;
    vec3 delta=o-a, q=cross(delta,e);
    float u=dot(delta,p)/det, v=dot(d,q)/det, t=dot(f,q)/det;
    return u>=0. && v>=0. && u+v<=1. && t>.001 && t<limit;
  }
  bool treeHit(ivec2 range,vec3 o,vec3 d,float limit){
    vec3 inv=1./mix(max(abs(d),vec3(1.e-9)),-max(abs(d),vec3(1.e-9)),lessThan(d,vec3(0.)));
    int node=range.x;
    for(int visit=0;visit<512;visit++){
      if(node>=range.y)break;
      vec4 a=texelFetch(rtNodes,address(2*node),0), b=texelFetch(rtNodes,address(2*node+1),0);
      vec3 t0=(a.xyz-o)*inv, t1=(b.xyz-o)*inv, nearT=min(t0,t1), farT=max(t0,t1);
      bool hit=max(0.,max(nearT.x,max(nearT.y,nearT.z))) <= min(limit,min(farT.x,min(farT.y,farT.z)));
      if(a.w>=0.){node=hit?node+1:int(a.w);continue;}
      node++;
      if(!hit)continue;
      int first=-int(a.w)-1;
      vec3 stepSize=(b.xyz-a.xyz)/65535.;
      for(int j=0;j<8;j++){
        if(j>=int(b.w))break;
        int pos=3*(first+j);
        vec3 v0=a.xyz+stepSize*vec3(texelFetch(rtFaces,address(pos),0).xyz);
        vec3 v1=a.xyz+stepSize*vec3(texelFetch(rtFaces,address(pos+1),0).xyz);
        vec3 v2=a.xyz+stepSize*vec3(texelFetch(rtFaces,address(pos+2),0).xyz);
        if(triangleHit(o,d,limit,v0,v1,v2))return true;
      }
    }
    return false;
  }
  bool blocked(vec3 o,vec3 d,float limit){
    for(int i=0;i<16;i++){
      if(i>=rtBallCount)break;
      vec3 v=rtBalls[i].xyz-o;
      float along=clamp(dot(v,d),0.,limit);
      vec3 off=v-along*d;
      if(dot(off,off)<rtBalls[i].w*rtBalls[i].w)return true;
    }
    for(int i=0;i<3;i++){
      if(i>=rtCarCount)break;
      vec3 v=rtCars[i].xyz-o;
      vec3 off=v-clamp(dot(v,d),0.,limit)*d;
      if(dot(off,off)<rtCars[i].w*rtCars[i].w && treeHit(rtCarTrees[i],
        (rtCarInverse[i]*vec4(o,1.)).xyz,mat3(rtCarInverse[i])*d,limit))return true;
    }
    if(rtRepeatingGallery.z>0.){
      o.xz=rtRepeatingGallery.xy+galleryRotation*(o.xz-rtRepeatingGallery.xy);
      d.xz=galleryRotation*d.xz;
    }
    return treeHit(rtTree,o,d,limit);
  }
  mat3 basis(vec3 n){
    vec3 a=normalize(cross(abs(n.y)<.92?vec3(0,1,0):vec3(1,0,0),n));
    return mat3(a,cross(n,a),n);
  }
  float sourceVisibility(vec3 o,vec3 dir,float limit,float angularRadius){
    #if RT_AO_RAYS == 2
      return blocked(o,dir,limit)?0.:1.;
    #else
      vec3 spread=basis(dir)[0]*(.61*angularRadius);
      float a=blocked(o,normalize(dir-spread),limit)?0.:1.;
      float b=blocked(o,normalize(dir+spread),limit)?0.:1.;
      return .5*(a+b);
    #endif
  }
  vec4 visibility(vec4 surface,vec3 rtViewPoint){
    mat3 toWorld=transpose(mat3(viewMatrix));
    vec3 n=normalize(toWorld*surface.xyz), p=cameraPosition+toWorld*rtViewPoint;
    float z=max(.001,-rtViewPoint.z);
    vec3 o=p+n*clamp(.009+.00007*z,.009,.055);
    if(rtRepeatingGallery.z>0.){
      vec2 delta=o.xz-rtRepeatingGallery.xy;
      float arc=rtRepeatingGallery.z*floor(atan(delta.y,delta.x)/rtRepeatingGallery.z+.5);
      float c=cos(arc),s=sin(arc);galleryRotation=mat2(c,-s,s,c);
    }
    mat3 tangent=basis(n);
    float visible=0.;
    for(int i=0;i<RT_AO_RAYS;i++){
      float h=(float(i)+.5)/float(RT_AO_RAYS), phi=2.39996323*float(i)+.72;
      vec3 d=tangent*vec3(sqrt(h)*cos(phi),sqrt(h)*sin(phi),sqrt(1.-h));
      // Keep near-contact shading smooth. Samples integrate a range of travel distances.
      if(!blocked(o,d,mix(.55,3.2,fract(.37+float(i)*.618034))))visible+=1.;
    }
    float ao=mix(.43,1.,visible/float(RT_AO_RAYS)), sun=1., lamp=1.;
    if(rtSun.w>0. && dot(n,rtSun.xyz)>.006)
      sun=sourceVisibility(o,normalize(rtSun.xyz+n*surface.w),rtSun.w,.00465);
    vec3 delta=rtLamp.xyz-o;
    float dist=length(delta);
    if(rtLamp.w>0. && dist>.055 && dist<rtLamp.w && dot(n,delta)>0.){
      vec3 dir=delta/dist;
      if(dot(-dir,rtBeam.xyz)>rtBeam.w)
        lamp=sourceVisibility(o,dir,min(RT_CONTACT_RANGE,dist-.025),min(.12,.026/dist));
    }
    // Two four-bit light masks and logarithmic 16-bit view depth fit in RGBA8.
    float depth=1.+floor(clamp(log2(1.+z)/14.,0.,1.)*65534.+.5);
    return vec4(ao,(16.*floor(15.*sun+.5)+floor(15.*lamp+.5))/255.,floor(depth/256.)/255.,mod(depth,256.)/255.);
  }
`;

const receiverPars = `
  uniform sampler2D rtVisibilityMap;
  uniform vec3 rtSelectedLamp;
  varying vec4 rtClip;
  vec3 rayLighting(){
    float z=max(.001,rtClip.w);
    vec2 uv=rtClip.xy/z*.5+.5;
    ivec2 size=textureSize(rtVisibilityMap,0);
    vec2 at=uv*vec2(size)-.5, f=fract(at);
    float depth=log2(1.+z)/14.;
    // Estimate the visible triangle's depth at each low-resolution sample.
    // Projected derivatives also work in reflections and with a cached ray camera.
    vec2 dx=dFdx(at),dy=dFdy(at),dz=vec2(dFdx(depth),dFdy(depth));
    if(rtClip.w<=0.||any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))return vec3(1.);
    float det=dx.x*dy.y-dx.y*dy.x;
    vec2 slope=abs(det)>1.e-8 ? vec2(dy.y*dz.x-dx.y*dz.y,dx.x*dz.y-dy.x*dz.x)/det : vec2(0.);
    // Allow for depth packing and small changes in the displayed mesh. At a
    // silhouette, a sample from the cliff behind the visible face fades out.
    float tolerance=6./65534.+.00022+.0018/(1.+z);
    vec3 sum=vec3(0.);float weights=0.;
    for(int i=0;i<4;i++){
      ivec2 off=ivec2(i%2,i/2);
      vec4 t=texelFetch(rtVisibilityMap,clamp(ivec2(floor(at))+off,ivec2(0),size-1),0);
      float packedDepth=dot(t.ba,vec2(65280.,255.));
      float expected=depth+clamp(dot(slope,vec2(off)-f),-.003,.003);
      float diff=abs((packedDepth-1.)/65534.-expected);
      vec2 w=mix(1.-f,f,vec2(off));
      float weight=w.x*w.y*step(.5,packedDepth)*(1.-smoothstep(tolerance,3.*tolerance,diff));
      float lights=floor(t.g*255.+.5);
      sum+=weight*vec3(t.r,floor(lights/16.)/15.,mod(lights,16.)/15.);
      weights+=weight;
    }
    // The rasterized lighting also covers surfaces newly uncovered by the camera.
    return sum+max(0.,1.-weights)*vec3(1.);
  }
  float rayLamp(vec3 lightPos,float traced){
    vec3 delta=lightPos-(viewMatrix*vec4(rtSelectedLamp,1.)).xyz;
    return dot(delta,delta)<.001?traced:1.;
  }`;

// Preserve the original shadow map for distant, animated and alpha-tested casters.
// Taking the minimum with contact visibility adds occluders without double darkening.
const lights = THREE.ShaderChunk.lights_fragment_begin
  .replace(/getShadow\( directionalShadowMap\[ i \][^;\n]+?\)/, 'min(rtLight.y, $&)')
  .replace(/getShadow\( spotShadowMap\[ i \][^;\n]+?\)/, 'min(rayLamp(spotLight.position,rtLight.z), $&)');

export function shadeReceiver(shader,uniforms){
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader='uniform mat4 rtProjection;\nvarying vec4 rtClip;\n'+shader.vertexShader.replace(
    '#include <project_vertex>','#include <project_vertex>\nrtClip=rtProjection*vec4(cameraPosition+transpose(mat3(viewMatrix))*mvPosition.xyz,1.);');
  shader.fragmentShader=receiverPars+'\n'+shader.fragmentShader
    .replace('#include <lights_fragment_begin>','vec3 rtLight=rayLighting();\n'+lights)
    .replace('#include <aomap_fragment>','#include <aomap_fragment>\nreflectedLight.indirectDiffuse*=rtLight.x;');
}
