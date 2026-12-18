import { THREE } from './vendor.js';

export function installGuideposts(root) {
  const labels=[];
  root.traverse(o=>{if(o.isMesh&&o.userData.wayfindingText)labels.push(o);});
  for(const mesh of labels){
    mesh.geometry.computeBoundingSphere();
    const sphere=mesh.geometry.boundingSphere,center=sphere.center.clone().applyMatrix4(mesh.matrix);
    const lod=new THREE.LOD(),empty=new THREE.Group(),parent=mesh.parent;
    lod.name=mesh.name+' · lettering';lod.position.copy(center);
    mesh.position.sub(center);
    lod.addLevel(mesh,0);lod.addLevel(empty,195+sphere.radius,.08);
    parent.add(lod);
    // Submillimetre enamel printing lies directly on the opaque plate casting its shadow.
    mesh.castShadow=false;mesh.userData.enamelLettering=true;
  }
}

// Insert stops as actual nodes of their measured footpath without altering the rest of the network.
export function installCampusDestinations(paths,locations,stations) {
  const byEdge=new Map();
  for(const station of stations){
    const key=station.id;
    if(!locations[key]){
      const [x,y,z]=station.surfaceGround;
      locations[key]={label:station.label,ground:station.surfaceGround,lookAt:station.surfaceLookAt,
        target:[x,y+1,z],overview:[x+9,y+7,z+12],walkOnVisit:true,railWaypoint:true};
    }
    if(paths.nodes[key])paths.destinations[key]??=key;
    if(station.walkEdge===undefined)continue;
    const marks=byEdge.get(station.walkEdge)??[];
    marks.push(station);byEdge.set(station.walkEdge,marks);
    paths.nodes[key]=station.surfaceGround;paths.destinations[key]=key;
  }
  const split=[];
  paths.edges.forEach((edge,index)=>{
    const stops=byEdge.get(index);
    if(!stops){split.push(edge);return;}
    stops.sort((a,b)=>a.chainage-b.chainage);
    let from=edge.from,points=[edge.points[0]],chain=0,next=0;
    for(let i=1;i<edge.points.length;i++){
      const p=edge.points[i],prev=edge.points[i-1];
      chain+=Math.hypot(p[0]-prev[0],p[1]-prev[1],p[2]-prev[2]);
      while(next<stops.length&&stops[next].chainage<=chain+.00001){
        const stop=stops[next++];
        points.push(stop.surfaceGround);split.push({...edge,from,to:stop.id,points});
        from=stop.id;points=[stop.surfaceGround];
      }
      points.push(p);
    }
    split.push({...edge,from,points});
  });
  paths.edges=split;
}

export function setupCampusAccess(stations) {
  const cells=new Map(),cell=(x,z)=>Math.floor(x/8)+','+Math.floor(z/8);
  for(const s of stations)for(const p of s.entrances??[s.surfaceGround]){
    const key=cell(p[0],p[2]),entries=cells.get(key)??[];
    entries.push({id:s.id,p});cells.set(key,entries);
  }
  return eye=>{
    let id=null,nearest=6.7**2;
    for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++){
      const entries=cells.get(cell(eye.x+8*x,eye.z+8*z));
      if(!entries)continue;
      for(const entry of entries){
        const [px,y,pz]=entry.p,d=(px-eye.x)**2+(pz-eye.z)**2;
        if(Math.abs(eye.y-y)<3.4&&d<nearest){id=entry.id;nearest=d;}
      }
    }
    return id;
  };
}

// Three consecutive galleries have exactly the same geometry as those surrounding any shaded point.
// Static rays run at most 24 m; each surveyed gallery segment spans 100 m.
export function galleryRaySource(asset,data) {
  const n=data.stations.length,ids=new Set([data.stations[n-1].id,data.stations[0].id,data.stations[1].id]);
  const group=new THREE.Group();
  group.userData.rayZone='metro';
  group.userData.repeatingGallery=[...data.ring.center,2*Math.PI/n];
  asset.updateWorldMatrix(true,true);
  asset.traverse(o=>{
    if(!ids.has(o.userData.metroStation))return;
    const copy=o.clone(true);copy.matrix.copy(o.matrixWorld);copy.matrixAutoUpdate=false;group.add(copy);
  });
  if(!group.children.length)throw Error('Missing underground gallery geometry');
  return group;
}
