import { THREE } from './vendor.js';

// Share the native sewn-leather mesh and its material across throws. Sleeping
// bodies keep their last transform on the GPU and remain available to Rapier.
export class Quaffles {
  constructor(scene,template,graphics){
    this.scene=scene;this.template=template;this.graphics=graphics;
    this.bodies=new Map();this.rooms=new Map();this.transform=new THREE.Object3D();
    this.visible=[];this.chunk=32;
  }
  add(body,world,room){
    if(!this.rooms.has(room))this.rooms.set(room,[]);
    const batches=this.rooms.get(room);
    let batch=batches.find(b=>b.records.length<this.chunk);
    if(!batch){
      const mesh=new THREE.InstancedMesh(this.template.geometry,this.template.material,this.chunk);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.count=0;mesh.visible=false;
      mesh.name='Quaffles';mesh.userData.dynamicBall=true;mesh.castShadow=mesh.receiveShadow=true;
      this.scene.add(mesh);this.graphics.register(mesh);
      batch={mesh,records:[],dirty:false};batches.push(batch);
    }
    const record={body,world,room,asleep:false,minY:Math.min(room?-100:-36,body.translation().y)-180};
    batch.records.push(record);batch.dirty=true;this.bodies.set(body,record);
  }
  update(eye,room,movingShadows){
    this.visible.length=0;
    let instancesChanged=false;
    for(const [zone,batches] of this.rooms)for(const batch of batches){
      const {records,mesh}=batch;mesh.visible=zone===room && records.length>0;
      if(!mesh.visible)continue;
      for(let i=0;i<records.length;i++){
        const rec=records[i],ball=rec.body,asleep=ball.isSleeping();
        if(!asleep||!rec.asleep){
          const p=ball.translation(),t=this.transform;
          if(p.y<rec.minY && (p.x-eye.x)**2+(p.y-eye.y)**2+(p.z-eye.z)**2>160**2){
            this.bodies.delete(ball);const list=rec.world.balls;
            list.splice(list.indexOf(ball),1);rec.world.world.removeRigidBody(ball);
            const last=records.pop();
            if(i<records.length){records[i]=last;last.asleep=false;}
            batch.dirty=true;i--;continue;
          }
          movingShadows?.include(p,.18);
          t.position.copy(p);t.quaternion.copy(ball.rotation());t.updateMatrix();
          mesh.setMatrixAt(i,t.matrix);batch.dirty=true;rec.asleep=asleep;
        }
        this.visible.push(ball);
      }
      if(batch.dirty){
        mesh.count=records.length;mesh.visible=mesh.count>0;
        mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();batch.dirty=false;
        instancesChanged=true;
      }
    }
    // Three can stamp its last shadow upload with the frame ID of the next
    // geometry pass. Give a changed pose a fresh ID before the first pass so
    // contact rays, shadow maps and the visible leather use the same matrices.
    if(instancesChanged)this.graphics.renderer.info.render.frame++;
    return this.visible;
  }
}
