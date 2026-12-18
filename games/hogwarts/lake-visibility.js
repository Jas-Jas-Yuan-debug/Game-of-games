import { THREE } from './vendor.js';

// Adjacent faces on the original opaque Great Hall masonry, in the shipped GLB.
// createCastleOcclusion checks the live material, matching edges and camera depth.
export const lakeOccluders = {
  'Access_|_Great_Hall_and_forecourt_2': [950,951, 925,926, 924,925, 926,927],
  'Access_|_Great_Hall_and_forecourt': [28445,28446]
};

// On the flat lake, mirror v equals screen v. Every ray from an eye above
// the water to the surface points down, so nothing above the highest point
// of the horizon can supply a lake reflection. Leave space for the full
// distortion, blur and trilinear mip footprint in lake-surface.js.
export function clipLakeMirror(target,lake,camera,bufferWidth,bufferHeight){
  target.scissorTest=false;
  const p=camera.projectionMatrix.elements,m=camera.matrixWorld.elements,w=lake.matrixWorld.elements;
  const bounds=lake.geometry.boundingBox;
  if(!bounds||!camera.isPerspectiveCamera||camera.isArrayCamera||!bufferWidth||!bufferHeight||
      m[5]<.05||m[13]<=w[13]+.01||Math.abs(w[1])+Math.abs(w[5])+Math.abs(w[8])+Math.abs(w[10])>1e-9||
      w[9]<=0||Math.max(Math.abs(bounds.min.z),Math.abs(bounds.max.z))>.00001||
      p[0]<=0||p[5]<=0||p[1]||p[4]||p[3]||p[7]||p[11]!==-1||p[15])return;
  // m[1], m[5], m[9] are the vertical components of camera right, up
  // and back. Include all horizontal sample offsets of the later SSAA passes.
  const topSlope=m[9]+(Math.abs(m[1])*(1+4/bufferWidth)-m[1]*p[8])/p[0];
  const horizon=(1+p[5]*topSlope/m[5]-p[9])*.5;
  const width=target.width,height=target.height;
  const maxFootprint=Math.hypot(width*(.018+1/bufferWidth),height*(.018+1/bufferHeight));
  const mipSpan=2**Math.max(0,Math.ceil(Math.log2(maxFootprint)));
  const top=Math.max(1,Math.ceil((Math.max(0,horizon)+.009)*height+2*mipSpan+4));
  if(top<height){
    target.scissor.set(0,0,width,top);
    target.scissorTest=true;
  }
}

const MAX_SPLITS = 7;
const MAX_TESTS = 140;
const PLANE_PAD = .002;

// The whole lake has one kilometre-scale bounding sphere. Group its actual
// triangles so a camera looking away or over an opaque wall can skip the mirror.
export class LakeVisibility {
  constructor(geometry) {
    const positions = geometry.getAttribute('position'), indices = geometry.index;
    const count = indices ? indices.count : positions.count;
    geometry.computeBoundingBox();
    const extent = geometry.boundingBox.getSize(new THREE.Vector3());
    const cellSize = Math.max(extent.x, extent.y, 1) / 24;
    const origin = geometry.boundingBox.min;
    const cells = new Map(), points = Array.from({length:3}, () => new THREE.Vector3());
    for (let first=0; first+2<count; first+=3) {
      for (let j=0; j<3; j++) {
        points[j].fromBufferAttribute(positions,indices ? indices.getX(first+j) : first+j);
      }
      const x = Math.floor(((points[0].x+points[1].x+points[2].x)/3-origin.x)/cellSize);
      const y = Math.floor(((points[0].y+points[1].y+points[2].y)/3-origin.y)/cellSize);
      const key = x+':'+y;
      let cell = cells.get(key);
      if (!cell) {cell={box:new THREE.Box3(),faces:[]};cells.set(key,cell);}
      cell.faces.push(first);
      for (const point of points) cell.box.expandByPoint(point);
    }
    const groups=Array.from(cells.values());
    this.cells=groups.map(group=>group.box.expandByScalar(.03));
    this.faces=groups.map(group=>group.faces);
    this.geometry=geometry;this.positions=positions;this.indices=indices;
    this.positionVersion=(positions.data||positions).version;
    this.indexVersion=indices?.version;
    this.clip=new THREE.Matrix4();this.previous=null;this.frustum=new THREE.Frustum();
    this.candidates=[];
    // Clipping a triangle against six half-spaces yields at most nine vertices.
    this.scratch=Array.from({length:2},()=>Array.from({length:12},()=>new THREE.Vector3()));
    this.midpoints=Array.from({length:MAX_SPLITS},()=>new THREE.Vector3());
    this.box=new THREE.Box3();
  }

  intersects(lake,camera,width,height,hidden) {
    this.tests=0;
    const g=lake.geometry;
    if(!width || !height || camera.isArrayCamera || !camera.isPerspectiveCamera ||
       g!==this.geometry || g.attributes.position!==this.positions || g.index!==this.indices ||
       (this.positions.data||this.positions).version!==this.positionVersion || g.index?.version!==this.indexVersion) return true;
    const clip=this.clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(lake.matrixWorld);
    // Retain every sample of the later jittered SSAA passes.
    const horizontal=width/(width+4), vertical=height/(height+4), e=clip.elements;
    for(let column=0;column<16;column+=4){e[column]*=horizontal;e[column+1]*=vertical;}
    if(!this.previous?.equals(clip) || this.coordinates!==camera.coordinateSystem || this.reversed!==camera.reversedDepth){
      if(!this.previous)this.previous=new THREE.Matrix4();
      this.previous.copy(clip);
      this.coordinates=camera.coordinateSystem;this.reversed=camera.reversedDepth;
      this.frustum.setFromProjectionMatrix(clip,this.coordinates,this.reversed);
      this.result=this.cells.some(cell=>this.frustum.intersectsBox(cell));
      this.candidatesReady=false;
    }
    if(!this.result || !hidden)return this.result;
    if(!this.candidatesReady){
      this.candidates.length=0;
      for(let i=0;i<this.cells.length;i++)if(this.frustum.intersectsBox(this.cells[i]))this.candidates.push(i);
      this.candidatesReady=true;
    }
    // Reuse geometric candidates, but prove current opaque coverage on each call.
    for(const i of this.candidates)for(const face of this.faces[i]){
      if(!this.coveredFace(face,lake.matrixWorld,hidden))return true;
    }
    return false;
  }

  coveredFace(first,matrixWorld,hidden) {
    let [a,b]=this.scratch, count=3;
    for(let j=0;j<3;j++)a[j].fromBufferAttribute(this.positions,this.indices?this.indices.getX(first+j):first+j);
    for(const plane of this.frustum.planes){
      let last=a[count-1],d0=plane.distanceToPoint(last)+PLANE_PAD,used=0;
      for(let j=0;j<count;j++){
        const point=a[j],d1=plane.distanceToPoint(point)+PLANE_PAD;
        if((d0<0)!==(d1<0))b[used++].lerpVectors(last,point,d0/(d0-d1));
        if(d1>=0)b[used++].copy(point);
        last=point;d0=d1;
      }
      if(!used)return true;
      const swap=a;a=b;b=swap;count=used;
    }
    if(count<3)return false;
    for(let i=0;i<count;i++)a[i].applyMatrix4(matrixWorld);
    for(let i=1;i+1<count;i++)if(!this.coveredTriangle(a[0],a[i],a[i+1],0,hidden))return false;
    return true;
  }

  coveredTriangle(a,b,c,depth,hidden) {
    if(++this.tests>MAX_TESTS)return false;
    this.box.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(c).expandByScalar(.001);
    if(hidden(this.box))return true;
    if(depth===MAX_SPLITS)return false;
    // Splitting only partitions the tested water triangle. The entire two child
    // boxes must be behind real surfaces, including their shared edge.
    const ab=a.distanceToSquared(b),bc=b.distanceToSquared(c),ca=c.distanceToSquared(a);
    let first=a,second=b,opposite=c;
    if(bc>=ab&&bc>=ca){first=b;second=c;opposite=a;}
    else if(ca>=ab){first=c;second=a;opposite=b;}
    const mid=this.midpoints[depth].lerpVectors(first,second,.5);
    return this.coveredTriangle(opposite,first,mid,depth+1,hidden) &&
      this.coveredTriangle(opposite,mid,second,depth+1,hidden);
  }
}
