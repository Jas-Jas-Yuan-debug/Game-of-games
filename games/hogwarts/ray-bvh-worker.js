// Build the acceleration structure off the render thread. Each leaf quantizes its
// vertices in its own bounds, retaining fine detail even far from the scene origin.
const LEAF = 8;

function imageLength(texels, width) {
  return Math.ceil(texels / width) * width * 4;
}

export function buildRayGeometry(meshes, maxTextureSize) {
  const groups = new Map();
  let vertexCount = 0, triangleCount = 0;
  for (const mesh of meshes) {
    if (!groups.has(mesh.zone)) groups.set(mesh.zone, []);
    groups.get(mesh.zone).push(mesh);
    vertexCount += mesh.positions.length / 3;
    triangleCount += Math.floor(mesh.count / 3);
  }
  if (!triangleCount) throw Error('No opaque geometry for ray tracing');
  const width = Math.min(2048, maxTextureSize);
  if (Math.ceil(3 * triangleCount / width) > maxTextureSize) throw Error('Ray geometry exceeds texture capacity');
  const vertices = new Float32Array(vertexCount * 3);
  const faces = new Uint32Array(triangleCount * 3);
  const bounds = new Float32Array(triangleCount * 6);
  const order = new Uint32Array(triangleCount);
  const spans = {};
  let v = 0, f = 0, maxNodes = 0;
  for (const [zone, list] of groups) {
    const first = f;
    for (const {positions, indices, matrix:m, start, count} of list) {
      const base = v;
      for (let i = 0; i < positions.length; i += 3, v++) {
        const x = positions[i], y = positions[i+1], z = positions[i+2];
        vertices[3*v]   = m[0]*x + m[4]*y + m[8]*z  + m[12];
        vertices[3*v+1] = m[1]*x + m[5]*y + m[9]*z  + m[13];
        vertices[3*v+2] = m[2]*x + m[6]*y + m[10]*z + m[14];
      }
      for (let i = start; i + 2 < start + count; i += 3, f++) {
        for (let k = 0; k < 3; k++) faces[3*f+k] = base + (indices ? indices[i+k] : i+k);
        for (let a = 0; a < 3; a++) {
          const x = vertices[3*faces[3*f]+a], y = vertices[3*faces[3*f+1]+a], z = vertices[3*faces[3*f+2]+a];
          bounds[6*f+a] = Math.min(x,y,z);
          bounds[6*f+3+a] = Math.max(x,y,z);
        }
        order[f] = f;
      }
    }
    spans[zone] = [first,f];
    maxNodes += 2 * 2 ** Math.ceil(Math.log2(Math.max(1, (f-first)/LEAF)));
  }
  const nodes = new Float32Array(imageLength(2*maxNodes,width));
  const packed = new Uint16Array(imageLength(3*triangleCount,width));
  const trees = {};
  let nextNode = 0;

  // Median partition makes leaf sizes and traversal depth bounded, including
  // coplanar walls and sets of triangles with identical centroids.
  function partition(left,right,mid,axis) {
    const center = id => bounds[6*id+axis] + bounds[6*id+axis+3];
    while (left < right) {
      const pivot = center(order[(left+right)>>>1]);
      let i = left, j = right;
      while (i <= j) {
        while (center(order[i]) < pivot) i++;
        while (center(order[j]) > pivot) j--;
        if (i <= j) {const tmp=order[i]; order[i++]=order[j]; order[j--]=tmp;}
      }
      if (mid <= j) right = j;
      else if (mid >= i) left = i;
      else break;
    }
  }
  function build(first,end) {
    const n = nextNode++ * 8;
    for (let a=0;a<3;a++) {
      let lo=Infinity, hi=-Infinity;
      for (let i=first;i<end;i++) {
        const b=6*order[i]+a;
        lo=Math.min(lo,bounds[b]); hi=Math.max(hi,bounds[b+3]);
      }
      const pad=Math.max(.0001,Math.abs(lo)*2e-7,Math.abs(hi)*2e-7,(hi-lo)*.000001);
      nodes[n+a]=lo-pad; nodes[n+4+a]=hi+pad;
    }
    if (end-first <= LEAF) {
      nodes[n+3]=-(first+1); nodes[n+7]=end-first;
      for (let i=first;i<end;i++) for (let k=0;k<3;k++) {
        const vi=3*faces[3*order[i]+k];
        for (let a=0;a<3;a++) {
          const u=(vertices[vi+a]-nodes[n+a])/(nodes[n+4+a]-nodes[n+a]);
          packed[12*i+4*k+a]=Math.round(Math.max(0,Math.min(1,u))*65535);
        }
      }
      return;
    }
    let axis=0;
    for (let a=1;a<3;a++) if (nodes[n+4+a]-nodes[n+a]>nodes[n+4+axis]-nodes[n+axis]) axis=a;
    const mid=(first+end)>>>1;
    partition(first,end-1,mid,axis);
    build(first,mid);
    build(mid,end);
    nodes[n+3]=nextNode; // Escape index for stackless GPU traversal.
  }
  for (const [zone,[start,end]] of Object.entries(spans)) {
    const begin=nextNode;
    if (end>start) build(start,end);
    trees[zone]=[begin,nextNode];
  }
  const compact=nodes.slice(0,imageLength(nextNode*2,width));
  return {width, nodes:compact, faces:packed, trees, triangleCount};
}

if (typeof self !== 'undefined' && typeof document === 'undefined') {
  self.onmessage = event => {
    try {
      const data=buildRayGeometry(event.data.meshes,event.data.maxTextureSize);
      self.postMessage(data,[data.nodes.buffer,data.faces.buffer]);
    } catch (error) {self.postMessage({error:error.message});}
  };
}
