import * as THREE from 'three';

// Same travel speed as Erling's remoulademadder, not scaled by Gunnar's
// higher walk speed, so the shot stays readable and fair to dodge.
const SHOT_SPEED = 1.35 * 3;
const MAX_SHOTS = 18;
const SHOT_RADIUS = .26;

function segmentBoxDistance(start,end,box,radius=SHOT_RADIUS){
  const expanded=box.clone().expandByScalar(radius);
  if(expanded.containsPoint(start))return 0;
  const delta=end.clone().sub(start);
  const length=delta.length();
  if(!length)return Infinity;
  const hit=new THREE.Ray(start,delta.divideScalar(length)).intersectBox(expanded,new THREE.Vector3());
  if(!hit)return Infinity;
  const distance=hit.distanceTo(start);
  return distance<=length?distance:Infinity;
}

function makeSureAgurk(){
  const group=new THREE.Group();
  const skinMat=new THREE.MeshStandardMaterial({color:0x4f8a24,roughness:.82,metalness:.04});
  const darkMat=new THREE.MeshStandardMaterial({color:0x2f5c16,roughness:.9});
  const lightMat=new THREE.MeshStandardMaterial({color:0x7aad3a,roughness:.75});
  const stemMat=new THREE.MeshStandardMaterial({color:0x5a3a18,roughness:1});

  const body=new THREE.Mesh(new THREE.CapsuleGeometry(.155,.58,7,14),skinMat);
  body.rotation.x=Math.PI/2;
  body.name='gunnar-agurk-body';
  group.add(body);

  const tip=new THREE.Mesh(new THREE.SphereGeometry(.13,10,8),lightMat);
  tip.scale.set(1,.7,1.15);
  tip.position.z=.38;
  group.add(tip);

  const heel=new THREE.Mesh(new THREE.SphereGeometry(.145,10,8),darkMat);
  heel.scale.set(1,.75,1.05);
  heel.position.z=-.36;
  group.add(heel);

  const bumps=[[-.12,.08,.18],[.11,-.06,.12],[-.04,.14,-.08],[.13,.05,-.2],
    [-.14,-.05,-.14],[.02,-.14,.22],[-.08,.1,.32],[.09,.12,-.02],
    [-.11,-.11,.04],[.14,-.02,.3],[-.02,.13,-.28],[.06,-.12,-.3]];
  for(const [x,y,z] of bumps){
    const wart=new THREE.Mesh(new THREE.SphereGeometry(.045,8,6),darkMat);
    wart.scale.set(1.15,.7,1.05);
    wart.position.set(x,y,z);
    group.add(wart);
  }

  const stem=new THREE.Mesh(new THREE.CylinderGeometry(.028,.05,.12,8),stemMat);
  stem.position.z=-.5;
  stem.rotation.x=Math.PI/2;
  group.add(stem);

  group.rotation.x=.1;
  group.name='gunnar-sure-agurk';
  return group;
}

export function nextPickleCooldown(random=Math.random){
  return 5 + random()*3;
}

export function createGunnarPickleProjectiles({scene,colliders,onPlayerHit}){
  const shots=[];

  function disposeObject(object){
    object.traverse(child=>{
      if(child.geometry)child.geometry.dispose();
      if(child.material)child.material.dispose();
    });
  }

  function remove(shot){
    const index=shots.indexOf(shot);
    if(index!==-1)shots.splice(index,1);
    scene.remove(shot.mesh);
    disposeObject(shot.mesh);
  }

  function clear(){
    for(const shot of [...shots])remove(shot);
  }

  function throwAt(enemy,target){
    if(!enemy||shots.length>=MAX_SHOTS)return false;
    const start=enemy.group.position.clone().add(new THREE.Vector3(0,1.25,0));
    const aim=new THREE.Vector3(target.x,target.y-.45,target.z);
    const direction=aim.sub(start);
    if(direction.lengthSq()<.001)return false;
    direction.normalize();

    const mesh=makeSureAgurk();
    mesh.position.copy(start);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),direction);
    scene.add(mesh);

    shots.push({mesh,velocity:direction.multiplyScalar(SHOT_SPEED),life:14});
    return true;
  }

  function update(dt,playerBounds){
    for(const shot of [...shots]){
      const start=shot.mesh.position.clone();
      const end=start.clone().addScaledVector(shot.velocity,dt);

      const playerDistance=playerBounds?segmentBoxDistance(start,end,playerBounds):Infinity;
      let wallDistance=Infinity;
      for(const box of colliders)wallDistance=Math.min(wallDistance,segmentBoxDistance(start,end,box));

      shot.life-=dt;
      if(wallDistance<=playerDistance&&wallDistance!==Infinity){
        remove(shot);
        continue;
      }
      if(playerDistance!==Infinity){
        remove(shot);
        if(onPlayerHit?.()===false){clear();return;}
        continue;
      }
      if(shot.life<=0){
        remove(shot);
        continue;
      }

      shot.mesh.position.copy(end);
      shot.mesh.rotateZ(dt*7.5);
      shot.mesh.rotateX(dt*2.2);
    }
  }

  return {shots,throwAt,update,clear};
}
