import {THREE} from './vendor.js';

// One continuous finish from the forecourt to the vaulted passage. The
// perimeter follows the cloister and stops before the spiral and hall steps.
const border=[
  [-129.95,29.35],[-125.7,26.3],[-122.9,22.6],[-121.45,24.8],
  [-109.6,18.55],[-108,21.5],[-106.8,21],[-104.7,24.91],[-90.5,16.25],
  [-84.4,15.55],[-84.35,19.6],[-89.2,20.32],[-102.88,28.65],
  [-86.8,60.05],[-82.9,60.7],[-82.9,64.75],[-88.6,64.1],
  [-92.1,62.42],[-101.95,67],[-108.72,67],[-109.18,64.05],[-112.62,64.2]
];
const level=86.085;

function lowerApron(v){
  // Only the four corners of the old rectangular route pad protrude.
  // The compressed visual mesh and contact mesh round coordinates differently.
  for(let i=0;i<v.length;i+=3){
    if(Math.abs(v[i+1]-86.13)<.008 && Math.abs(Math.abs(v[i]+110.5)-5.4)<.01 &&
       Math.abs(Math.abs(v[i+2]-43.4)-4.7)<.01)v[i+1]=86.04;
  }
}

function directions(root){
  for(const [x,z,heading,arrow] of [[-108.55,32.4,-.39,'↗'],[-82.4,18.48,-1.45,'←']]){
    const c=document.createElement('canvas');c.width=640;c.height=144;
    const ctx=c.getContext('2d');
    ctx.fillStyle='#142e28';ctx.fillRect(0,0,640,144);
    ctx.strokeStyle='#d3aa61';ctx.lineWidth=5;ctx.strokeRect(7,7,626,130);
    ctx.fillStyle='#fff1c9';ctx.font='bold 56px Georgia';ctx.fillText('Grand Staircase',28,90,480);
    ctx.fillStyle='#ffdb8b';ctx.font='bold 90px sans-serif';ctx.fillText(arrow,518,102);
    const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;
    const frame=new THREE.MeshStandardMaterial({color:0x48311d});
    const post=new THREE.Mesh(new THREE.BoxGeometry(.075,1.64,.075),frame);
    post.position.set(x,level+.82,z);post.rotation.y=heading;
    const plaque=new THREE.Mesh(new THREE.BoxGeometry(1.62,.39,.06),frame);
    plaque.position.set(0,.69,.05);post.add(plaque);
    const letters=new THREE.Mesh(new THREE.PlaneGeometry(1.6,.36),new THREE.MeshBasicMaterial({map,toneMapped:false}));
    letters.position.z=.031;plaque.add(letters);root.add(post);
  }
}

export function finishCourtyard(root,paths,buffer,simulation){
  const pad=paths.colliders.find(item=>item.name==='Access | masonry passage floors');
  let stone;
  root.traverse(o=>{
    if(o.material?.name!=='Access | weathered paving')return;
    stone=o.material;
    lowerApron(o.geometry.attributes.position.array);
  });
  if(!pad||!stone)return;
  lowerApron(new Float32Array(buffer,pad.offset,pad.vertices*3));
  const points=border.map(([x,z])=>new THREE.Vector2(x,z));
  const tris=THREE.ShapeUtils.triangulateShape(points,[]);
  const data=new ArrayBuffer(12*(points.length+tris.length));
  const positions=new Float32Array(data,0,3*points.length);
  const indices=new Uint32Array(data,positions.byteLength);
  const uv=[];
  points.forEach(({x,y:z},i)=>{
    positions.set([x,level,z],3*i);
    uv.push(x/3.1,z/3.1);
  });
  tris.forEach(([a,b,c],i)=>indices.set([a,c,b],3*i));
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(new THREE.BufferAttribute(indices,1));
  geometry.computeVertexNormals();
  const floor=new THREE.Mesh(geometry,stone);
  floor.name='Grand Staircase forecourt';floor.receiveShadow=true;root.add(floor);
  simulation.addSurfaces([{name:floor.name,surface:'stone',offset:0,vertices:points.length,triangles:tris.length}],data);
  directions(root);
}
