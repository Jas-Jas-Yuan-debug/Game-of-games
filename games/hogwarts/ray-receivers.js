import {THREE} from './vendor.js';
import {traceFragment} from './ray-shaders.js';

// Used by both receiver paths, including flat-shaded triangles with no normal.
export function receiverVertex(source){
  return 'varying vec3 rtViewPoint;\n'+source.replace('#include <project_vertex>',
    '#include <project_vertex>\nrtViewPoint=mvPosition.xyz;');
}
export const receiverNormal=`
  #include <common>
  #include <normal_pars_fragment>
  varying vec3 rtViewPoint;
  vec4 receiverSurface(vec3 viewSun){
    vec3 geometric=normalize(cross(dFdx(rtViewPoint),dFdy(rtViewPoint)));
    vec3 n=dot(vNormal,vNormal)>.001?normalize(vNormal)*(gl_FrontFacing?1.:-1.):geometric;
    geometric=faceforward(geometric,-n,geometric);
    // A lit shading normal can send a grazing ray back into its own triangle.
    // Tilt just that ray above the face, leaving nearby blockers in the trace.
    float lift=max(0.,.008-dot(geometric,viewSun))/max(.05,dot(geometric,n));
    return vec4(n,lift);
  }
`;

// Keep only the winning depth sample before tracing. A single screen triangle
// then issues rays coherently across neighboring pixels, including on silhouettes
// made of many tiny rock or castle triangles.
export class RayReceivers{
  constructor(uniforms,width){
    this.surface=new THREE.WebGLRenderTarget(1,1,{count:2,type:THREE.FloatType,
      minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,stencilBuffer:false});
    this.capture=new THREE.MeshNormalMaterial({side:THREE.DoubleSide,blending:THREE.NoBlending});
    this.capture.onBeforeCompile=shader=>{
      shader.uniforms.rtSun=uniforms.rtSun;
      shader.vertexShader=receiverVertex(shader.vertexShader);
      shader.fragmentShader=receiverNormal+`
        uniform vec4 rtSun;
        layout(location=1) out highp vec4 normalSample;
        void main(){
          gl_FragColor=vec4(rtViewPoint,1.);
          normalSample=receiverSurface(mat3(viewMatrix)*rtSun.xyz);
        }`;
    };
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
    const shader=new THREE.ShaderMaterial({
      uniforms:{...uniforms,positions:{value:this.surface.textures[0]},normals:{value:this.surface.textures[1]}},
      depthTest:false,depthWrite:false,toneMapped:false,blending:THREE.NoBlending,
      vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:'#define RT_ATLAS_WIDTH '+width+'u\n'+traceFragment+`
        uniform sampler2D positions,normals;
        void main(){
          ivec2 pixel=ivec2(gl_FragCoord.xy);
          vec4 point=texelFetch(positions,pixel,0);
          if(point.a==0.){gl_FragColor=vec4(0.);return;}
          gl_FragColor=visibility(texelFetch(normals,pixel,0),point.xyz);
        }`
    });
    this.quad=new THREE.Mesh(geometry,shader);
    this.quad.frustumCulled=false;
    this.quad.layers.enableAll();
  }
  configure(defines){
    this.quad.material.defines=defines;this.quad.material.needsUpdate=true;
  }
  render(renderer,scene,camera,destination){
    const surface=this.surface;
    if(surface.width!==destination.width||surface.height!==destination.height){
      surface.setSize(destination.width,destination.height);
    }
    surface.scissor.copy(destination.scissor);surface.scissorTest=destination.scissorTest;
    scene.overrideMaterial=this.capture;
    renderer.setRenderTarget(surface);renderer.render(scene,camera);
    renderer.setRenderTarget(destination);renderer.render(this.quad,camera);
  }
  dispose(){
    this.surface.dispose();this.capture.dispose();
    this.quad.geometry.dispose();this.quad.material.dispose();
  }
}
