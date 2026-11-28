// NODE_PATH must contain the same Three.js version used by the game (0.180.0).
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const THREE=require('three');
const root=path.resolve(__dirname,'..');
const source=name=>fs.readFileSync(path.join(root,name),'utf8');
const load=(file,extra)=>vm.runInNewContext(
  source(file).replace("import * as THREE from 'three';",'').replaceAll('export ','')+
  `\n({${extra}})`,
  {THREE},
);
const {createGunnarPickleProjectiles,nextPickleCooldown}=load('fps-gunnar-pickles.js','createGunnarPickleProjectiles,nextPickleCooldown');
const {createErlingFoodProjectiles}=load('fps-erling-food.js','createErlingFoodProjectiles');

function enemyAt(x=0,z=0,speed=2.7){
  return {speed,group:{position:new THREE.Vector3(x,0,z)}};
}
function playerBox(x=0,y=0,z=5){
  return new THREE.Box3(new THREE.Vector3(x-.48,y+.025,z-.48),new THREE.Vector3(x+.48,y+1.95,z+.48));
}

test('Gunnar throws a knobbly green pickle at remoulade speed, not his walk speed',()=>{
  const scene=new THREE.Scene();
  const pickles=createGunnarPickleProjectiles({scene,colliders:[],onPlayerHit:()=>true});
  assert.equal(pickles.throwAt(enemyAt(0,0),{x:0,y:1.7,z:8}),true);
  assert.equal(scene.children.length,1);
  const mesh=scene.children[0];
  assert.equal(mesh.name,'gunnar-sure-agurk');
  const greens=[];
  mesh.traverse(child=>{
    if(child.material?.color)greens.push(child.material.color);
  });
  assert.ok(greens.length>=3);
  assert.ok(greens.some(c=>c.g>c.r && c.g>c.b));
  const box=new THREE.Box3().setFromObject(mesh);
  const size=box.getSize(new THREE.Vector3());
  assert.ok(Math.max(size.x,size.y,size.z)>Math.min(size.x,size.y,size.z)*1.6);

  const start=mesh.position.clone();
  pickles.update(.5,null);
  const travelled=mesh.position.distanceTo(start);
  assert.ok(Math.abs(travelled-4.05*.5)<1e-6);
  assert.ok(travelled<2.7*3*.5*.9);
  pickles.clear();
  assert.equal(scene.children.length,0);
});

test('a pickle hit costs a life, a wall stops it first, and reset disposes the mesh',()=>{
  const scene=new THREE.Scene();
  let hits=0,active=true;
  const pickles=createGunnarPickleProjectiles({
    scene,colliders:[],onPlayerHit:()=>{hits++;return active;},
  });
  pickles.throwAt(enemyAt(0,0),{x:0,y:1.7,z:5});
  const mesh=scene.children[0];
  let disposed=0;
  mesh.traverse(child=>{
    if(child.geometry)child.geometry.addEventListener('dispose',()=>disposed++);
    if(child.material)child.material.addEventListener('dispose',()=>disposed++);
  });
  pickles.update(1,playerBox(0,0,3));
  assert.equal(hits,1);
  assert.equal(scene.children.length,0);
  assert.ok(disposed>0);

  const wall=new THREE.Box3(new THREE.Vector3(-1,0,1.4),new THREE.Vector3(1,3,1.6));
  const blocked=createGunnarPickleProjectiles({
    scene,colliders:[wall],onPlayerHit:()=>{hits++;return true;},
  });
  blocked.throwAt(enemyAt(0,0),{x:0,y:1.7,z:5});
  blocked.update(1,playerBox(0,0,3));
  assert.equal(hits,1);
  assert.equal(scene.children.length,0);
  blocked.clear();
});

test('pickle cooldown stays between five and eight seconds',()=>{
  const samples=[0,0.25,0.5,0.75,1].map(v=>nextPickleCooldown(()=>v));
  assert.deepEqual(samples,[5,5.75,6.5,7.25,8]);
});

test("Erling's remoulademadder still flies at the same speed after the pickle work",()=>{
  const scene=new THREE.Scene();
  const food=createErlingFoodProjectiles({scene,colliders:[],onPlayerHit:()=>true});
  assert.equal(food.throwAt(enemyAt(0,0,1.35),{x:0,y:1.7,z:8}),true);
  const start=scene.children[0].position.clone();
  food.update(.5,null);
  assert.ok(Math.abs(scene.children[0].position.distanceTo(start)-4.05*.5)<1e-6);
  food.clear();
});

test('Gunnar throws a pickle when his cooldown elapses indoors, never in the schoolyard',()=>{
  const code=source('fps.js');
  const scene=new THREE.Scene();
  const throws=[];
  const enemy={type:'gunnar',speed:2.7,pickleCooldown:.2,group:{position:new THREE.Vector3(0,0,0),lookAt(){}}};
  const context={
    THREE,enemies:[enemy],gameActive:true,schoolyardEntered:false,divisionChallenge:null,
    campBoost:false,camera:{position:new THREE.Vector3(0,1.7,8)},
    playerMovement:{update:()=>false,bounds:playerBox(0,0,8)},
    getIndoorNavigator:()=>({move(){}}),enemyBlocked:()=>false,
    animateGunnar(){},updateErlingSpawns(){},updateSchoolyardArrows(){},
    updateCamping(){},updateMinigun(){},captainHologram:{update(){}},
    maybeSpeakWhileMoving(){},erlingFood:{update(){}},
    gunnarPickles:{throwAt(...args){throws.push(args);return true;},update(){}},
    gunnarProjectiles:{update(){},shots:[]},gunnarSlime:{syncProjectiles(){}},
    elseAttacks:{update(){}},updateStompWaves(){},updateProjectiles(){},
    nextPickleCooldown:()=>6,magicCircle:null,schoolyardDoorOpen:false,
    lastPlayerMoveAt:0,minigunView:{hide(){}},minigunSound:{stop(){}},
    multiplayer:null,touch:null,lives:5,
  };
  const start=code.indexOf('function update(dt, time) {');
  const end=code.indexOf('\nfunction loop(t) {',start);
  const api=vm.runInNewContext(code.slice(start,end)+'\n({update})',context);
  api.update(.25,0);
  assert.equal(throws.length,1);
  assert.equal(enemy.pickleCooldown,6);
  api.update(.25,0);
  assert.equal(throws.length,1);
  context.schoolyardEntered=true;
  enemy.pickleCooldown=0;
  api.update(1,0);
  assert.equal(throws.length,1);
});
