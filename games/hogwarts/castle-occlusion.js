import {THREE} from './vendor.js';
import {castleOccluders} from './castle-occluders.js';

const LIMIT=8;

function opaque(mesh) {
  const m=mesh.material,g=mesh.geometry;
  return mesh.isMesh && !mesh.isSkinnedMesh && !mesh.isInstancedMesh && !mesh.morphTargetInfluences &&
    m?.isMeshStandardMaterial && m.visible && m.side===THREE.DoubleSide && !m.transparent && m.opacity===1 &&
    !m.transmission && !m.alphaTest && !m.alphaHash && !m.displacementMap && !m.wireframe &&
    m.colorWrite && m.depthTest && m.depthWrite && !m.clippingPlanes?.length && !m.stencilWrite &&
    g?.index && g.attributes.position && !g.groups.length && g.drawRange.start===0 && g.drawRange.count>=g.index.count;
}

function patch(geometry, first, second) {
  const p=geometry.attributes.position,ix=geometry.index;
  const face=at=>[0,1,2].map(i=>new THREE.Vector3().fromBufferAttribute(p,ix.getX(at*3+i)));
  if(first<0||first*3+2>=ix.count)return null;
  const points=face(first);
  if(second>=0&&second*3+2<ix.count) {
    const other=face(second);
    for(let i=0;i<3;i++) {
      const j=(i+1)%3;
      // Only join triangles that actually share opposite, exactly matching
      // edges in the live position buffer, including across texture seams.
      const k=other.findIndex(v=>v.equals(points[j]));
      if(k>=0&&other[(k+1)%3].equals(points[i])){
        const outer=other[(k+2)%3];
        if(!points.some(v=>v.equals(outer))) {
          points.splice(j===0?points.length:j,0,outer);
          // Number of vertices may change, so keep the original diagonal explicit.
          return makePatch(points,[face(first),other]);
        }
      }
    }
  }
  return makePatch(points,[points]);
}

function makePatch(points,faces) {
  return {points,faces,world:points.map(()=>new THREE.Vector3()),planes:faces.map(()=>new THREE.Plane()),
    faceIndices:faces.map(f=>f.map(p=>points.findIndex(q=>q.equals(p)))),bounds:new THREE.Sphere(),area:0,score:0};
}

function visibleIn(mesh,camera,scene){
  if(!camera.layers.test(mesh.layers))return false;
  for(let p=mesh;p;p=p.parent){
    if(!p.visible)return false;
    if(p===scene)return true;
  }
  return false;
}

function preparePatch(p,matrix,cross,edge){
  for(let i=0;i<p.points.length;i++)p.world[i].copy(p.points[i]).applyMatrix4(matrix);
  p.bounds.setFromPoints(p.world);p.area=0;
  for(let i=0;i<p.faceIndices.length;i++){
    const [a,b,c]=p.faceIndices[i].map(j=>p.world[j]);
    p.area+=.5*cross.subVectors(b,a).cross(edge.subVectors(c,a)).length();
    p.planes[i].setFromCoplanarPoints(a,b,c);
  }
}

function packedPlane(n,c) {
  return [n.x,n.y,n.z,c];
}

/** Conservative occlusion of world-space boxes in one ordinary perspective color pass.
 *  Only nominate an occluder's original geometry when it is actually drawn in that pass.
 *  Secondary cameras retain their own visibility. An offscreen source may still cast a shadow.
 */
export function createCastleOcclusion(roots, data=castleOccluders) {
  const sources=[],known=new WeakSet();
  for(const root of roots)root.traverse(mesh=>{
    const pairs=data[mesh.name];if(!pairs||!opaque(mesh)||known.has(mesh))return;
    const g=mesh.geometry,p=g.attributes.position,patches=[];
    for(let i=0;i<pairs.length;i+=2){
      const piece=patch(g,pairs[i],pairs[i+1]);if(piece){piece.mesh=mesh;patches.push(piece);}
    }
    known.add(mesh);
    sources.push({mesh,g,p,ix:g.index,ixVersion:g.index.version,pVersion:(p.data||p).version,
      matrix:null,patches});
  });
  const eye=new THREE.Vector3(),cross=new THREE.Vector3(),edge=new THREE.Vector3(),other=new THREE.Vector3();
  const view=new THREE.Frustum(),projection=new THREE.Matrix4(),ranked=[],cones=[],active=new Set();
  function update(camera,scene,canUseOriginal) {
    ranked.length=cones.length=0;active.clear();
    if(!camera.isPerspectiveCamera||camera.isArrayCamera||scene.overrideMaterial)return 0;
    const m=camera.projectionMatrix.elements;
    if(m[2]!==0||m[6]!==0||m[3]!==0||m[7]!==0||m[11]!==-1||m[15]!==0)return 0;
    const near=camera.near;
    const corner=Math.hypot(1,(1+Math.abs(m[8]))/Math.abs(m[0]),(1+Math.abs(m[9]))/Math.abs(m[5]));
    const nearGuard=near*corner+.075;
    eye.setFromMatrixPosition(camera.matrixWorld);
    view.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for(const s of sources){
      const o=s.mesh,g=o.geometry;
      if(!opaque(o)||g!==s.g||g.index!==s.ix||g.index.version!==s.ixVersion||g.attributes.position!==s.p||
        (s.p.data||s.p).version!==s.pVersion||!visibleIn(o,camera,scene)||(canUseOriginal&&!canUseOriginal(o)))continue;
      if(!s.matrix?.equals(o.matrixWorld)){
        if(s.matrix)s.matrix.copy(o.matrixWorld);else s.matrix=o.matrixWorld.clone();
        for(const p of s.patches)preparePatch(p,s.matrix,cross,edge);
      }
      for(const p of s.patches){
        const sphere=p.bounds,dist=eye.distanceTo(sphere.center);
        if(dist-sphere.radius>155||!view.intersectsSphere(sphere))continue;
        const side=p.planes[0].distanceToPoint(eye);
        if(Math.abs(side)<nearGuard||p.planes.some(plane=>plane.distanceToPoint(eye)*Math.sign(side)<nearGuard))continue;
        p.score=p.area*Math.abs(side)/Math.max(.001,dist*dist*dist);
        if(p.score>.012)ranked.push(p);
      }
    }
    ranked.sort((a,b)=>b.score-a.score);
    for(const p of ranked){
      const v=p.world,planes=[];
      // For an adjacent pair, the projected perimeter must be convex from this eye.
      // Each cone side must enclose BOTH other corners. This also rejects edge-on faces.
      for(let i=0;i<v.length;i++){
        const j=(i+1)%v.length;
        cross.subVectors(v[i],eye).cross(edge.subVectors(v[j],eye)).normalize();
        let sign=0,ok=true;
        for(let k=0;k<v.length;k++)if(k!==i&&k!==j){
          const d=cross.dot(other.subVectors(v[k],eye));
          if(Math.abs(d)<.0001||(sign&&Math.sign(d)!==sign)){ok=false;break;}
          sign=Math.sign(d);
        }
        if(!ok)break;
        cross.multiplyScalar(sign);
        planes.push(packedPlane(cross,-cross.dot(eye)));
      }
      if(planes.length!==v.length)continue;
      // Two depth quanta even in a 16-bit target. Near-camera clipping and co-depth
      // decals never turn a portal edge into a blocker.
      const far=eye.distanceTo(p.bounds.center)+p.bounds.radius,t=2/(65535*near);
      if(t*far>=.75)continue;
      const depthMargin=.06+corner*t*far*far/(1-t*far);
      for(const face of p.planes){
        const sign=face.distanceToPoint(eye)>0?-1:1;
        cross.copy(face.normal).multiplyScalar(sign);
        planes.push(packedPlane(cross,sign*face.constant-depthMargin));
      }
      cones.push(planes);active.add(p.mesh);
      if(cones.length===LIMIT)break;
    }
    return cones.length;
  }
  function hidden(box){
    if(!cones.length)return false;
    const a=box.min,b=box.max;
    const margin=.035+.00075*(Math.max(Math.abs(a.x-eye.x),Math.abs(b.x-eye.x))+
      Math.max(Math.abs(a.y-eye.y),Math.abs(b.y-eye.y))+Math.max(Math.abs(a.z-eye.z),Math.abs(b.z-eye.z)));
    for(const planes of cones){
      let covered=true;
      for(let i=0;i<planes.length;i++){
        const p=planes[i];
        if(p[0]*(p[0]>0?a.x:b.x)+p[1]*(p[1]>0?a.y:b.y)+p[2]*(p[2]>0?a.z:b.z)+p[3]<margin){
          covered=false;break;
        }
      }
      if(covered)return true;
    }
    return false;
  }
  return {update,hidden,usesSource:mesh=>active.has(mesh),isSource:mesh=>known.has(mesh)};
}
