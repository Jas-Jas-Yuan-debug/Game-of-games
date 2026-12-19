import { THREE } from './vendor.js';

// Shenzhen Observatory coordinates, degrees north and east. World north is -Z.
const LAT = 22.5431, LON = 114.0579, RAD = Math.PI / 180, TAU = 2 * Math.PI;
const radians = value => value * RAD;
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
const mix = (a, b, f) => a + (b-a)*f;
const wrap = (v, range) => ((v % range) + range) % range;
function smooth(low, high, value) {
  const x = clamp((value-low)/(high-low), 0, 1);
  return x*x*(3-2*x);
}
const shenzhenTime = new Intl.DateTimeFormat('en-GB', {
  timeZone:'Asia/Shanghai', hour:'2-digit', minute:'2-digit', second:'2-digit', hourCycle:'h23'
});

function horizontal(longitude, latitude, obliquity, sidereal) {
  const sinE = Math.sin(obliquity), cosE = Math.cos(obliquity);
  const ra = Math.atan2(Math.sin(longitude)*cosE - Math.tan(latitude)*sinE, Math.cos(longitude));
  const dec = Math.asin(Math.sin(latitude)*cosE + Math.cos(latitude)*sinE*Math.sin(longitude));
  const hourAngle = sidereal-ra, cosD = Math.cos(dec), sinD = Math.sin(dec);
  const north = sinD*Math.cos(LAT*RAD) - cosD*Math.cos(hourAngle)*Math.sin(LAT*RAD);
  const up = sinD*Math.sin(LAT*RAD) + cosD*Math.cos(hourAngle)*Math.cos(LAT*RAD);
  const east = -cosD*Math.sin(hourAngle);
  return {altitude:Math.asin(clamp(up,-1,1))/RAD, azimuth:wrap(Math.atan2(east,north)/RAD,360),
    direction:{x:east,y:up,z:-north}};
}
function measure(weather, name, maxValue) {
  let v = weather?.[name+'_instant'] ?? weather?.[name];
  return typeof v==='number' && Number.isFinite(v) && v>=0 && v<=maxValue ? v : null;
}

// Clear-sky attenuation uses relative optical air mass. Typical shortwave-to-visible
// efficacies approximate illuminance when measured photometric data are unavailable.
export function getSolarState(epochMillis=Date.now(), weatherOrNull=null) {
  const days = epochMillis/86400000 - 10957.5; // Days after J2000.0, noon UTC.
  const centuries = days/36525;
  const meanLongitude = radians(wrap(280.46646+36000.76983*centuries,360));
  const anomaly = radians(wrap(357.52911+35999.05029*centuries,360));
  const center = radians((1.914602-.004817*centuries)*Math.sin(anomaly)
    + .019993*Math.sin(2*anomaly) + .000289*Math.sin(3*anomaly));
  const ascendingNode = radians(125.04-1934.136*centuries);
  const solarLongitude = meanLongitude+center-radians(.00569+.00478*Math.sin(ascendingNode));
  const obliquity = radians(23.43929111-.01300417*centuries+.00256*Math.cos(ascendingNode));
  const sidereal = radians(wrap(280.46061837 + 360.98564736629*days + LON, 360));
  const sun = horizontal(solarLongitude,0,obliquity,sidereal);
  // Principal lunar terms give the visible phase and diurnal path at map scale.
  const moonMean = radians(wrap(218.31645 + 13.17639648*days,360));
  const moonAnomaly = radians(wrap(134.9634 + 13.06499295*days,360));
  const argument = radians(wrap(93.2721+13.22935024*days,360));
  const elongation = radians(wrap(297.8502+12.19074912*days,360));
  const moonLongitude = moonMean + radians(6.289*Math.sin(moonAnomaly)
    +1.274*Math.sin(2*elongation-moonAnomaly)+.658*Math.sin(2*elongation)
    +.214*Math.sin(2*moonAnomaly)-.186*Math.sin(anomaly));
  const moonLatitude = radians(5.128*Math.sin(argument)+.28*Math.sin(moonAnomaly+argument)
    +.277*Math.sin(moonAnomaly-argument)+.173*Math.sin(2*elongation-argument));
  const moon = horizontal(moonLongitude,moonLatitude,obliquity,sidereal);
  const dot = sun.direction.x*moon.direction.x+sun.direction.y*moon.direction.y+sun.direction.z*moon.direction.z;
  const illuminated = (1-clamp(dot,-1,1))*.5;
  const weather = weatherOrNull?.current ?? weatherOrNull;
  const cc = measure(weather,'cloud_cover',100);
  const measuredDirect = measure(weather,'direct_normal_irradiance',1600);
  const measuredDiffuse = measure(weather,'diffuse_radiation',1500);
  const cloud = (cc ?? 0)/100;
  const alt = sun.altitude, sunUp = smooth(-.833,.08,alt);
  const zenith = 90-Math.max(0,alt);
  const airMass = 1/(Math.cos(radians(zenith))+.50572*Math.pow(96.07995-zenith,-1.6364));
  const sunlightFraction = Math.max(0,sun.direction.y);
  const extraterrestrial = 1361 * (1 + .033*Math.cos(anomaly));
  const clearDirect = extraterrestrial * Math.exp(Math.log(.7)*Math.pow(airMass,.678));
  const directIrradiance = sunUp * (measuredDirect ?? clearDirect*(1-.89*cloud**1.7));
  const clearDiffuse = 125*Math.sqrt(sunlightFraction);
  const cloudDiffuse = cloud*.25*clearDirect*sunlightFraction;
  const diffuseIrradiance = (measuredDiffuse ?? (clearDiffuse+cloudDiffuse)) * smooth(-.833,1,alt);
  // Twilight below the geometric horizon and urban skyglow are estimates.
  const twilightLux = 400*Math.exp(Math.min(0,alt)*.70)* (1-smooth(.5,6,alt));
  const moonLux = .28*Math.pow(illuminated,2.5) * Math.pow(Math.max(0,moon.direction.y),.38) * (1-.97*cloud);
  const skyglowLux = .08 + .045*cloud + .045*moonLux;
  const directNormalLux = 98*directIrradiance;
  const diffuseHorizontalLux = 125*diffuseIrradiance+twilightLux+skyglowLux;
  // An adapting eye/camera preserves the day/night difference. Maximum night gain is bounded.
  const keyLux = directNormalLux*(.48+.34*sunlightFraction) + diffuseHorizontalLux + .5*moonLux;
  const exposure = 3.25/(.62+Math.pow(Math.max(.001,keyLux),.989));
  const phase = alt>-.833 ? 'Day' : alt>-6 ? 'Civil twilight' : alt>-12 ? 'Nautical twilight'
    : alt>-18 ? 'Astronomical twilight' : 'Night';
  return {time:shenzhenTime.format(epochMillis),phase,altitude:alt,azimuth:sun.azimuth,
    sunDirection:sun.direction,moonDirection:moon.direction,moonAltitude:moon.altitude,moonFraction:illuminated,
    sidereal, directNormalLux,diffuseHorizontalLux,directIrradiance,diffuseIrradiance,moonLux,exposure,
    cloudCover:cc??0,weatherSource:[cc,measuredDirect,measuredDiffuse].some(v=>v!==null)
      ? (weather?.source || weatherOrNull?.source || 'Open-Meteo') : 'Clear-sky estimate',
    weatherSummary:weather?.summary || weatherOrNull?.summary || ''};
}

// Three's shader implements smoothstep(cos outer, cos inner, cos theta).
// Its integral over solid angle is 2π [1 − (cos outer + cos inner)/2].
function optics(flux, peak) {
  const penumbra = .25, solidAngle = flux/peak;
  let lo=0, hi=Math.PI/2;
  for(let i=0;i<44;i++) {
    const a=(lo+hi)/2;
    const omega=TAU*(1-(Math.cos(a)+Math.cos(a*(1-penumbra)))/2);
    if(omega<solidAngle)lo=a;else hi=a;
  }
  const angle=(hi+lo)/2;
  return Object.freeze({lumens:flux,candela:peak,angle,penumbra,outerCos:Math.cos(angle),
    innerCos:Math.cos(angle*(1-penumbra)),solidAngle});
}
export const TORCH_PROFILES = Object.freeze({wide:optics(500,300),spot:optics(50,100),flicker:optics(100,100)});
export const FLIGHT_SEARCHLIGHT = optics(1000,2000);
// Lift the displayed contrast of the flight beam on distant sunlit surfaces.
// Apply this to its direct-light sample before the normal and shadow tests,
// retaining the light's cone, occlusion and inverse-square falloff at long range.
const flightBeamDisplay = `
  #include <lights_pars_begin>
  #if NUM_SPOT_LIGHTS > 0
    uniform vec3 flightOrigin;
    uniform float flightContrast;
    void flightSpotInfo(const in SpotLight spot, const in vec3 p, out IncidentLight light){
      getSpotLightInfo(spot,p,light);
      if(flightContrast>0. && light.visible){
        vec3 offset=spot.position-(viewMatrix*vec4(flightOrigin,1.)).xyz;
        if(dot(offset,offset)<.0001){
          vec3 v=spot.position-p;
          float d2=dot(v,v);
          light.color*=1.+flightContrast*smoothstep(9.,144.,d2)*d2/(1.+d2/3600.);
        }
      }
    }
    #define getSpotLightInfo flightSpotInfo
  #endif`;
const searchlightPreferenceKey='hogwarts.flight.searchlight.v1';
const daylightPreferenceKey='hogwarts.daylight.v1';
const hour=3_600_000,dayLength=24*hour;

// Choose the calendar date in Shenzhen before converting its noon to UTC.
function shenzhenNoon(epochMillis) {
  return Math.floor((epochMillis+8*hour)/dayLength)*dayLength+4*hour;
}
function loadSearchlightPreference() {
  try {return globalThis.localStorage?.getItem(searchlightPreferenceKey)!=='off';}
  catch {return true;}
}
function hashUnit(index,salt) {
  let x=((index|0)^salt^0x48574754)>>>0;
  x=Math.imul(x^(x>>>16),0x7feb352d);
  x=Math.imul(x^(x>>>15),0x846ca68b);
  return ((x^(x>>>16))>>>0)/4294967295;
}
function knot(i) { return i*1000 + (hashUnit(i,0x6247)-.5)*230; }
export function torchGain(profile,epochMillis) {
  if(profile!=='flicker')return 1;
  let i=Math.floor(epochMillis/1000);
  if(epochMillis<knot(i))i--;
  else if(epochMillis>=knot(i+1))i++;
  const t=smooth(knot(i),knot(i+1),epochMillis);
  return .25+1.5*mix(hashUnit(i,0x5ca1),hashUnit(i+1,0x5ca1),t);
}
const skyVertex = `
varying vec3 ray;
void main() {
  ray=position;
  vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.0);
  gl_Position=clip.xyww;
}`;
const skyFragment = `
#include <common>
varying vec3 ray;
uniform sampler2D skyPhoto;
uniform vec3 sunDir, moonDir;
uniform float solarLux, skyLux, cloudiness, day, dusk, night, solarAltitude, lunarAltitude, sidereal;
uniform float cloudTurn, skyCeiling;
const float tau = 6.28318530718;
// Positions, V magnitudes and B-V indices from Hoffleit & Warren's
// Bright Star Catalogue, 5th revised edition (1991), CDS V/50.
uniform sampler2D starAtlas;

vec3 catalogueStars(vec3 d, float clouds, float pixelAngle) {
  const float lat=.393451007;
  float meridian=d.y*cos(lat)+d.z*sin(lat);
  float s=sin(sidereal), c=cos(sidereal);
  vec3 equatorial=vec3(c*meridian-s*d.x, d.y*sin(lat)-d.z*cos(lat), s*meridian+c*d.x);

  // Cubical charts keep polar stars circular and avoid an RA-wrap seam.
  // Adjacent charts/bins include a small overlap for antialiasing.
  vec3 axes=abs(equatorial);
  float face;
  vec2 uv;
  if(axes.x>=axes.y && axes.x>=axes.z) {
    face=equatorial.x>=0.?0.:1.; uv=equatorial.zy/axes.x;
  } else if(axes.y>=axes.z) {
    face=equatorial.y>=0.?2.:3.; uv=equatorial.xz/axes.y;
  } else {
    face=equatorial.z>=0.?4.:5.; uv=equatorial.xy/axes.z;
  }
  vec2 cell=min(floor((uv+1.)*16.),vec2(31.));
  vec2 firstTexel=vec2(2.*(face*32.+cell.x)+.5,cell.y+.5);
  const vec2 atlasSize=vec2(384.,416.);
  vec3 sight=normalize(vec3(uv,1.));

  // Extra optical path through the humid low sky, urban limiting magnitude,
  // local cloud occlusion, twilight and the Moon's wash around its direction.
  float altitude=max(0.,d.y);
  float airMass=1./max(.035,altitude+.025*(1.-altitude));
  float extinction=.18+.31*(airMass-1.);
  float lunarPhase=.5*(1.-dot(moonDir,sunDir));
  float lunarGlow=pow(max(0.,lunarPhase),1.7)*smoothstep(-.015,.35,moonDir.y);
  float nearMoon=pow(max(0.,dot(moonDir,d)),10.);
  float twilight=smoothstep(-13.,-4.,solarAltitude);
  float limitingMag=4.76-1.1*lunarGlow-1.85*lunarGlow*nearMoon-3.6*twilight-.45*cloudiness;
  float transmission=night*(1.-clouds)*(1.-clouds)*(1.-smoothstep(.74,1.,cloudiness));
  transmission*=smoothstep(.005,.13,altitude)*(1.-.30*lunarGlow-.48*lunarGlow*nearMoon);
  if(transmission<.001) return vec3(0.);

  vec3 sum=vec3(0.);
  for(int layer=0;layer<13;layer++) {
    vec2 texel=firstTexel+vec2(0.,32.*float(layer));
    vec3 b=floor(255.*texture2D(starAtlas,(texel+vec2(1.,0.))/atlasSize).rgb+.5);
    if(b.g<.5) break;
    float mag=-1.6+6.4*(b.g-1.)/254.+extinction;
    // Entries are sorted brightest first. All still fainter candidates
    // disappear into the same local background.
    if(mag>=limitingMag+.40) break;
    vec3 a=floor(255.*texture2D(starAtlas,texel/atlasSize).rgb+.5);
    vec2 center=2.12*(256.*a.rb+vec2(a.g,b.r))/65535.-1.06;
    vec3 difference=sight-normalize(vec3(center,1.));
    float distance2=dot(difference,difference);
    float bright=1.-smoothstep(.1,2.8,mag);
    float opticalSigma=.00029+.00010*bright;
    // Convolve the angular point-spread function with a screen-space
    // low-pass kernel. Subpixel stars move continuously across pixels.
    float sigma2=opticalSigma*opticalSigma+.30*pixelAngle*pixelAngle;
    if(distance2>29.*sigma2) continue;
    float r2=distance2/sigma2;
    float profile=exp(-.5*r2)+.022*bright*exp(-.145*r2);
    float flux=exp2(-1.32877124*mag);
    float peak=.102*flux/(1.+.32*flux);
    float bv=-.4+2.4*b.b/255.;
    vec3 tint=mix(vec3(.91,.97,1.13),vec3(1.18,.97,.79),smoothstep(-.20,1.55,bv));
    tint=mix(vec3(1.),tint,.22+.58*bright);
    sum+=tint*peak*profile*(1.-smoothstep(limitingMag-.60,limitingMag+.40,mag));
  }
  return sum*transmission;
}
void main() {
  vec3 d=normalize(ray);
  float y=clamp(d.y,0.0,1.0);
  float h=pow(y,.42);
  float a=atan(d.z,d.x);
  vec2 envUV=vec2(fract(a/tau+.5+cloudTurn),asin(clamp(d.y,-1.,1.))/3.14159+.5);
  vec3 sampled=texture2D(skyPhoto,envUV).rgb;
  float neutrality=min(sampled.r,sampled.g)/max(.025,sampled.b);
  float textureCloud=smoothstep(.36,.91,neutrality)*smoothstep(.036,.48,dot(sampled,vec3(.24,.66,.10)));
  float cover=clamp(cloudiness,0.,1.);
  float clouds=smoothstep(mix(.92,.035,cover),mix(1.15,.63,cover),textureCloud)*smoothstep(-.015,.08,d.y);
  float overcast=smoothstep(.72,.99,cover);
  clouds=mix(clouds,.74+.26*textureCloud,overcast);
  vec3 daySky=mix(vec3(1.48,1.65,1.73),vec3(.20,.53,1.30),h);
  daySky=mix(daySky,vec3(1.92,1.93,1.95)*(.70+.30*textureCloud), clouds*.84);
  vec3 twilightSky=mix(vec3(1.4,.83,.57),vec3(.11,.25,.65),h);
  float warm=pow(max(dot(sunDir,d),0.0),6.0);
  twilightSky+=vec3(1.4,.30,.06)*warm*(1.-h);
  vec3 bluish=mix(vec3(.29,.45,.70),vec3(.085,.16,.34),h);
  vec3 tint=mix(bluish,twilightSky,dusk);
  tint=mix(tint,daySky,day);
  vec3 rgb=tint*(skyLux/3.14159);
  // Smooth glow is centered at the current astronomical position, not the photo's exposure hotspot.
  float sep=clamp(dot(sunDir,d),-1.,1.);
  float solarDisc=smoothstep(cos(.0053),cos(.0041),sep);
  vec3 sunTint=mix(vec3(1.0,.33,.095),vec3(1.0,.90,.68),smoothstep(-1.,28.,solarAltitude));
  rgb+=sunTint*solarLux*(.072*pow(max(sep,0.),28.)+.31*pow(max(sep,0.),860.)+70.*solarDisc)*(1.-.96*clouds);
  // Evaluate derivatives in uniform control flow, including at the horizon.
  vec3 dx=dFdx(d), dy=dFdy(d);
  float pixelAngle=clamp(sqrt(.5*(dot(dx,dx)+dot(dy,dy))),.000035,.0058);
  if(night>0. && d.y>0.) rgb+=catalogueStars(d,clouds,pixelAngle);
  vec3 mRight=normalize(cross(moonDir,vec3(0.,1.,.001)));
  vec3 mUp=normalize(cross(mRight,moonDir));
  vec2 uvMoon=vec2(dot(d,mRight),dot(d,mUp))/.00465;
  float ds=dot(uvMoon,uvMoon), moonDisk=(1.-smoothstep(.80,1.20,ds))*step(.9,dot(d,moonDir));
  vec3 face=mRight*uvMoon.x+mUp*uvMoon.y-moonDir*sqrt(max(0.,1.-ds));
  float moonLight=max(0.,dot(face,sunDir));
  rgb+=vec3(.88,.90,1.)*(.035+3600.*moonLight)*moonDisk*(1.-clouds)*smoothstep(-.8,.6,lunarAltitude);
  gl_FragColor=vec4(min(max(rgb,vec3(0.)),vec3(skyCeiling)),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function normalizedTint(color,r,g,b) {
  return color.setRGB(r,g,b).multiplyScalar(1/(r*.2126+g*.7152+b*.0722));
}
export class ShenzhenLighting {
  constructor(scene,camera,renderer,skyTexture) {
    this.scene=scene;this.camera=camera;this.renderer=renderer;
    this.torchOn=true;this.torchProfile='wide';
    this.sunInterval=750;this.lampInterval=0;this.lastLamp=0;
    this.meterIn=0;this.meterLux=0;this.eyeExposure=null;this.meterRay=new THREE.Vector3();
    this.surroundExposure={value:0};this.handheldHighlights={value:0};this.outdoorMaterials=new WeakSet();
    this.flightOrigin={value:new THREE.Vector3()};this.flightContrast={value:0};
    this.torchOutput={lumens:0,candela:0};
    this.weather=null;this.lastSecond=NaN;this.lastShadow=0;this.lake=null;
    this.searchlightEnabled=loadSearchlightPreference();this.flying=false;
    this.lightMode=false;
    try {this.lightMode=globalThis.localStorage?.getItem(daylightPreferenceKey)==='on';} catch {}
    skyTexture.mapping=THREE.EquirectangularReflectionMapping;skyTexture.colorSpace=THREE.SRGBColorSpace;
    this.skyTexture=skyTexture;
    scene.environment=skyTexture;scene.background=null;
    this.hemi=new THREE.HemisphereLight(0xffffff,0xffffff,1);scene.add(this.hemi);
    this.sun=new THREE.DirectionalLight(0xffffff,1);this.sun.name='Sun or moon · Shenzhen';
    this.sun.castShadow=true;this.sun.shadow.mapSize.set(3072,3072);
    Object.assign(this.sun.shadow.camera,{left:-490,right:490,top:490,bottom:-490,near:.5,far:1900});
    this.sun.shadow.camera.updateProjectionMatrix();this.sun.shadow.bias=-.00012;this.sun.shadow.normalBias=.08;
    this.sun.shadow.autoUpdate=false;
    this.sun.target.position.set(0,55,-30);scene.add(this.sun,this.sun.target);
    if(!camera.parent)scene.add(camera);
    this.spot=new THREE.SpotLight(0xffffff,0,0,TORCH_PROFILES.wide.angle,.25,2);
    this.spot.name='Hand torch';normalizedTint(this.spot.color,1.08,1,.88);
    this.spot.position.set(.105,-.13,-.18);this.spot.target.position.set(.03,-.17,-9.0);
    this.spot.castShadow=true;this.spot.shadow.mapSize.set(1024,1024);
    this.spot.shadow.camera.near=.08;this.spot.shadow.camera.far=120;
    this.spot.shadow.normalBias=.013;this.spot.shadow.bias=-.00008;
    camera.add(this.spot,this.spot.target);
    this.searchlight=new THREE.SpotLight(0xffffff,0,0,FLIGHT_SEARCHLIGHT.angle,FLIGHT_SEARCHLIGHT.penumbra,2);
    this.searchlight.name='Flight searchlight';
    // Fly can pass through walls. Keep the beam on the eye side of every
    // surface that survives the camera's near clip.
    this.searchlight.position.set(0,0,0);this.searchlight.target.position.set(0,0,-20);
    this.searchlight.castShadow=true;this.searchlight.shadow.mapSize.set(1024,1024);
    this.searchlight.shadow.camera.near=Math.min(.05,camera.near*.5);this.searchlight.shadow.camera.far=820;
    this.searchlight.shadow.bias=-.00005;this.searchlight.shadow.normalBias=.013;
    this.searchlight.shadow.autoUpdate=false;
    camera.add(this.searchlight,this.searchlight.target);
    renderer.shadowMap.autoUpdate=true;
    const uniforms={skyPhoto:{value:skyTexture},sunDir:{value:new THREE.Vector3()},moonDir:{value:new THREE.Vector3()}};
    const stars=new THREE.TextureLoader().load(new URL('./assets/shenzhen-stars.png',import.meta.url).href);
    stars.colorSpace=THREE.NoColorSpace;stars.minFilter=stars.magFilter=THREE.NearestFilter;
    stars.generateMipmaps=false;stars.flipY=false;uniforms.starAtlas={value:stars};
    for(const name of ['solarLux','skyLux','cloudiness','day','dusk','night','solarAltitude','lunarAltitude','sidereal','cloudTurn','skyCeiling'])uniforms[name]={value:0};
    this.sky=new THREE.Mesh(new THREE.SphereGeometry(1,48,26),new THREE.ShaderMaterial({
      uniforms,vertexShader:skyVertex,fragmentShader:skyFragment,side:THREE.BackSide,
      depthWrite:false,depthTest:true,depthFunc:THREE.LessEqualDepth,toneMapped:true
    }));
    // The sky vertex shader sits at the far plane. Draw it after opaque
    // geometry so covered fragments skip the atmosphere and star shader.
    this.sky.name='Shenzhen firmament';this.sky.frustumCulled=false;this.sky.renderOrder=10000;
    this.sky.onBeforeRender=r=>{uniforms.skyCeiling.value=r.getRenderTarget()?60000:1e8;};
    scene.add(this.sky);
    this.status=getSolarState(Date.now());
  }
  setWeather(currentOrNull) {
    this.weather=currentOrNull??null;
    if(!this.lightMode)this.lastSecond=NaN;
  }
  setLightMode(enabled) {
    if(this.lightMode===enabled)return;
    this.lightMode=enabled;
    this.lastSecond=NaN;this.lastShadow=0;
    this.meterIn=0;this.meterLux=0;this.eyeExposure=null;
    try {globalThis.localStorage?.setItem(daylightPreferenceKey,enabled?'on':'off');} catch {}
  }
  registerOutdoorMaterials(root,moving=false){
    root.traverse(object=>{
      if(!object.material)return;
      for(const mat of Array.isArray(object.material)?object.material:[object.material]){
        if(this.outdoorMaterials.has(mat))continue;
        this.outdoorMaterials.add(mat);
        const previous=mat.onBeforeCompile;
        mat.onBeforeCompile=(shader,renderer)=>{
          previous.call(mat,shader,renderer);
          shader.uniforms.flightOrigin=this.flightOrigin;
          shader.uniforms.flightContrast=this.flightContrast;
          shader.fragmentShader=shader.fragmentShader.replace('#include <lights_pars_begin>',flightBeamDisplay);
          shader.uniforms.surroundExposure=this.surroundExposure;
          if(moving)shader.uniforms.handheldHighlights=this.handheldHighlights;
          shader.fragmentShader=(moving?'uniform float handheldHighlights;\n':'')+'uniform float surroundExposure;\n'+shader.fragmentShader.replace('#include <tonemapping_fragment>',`
            #ifdef TONE_MAPPING
              // Keep low-light detail while the eye adapts to the bright patch under a handheld lamp.
              float Y=max(0.,dot(gl_FragColor.rgb,vec3(.2126,.7152,.0722)));
              float surround=max(toneMappingExposure,surroundExposure);
              float lift=max(0.,surround-toneMappingExposure)/(1.+Y*surround/.031);
              float gain=1.+lift/max(.000001,toneMappingExposure);
              ${moving?`// Roll off just the bright reflected patch on the moving subject.
              // A single ball or carriage window must not set the EV for the whole sky.
              float excess=max(0.,Y*gain*toneMappingExposure-.20);
              gain/=1.+handheldHighlights*excess;`:''}
              gl_FragColor.rgb=toneMapping(gl_FragColor.rgb*gain);
            #endif`);
        };
        const cacheKey=mat.customProgramCacheKey();
        mat.customProgramCacheKey=()=>cacheKey+(moving?'|moving-eye':'|surround-eye');
        mat.needsUpdate=true;
      }
    });
  }
  adaptOutside(simulation,mode,dt) {
    const base=this.status.exposure,peak=this.spot.intensity+this.searchlight.intensity;
    this.handheldHighlights.value=peak?smooth(.04,.8,base)*1.25:0;
    if(mode==='orbit'||!peak)this.meterLux=0;
    else if((this.meterIn-=dt)<=0){
      this.meterIn=.13;this.meterLux=0;
      // Meter the surroundings. A ball crossing the beam or a passing carriage
      // changes its own reflected light, not the exposure of the whole platform.
      let bright=0;
      for(const [x,y,w] of [[0,0,.4],[-.14,0,.15],[.14,0,.15],[0,-.12,.15],[0,.12,.15]]){
        this.meterRay.set(x,y,-1).normalize().applyQuaternion(this.camera.quaternion);
        const lux=peak*simulation.litSurface(this.camera.position,this.meterRay);
        this.meterLux+=w*lux;bright=Math.max(bright,lux);
      }
      this.meterLux=Math.max(this.meterLux,.82*bright);
    }
    const target=base/Math.pow(1+.42*this.meterLux*base,.86);
    const previous=this.eyeExposure??target;
    this.eyeExposure=Math.exp(THREE.MathUtils.damp(Math.log(previous),Math.log(target),target<previous?4:1.9,dt));
    this.surroundExposure.value=.77*base+.23*this.eyeExposure;
    this.renderer.toneMappingExposure=this.eyeExposure;
  }
  selectTorch(profile) {
    if(!Object.hasOwn(TORCH_PROFILES,profile))return;
    this.torchProfile=profile;this.torchOn=true;
    this.spot.shadow.needsUpdate=true;
  }
  toggleTorch() {
    this.torchOn=!this.torchOn;
    return this.torchOn;
  }
  toggleSearchlight() {
    this.searchlightEnabled=!this.searchlightEnabled;
    try {globalThis.localStorage?.setItem(searchlightPreferenceKey,this.searchlightEnabled?'on':'off');}
    catch {}
    this.updateSearchlight(this.flying);
    return this.searchlightEnabled;
  }
  updateSearchlight(flying) {
    this.flying=flying;
    const active=flying&&this.searchlightEnabled;
    this.flightOrigin.value.setFromMatrixPosition(this.camera.matrixWorld);
    const daylight=this.status.diffuseHorizontalLux;
    this.flightContrast.value=active?smooth(5,55,daylight)*(.48*daylight+.075*this.status.directNormalLux)/FLIGHT_SEARCHLIGHT.candela:0;
    this.searchlight.intensity=active?FLIGHT_SEARCHLIGHT.candela:0;
    // Keep both lamp slots in the compiled material on either side of a V
    // switch. A zero-intensity beam contributes no light or shadow updates.
    this.searchlight.shadow.autoUpdate=false;
    this.searchlight.shadow.needsUpdate=active;
  }
  update(epochMillis=Date.now(),mode='orbit',lake=null) {
    if(lake && lake!==this.lake){this.lake=lake;this.lastSecond=NaN;}
    const skyTime=this.lightMode?shenzhenNoon(epochMillis):epochMillis;
    const second=Math.floor(skyTime/1000);
    if(second!==this.lastSecond) {
      this.lastSecond=second;
      const s=this.status=getSolarState(skyTime,this.lightMode?null:this.weather);
      const alt=s.altitude;
      const tint=smooth(-1,33,alt),day=smooth(-1.1,9,alt),night=1-smooth(-12,-3,alt);
      const lunarLight=s.directNormalLux<.003 && s.moonLux>.0003;
      const direction=lunarLight?s.moonDirection:s.sunDirection;
      this.sun.position.copy(direction).multiplyScalar(820).add(this.sun.target.position);
      // Even an overcast sky is brighter towards the sun. Redistribute part of
      // the diffuse sky into the key so recessed windows still read as recesses.
      const keyFill=smooth(0,4,alt)*Math.max(0,.52*s.diffuseHorizontalLux-.30*s.directNormalLux);
      this.sun.intensity=lunarLight?s.moonLux:s.directNormalLux+keyFill;
      if(lunarLight)normalizedTint(this.sun.color,.80,.91,1.22);
      else {
        const warmth=mix(tint,.91,keyFill/Math.max(1,this.sun.intensity));
        normalizedTint(this.sun.color,1,mix(.42,.94,warmth),mix(.21,.80,warmth));
      }
      this.hemi.intensity=s.diffuseHorizontalLux-.62*keyFill;
      normalizedTint(this.hemi.color,mix(.46,.78,day),mix(.66,.94,day),mix(1.15,1.08,day));
      this.hemi.groundColor.setRGB(.24,.23,.21);
      this.renderer.toneMappingExposure=s.exposure;
      this.scene.environmentIntensity=day*s.diffuseHorizontalLux*.10;
      const turn=.594-(Math.atan2(s.sunDirection.z,s.sunDirection.x)/TAU+.5);
      this.scene.environmentRotation.y=turn*TAU;
      const u=this.sky.material.uniforms;
      u.sunDir.value.copy(s.sunDirection);u.moonDir.value.copy(s.moonDirection);
      u.solarLux.value=s.directNormalLux;u.skyLux.value=s.diffuseHorizontalLux;
      u.cloudiness.value=s.cloudCover/100;u.day.value=day;u.dusk.value=smooth(-11,-1,alt)*(1-day);
      u.night.value=night;u.solarAltitude.value=alt;u.lunarAltitude.value=s.moonAltitude;
      u.sidereal.value=s.sidereal;u.cloudTurn.value=turn;
      if(this.scene.fog) {
        const haze=this.scene.fog.color;
        haze.setHex(0x12202e).lerp(new THREE.Color(0xb0a3a5),smooth(-11,-1,alt));
        haze.lerp(new THREE.Color(0x9cbad4),day);
        this.scene.fog.density=mix(.00083,.00044,smooth(-5,4,alt))+.00007*s.cloudCover/100;
      }
      if(this.lake) {
        const w=this.lake.material.uniforms;
        w.sunDirection.value.copy(direction);w.sunColor.value.copy(this.sun.color).multiplyScalar(this.sun.intensity);
        w.waterAmbient.value=s.diffuseHorizontalLux;
      }
    }
    // Refresh scenery shadows as the train travels, with a smaller cadence onboard.
    const shadowPeriod=mode==='ride'?this.sunInterval*.4:this.sunInterval;
    if(this.sun.castShadow && this.sun.intensity>.001 && (!this.lastShadow || Math.abs(epochMillis-this.lastShadow)>shadowPeriod)) {
      this.sun.shadow.needsUpdate=true;this.lastShadow=epochMillis;
    }
    const profile=TORCH_PROFILES[this.torchProfile];
    const enabled=this.torchOn&&mode!=='orbit';
    const gain=enabled?torchGain(this.torchProfile,epochMillis):0;
    this.torchOutput.lumens=profile.lumens*gain;this.torchOutput.candela=profile.candela*gain;
    const spot=this.spot;
    spot.intensity=this.torchOutput.candela;spot.angle=profile.angle;
    const refresh=enabled!==this.lastTorchOn||this.flying!==(mode==='fly')||
      Math.abs(epochMillis-this.lastLamp)>=this.lampInterval;
    spot.shadow.autoUpdate=false;spot.shadow.needsUpdate=enabled&&refresh;
    this.updateSearchlight(mode==='fly');
    this.searchlight.shadow.needsUpdate=this.searchlight.shadow.needsUpdate&&refresh;
    if(refresh)this.lastLamp=epochMillis;
    this.lastTorchOn=enabled;
  }
}
