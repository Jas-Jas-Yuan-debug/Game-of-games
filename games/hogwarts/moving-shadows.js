import { THREE } from './vendor.js';

// Keep cached shadow maps in step with moving geometry. A partial contact-ray
// pass must cover both the old silhouette and the new one, plus the ray reach.
export class MovingShadows {
  constructor() {
    this.clip=new THREE.Matrix4();this.frustum=new THREE.Frustum();
    this.sphere=new THREE.Sphere();this.view=new THREE.Vector3();
    this.lampPosition=new THREE.Vector3();this.axis=new THREE.Vector3();this.delta=new THREE.Vector3();
    this.lastArea=new THREE.Box2();this.area=new THREE.Box2();this.dirtyArea=new THREE.Box2();
    this.lit=false;this.sunCaster=false;
  }
  begin(camera,lighting,rays) {
    this.camera=camera;this.reach=rays.profile?.reach||0;
    this.clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.clip,camera.coordinateSystem,camera.reversedDepth);
    this.lastArea.copy(this.area);this.area.makeEmpty();
    this.wasLit=this.lit;this.wasSunCaster=this.sunCaster;this.lit=this.sunCaster=false;
    this.sunFrustum=lighting.sun.shadow.map?lighting.sun.shadow.getFrustum():null;
    // Both lights are fixed to the camera. Enclose their complete beams and
    // mounting offsets, including their small differences in aim.
    this.lampPosition.setFromMatrixPosition(camera.matrixWorld);
    this.axis.set(0,0,-1).transformDirection(camera.matrixWorld);
    this.far=0;this.beam=0;
    for(const lamp of [lighting.spot,lighting.searchlight])if(lamp.intensity>0){
      this.far=Math.max(this.far,lamp.shadow.camera.far);
      this.beam=Math.max(this.beam,Math.tan(lamp.angle+.025));
    }
  }
  include(center,radius,trackDistantShadow=false) {
    const camera=this.camera,delta=this.delta.copy(center).sub(this.lampPosition);
    const distance2=delta.lengthSq(),axial=delta.dot(this.axis);
    if(this.far && axial>=-radius-.3 && axial<=this.far+radius+.3){
      const width=this.beam*Math.max(0,axial)+(radius+.3)*Math.sqrt(1+this.beam*this.beam);
      if(distance2-axial*axial<=width*width)this.lit=true;
    }
    this.sphere.center.copy(center);this.sphere.radius=radius+Math.max(3.2,this.reach);
    if(!this.frustum.intersectsSphere(this.sphere))return;
    if((trackDistantShadow || distance2<(28+radius)**2) &&
        (!this.sunFrustum || this.sunFrustum.intersectsSphere(this.sphere)))this.sunCaster=true;
    if(!this.reach)return;
    const v=this.view.copy(center).applyMatrix4(camera.matrixWorldInverse),s=this.sphere.radius;
    const near=-v.z-s,far=-v.z+s,b=this.area;
    if(near<=camera.near){b.min.set(-1,-1);b.max.set(1,1);return;}
    const e=camera.projectionMatrix.elements;
    const left=v.x-s,right=v.x+s,bottom=v.y-s,top=v.y+s;
    b.min.x=Math.min(b.min.x,e[0]*left/(left<0?near:far)-e[8]);
    b.max.x=Math.max(b.max.x,e[0]*right/(right>0?near:far)-e[8]);
    b.min.y=Math.min(b.min.y,e[5]*bottom/(bottom<0?near:far)-e[9]);
    b.max.y=Math.max(b.max.y,e[5]*top/(top>0?near:far)-e[9]);
  }
  finish(lighting) {
    if(this.lit||this.wasLit){
      for(const lamp of [lighting.spot,lighting.searchlight])
        if(lamp.intensity>0 && lamp.castShadow)lamp.shadow.needsUpdate=true;
    }
    const sun=lighting.sun;
    if((this.sunCaster||this.wasSunCaster) && sun.visible && sun.castShadow && sun.intensity>.001)sun.shadow.needsUpdate=true;
    return this.dirtyArea.copy(this.area).union(this.lastArea);
  }
}
