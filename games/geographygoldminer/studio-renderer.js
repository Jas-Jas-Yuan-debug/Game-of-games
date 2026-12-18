(() => {
  'use strict';
  // All models use the same position, normal and part buffers for lighting and picking.
  const meshShader = `#version 300 es
  precision highp float;
  layout(location=0) in vec3 P;
  layout(location=1) in vec3 N;
  layout(location=2) in vec3 color;
  layout(location=3) in vec3 info;
  uniform vec3 shift[8], center, eye, key, target;
  uniform mat3 camera, lightView;
  uniform vec4 lens;
  uniform float radius, floorY, build, solo, sunPass;
  out vec3 world, source, normal, pigment, lightCoord;
  flat out vec3 tag;
  void main(){
    tag=info;
    int i=int(info.x);
    float y=(P.y-floorY)/radius;
    vec3 p=P+shift[i];
    if(build<1. && i>0) {
      // Each architectural group travels as a rigid body.
      float arrival=smoothstep(.055*info.x, .62+.055*info.x, build);
      float lift=1.-arrival;
      float turn=lift*(.27+.055*info.x)*(i%2==1 ? 1. : -1.);
      mat2 swivel=mat2(cos(turn),sin(turn),-sin(turn),cos(turn));
      p.xz=center.xz+swivel*(p.xz-center.xz);
      p.y+=radius*lift*(.16+.09*info.x);
      normal=vec3(0.); normal.y=N.y; normal.xz=swivel*N.xz;
    } else normal=N;
    source=P;
    world=p;
    pigment=color;
    vec3 l=lightView*(p-center);
    lightCoord=vec3(l.xy,-l.z)/radius*.47+.5;
    if(sunPass>.5) gl_Position=vec4(lightCoord*2.-1.,1.);
    else {
      vec3 v=camera*(p-target);
      float w=lens.z-v.z;
      gl_Position=vec4(v.xy*lens.xy, -v.z*(lens.z/radius)*.48, w);
    }
    if(solo>0. && abs(solo-info.x)>.1) gl_Position=vec4(2.,2.,2.,1.);
  }`;
  const materialShader = `#version 300 es
  precision highp float;
  precision highp sampler2DShadow;
  in vec3 world, source, normal, pigment, lightCoord;
  flat in vec3 tag;
  uniform sampler2DShadow shade;
  uniform sampler2D grain;
  uniform vec3 eye, key, center, tint, amber, azure;
  uniform float radius, floorY, focus, film, clock, band, power, beams[8];
  layout(location=0) out vec4 visual;
  layout(location=1) out vec4 data;
  float sat(float v){return clamp(v,0.,1.);}
  float light(vec3 n) {
    vec3 uv=lightCoord;
    if(any(lessThan(uv,vec3(0.))) || any(greaterThan(uv,vec3(1.)))) return 1.;
    uv.z-=.0005+.0009*(1.-abs(dot(key,n)));
    vec2 s=vec2(.00054,.00021);
    return .25*(texture(shade,uv+vec3(s,0.))+texture(shade,uv-vec3(s,0.))+
      texture(shade,uv+vec3(-s.y,s.x,0.))+texture(shade,uv+vec3(s.y,-s.x,0.)));
  }
  void main(){
    vec3 v=normalize(eye-world),n=normalize(normal);
    if(dot(v,n)<0.)n=-n;
    float sun=light(n);
    vec3 r=reflect(-v,n);
    float rim=pow(1.-sat(dot(v,n)),3.);
    int mat=int(tag.y+.01);
    vec3 pos=source/radius;
    vec2 st=vec2(pos.x+.61*pos.z,pos.y-.79*pos.z);
    vec3 grit=texture(grain,st*3.7).rgb-.5;
    float strata=texture(grain,st*vec2(.036,.067)).g;
    float marble=sin(37.*st.y+18.*st.x+strata*4.+sin(17.*st.x));
    vec3 base=pigment;
    float shine=tag.z;
    if(mat==4) base*=1.02-.09*smoothstep(.86,1.,marble)+.045*grit.g;
    else if(mat==5) base*=1.+grit.r*.17+grit.g*.1;
    else if(mat==6) base*=1.+grit.r*.09+.037*sin(st.y*130.+strata*5.);
    else if(mat==8) {
      float ripple=sin(223.*pos.z+strata*3.+clock*3.);
      n=normalize(n+vec3(.08*ripple,0.,grit.b*.16));
      base+=.08*ripple;
    } else if(mat!=2 && mat!=7) base*=1.+grit.g*.085+grit.b*.04;
    float edge=sat(.52+.48*n.y);
    float diff=sat(dot(n,key));
    vec3 fill=vec3(.51,.53,.60)+vec3(.16,.16,.16)*edge;
    vec3 natural=fill+vec3(.56,.50,.43)*diff*(.16+.84*sun)+vec3(.06,.08,.13)*max(0.,dot(n,normalize(vec3(.85,.29,-.52))));
    vec3 halfDir=normalize(v+key);
    float highlight=pow(sat(dot(halfDir,n)),mix(22.,77.,shine))*sun;
    float bounce=pow(sat(dot(n,normalize(vec3(.44,.37,-.81)))),3.);
    vec3 lit=base*natural+vec3(1.,.91,.74)*highlight*(.05+shine*1.2)+rim*vec3(.15,.19,.24);
    if(mat==7 || mat==2 || mat==8){
      float stripe=smoothstep(.74,.96,cos(8.*r.y+3.*r.x));
      float shineEdge=.4+.6*rim;
      lit+=shineEdge*(stripe*vec3(.24,.29,.39)+vec3(.14,.4,.56)*pow(sat(r.y),4.));
      if(mat==7)lit+=.13*vec3(sin(r.x*6.),cos(r.y*7.),sin(r.z*8.))+.08;
    }
    float h=(world.y-floorY)/radius;
    float part=beams[int(tag.x)];
    vec3 spot=mix(amber,azure,.5+.49*sin(tag.x*3.5));
    float flicker=.9+.1*sin(4.*clock+tag.x*2.);
    float sweep=exp(-abs(h-band)*37.);
    float glint=exp(-abs(h-band)*8.);
    float wall=sat(1.-abs(n.y));
    float arc=sin(13.*h+5.*pos.x+clock*1.5);
    float windowLight=wall*(1.-smoothstep(.12,.39,max(max(base.r,base.g),base.b)));
    if(mat==2 || mat==3 || mat==5 || mat==9)windowLight*=.12;
    float upLight=.4+.6*pow(.5+.5*cos(32.*pos.x+21.*pos.z+clock*.6),2.);
    float bright=part*(.46+upLight*.54)*flicker;
    vec3 night=base*(.53*natural+azure*(.17+.24*bounce))+.036*azure;
    night+=amber*(.15*diff*sun+.10*rim)+highlight*vec3(.31,.27,.18);
    night+=spot*bright*(.18+.29*rim+.19*upLight*wall);
    night+=power*(amber*(windowLight*1.22+.08*upLight*wall+.14*pow(sat(-n.y),2.))+
        azure*(.16*rim+.12*bounce+.065*pow(sat(n.y),4.)));
    if(mat==2||mat==7||mat==8)night+=lit*.27+spot*pow(sat(arc),4.)*.11;
    float emission=film*(.5*sweep+bright*.24+power*(.68*windowLight+.24*rim+.14*highlight));
    night+=amber*(1.35*sweep+.32*glint);
    lit=mix(lit*tint,night,film);
    if(focus>0. && abs(tag.x-focus)<.1)lit=lit*.9+vec3(.25,.166,.027)+vec3(.27,.15,.03)*rim;
    // Preserve detail in bright marble and light-catching crystals.
    lit=min(lit,vec3(.86))+.14*(1.-exp(-max(lit-.86,vec3(0.))*6.));
    visual=vec4(lit,1.);
    data=vec4(tag.x/255.,sat(emission),sat(dot(v,n)),bright);
  }`;
  const quad=`#version 300 es
  out vec2 tex;
  void main(){
    tex=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
    gl_Position=vec4(tex*2.-1.,0.,1.);
  }`;
  const post=`#version 300 es
  precision highp float;
  uniform sampler2D colorTex, zTex, details;
  uniform vec2 pixel;
  uniform float film;
  uniform vec3 amber,azure;
  in vec2 tex;
  out vec4 outputColor;
  void main(){
    vec4 surface=texture(colorTex,tex);
    float depth=texture(zTex,tex).x;
    if(surface.a<.5 && film<.01){outputColor=vec4(0.);return;}
    float occ=0.,shine=0.;
    vec2 dir=vec2(.92,.39);
    for(int i=0;i<12;i++){
      float d=(1.35+float(i)*.79);
      vec2 delta=dir*d*pixel;
      float diff=depth-texture(zTex,tex+delta).x;
      occ+=smoothstep(.002,.012,diff)*(1.-smoothstep(.032,.105,diff));
      if(film>.01)shine+=texture(details,tex+delta*1.9).g;
      dir=mat2(-.737,.676,-.676,-.737)*dir;
    }
    vec3 c=surface.rgb*(1.-occ*.040);
    vec4 b=texture(details,tex);
    float aura=shine/12.;
    float edge=0.;
    if(b.a>.01){
      for(int k=0;k<4;k++){
        vec2 pt=tex+pixel*vec2(k==0?1:k==1?-1:0,k==2?1:k==3?-1:0);
        edge=max(edge,smoothstep(.008,.065,abs(depth-texture(zTex,pt).x)));
        edge=max(edge,smoothstep(.001,.003,abs(b.r-texture(details,pt).r)));
      }
    }
    vec3 glow=mix(amber,azure,.22)*aura;
    outputColor=vec4(c+glow*.23+amber*edge*b.a*.54,surface.a+(1.-surface.a)*aura*.67);
  }`;

  // Triangulate convex stone faces and concave outlines such as broken tablets.
  function triangulate(face,emit) {
    const p=face.points;
    if(p.length<5) {emit(0,1,2);if(p.length===4)emit(0,2,3);return;}
    const a=face.normal.map(Math.abs),axis=a.indexOf(Math.max(...a));
    const x=(axis+1)%3,y=(axis+2)%3;
    const turn=(i,j,k)=>(p[j][x]-p[i][x])*(p[k][y]-p[i][y])-(p[j][y]-p[i][y])*(p[k][x]-p[i][x]);
    let area=0;
    for(let i=2;i<p.length;i++)area+=turn(0,i-1,i);
    const sign=Math.sign(area);
    const ids=p.map((_,i)=>i);
    while(ids.length>3) {
      let cut=false;
      for(let t=0;t<ids.length;t++){
        const i=ids.at(t-1), j=ids[t], k=ids[(t+1)%ids.length];
        if(sign*turn(i,j,k)<0)continue;
        if(ids.some(l=>i!==l&&j!==l&&k!==l&&sign*turn(i,j,l)>0&&sign*turn(j,k,l)>0&&sign*turn(k,i,l)>0))continue;
        emit(i,j,k);ids.splice(t,1);cut=true;break;
      }
      if(!cut){for(let i=2;i<ids.length;i++)emit(ids[0],ids[i-1],ids[i]);return;}
    }
    emit(...ids);
  }

  function setup(){
    const stage=document.createElement('canvas');
    const g=stage.getContext('webgl2',{alpha:true,antialias:false,depth:false,premultipliedAlpha:true,preserveDrawingBuffer:false});
    if(!g)return null;
    function program(v,f) {
      const p=g.createProgram();
      for(const [type,code] of [[g.VERTEX_SHADER,v],[g.FRAGMENT_SHADER,f]]) {
        const s=g.createShader(type);g.shaderSource(s,code);g.compileShader(s);
        if(!g.getShaderParameter(s,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(s));
        g.attachShader(p,s);g.deleteShader(s);
      }
      g.linkProgram(p);
      if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getProgramInfoLog(p));
      const uniforms=new Map();
      for(let i=0;i<g.getProgramParameter(p,g.ACTIVE_UNIFORMS);i++){
        const item=g.getActiveUniform(p,i);
        uniforms.set(item.name.split('[')[0], [g.getUniformLocation(p,item.name), item.type]);
      }
      return (args)=>{
        g.useProgram(p);
        for(const [key,[loc,type]] of uniforms) {
          const value=args[key];
          if(value===undefined)continue;
          if(type===g.FLOAT_MAT3)g.uniformMatrix3fv(loc,false,value);
          else if(type===g.FLOAT_VEC3)g.uniform3fv(loc,value);
          else if(type===g.FLOAT_VEC2)g.uniform2fv(loc,value);
          else if(type===g.FLOAT_VEC4)g.uniform4fv(loc,value);
          else if(type===g.FLOAT && typeof value==='number')g.uniform1f(loc,value);
          else if(type===g.FLOAT)g.uniform1fv(loc,value);
          else g.uniform1i(loc,value);
        }
      };
    }
    const shadowProgram=program(meshShader,'#version 300 es\nprecision highp float;void main(){}');
    const paint=program(meshShader,materialShader), polish=program(quad,post);
    const tex=(unit,depth=false,linear=false)=>{
      g.activeTexture(g.TEXTURE0+unit);
      const t=g.createTexture();
      g.bindTexture(g.TEXTURE_2D,t);
      for(const key of [g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER])g.texParameteri(g.TEXTURE_2D,key,linear?g.LINEAR:g.NEAREST);
      for(const key of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D,key,unit===1?g.REPEAT:g.CLAMP_TO_EDGE);
      return (w,h,buf=null)=>{
        g.activeTexture(g.TEXTURE0+unit);
        g.bindTexture(g.TEXTURE_2D,t);
        g.texImage2D(g.TEXTURE_2D,0,depth?g.DEPTH_COMPONENT24:g.RGBA8,w,h,0,depth?g.DEPTH_COMPONENT:g.RGBA,depth?g.UNSIGNED_INT:g.UNSIGNED_BYTE,buf);
        return t;
      };
    };
    const size=2048;
    const sun=g.createFramebuffer(),buffer=g.createFramebuffer();
    function attach(point,t){g.framebufferTexture2D(g.FRAMEBUFFER,point,g.TEXTURE_2D,t,0);}
    function verify(){if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('Incomplete studio framebuffer');}
    g.bindFramebuffer(g.FRAMEBUFFER,sun);
    attach(g.DEPTH_ATTACHMENT,tex(0,true,true)(size,size));
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_COMPARE_MODE,g.COMPARE_REF_TO_TEXTURE);
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_COMPARE_FUNC,g.LEQUAL);
    g.drawBuffers([g.NONE]);g.readBuffer(g.NONE);verify();
    const noise=new Uint8Array(256*256*4);
    let seed=581;
    for(let i=0;i<noise.length;i++){seed=(Math.imul(seed,1664525)+1013904223)|0;noise[i]=seed>>>24;}
    tex(1,false,true)(256,256,noise);
    g.generateMipmap(g.TEXTURE_2D);
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);
    const rgb=tex(2),aux=tex(3),z=tex(4,true);
    const geometry=g.createBuffer(),mesh=g.createVertexArray();
    g.bindVertexArray(mesh);g.bindBuffer(g.ARRAY_BUFFER,geometry);
    for(let i=0;i<4;i++){g.enableVertexAttribArray(i);g.vertexAttribPointer(i,3,g.FLOAT,false,48,12*i);}
    let current,count,shadowKey='';
    function upload(model){
      let num=0;
      for(const f of model.original)num+=Math.max(0,f.points.length-2)*36;
      const data=new Float32Array(num);
      let i=0;
      for(const f of model.original){
        const c=f.color;
        function put(j) {
          data.set(f.points[j],i);data.set(f.normal,i+3);
          data[i+6]=(c>>16&255)/255;data[i+7]=(c>>8&255)/255;data[i+8]=(c&255)/255;
          data[i+9]=f.partIndex;data[i+10]=f.finish.index;data[i+11]=f.finish.shine;
          i+=12;
        }
        triangulate(f,(a,b,c)=>{put(a);put(b);put(c);});
      }
      g.bindBuffer(g.ARRAY_BUFFER,geometry);g.bufferData(g.ARRAY_BUFFER,data,g.STATIC_DRAW);
      count=i/12;current=model.original;shadowKey='';
    }
    const basis=([x,y,z])=>{
      const h=Math.hypot(x,z)||1;
      return [z/h,-x*y/h,x, 0,h,y, -x/h,-z*y/h,z];
    };
    function render(model,view,w,h,ratio,key,tint){
      if(g.isContextLost())return null;
      if(current!==model.original)upload(model);
      if(stage.width!==w||stage.height!==h || !stage.ready) {
        stage.width=w;stage.height=h;stage.ready=true;
        g.bindFramebuffer(g.FRAMEBUFFER,buffer);
        attach(g.COLOR_ATTACHMENT0,rgb(w,h));attach(g.COLOR_ATTACHMENT1,aux(w,h));attach(g.DEPTH_ATTACHMENT,z(w,h));
        g.drawBuffers([g.COLOR_ATTACHMENT0,g.COLOR_ATTACHMENT1]);verify();
      }
      const movie=model.movie;
      const shift=new Float32Array(24);
      model.art.parts.forEach((p,i)=>shift.set(model.shifts[p.id],3*(i+1)));
      const selected=model.art.parts.findIndex(p=>p.id===model.selected)+1;
      const {center,radius,floor}=model.volume;
      const args={center,radius,floorY:floor,target:view.target,key,tint,shift,eye:view.eye,
        camera:basis(view.direction),lightView:basis(key),
        lens:[2*view.focal*ratio/w,2*view.focal*ratio/h,view.distance,0],
        solo:model.solo?selected:0,focus:model.solo||movie?0:selected,
        sunPass:1,shade:0,grain:1,colorTex:2,details:3,zTex:4,pixel:[ratio/w,ratio/h],
        film:movie?1:0,build:movie?.build??1,clock:movie?.clock??0,band:movie?.band??-1,
        power:movie?.power??0,beams:movie?.beams??new Float32Array(8),
        amber:movie?.amber??[1,.61,.14],azure:movie?.azure??[.2,.74,1]};
      g.enable(g.DEPTH_TEST);g.bindVertexArray(mesh);
      const state=[...key,model.spread,args.solo,args.build,...shift].join(',');
      if(state!==shadowKey){
        g.bindFramebuffer(g.FRAMEBUFFER,sun);g.viewport(0,0,size,size);g.clear(g.DEPTH_BUFFER_BIT);
        shadowProgram(args);g.drawArrays(g.TRIANGLES,0,count);shadowKey=state;
      }
      args.sunPass=0;
      g.bindFramebuffer(g.FRAMEBUFFER,buffer);g.viewport(0,0,w,h);
      g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
      paint(args);g.drawArrays(g.TRIANGLES,0,count);
      g.disable(g.DEPTH_TEST);g.bindVertexArray(null);
      g.bindFramebuffer(g.FRAMEBUFFER,null);
      polish(args);g.drawArrays(g.TRIANGLES,0,3);
      return stage;
    }
    function sample(x,y) {
      const pixel=new Uint8Array(4);
      g.bindFramebuffer(g.FRAMEBUFFER,buffer);g.readBuffer(g.COLOR_ATTACHMENT1);
      g.readPixels(x,stage.height-y-1,1,1,g.RGBA,g.UNSIGNED_BYTE,pixel);
      g.bindFramebuffer(g.FRAMEBUFFER,null);
      return {part:pixel[0],depth:0};
    }
    return {render,sample};
  }
  window.createStudioRenderer=()=>{
    try{return setup()}catch(e){console.warn('Using canvas study view',e);return null;}
  };
})();
