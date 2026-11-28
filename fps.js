import * as THREE from 'three';
import { createMinigunPowerup, MINIGUN_PICKUP, clearReach, updateErlingSwipe } from './fps-powerup-rules.js?v=20260914-gun1';
import { createMinigunView, createMinigunSound } from './fps-minigun.js?v=20260914-gun1';
import { buildClassrooms } from './fps-classrooms.js?v=20260914-rooms1';
import { createGunnarProjectiles } from './fps-gunnar-projectiles.js?v=20260912-goo1';
import { createErlingFoodProjectiles } from './fps-erling-food.js?v=20260919-remoulade1';
import { createGunnarPickleProjectiles, nextPickleCooldown } from './fps-gunnar-pickles.js?v=20261128-gunnar-agurk1';
import { createEnemyNavigator } from './fps-navigation.js?v=20260911-path1';
import { createGunnarSlime } from './fps-slime.js?v=20260912-goo1';
import { createTouchControls, touchInput, hasTouchControls } from './fps-touch.js?v=20261007-polish1';
let touch = null;
let gameTime = performance.now();
const gameNow = () => gameTime;
const inputReady = () => touch?.enabled ? touch.active : controls.isLocked;
const enterControls = () => touch?.enabled ? void touch.enter() : controls.lock();
import { createSchoolWindows } from './fps-windows.js?v=20260907-windows1';
import { createGameVoicePlayer } from './fps-voice.js?v=20261008-slap1';
const gameVoice = createGameVoicePlayer();
import { createPlayerMovement } from './fps-movement.js?v=20260909-touch2';
import { createDuctBuilder } from './fps-ducts.js?v=20260907-ducts1';
import { createSchoolInteriorMaterials, applySchoolSurfaceUV } from './fps-interior.js?v=20260911-pastel1';
import { createElseAttacks, ELSE_THROW_INTERVAL } from './fps-else-attacks.js?v=20261007-lyd1';
import { createOnlineGame } from './fps-online.js?v=20261007-polish1';
let multiplayer = null;
import { createSchoolyard } from './fps-schoolyard.js?v=20260907-courtyard1';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { createErlingRig, animateErling, disposeErlingRig, addSchoolWallArt } from './fps-visuals.js?v=20260914-gun1';
import { createGunnarRig, animateGunnar, disposeGunnarRig } from './fps-gunnar.js?v=20260910-slime1';
import { createElseRig, animateElse, disposeElseRig } from './fps-else.js?v=20260909-shockwaves2';
import { createCaptainHologram } from './fps-captain-hologram.js?v=20260920-captain3';

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias:true });
renderer.setPixelRatio(Math.min(devicePixelRatio, hasTouchControls() ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
const gunnarSlime = createGunnarSlime(scene);
const gunnarProjectiles = createGunnarProjectiles();
scene.background = new THREE.Color(0x8eb5c4);
scene.fog = new THREE.Fog(0xc8c6b7, 36, 96);

const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, .08, 130);
camera.position.set(0, 1.7, 18);
const controls = new PointerLockControls(camera, document.body);
scene.add(camera);
const minigun=createMinigunPowerup();
const minigunView=createMinigunView(scene,camera);
const minigunSound=createMinigunSound(()=>audioCtx);
const captainHologram=createCaptainHologram({
  playVoice:text => { gameVoice.stop(); return gameVoice.play(text,{volume:1,exact:true}); },
  stopVoice:() => gameVoice.stop(),
});

const hemisphere = new THREE.HemisphereLight(0xf4f1dc, 0xa4a29a, 2.2);
scene.add(hemisphere);
const sun = new THREE.DirectionalLight(0xfff1cf, .45);
sun.position.set(-18, 28, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -45;
sun.shadow.camera.right = 45;
sun.shadow.camera.top = 45;
sun.shadow.camera.bottom = -45;
scene.add(sun);

const WORLD = 54;
const WALL_H = 4.2;
const colliders = [];
const erlingFood = createErlingFoodProjectiles({
  scene,
  colliders,
  onPlayerHit: () => {
    if (gameNow() < invulnerableUntil) return gameActive;
    hurt(null, true);
    return gameActive;
  },
});
const gunnarPickles = createGunnarPickleProjectiles({
  scene,
  colliders,
  onPlayerHit: () => {
    if (gameNow() < invulnerableUntil) return gameActive;
    hurt(null, true);
    return gameActive;
  },
});
const elseAttacks = createElseAttacks({ scene, colliders, onPlayerHit: () => {
  hurt(null, true);
  return gameActive;
} });

let erlingTexture = null;
let gunnarTexture = null;
let elseTexture = null;
let schoolyardKillTarget = 50;
let currentUsername = '';
let charactersReady = false;
let playerRulesReady = false;
let characterLoadFailed = false;

function makeTransparentErlingTexture(image) {
  const c = document.createElement('canvas');
  c.width = image.naturalWidth || image.width;
  c.height = image.naturalHeight || image.height;
  const ctx = c.getContext('2d', { willReadFrequently:true });
  ctx.drawImage(image, 0, 0, c.width, c.height);
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const data = img.data;
  const w = c.width;
  const h = c.height;
  const seen = new Uint8Array(w * h);
  const stack = [];
  const nearWhite = i => {
    const p = i * 4;
    const r = data[p], g = data[p + 1], b = data[p + 2];
    return r > 215 && g > 207 && b > 185 && Math.max(r, g, b) - Math.min(r, g, b) < 45;
  };
  const push = (x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = y * w + x;
    if (seen[i] || !nearWhite(i)) return;
    seen[i] = 1;
    stack.push(i);
  };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  push(Math.floor(w * .30), Math.floor(h * .49));
  push(Math.floor(w * .68), Math.floor(h * .46));
  push(Math.floor(w * .47), Math.floor(h * .81));
  while (stack.length) {
    const i = stack.pop();
    const x = i % w;
    const y = (i / w) | 0;
    data[i * 4 + 3] = 0;
    push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1);
  }
  ctx.putImageData(img, 0, 0);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

const startButton = document.getElementById('start-button');

function refreshStartButton() {
  if (characterLoadFailed) {
    startButton.disabled = false;
    startButton.textContent = 'HENT FIGURERNE IGEN';
    return;
  }
  if (!charactersReady) {
    startButton.disabled = true;
    startButton.textContent = 'FIGURERNE ER PÅ VEJ…';
    return;
  }
  if (!playerRulesReady) {
    startButton.disabled = true;
    startButton.textContent = 'HENTER SPILLER…';
    return;
  }
  startButton.disabled = false;
  startButton.textContent = 'IND PÅ SKOLEN';
}

function loadTexture(path) {
  return new Promise((resolve, reject) => new THREE.TextureLoader().load(path, resolve, undefined, reject));
}

function prepareSpriteTexture(texture) {
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  texture.needsUpdate = true;
  return texture;
}

async function loadCharacters() {
  characterLoadFailed = false;
  charactersReady = false;
  refreshStartButton();
  try {
    const [erlingSource, gunnarSource, elseSource] = await Promise.all([
      loadTexture('assets/figurer/erling-aergerlig.webp'),
      loadTexture('assets/figurer/gunnar-gider-ik.webp'),
      loadTexture('assets/figurer/eksamens-else.webp'),
    ]);
    erlingTexture = prepareSpriteTexture(makeTransparentErlingTexture(erlingSource.image));
    erlingSource.dispose();
    gunnarTexture = prepareSpriteTexture(gunnarSource);
    elseTexture = prepareSpriteTexture(elseSource);
    charactersReady = true;
  } catch (error) {
    console.error('Figurerne kunne ikke indlæses.', error);
    characterLoadFailed = true;
  }
  refreshStartButton();
}

async function loadPlayerRules() {
  let username = new URLSearchParams(location.search).get('user') || '';
  try {
    if (window.JacobBackend?.configured) {
      const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('Spilleropslag timeout')), 3000));
      const session = await Promise.race([window.JacobBackend.loadDatabase(), timeout]);
      const current = session?.database?.users?.find(user => user.id === session.currentUserId);
      window.JacobStudentView?.bind(current);
      if (current?.username) username = current.username;
    }
  } catch (error) {
    console.info('Spillerprofil kunne ikke hentes. Standardregler bruges.', error);
  }
  currentUsername = String(username || '').trim();
  schoolyardKillTarget = !window.JacobStudentView?.active() && ['jacob','jacobe'].includes(currentUsername.toLowerCase()) ? 3 : 50;
  playerRulesReady = true;
  refreshStartButton();
}

loadCharacters();
loadPlayerRules();

function mat(color) {
  return new THREE.MeshStandardMaterial({ color, roughness:.82, metalness:.02 });
}
const interiorMaterials = createSchoolInteriorMaterials(renderer);
const floorMat = interiorMaterials.floor;
const wallMat = interiorMaterials.wall;
const trimMat = mat(0x375d67);

function box(x, y, z, w, h, d, material = wallMat, solid = true) {
  if (material === wallMat) material = interiorMaterials.wallFor(x,z);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  applySchoolSurfaceUV(mesh.geometry, material, mesh.position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
  if (solid) colliders.push(new THREE.Box3().setFromObject(mesh));
  return mesh;
}

box(0, -.12, 0, WORLD, .24, WORLD, floorMat, false);
// Closed roof over the indoor school only; also stops fired pencils.
box(0, WALL_H + .1, 0, WORLD + .45, .2, WORLD + .45, interiorMaterials.ceiling, true);
box(0, WALL_H / 2, -WORLD / 2, WORLD, WALL_H, .45);
box(0, WALL_H / 2, WORLD / 2, WORLD, WALL_H, .45);
box(-WORLD / 2, WALL_H / 2, 0, .45, WALL_H, WORLD);
const schoolWindows = createSchoolWindows({ scene, box, wallMaterial:wallMat, wallHeight:WALL_H });
const schoolPartition = createDuctBuilder({ box, wallMaterial:wallMat, wallHeight:WALL_H, renderer });
[
  [-13,-17,18,.35,true],[-13,1,18,.35],[-13,20,14,.35],
  [13,-20,13,.35],[13,-4,13,.35,true],[13,13,18,.35],
  [-20,-10,.35,13],[-5,-10,.35,13],[10,-10,.35,11],[22,-10,.35,9],
  [-21,10,.35,14],[-6,10,.35,12,true],[9,10,.35,10,true],[21,10,.35,11],
].forEach(([x,z,w,d,hasDuct]) => schoolPartition(x,z,w,d,hasDuct));
box(-26, 1.15, -2, .08, 1.25, 8, trimMat, false);
box(26, 1.15, 7, .08, 1.25, 4, trimMat, false);
buildClassrooms({scene,colliders,renderer});
const fixtureMat = mat(0xbabeb5);
const tubeMat = new THREE.MeshStandardMaterial({ color:0xfff4d5, emissive:0xffedc2, emissiveIntensity:1.2, roughness:.45 });
function ceilingFixture(x,z) {
  box(x,WALL_H-.09,z,2.8,.16,.62,fixtureMat,false);
  for(const offset of [-.17,.17]) box(x,WALL_H-.19,z+offset,2.5,.08,.095,tubeMat,false);
}
for (let z = -21; z <= 21; z += 7) {
  ceilingFixture(0,z);
  const light = new THREE.PointLight(0xffefd0,14,17);
  light.position.set(0,WALL_H-.35,z);
  scene.add(light);
}
for(const x of [-17,17])for(const z of [-18,0,18])ceilingFixture(x,z);

addSchoolWallArt(scene, renderer);

const keys = {};
const playerMovement = createPlayerMovement({camera,colliders,keys,input:touchInput});
let last = performance.now();
let lives = 5;
let ammo = 0;
let score = 0;
let erlingKills = 0;
let erlingDefeats = 0;
let erlingSpawnElapsed = 0;
let schoolyardPoints = 0;
let answer = '';
let gameActive = false;
let problem = null;
let invulnerableUntil = 0;
let enemies = [];
let projectiles = [];
let spawnVoiceIndex = 0;
let moveVoiceIndex = 0;
let gunnarVoiceIndex = 0;
let lastGunnarDefeatVoiceIndex = -1;
let lastErlingHitVoiceIndex = -1;
let lastMoveVoiceAt = 0;
let lastElseVoiceAt = 0;
let musicMuted = false;
let audioCtx = null;
let musicGain = null;
let musicTimer = null;
let musicStep = 0;
let campBoost = false;
let lastPlayerMoveAt = gameNow();
let campMovementStartedAt = 0;
let magicCircle = null;
let magicCircleTriggered = false;
let divisionChallenge = null;
let schoolyardDoor = null;
let schoolyardDoorOpen = false;
let schoolyardEntered = false;
let schoolyardBuilt = false;
let schoolyardArrows = null;
let elseBoss = null;
let stompWaves = [];
let stompShakeUntil = 0;

const livesEl = document.getElementById('lives');
const ammoEl = document.getElementById('ammo');
const scoreEl = document.getElementById('score');
const problemEl = document.getElementById('problem');
const answerEl = document.getElementById('answer');
const feedbackEl = document.getElementById('feedback');
const mathKickerEl = document.querySelector('.math-kicker');
const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

function ensureBossHud() {
  let hud = document.getElementById('else-boss-hud');
  if (hud) return hud;
  hud = document.createElement('div');
  hud.id = 'else-boss-hud';
  hud.style.cssText = 'position:fixed;z-index:15;top:86px;left:50%;transform:translateX(-50%);width:min(560px,calc(100vw - 36px));display:none;background:#171c22;color:#fff1d1;border:4px solid #171c22;border-radius:13px;box-shadow:6px 6px 0 #8f3d7a;padding:8px 12px;font:900 12px Inter,system-ui,sans-serif;letter-spacing:.08em';
  hud.innerHTML = '<div class="else-hp-row"><strong>EKSAMENS-ELSE</strong><div class="else-hp-track"><div id="else-hp-fill"></div></div><span id="else-hp-text">25 / 25</span></div>';
  document.body.appendChild(hud);
  return hud;
}

function updateBossHud() {
  const hud = ensureBossHud();
  document.documentElement.classList.toggle('boss-active', Boolean(elseBoss));
  if (!elseBoss) {
    hud.style.display = 'none';
    return;
  }
  hud.style.display = 'block';
  const hp = Math.max(0, elseBoss.hp);
  document.getElementById('else-hp-text').textContent = `${hp} / 25`;
  document.getElementById('else-hp-fill').style.width = `${hp / 25 * 100}%`;
}

function showVictory() {
  gameVoice.stop();
  captainHologram.hide();
  elseAttacks.clear();
  clearStompWaves();
  gameActive = false;
  controls.unlock();
  updateBossHud();
  let overlay = document.getElementById('victory-overlay');
  if (!overlay) {
    overlay = document.createElement('section');
    overlay.id = 'victory-overlay';
    overlay.className = 'overlay open';
    overlay.innerHTML = '<div class="overlay-card"><span class="eyebrow">EKSAMEN OVERLEVEDE</span><h2>Eksamens-Else er besejret.</h2><p>25 blyanter. Én meget lang skoledag.</p><button id="victory-restart" class="start-button" type="button">SPIL IGEN</button></div>';
    document.body.appendChild(overlay);
    document.getElementById('victory-restart').addEventListener('click', () => {
      overlay.classList.remove('open');
      gameActive = true;
      resetGame();
      enterControls();
    });
  } else {
    overlay.classList.add('open');
  }
}

function normalProblem() {
  const a = rand(1, 9), b = rand(1, 9);
  return { kind:'multiply', expression:`${a} × ${b}`, answer:a * b };
}
function divisionProblem() {
  const divisor = rand(1, 9), quotient = rand(1, 9);
  return { kind:'division', expression:`${divisor * quotient} ÷ ${divisor}`, answer:quotient };
}
function newProblem() {
  if (divisionChallenge?.active) return;
  problem = minigun.phase==='challenge' ? {...minigun.question} : schoolyardEntered ? divisionProblem() : normalProblem();
  if (schoolyardEntered) problem.expression = problem.expression.replace(' ÷ ', ' : ');
  mathKickerEl.textContent = minigun.phase==='challenge' ? 'MINIGUN · LØS 5 MINUSSTYKKER' : schoolyardEntered ? 'EKSAMENS AMMUNITION · DIVISION' : 'ERLINGS GANGESTYKKE';
  problemEl.textContent = problem.expression;
  answer = '';
  answerEl.textContent = '_';
  feedbackEl.textContent = minigun.phase==='challenge' ? `${minigun.snapshot().correct}/5 rigtige · Vind 10 sekunders autofire!` : 'Svar rigtigt for at få en blyant. · M = musik';
  feedbackEl.className = 'feedback';
}

let indoorNavigator = null;
function getIndoorNavigator() {
  if (!indoorNavigator) indoorNavigator = createEnemyNavigator({
    blocked:(x,z)=>colliders.some(c=>c.min.y<1.8&&c.max.y>.05&&x+.5>=c.min.x&&x-.5<=c.max.x&&z+.5>=c.min.z&&z-.5<=c.max.z),
  });
  return indoorNavigator;
}
function pickSpawnPosition() {
  const candidates = [[-21,-22],[20,-22],[-20,22],[20,22],[0,-23],[0,23],[-23,0],[23,0],[-7,-22],[8,22]];
  const valid = candidates.filter(p => new THREE.Vector2(p[0] - camera.position.x, p[1] - camera.position.z).length() > 11);
  const pool = valid.length ? valid : candidates;
  const navigator = getIndoorNavigator();
  for (let attempt=0;attempt<40;attempt++) {
    const p=pool[Math.floor(Math.random()*pool.length)];
    const candidate={x:p[0]+(Math.random()-.5)*2.4,z:p[1]+(Math.random()-.5)*2.4};
    if(navigator.reachable(candidate,camera.position))return new THREE.Vector3(candidate.x,0,candidate.z);
  }
  const p=navigator.spawnNear({x:pool[0][0],z:pool[0][1]},camera.position);
  return new THREE.Vector3(p?.x??0,0,p?.z??18);
}
function createErling() {
  if(enemies.filter(e=>e.type==='erling').length>=25)return null;
  const enemy = createErlingRig(erlingTexture);
  enemy.type = 'erling';
  enemy.hp = 1;
  enemy.maxHp = 1;
  enemy.speed = 1.35;
  enemy.foodCooldown = 4.5 + Math.random() * 3.5;
  enemy.group.position.copy(pickSpawnPosition());
  scene.add(enemy.group);
  enemies.push(enemy);
  return enemy;
}
function createGunnar() {
  const enemy = createGunnarRig(gunnarTexture);
  enemy.pickleCooldown = nextPickleCooldown();
  enemy.group.position.copy(pickSpawnPosition());
  scene.add(enemy.group);
  enemies.push(enemy);
  speakGunnar();
  return enemy;
}
function createElse() {
  const enemy = createElseRig(elseTexture);
  enemy.throwCooldown = 2;
  enemy.group.position.set(0, 0, 60);
  scene.add(enemy.group);
  enemies.push(enemy);
  elseBoss = enemy;
  updateBossHud();
  speakElse(true);
  return enemy;
}
function removeEnemy(enemy) {
  const i = enemies.indexOf(enemy);
  if (i >= 0) enemies.splice(i, 1);
  if (enemy.type === 'gunnar') disposeGunnarRig(enemy);
  else if (enemy.type === 'else') disposeElseRig(enemy);
  else disposeErlingRig(enemy);
  scene.remove(enemy.group);
  if (enemy === elseBoss) {
    elseBoss = null;
    updateBossHud();
  }
}
function clearEnemies() {
  [...enemies].forEach(removeEnemy);
}

function speakLine(text, opts = {}) {
  void gameVoice.play(text, { volume:opts.volume ?? .92, exact:Boolean(opts.exact) });
}
function speakErlingHit() {
  const lines = ['Du SNYDER!', 'Du KIGGEDE EFTER!', 'U-sejt!'];
  const choices = lines.map((_, index) => index).filter(index => index !== lastErlingHitVoiceIndex);
  const index = choices[rand(0, choices.length - 1)];
  lastErlingHitVoiceIndex = index;
  gameVoice.stop();
  speakLine(lines[index], { volume:1, exact:true });
}
function speakSpawn() {
  const lines = ['Nu kommer Erling!', 'Ned med de dygtige!'];
  speakLine(lines[spawnVoiceIndex++ % lines.length], { rate:.82, pitch:.64, volume:.96 });
}
function speakGunnar() {
  const lines = ['Jeg er den seje!', 'Giv mig din madpakke!', 'Gunnar in the house!'];
  speakLine(lines[gunnarVoiceIndex++ % lines.length], { rate:.92, pitch:.76, volume:.98 });
}
function speakGunnarDefeated() {
  const lines = ['Buuh! Du er en stræber!', 'Det var ERLING, der gjorde det!', 'Hvorfor er du kun efter MIG?!'];
  const choices = lines.map((_, index) => index).filter(index => index !== lastGunnarDefeatVoiceIndex);
  const index = choices[rand(0, choices.length - 1)];
  lastGunnarDefeatVoiceIndex = index;
  gameVoice.stop();
  speakLine(lines[index], { volume:1, exact:true });
}
function speakElse(force = false) {
  const now = gameNow();
  if (!force && now - lastElseVoiceAt < 6000) return;
  lastElseVoiceAt = now;
  speakLine('Tid til eksamen!', { rate:.68, pitch:.58, volume:1 });
}
function maybeSpeakWhileMoving(now) {
  if (divisionChallenge?.active || now - lastMoveVoiceAt < 5600 || gameVoice.speaking) return;
  lastMoveVoiceAt = now;
  if (enemies.some(e => e.type === 'else')) { speakElse(); return; }
  if (enemies.some(e => e.type === 'gunnar')) { speakGunnar(); return; }
  if (enemies.some(e => e.type === 'erling')) {
    const lines = ['Nu har jeg dig!', 'Jeg slapper din matematik-eksamen!', 'Du skal være et nul ligesom mig!'];
    speakLine(lines[moveVoiceIndex++ % lines.length], { rate:.88, pitch:.67, volume:.9 });
  }
}
function spawnWave(count = 1, announce = true) {
  // Opening the schoolyard door is only an unlock. Indoor combat continues
  // until the player actually enters the schoolyard.
  if (schoolyardEntered) return;
  for (let i = 0; i < count; i++) createErling();
  if (announce) speakSpawn();
}
function updateErlingSpawns(dt) {
  if(schoolyardEntered||divisionChallenge?.active)return;
  erlingSpawnElapsed+=dt;
  if(erlingSpawnElapsed>=10){
    erlingSpawnElapsed%=10;
    if(enemies.filter(e=>e.type==='erling').length<25)spawnWave(1,true);
  }
}

function ensureMusic() {
  if (audioCtx) return;
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  musicGain = audioCtx.createGain();
  musicGain.gain.value = musicMuted ? 0 : .12;
  musicGain.connect(audioCtx.destination);
  const bass = [55,55,65.41,55,73.42,65.41,55,49];
  const lead = [220,261.63,293.66,329.63,293.66,261.63,220,196];
  musicTimer = setInterval(() => {
    if ((!gameActive && !multiplayer?.active) || musicMuted || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    const hit = (freq, duration, type, gainValue) => {
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(gainValue, now);
      g.gain.exponentialRampToValueAtTime(.0001, now + duration);
      osc.connect(g); g.connect(musicGain);
      osc.start(now); osc.stop(now + duration);
    };
    hit(bass[musicStep % bass.length], .19, 'sawtooth', .5);
    if (musicStep % 2 === 0) hit(lead[musicStep % lead.length], .11, 'square', .18);
    musicStep++;
  }, 170);
}
function toggleMusic() {
  musicMuted = !musicMuted;
  if (musicGain) musicGain.gain.setTargetAtTime(musicMuted ? 0 : .12, audioCtx.currentTime, .03);
  feedbackEl.textContent = musicMuted ? 'Musik: SLUKKET (M)' : 'Musik: TÆNDT (M)';
  feedbackEl.className = 'feedback';
}
function playStompSound() {
  if (!audioCtx || musicMuted) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(52, now);
  osc.frequency.exponentialRampToValueAtTime(27, now + .22);
  g.gain.setValueAtTime(.32, now);
  g.gain.exponentialRampToValueAtTime(.0001, now + .28);
  osc.connect(g); g.connect(audioCtx.destination);
  osc.start(now); osc.stop(now + .3);
}

function makePencil() {
  const group = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color:0xf4b522, roughness:.6 });
  const graphite = new THREE.MeshStandardMaterial({ color:0x292929, roughness:.8 });
  const pink = new THREE.MeshStandardMaterial({ color:0xdb7f8e, roughness:.65 });
  const metal = new THREE.MeshStandardMaterial({ color:0xb7a986, roughness:.4, metalness:.5 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(.055,.055,.9,8), wood); body.rotation.z = Math.PI / 2; group.add(body);
  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(.062,.062,.14,10), metal); ferrule.rotation.z = Math.PI / 2; ferrule.position.x = -.51; group.add(ferrule);
  const eraser = new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,.16,10), pink); eraser.rotation.z = Math.PI / 2; eraser.position.x = -.66; group.add(eraser);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(.08,.24,10), wood); tip.rotation.z = -Math.PI / 2; tip.position.x = .57; group.add(tip);
  const lead = new THREE.Mesh(new THREE.ConeGeometry(.032,.09,8), graphite); lead.rotation.z = -Math.PI / 2; lead.position.x = .72; group.add(lead);
  group.scale.setScalar(1.35);
  return group;
}
function firePencil(powered = false) {
  if (multiplayer?.active) { multiplayer.fire(); return; }
  if (!gameActive || !inputReady() || divisionChallenge?.active || (!powered && (ammo <= 0 || minigun.phase==='active'))) return;
  if(!powered)ammo--;
  else {minigunView.flash();minigunSound.shot();}
  updateHUD();
  flash('shot-flash');
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  dir.normalize();
  const mesh = makePencil();
  mesh.position.copy(camera.position).add(dir.clone().multiplyScalar(.8)).add(new THREE.Vector3(0,-.12,0));
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(1,0,0), dir);
  scene.add(mesh);
  projectiles.push({ mesh, velocity:dir.multiplyScalar(24), life:2.6 });
}
function removeProjectile(p) {
  const i = projectiles.indexOf(p);
  if (i >= 0) projectiles.splice(i, 1);
  p.mesh.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) o.material.dispose();
  });
  scene.remove(p.mesh);
}
function onEnemyDefeated(enemy) {
  const type = enemy.type;
  if (type === 'gunnar') {
    speakGunnarDefeated();
    gunnarSlime.burst(enemy.group.position);
    gunnarProjectiles.burst(enemy.group.position,camera.position);
    feedbackEl.textContent = 'SPLAT! Grønt snask over det hele!';
    feedbackEl.className = 'feedback good';
  }
  removeEnemy(enemy);
  const points=type==='gunnar'?5:1;
  score+=points;
  if (type === 'else') {
    updateHUD();
    showVictory();
    return;
  }
  if (type === 'erling' || type === 'gunnar') erlingKills+=points;
  schoolyardPoints += type === 'erling' ? 1 : type === 'gunnar' ? 5 : 0;
  if (type === 'erling') {
    erlingDefeats++;
    if (erlingDefeats % 10 === 0) void captainHologram.show(gameNow());
  }
  if (schoolyardPoints >= schoolyardKillTarget && !schoolyardDoorOpen) {
    openSchoolyardDoor();
    updateHUD();
    return;
  }
  if (type === 'erling') {
    if (erlingKills % 5 === 0) createGunnar();
    if (erlingKills >= 50 && !magicCircleTriggered) {
      magicCircleTriggered = true;
      spawnMagicCircle();
    }
  }
  updateHUD();
}
function hitEnemy(enemy) {
  if (enemy.hp <= 0) return;
  if (enemy.type === 'erling') speakErlingHit();
  enemy.hp--;
  if (enemy.hp <= 0) {
    onEnemyDefeated(enemy);
    return;
  }
  if (enemy.type === 'gunnar') {
    feedbackEl.textContent = `GUNNAR GIDER-IK: ${enemy.hp} af ${enemy.maxHp} træffere tilbage!`;
    feedbackEl.className = 'feedback bad';
    enemy.body.material.color.set(0xff9d8f);
    setTimeout(() => { if (enemies.includes(enemy)) enemy.body.material.color.set(0xffffff); }, 120);
  } else if (enemy.type === 'else') {
    feedbackEl.textContent = `EKSAMENS-ELSE: ${enemy.hp} blyanter tilbage!`;
    feedbackEl.className = 'feedback bad';
    updateBossHud();
    enemy.body.material.color.set(0xffb2c9);
    setTimeout(() => { if (enemies.includes(enemy)) enemy.body.material.color.set(0xffffff); }, 130);
  }
}
function projectileHitsEnemy(p, enemy) {
  if (enemy.type === 'else') {
    const dx = p.mesh.position.x - enemy.group.position.x;
    const dz = p.mesh.position.z - enemy.group.position.z;
    return Math.hypot(dx,dz) < 3.35 && p.mesh.position.y > .15 && p.mesh.position.y < 14.3;
  }
  const pos = enemy.group.position.clone();
  pos.y = 1.65;
  const radius = enemy.type === 'gunnar' ? 1.28 : 1.05;
  return p.mesh.position.distanceTo(pos) < radius;
}
function updateProjectiles(dt) {
  for (const p of [...projectiles]) {
    p.mesh.position.addScaledVector(p.velocity, dt);
    p.life -= dt;
    const sphere = new THREE.Sphere(p.mesh.position, .32);
    if (colliders.some(c => c.intersectsSphere(sphere)) || p.life <= 0) {
      removeProjectile(p);
      continue;
    }
    let hit = null;
    for (const enemy of enemies) {
      if (projectileHitsEnemy(p, enemy)) { hit = enemy; break; }
    }
    if (hit) {
      removeProjectile(p);
      hitEnemy(hit);
    }
  }
}

function spawnMagicCircle() {
  const group = new THREE.Group();
  group.position.set(0,.035,0);
  const glow = new THREE.MeshBasicMaterial({ color:0x66e7ff, transparent:true, opacity:.82, side:THREE.DoubleSide, depthWrite:false, blending:THREE.AdditiveBlending });
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.55,2.35,64), glow);
  ring.rotation.x = -Math.PI / 2;
  group.add(ring);
  const inner = new THREE.Mesh(new THREE.TorusGeometry(1.22,.055,12,64), new THREE.MeshBasicMaterial({ color:0xffe86a, transparent:true, opacity:.95, depthWrite:false, blending:THREE.AdditiveBlending }));
  inner.rotation.x = Math.PI / 2;
  group.add(inner);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    const dot = new THREE.Mesh(new THREE.CircleGeometry(.16,20), new THREE.MeshBasicMaterial({ color:i % 2 ? 0x8ef4ff : 0xffdf68, transparent:true, opacity:.9, side:THREE.DoubleSide, depthWrite:false, blending:THREE.AdditiveBlending }));
    dot.rotation.x = -Math.PI / 2;
    dot.position.set(Math.cos(a) * 1.88, .02, Math.sin(a) * 1.88);
    group.add(dot);
  }
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.45,2.2,4.7,48,1,true), new THREE.MeshBasicMaterial({ color:0x73eaff, transparent:true, opacity:.085, side:THREE.DoubleSide, depthWrite:false, blending:THREE.AdditiveBlending }));
  beam.position.y = 2.35;
  group.add(beam);
  const light = new THREE.PointLight(0x79eaff,3.1,9);
  light.position.y = 1.5;
  group.add(light);
  scene.add(group);
  magicCircle = { group, ring, inner, light };
  feedbackEl.textContent = 'EN MAGISK CIRKEL ER OPSTÅET! Gå ind i den.';
  feedbackEl.className = 'feedback good';
}
function removeMagicCircle() {
  if (!magicCircle) return;
  magicCircle.group.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) o.material.dispose();
  });
  scene.remove(magicCircle.group);
  magicCircle = null;
}
function startDivisionChallenge(now) {
  if (!magicCircle || divisionChallenge?.active) return;
  campBoost = false;
  campMovementStartedAt = 0;
  divisionChallenge = { active:true, index:0, correct:0, endsAt:now + 10000 };
  mathKickerEl.textContent = 'MAGISK DIVISION · 1/3';
  problem = divisionProblem();
  problemEl.textContent = problem.expression;
  answer = '';
  answerEl.textContent = '_';
  feedbackEl.textContent = '10,0 sekunder · Alle fjender er frosset!';
  feedbackEl.className = 'feedback good';
}
function nextDivisionProblem() {
  divisionChallenge.index++;
  if (divisionChallenge.correct >= 3) {
    finishDivisionChallenge(true);
    return;
  }
  problem = divisionProblem();
  mathKickerEl.textContent = `MAGISK DIVISION · ${divisionChallenge.index + 1}/3`;
  problemEl.textContent = problem.expression;
  answer = '';
  answerEl.textContent = '_';
}
function finishDivisionChallenge(success) {
  if (!divisionChallenge?.active) return;
  divisionChallenge.active = false;
  const finishedProblem = problem;
  if (finishedProblem) finishedProblem.resolved = true;
  answer = '';
  answerEl.textContent = '_';
  removeMagicCircle();
  lastPlayerMoveAt = gameNow();
  if (success) {
    lives++;
    updateHUD();
    mathKickerEl.textContent = 'EKSTRA LIV!';
    problemEl.textContent = '+1 ♥';
    feedbackEl.textContent = 'Tre divisioner på under 10 sekunder!';
    feedbackEl.className = 'feedback good';
  } else {
    mathKickerEl.textContent = 'TIDEN GIK';
    problemEl.textContent = '0 ♥';
    feedbackEl.textContent = 'Fjenderne bevæger sig igen.';
    feedbackEl.className = 'feedback bad';
  }
  setTimeout(() => {
    if (gameActive && problem === finishedProblem && !divisionChallenge?.active) newProblem();
  }, 850);
}
function submitDivisionAnswer() {
  if (!divisionChallenge?.active || !problem || problem.resolved || !answer) return;
  if (Number(answer) === problem.answer) {
    problem.resolved = true;
    divisionChallenge.correct++;
    answer = '';
    answerEl.textContent = '_';
    nextDivisionProblem();
  } else {
    feedbackEl.textContent = 'Forkert. Samme stykke igen · tiden løber!';
    feedbackEl.className = 'feedback bad';
    answer = '';
    answerEl.textContent = '_';
  }
}

function createSchoolyardDoor() {
  if (schoolyardDoor) return schoolyardDoor;
  const group = new THREE.Group();
  group.position.set(0,0,26.69);
  group.visible = false;
  const dark = new THREE.Mesh(new THREE.PlaneGeometry(3.3,3.35), new THREE.MeshBasicMaterial({ color:0x101820 }));
  dark.position.y = 1.68;
  dark.rotation.y = Math.PI;
  group.add(dark);
  const frameMat = new THREE.MeshStandardMaterial({ color:0xedba50, emissive:0x5b4210, emissiveIntensity:.45 });
  const sideGeo = new THREE.BoxGeometry(.18,3.55,.18);
  const topGeo = new THREE.BoxGeometry(3.65,.18,.18);
  const left = new THREE.Mesh(sideGeo, frameMat); left.position.set(-1.75,1.75,-.03);
  const right = left.clone(); right.position.x = 1.75;
  const top = new THREE.Mesh(topGeo, frameMat); top.position.set(0,3.45,-.03);
  group.add(left,right,top);
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 512; signCanvas.height = 128;
  const ctx = signCanvas.getContext('2d');
  ctx.fillStyle = '#182a30'; ctx.fillRect(0,0,512,128);
  ctx.fillStyle = '#fff1d1'; ctx.font = '900 54px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('SKOLEGÅRD',256,64);
  const signTex = new THREE.CanvasTexture(signCanvas);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.8,.7), new THREE.MeshBasicMaterial({ map:signTex, toneMapped:false }));
  sign.position.set(0,4.05,-.08);
  sign.rotation.y = Math.PI;
  group.add(sign);
  scene.add(group);
  schoolyardDoor = group;
  return group;
}

function createSchoolyardArrows() {
  removeSchoolyardArrows();
  const group = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(-.38,-1.05);
  shape.lineTo(.38,-1.05);
  shape.lineTo(.38,.25);
  shape.lineTo(.82,.25);
  shape.lineTo(0,1.28);
  shape.lineTo(-.82,.25);
  shape.lineTo(-.38,.25);
  shape.closePath();
  const geometry = new THREE.ShapeGeometry(shape);
  const outlineMaterial = new THREE.MeshBasicMaterial({ color:0x101317, transparent:true, opacity:.9, side:THREE.DoubleSide, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2 });
  const arrowMaterial = new THREE.MeshBasicMaterial({ color:0xffd348, transparent:true, opacity:.92, side:THREE.DoubleSide, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-4 });
  const placements = [
    [0,-20,0,1.0],[0,-14,0,1.0],[0,-8,0,1.0],[0,-2,0,1.0],
    [0,4,0,1.0],[0,10,0,1.0],[0,16,0,1.0],[0,21.5,0,1.1],
    [-16,15,Math.atan2(16,7),.9],[-9,18,Math.atan2(9,4),.9],
    [16,15,Math.atan2(-16,7),.9],[9,18,Math.atan2(-9,4),.9],
  ];
  placements.forEach(([x,z,yaw,scale]) => {
    const holder = new THREE.Group();
    holder.position.set(x,.028,z);
    holder.rotation.y = yaw;
    holder.scale.setScalar(scale);
    const outline = new THREE.Mesh(geometry, outlineMaterial);
    outline.rotation.x = Math.PI / 2;
    outline.scale.setScalar(1.16);
    const arrow = new THREE.Mesh(geometry, arrowMaterial);
    arrow.rotation.x = Math.PI / 2;
    arrow.position.y = .012;
    holder.add(outline, arrow);
    group.add(holder);
  });
  scene.add(group);
  schoolyardArrows = { group, geometry, arrowMaterial, outlineMaterial };
}

function removeSchoolyardArrows() {
  if (!schoolyardArrows) return;
  scene.remove(schoolyardArrows.group);
  schoolyardArrows.geometry.dispose();
  schoolyardArrows.arrowMaterial.dispose();
  schoolyardArrows.outlineMaterial.dispose();
  schoolyardArrows = null;
}

function updateSchoolyardArrows(time) {
  if (!schoolyardArrows) return;
  const pulse = .72 + .22 * (.5 + .5 * Math.sin(time * .007));
  schoolyardArrows.arrowMaterial.opacity = pulse;
}

function openSchoolyardDoor() {
  schoolyardDoorOpen = true;
  campBoost = false;
  campMovementStartedAt = 0;
  removeMagicCircle();
  const door = createSchoolyardDoor();
  door.visible = true;
  createSchoolyardArrows();
  mathKickerEl.textContent = schoolyardKillTarget === 0 ? 'FRI ADGANG TIL SKOLEGÅRDEN' : `${schoolyardKillTarget} ERLINGER!`;
  problemEl.textContent = 'DØREN ER ÅBEN';
  feedbackEl.textContent = 'Følg pilene på gulvet til skolegården!';
  feedbackEl.className = 'feedback good';
}

let schoolyardScenery = null;
function buildSchoolyard() {
  if (schoolyardBuilt) return;
  schoolyardBuilt = true;
  schoolyardScenery = createSchoolyard({ scene, box, renderer });
}

function setSchoolyardLighting(active) {
  schoolyardScenery?.setActive(active);
  sun.intensity = active ? 2.6 : .45;
  hemisphere.color.set(active ? 0xdcefff : 0xf4f1dc);
  hemisphere.groundColor.set(active ? 0x62594c : 0xa4a29a);
  hemisphere.intensity = active ? 2.4 : 2.2;
  sun.position.set(-18,28,active ? 64 : 12);
  sun.target.position.set(0,0,active ? 52 : 0);
  sun.target.updateMatrixWorld();
  scene.fog.color.set(active ? 0xc9dadb : 0xc8c6b7);
  scene.fog.near = active ? 55 : 36;
  scene.fog.far = active ? 125 : 96;
}

function enterSchoolyard() {
  if (schoolyardEntered) return;
  captainHologram.hide();
  erlingFood.clear();
  gunnarPickles.clear();
  gunnarProjectiles.clear();
  gunnarSlime.clear();
  schoolyardEntered = true;
  schoolyardDoorOpen = false;
  removeSchoolyardArrows();
  elseAttacks.clear();
  [...projectiles].forEach(removeProjectile);
  buildSchoolyard();
  setSchoolyardLighting(true);
  clearEnemies();
  removeMagicCircle();
  playerMovement.reset(0,38);
  camera.rotation.set(0,Math.PI,0);
  campBoost = false;
  campMovementStartedAt = 0;
  lastPlayerMoveAt = gameNow();
  newProblem();
  createElse();
  feedbackEl.textContent = 'Løs divisioner. Undvig Elses linealer og røde tuscher!';
  feedbackEl.className = 'feedback bad';
}

function clearStompWaves() {
  for (const wave of stompWaves) {
    scene.remove(wave.group);
    wave.group.traverse(object => {
      if (object.geometry) object.geometry.dispose();
      if (object.material) object.material.dispose();
    });
  }
  stompWaves.length = 0;
  canvas.style.transform = '';
}

function spawnStompWave(enemy) {
  const group = new THREE.Group();
  group.position.set(enemy.group.position.x, 0, enemy.group.position.z);

  const glowMaterial = new THREE.MeshBasicMaterial({
    color:0xffd26f,
    transparent:true,
    opacity:.48,
    side:THREE.DoubleSide,
    depthWrite:false,
    blending:THREE.AdditiveBlending,
  });
  const coreMaterial = new THREE.MeshBasicMaterial({
    color:0xfff0a3,
    transparent:true,
    opacity:.96,
    side:THREE.DoubleSide,
    depthWrite:false,
    blending:THREE.AdditiveBlending,
  });
  const wallMaterial = new THREE.MeshBasicMaterial({
    color:0xffb94f,
    transparent:true,
    opacity:.22,
    side:THREE.DoubleSide,
    depthWrite:false,
    blending:THREE.AdditiveBlending,
  });

  const glow = new THREE.Mesh(new THREE.RingGeometry(.68, 1.32, 96), glowMaterial);
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = .025;
  group.add(glow);

  const core = new THREE.Mesh(new THREE.RingGeometry(.90, 1.10, 96), coreMaterial);
  core.rotation.x = -Math.PI / 2;
  core.position.y = .055;
  group.add(core);

  const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, .48, 96, 1, true), wallMaterial);
  wall.position.y = .25;
  group.add(wall);

  const radius = 1.4;
  glow.scale.set(radius, radius, 1);
  core.scale.set(radius, radius, 1);
  wall.scale.set(radius, 1, radius);
  scene.add(group);

  stompWaves.push({
    group, glow, core, wall,
    radius,
    speed:14,
    maxRadius:50,
    halfWidth:.9,
    hitPlayer:false,
  });

  feedbackEl.textContent = 'ELSE TRAMPER! HOP OVER CHOKBØLGEN!';
  feedbackEl.className = 'feedback bad';
  stompShakeUntil = gameNow() + 320;
  playStompSound();
}

function updateStompWaves(dt, time) {
  for (const wave of [...stompWaves]) {
    const previousRadius = wave.radius;
    wave.radius = Math.min(wave.maxRadius, wave.radius + wave.speed * dt);
    const radius = wave.radius;
    const progress = radius / wave.maxRadius;

    wave.glow.scale.set(radius, radius, 1);
    wave.core.scale.set(radius, radius, 1);
    wave.wall.scale.set(radius, 1, radius);
    wave.glow.material.opacity = .48 * (1 - progress * .72);
    wave.core.material.opacity = .96 * (1 - progress * .70);
    wave.wall.material.opacity = .22 * (1 - progress * .78);

    if (!wave.hitPlayer && gameActive && schoolyardEntered) {
      const playerDistance = Math.hypot(
        camera.position.x - wave.group.position.x,
        camera.position.z - wave.group.position.z,
      );
      // Sweep the whole distance travelled this frame so the fast ring cannot tunnel through the player.
      const reachedPlayer = playerDistance >= previousRadius - wave.halfWidth
        && playerDistance <= radius + wave.halfWidth;
      if (reachedPlayer) {
        wave.hitPlayer = true;
        const feetY = Math.max(0, playerMovement.bounds.min.y - .025);
        if (feetY < .48) {
          feedbackEl.textContent = 'CHOKBØLGEN RAMTE! Hop med SPACE næste gang.';
          feedbackEl.className = 'feedback bad';
          hurt(null, true);
        } else {
          feedbackEl.textContent = 'HOPPET! Du kom over Elses chokbølge.';
          feedbackEl.className = 'feedback good';
        }
      }
    }

    if (radius >= wave.maxRadius) {
      scene.remove(wave.group);
      wave.group.traverse(object => {
        if (object.geometry) object.geometry.dispose();
        if (object.material) object.material.dispose();
      });
      stompWaves.splice(stompWaves.indexOf(wave), 1);
    }
  }

  if (time < stompShakeUntil) {
    const amount = 5;
    canvas.style.transform = `translate(${(Math.random() - .5) * amount}px,${(Math.random() - .5) * amount}px)`;
  } else {
    canvas.style.transform = '';
  }
}

function enemyBlocked(next) {
  const radius = schoolyardEntered ? 1.2 : .5;
  const sphere = new THREE.Sphere(new THREE.Vector3(next.x,1,next.z), radius);
  return colliders.some(c => c.intersectsSphere(sphere));
}
function updateHUD() {
  livesEl.textContent = '♥ '.repeat(lives).trim() || '0';
  ammoEl.textContent = ammo;
  scoreEl.textContent = score;
  updateBossHud();
}
function flash(id) {
  const el = document.getElementById(id);
  el.classList.remove('flash');
  void el.offsetWidth;
  el.classList.add('flash');
}
function hurt(enemy, projectileHit = false) {
  const now = gameNow();
  if (!gameActive || divisionChallenge?.active || (!projectileHit && now < invulnerableUntil)) return;
  invulnerableUntil = now + 1200;
  lives--;
  flash('damage-flash');
  updateHUD();
  if (enemy?.type === 'gunnar') enemy.group.position.copy(pickSpawnPosition());
  else if (enemy?.type === 'else') enemy.group.position.set(0,0,60);
  else if (enemy) removeEnemy(enemy);
  if (lives <= 0) {
    gameVoice.stop();
    captainHologram.hide();
    gameActive = false;
    controls.unlock();
    document.getElementById('final-score').textContent = score;
    document.getElementById('game-over').classList.add('open');
    erlingFood.clear();
    gunnarPickles.clear();
    elseAttacks.clear();
    return;
  }
}
function submitAnswer() {
  if (!gameActive || !problem || problem.resolved || !answer) return;
  if (divisionChallenge?.active) {
    submitDivisionAnswer();
    return;
  }
  if(minigun.phase==='challenge'){
    const solvedProblem=problem;
    if(minigun.submit(problem.id,answer)){
      solvedProblem.resolved=true;answer='';answerEl.textContent='_';
      feedbackEl.textContent=minigun.phase==='active'?'BLYANT-MINIGUN! Sigt — den skyder automatisk!':`${minigun.snapshot().correct}/5 rigtige!`;
      feedbackEl.className='feedback good';
      setTimeout(()=>{if(gameActive&&problem===solvedProblem)newProblem();},300);
    }else{answer='';answerEl.textContent='_';feedbackEl.textContent='Forkert. Prøv igen.';feedbackEl.className='feedback bad';}
    return;
  }
  if (Number(answer) === problem.answer) {
    // Consume this problem before granting ammo, including repeated/synthetic Enter events.
    const solvedProblem = problem;
    solvedProblem.resolved = true;
    answer = '';
    ammo++;
    feedbackEl.textContent = 'KORREKT! +1 BLYANT ✎';
    feedbackEl.className = 'feedback good';
    updateHUD();
    setTimeout(() => {
      if (gameActive && problem === solvedProblem && !divisionChallenge?.active) newProblem();
    },420);
  } else {
    feedbackEl.textContent = 'Forkert. Prøv igen.';
    feedbackEl.className = 'feedback bad';
    answer = '';
    answerEl.textContent = '_';
  }
}
function reachBlocked(x,y,z){
  return colliders.some(c=>x>=c.min.x&&x<=c.max.x&&y>=c.min.y&&y<=c.max.y&&z>=c.min.z&&z<=c.max.z);
}
function updateMinigun(dt){
  if(!divisionChallenge?.active){
    if(!schoolyardEntered&&minigun.phase==='pickup'&&Math.hypot(camera.position.x-MINIGUN_PICKUP.x,camera.position.z-MINIGUN_PICKUP.z)<=1.55&&
      clearReach(camera.position,MINIGUN_PICKUP,reachBlocked)&&minigun.collect(camera.position))newProblem();
    if(inputReady()){
      const shots=minigun.advance(dt);
      for(let i=0;i<shots&&gameActive;i++)firePencil(true);
    }
  }
  minigunView.sync(minigun.snapshot(),!schoolyardEntered&&minigun.phase==='pickup',dt);
}
function updateCamping(now, moved) {
  if (divisionChallenge?.active || schoolyardEntered || schoolyardDoorOpen) {
    lastPlayerMoveAt = now;
    campMovementStartedAt = 0;
    return;
  }
  if (moved) {
    lastPlayerMoveAt = now;
    if (campBoost) {
      if (!campMovementStartedAt) campMovementStartedAt = now;
      if (now - campMovementStartedAt >= 2000) {
        campBoost = false;
        campMovementStartedAt = 0;
        feedbackEl.textContent = 'Du slap væk fra camping-straffen.';
        feedbackEl.className = 'feedback good';
      }
    }
    return;
  }
  campMovementStartedAt = 0;
  if (!campBoost && enemies.some(e => e.type === 'erling') && now - lastPlayerMoveAt >= 5000) {
    campBoost = true;
    speakLine('Du CAMPER! Jeg HAR dig!', { rate:.9, pitch:.62, volume:1 });
    feedbackEl.textContent = 'CAMPING! Erling løber nu 3× hurtigere. Bevæg dig i 2 sekunder!';
    feedbackEl.className = 'feedback bad';
  }
}

function handleKeyDown(e) {
  if (touch?.blocked) return;
  if (multiplayer?.active) {
    if (e.code === 'KeyM' && !e.repeat && !/INPUT|TEXTAREA/.test(e.target?.tagName)) toggleMusic();
    multiplayer.keydown(e);
    return;
  }
  if (/INPUT|TEXTAREA/.test(e.target?.tagName)) return;
  keys[e.code] = true;
  if (gameActive && /^(Control|Shift|Key[WASD]|Space|Digit|Numpad|Enter|Backspace)/.test(e.code)) e.preventDefault();
  if (e.code === 'KeyM' && !e.repeat) {
    toggleMusic();
    return;
  }
  if (e.code === 'Space' && !e.repeat && gameActive) {
    playerMovement.jump();
    e.preventDefault();
  }
  if (/^Digit\d$/.test(e.code) && gameActive && problem && !problem.resolved) {
    if (answer.length < 3) {
      answer += e.code.slice(-1);
      answerEl.textContent = answer;
    }
  }
  if (e.code === 'Backspace' && gameActive && problem && !problem.resolved) {
    answer = answer.slice(0,-1);
    answerEl.textContent = answer || '_';
  }
  if (e.code === 'Enter' && gameActive) submitAnswer();
}
addEventListener('keydown', handleKeyDown);
addEventListener('keyup', e => keys[e.code] = false);
function clearMovementKeys() { for (const key of Object.keys(keys)) delete keys[key]; }
addEventListener('blur', clearMovementKeys);
addEventListener('mousedown', e => { if (e.button === 0 && !touch?.enabled) firePencil(); });
canvas.addEventListener('click', () => { if (gameActive && !touch?.enabled && !controls.isLocked) enterControls(); });
controls.addEventListener('lock', () => document.getElementById('pointer-note').classList.remove('show'));
controls.addEventListener('unlock', () => { clearMovementKeys(); if (gameActive) document.getElementById('pointer-note').classList.add('show'); });

function resetGame(online = false) {
  minigun.reset();minigunView.hide();minigunSound.stop();
  erlingFood.clear();
  gunnarPickles.clear();
  gunnarProjectiles.clear();
  erlingSpawnElapsed=0;
  gunnarSlime.clear();
  gameVoice.stop();
  elseAttacks.clear();
  clearStompWaves();
  [...projectiles].forEach(removeProjectile);
  invulnerableUntil = 0;
  setSchoolyardLighting(false);
  lives = 5;
  ammo = 0;
  score = 0;
  erlingKills = 0;
  erlingDefeats = 0;
  schoolyardPoints = 0;
  captainHologram.hide();
  campBoost = false;
  campMovementStartedAt = 0;
  lastPlayerMoveAt = gameNow();
  magicCircleTriggered = false;
  divisionChallenge = null;
  schoolyardDoorOpen = false;
  schoolyardEntered = false;
  elseBoss = null;
  lastElseVoiceAt = 0;
  removeMagicCircle();
  removeSchoolyardArrows();
  if (schoolyardDoor) schoolyardDoor.visible = false;
  playerMovement.reset(0,18);
  camera.rotation.set(0,0,0);
  updateHUD();
  clearEnemies();
  newProblem();
  if (!online) {
    if (schoolyardKillTarget === 0) openSchoolyardDoor();
    else spawnWave(1,true);
  }
}

startButton.addEventListener('click', () => {
  if (!erlingTexture || !gunnarTexture || !elseTexture) {
    loadCharacters();
    return;
  }
  if (!playerRulesReady) return;
  document.getElementById('start-overlay').classList.remove('open');
  gameActive = true;
  ensureMusic();
  audioCtx?.resume();
  resetGame();
  enterControls();
});

document.getElementById('restart-button').addEventListener('click', () => {
  document.getElementById('game-over').classList.remove('open');
  gameActive = true;
  ensureMusic();
  audioCtx?.resume();
  resetGame();
  enterControls();
});

function update(dt, time) {
  if (multiplayer?.active) { multiplayer.update(dt,time); return; }
  if (!gameActive || touch?.blocked) { lastPlayerMoveAt = time; minigunView.hide();minigunSound.stop();return; }
  const moved = playerMovement.update(dt);
  updateCamping(time,moved);
  updateMinigun(dt);
  updateErlingSpawns(dt);
  updateSchoolyardArrows(time);
  captainHologram.update(time);

  if (schoolyardDoorOpen && !schoolyardEntered && Math.abs(camera.position.x) < 1.9 && camera.position.z > 24.45) enterSchoolyard();

  if (magicCircle) {
    magicCircle.group.rotation.y += dt * .75;
    magicCircle.inner.rotation.z -= dt * 1.4;
    magicCircle.light.intensity = 2.7 + Math.sin(time * .006) * .7;
    if (minigun.phase!=='challenge' && !divisionChallenge?.active && new THREE.Vector2(camera.position.x - magicCircle.group.position.x, camera.position.z - magicCircle.group.position.z).length() < 2.05) startDivisionChallenge(time);
  }

  if (divisionChallenge?.active) {
    const left = Math.max(0, divisionChallenge.endsAt - time);
    feedbackEl.textContent = `${(left/1000).toFixed(1).replace('.',',')} sekunder · ${divisionChallenge.correct}/3 korrekte`;
    feedbackEl.className = 'feedback good';
    if (left <= 0) finishDivisionChallenge(false);
  } else {
    for (const enemy of [...enemies]) {
      if (!enemies.includes(enemy)) continue;
      const ep = enemy.group.position;
      const previousX = ep.x, previousZ = ep.z;
      const toPlayer = new THREE.Vector3(camera.position.x - ep.x, 0, camera.position.z - ep.z);
      const dist = toPlayer.length();
      if (dist > .01) {
        toPlayer.normalize();
        let enemySpeed = enemy.speed || 1.35;
        if (enemy.type === 'erling' && campBoost) enemySpeed *= 3;
        if (!schoolyardEntered) getIndoorNavigator().move(ep,camera.position,enemySpeed*dt);
        else {
          const step = toPlayer.multiplyScalar(enemySpeed * dt);
          const nx = ep.clone().add(new THREE.Vector3(step.x,0,0));
          const nz = ep.clone().add(new THREE.Vector3(0,0,step.z));
          if (!enemyBlocked(nx)) ep.x = nx.x;
          if (!enemyBlocked(nz)) ep.z = nz.z;
        }
      }
      const distanceMoved = Math.hypot(ep.x - previousX, ep.z - previousZ);
      if (enemy.type === 'gunnar') {
        if (!schoolyardEntered && !divisionChallenge?.active) {
          enemy.pickleCooldown = (enemy.pickleCooldown ?? 1) - dt;
          if (enemy.pickleCooldown <= 0) {
            gunnarPickles.throwAt(enemy,camera.position);
            enemy.pickleCooldown = nextPickleCooldown();
          }
        }
        animateGunnar(enemy,dt,time,distanceMoved);
      }
      else if (enemy.type === 'else') animateElse(enemy,dt,time,distanceMoved,() => spawnStompWave(enemy));
      else {
        updateErlingSwipe(enemy,{x:camera.position.x,z:camera.position.z,feet:playerMovement.bounds.min.y-.025},dt,
          reachBlocked,()=>hurt(null));
        if (!schoolyardEntered && !divisionChallenge?.active) {
          enemy.foodCooldown = (enemy.foodCooldown ?? 1) - dt;
          if (enemy.foodCooldown <= 0) {
            erlingFood.throwAt(enemy,camera.position);
            enemy.foodCooldown = 4.5 + Math.random() * 3.5;
          }
        }
        animateErling(enemy,dt,time,distanceMoved);
      }
      enemy.group.lookAt(camera.position.x,0,camera.position.z);
      if (enemy.type === 'else' && schoolyardEntered && gameActive) {
        enemy.throwCooldown -= dt;
        if (enemy.throwCooldown <= 0) {
          elseAttacks.throwAt(enemy, camera.position);
          enemy.throwCooldown = ELSE_THROW_INTERVAL;
        }
      }
      const hitDistance = enemy.type === 'else' ? 3.25 : 1.15;
      if (dist < hitDistance && (enemy.type!=='erling'||playerMovement.bounds.min.y-.025<.45)) hurt(enemy);
    }
    maybeSpeakWhileMoving(time);
  }

  if (!gameActive) return;
  if (!divisionChallenge?.active) {
    erlingFood.update(dt,playerMovement.bounds);
    if (!gameActive) return;
    gunnarPickles.update(dt,playerMovement.bounds);
  }
  if (!gameActive) return;
  updateProjectiles(dt);
  if(gameActive&&!divisionChallenge?.active){
    gunnarProjectiles.update(dt,{
      blocked:s=>{
        const sphere=new THREE.Sphere(new THREE.Vector3(s.x,s.y,s.z),s.radius);
        return colliders.some(c=>c.intersectsSphere(sphere));
      },
      players:[{hp:lives,bounds:playerMovement.bounds}],onHit:()=>hurt(null,true),
    });
    gunnarSlime.syncProjectiles(gunnarProjectiles.shots);
  }
  if (gameActive && schoolyardEntered) elseAttacks.update(dt,camera.position,playerMovement.bounds);
  updateStompWaves(dt,time);
}

function loop(t) {
  const dt = Math.min((t - last) / 1000, .04);
  last = t;
  touch?.sync();
  touch?.update(dt);
  schoolWindows.update(t);
  if (!touch?.blocked) gameTime += dt * 1000;
  update(dt, multiplayer?.active ? t : gameTime);
  if (!touch?.blocked) gunnarSlime.update(dt);
  renderer.render(scene,camera);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth,innerHeight);
});

createSchoolyardDoor();
updateHUD();

multiplayer = createOnlineGame({
  scene, camera, controls, colliders, makePencil, flash, inputReady, touchInput, gunnarSlime, minigunView, minigunSound,
  touchEnabled: () => Boolean(touch?.enabled),
  prepare: () => { gameActive = false; resetGame(true); },
  ready: () => charactersReady && playerRulesReady,
  textures: () => ({ erling:erlingTexture, gunnar:gunnarTexture }),
  startAudio: () => { ensureMusic(); audioCtx?.resume(); },
  enterPlay: enterControls,
});


touch = createTouchControls({
  camera,
  isPlaying: () => multiplayer?.active ? multiplayer.playing : gameActive,
  keydown: handleKeyDown,
  fire: firePencil,
  clearKeys: () => { clearMovementKeys(); multiplayer?.clearKeys(); },
  resumeAudio: () => { ensureMusic(); audioCtx?.resume(); },
});
