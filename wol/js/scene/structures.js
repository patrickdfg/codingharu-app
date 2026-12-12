// 월명동의 구조물 — 실제 배치(OpenStreetMap)와 공식 사진·위성사진을 따라
//   성자 사랑의 집(월명호 동쪽, 정면이 연못을 향함), 월명호(실제 윤곽·2층 팔각정·동쪽 다리·분수),
//   청기와집(운동장 북쪽 언덕), 작은 청기와 정자들, 수석 정원(운동장 동북쪽·연못 서쪽), 층층 돌 폭포,
//   형상돌, 기도동산 돌계단, 별봉정, 전망대, 입구, 가로등·벤치·표지판
//   (구상 미술관은 지금은 없는 곳이라 짓지 않는다 — public/js/places.js 의 available 값을 따른다)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  pathDistance,
  pondEdge,
  plazaEdge,
  houseEdge,
  rng,
  LAKE,
  POOL,
  HOUSE,
  HANOK,
  ISLAND,
  BRIDGE, islandBridgeHeight,
  PATHS,
  PLAZA_POLY,
  LANDMARK_BY_ID,
  LANDMARKS,
  addCollider,
  addWall,
  addFloor,
  BANQUET_POOL,
  SPIRIT_PAV,
  STAR_TOWER,
  GODFALL_PAV,
  SPILLWAY, FALL_CREST, FALL_BRIDGE,
  OASIS,
  JESUS,
  MEMORIAL, SYMBOL_TRUNK_RADIUS,
  GODHALL,
  inBanquet, inTerrace, stairDist, spiritChannel, onSpiritBank, northBank,
  BEFORE_TRAILS,
} from '../map.js';
import { onTrail, nearTrail, TRAIL_BY_ID } from '../trails-data.js';
import { rockGeometry, makeFeatureTree, inRockGarden } from './nature.js';
import { makeSignTexture, getGlowTexture } from './text.js';
import {
  H,
  lam,
  canvasTex,
  STONE,
  STONE_DARK,
  WHITE,
  GRANITE,
  WOOD,
  WOOD_DARK,
  mesh,
  box,
  cyl,
  rock,
  place,
  strataRock,
  occlude,
  glowMat,
  nightMaterials,
  occluders,
  faders,
  animators,
} from './kit.js';
import { fieldHall } from './field-halls.js';
import { buildBlueForecourt } from './blue-forecourt.js';
import { buildOctPavilion } from './hanok.js';
import { waterfallGranite, wetGraniteBlocks } from './rockwork.js';
import { pineBough } from './needles.js';
import { buildRidgeWalk, rootKingPine } from './ridge-works.js';
import { buildLakeside } from './lakeside.js';
import { footing, stoneGroup } from './hillside.js';
import { buildLawnWalk } from './lawn.js';
import { buildApproach } from './approach.js';
import { buildHouseOfLove } from './house.js';
import { registerHouseCollision } from './house-collision.js';
import { buildSacred } from './sacred.js';
import { buildRelief, hasCutout } from './relief.js';
import { PLACE_BY_ID } from '../places.js';

export { nightMaterials, occluders, faders, animators };

const TILE = '#2b7f88'; // 청기와 색

/** 건물 틀(중심·방향)에 맞춰 놓기. 물체의 +z 가 앞 */
function placeFramed(obj, fr, y) {
  obj.position.set(fr.x, y, fr.z);
  obj.rotation.y = fr.yaw;
  return obj;
}
/** 틀 기준 로컬 좌표(u: 길이방향, v: 앞쪽) → 세계 좌표 */
function frameToWorld(fr, u, v) {
  const ax = Math.cos(fr.yaw);
  const az = -Math.sin(fr.yaw);
  return [fr.x + ax * u + Math.sin(fr.yaw) * v, fr.z + az * u + Math.cos(fr.yaw) * v];
}
/** 돌려 놓은 직사각형을 충돌 벽으로 */
function frameWalls(fr, hu, hv, r = 0.6, { skipFront = null } = {}) {
  const c = [frameToWorld(fr, -hu, -hv), frameToWorld(fr, hu, -hv), frameToWorld(fr, hu, hv), frameToWorld(fr, -hu, hv)];
  for (let k = 0; k < 4; k++) {
    if (k === 2 && skipFront) {
      // 앞벽 가운데 출입구 비우기
      const [a, b] = [c[2], c[3]];
      const mid = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      const g0 = mid(0.5 - skipFront);
      const g1 = mid(0.5 + skipFront);
      addWall(a[0], a[1], g0[0], g0[1], r);
      addWall(g1[0], g1[1], b[0], b[1], r);
      continue;
    }
    addWall(c[k][0], c[k][1], c[(k + 1) % 4][0], c[(k + 1) % 4][1], r);
  }
}

// ───────────────────────── 성자 사랑의 집 ─────────────────────────
function buildHouse(scene) {
  const g = buildHouseOfLove(HOUSE.len, HOUSE.depth);
  placeFramed(g, HOUSE, HOUSE.y);
  scene.add(occlude(g));
  // 바닥·벽·기둥 충돌은 보이는 메시와 같은 평면(house-plan.js)에서 만든다 — 손으로 맞춘 직사각형을 쓰지 않는다
  registerHouseCollision(HOUSE, g.userData.plan);
}

// ───────────────────────── 청기와집 ─────────────────────────
function buildBlueHouse(scene) {
  fieldHall(scene, HANOK, '청기와집');
  buildBlueForecourt(scene, makeSculptedPine);
}

/** 작은 청기와 정자 (수석 정원·운동장 가장자리) */
function smallPavilion(scene, x, z, { R = 2.0, sides = 8, base = 'stone', rot = 0 } = {}) {
  const p = buildOctPavilion({ R, colH: 2.6, base, baseH: 0.8, upper: false, tile: TILE });
  place(p, x, z, rot, -0.05);
  scene.add(p);
  for (const [cx, cz] of p.userData.cols) {
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    addCollider(x + cx * c + cz * s, z - cx * s + cz * c, 0.22);
  }
  for (const f of p.userData.floors) addFloor({ x, z, r: f.r, y: p.position.y + f.y });
  void sides;
  return p;
}

// ───────────────────────── 월명호 ─────────────────────────
function buildLake(scene) {
  buildLakeside(scene, makeSculptedPine);
  // 팔각정 섬 (쌓은 바위와 작은 소나무)
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    scene.add(rock(1.5, 1.0, 1.2, ISLAND.x + Math.cos(a) * (ISLAND.r - 0.5), LAKE.water + 0.25, ISLAND.z + Math.sin(a) * (ISLAND.r - 0.5), 140 + i, i % 3 ? STONE() : STONE_DARK()));
  }
  scene.add(cyl(ISLAND.r - 0.3, ISLAND.r, 1.0, 24, STONE_DARK(), ISLAND.x, LAKE.water + 0.35, ISLAND.z));
  // 2층 팔각정 (흰 돌 기단 + 붉은 기둥 + 청기와)
  const pav = buildOctPavilion({ R: 3.0, colH: 3.6, base: 'stone', baseH: 1.2, upper: true, tile: TILE, openPlinth: true, upperRail: '#9a8b73' });
  pav.position.set(ISLAND.x, LAKE.water + 0.85, ISLAND.z);
  scene.add(pav);
  for (const [px, pz] of pav.userData.cols) addCollider(ISLAND.x + px, ISLAND.z + pz, 0.22);
  addFloor({ x: ISLAND.x, z: ISLAND.z, r: ISLAND.r - 0.3, y: LAKE.water + 0.85 });
  // 월명정 섬: 둘레 소나무 셋, 석등 둘, 남쪽 돌 아치
  for (const [a, sc] of [[0.6, 0.85], [2.4, 0.7], [4.3, 0.75]]) {
    const tx = ISLAND.x + Math.cos(a) * (ISLAND.r - 1.2);
    const tz = ISLAND.z + Math.sin(a) * (ISLAND.r - 1.2);
    const t = makeSculptedPine(370 + Math.round(a * 10), sc);
    t.position.set(tx, LAKE.water + 0.8, tz);
    t.rotation.y = a * 2;
    scene.add(t);
  }
  const archMat = lam('#3a3833');
  const stoneArch = mesh(new THREE.CircleGeometry(0.9, 12, 0, Math.PI), archMat, { cast: false });
  stoneArch.position.set(ISLAND.x, LAKE.water + 0.05, ISLAND.z + ISLAND.r + 0.05);
  scene.add(stoneArch);
  for (const f of pav.userData.floors) addFloor({ x: ISLAND.x, z: ISLAND.z, r: f.r, y: LAKE.water + 0.85 + f.y });
  // 동쪽 물가로 이어지는 아치형 철제 다리 (난간 격자)
  const x0 = BRIDGE.x0 - 1;
  const x1 = BRIDGE.x1;
  const len = x1 - x0;
  const arch = t => islandBridgeHeight(x0+len*t);
  const deck = new THREE.Group();
  const rail = lam('#e8ece7');
  const N = 16;
  const zc = (BRIDGE.z0 + BRIDGE.z1) / 2;
  for (let i = 0; i < N; i++) {
    const t0 = i / N;
    const t1 = (i + 1) / N;
    const xx = x0 + (len * (t0 + t1)) / 2;
    const y = (arch(t0) + arch(t1)) / 2;
    const ang = Math.atan2(arch(t1) - arch(t0), len / N);
    const seg = box(len / N + 0.05, 0.18, 2.6, GRANITE(), xx, y - .09, zc);
    seg.rotation.z = ang;
    deck.add(seg);
    for (const sz of [-1.25, 1.25]) {
      const top = box(len / N + 0.05, 0.08, 0.08, rail, xx, y + 1.05, zc + sz);
      top.rotation.z = ang;
      deck.add(top);
      deck.add(box(0.06, 1.05, 0.06, rail, xx, y + 0.52, zc + sz));
      const lower=box(len/N+.05,.07,.09,rail,xx,y+.16,zc+sz);
      lower.rotation.z=ang;deck.add(lower);
      // White Warren truss. Each brace runs to the next chord joint.
      const diag = box(Math.hypot(len / N, 0.89), 0.074, 0.074, rail, xx, y + 0.55, zc + sz);
      diag.rotation.z = ang + (i % 2 ? 1 : -1)*Math.atan2(.89,len/N);
      deck.add(diag);
    }
  }
  scene.add(deck);

  // 분수
  // Individual filaments and spray remain translucent when seen across the lake.
  const jetMap = canvasTex(128, 192, (ctx, w, h) => {
    const rand = rng(4917);
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < 190; i++) {
      const x = rand()*w, bottom = h*(.05+.70*rand());
      const alpha = ctx.createLinearGradient(0, bottom, 0, h);
      alpha.addColorStop(0, 'rgba(239,247,246,0)');
      alpha.addColorStop(.38, 'rgba(239,247,246,.52)');
      alpha.addColorStop(1, 'rgba(239,247,246,.08)');
      ctx.strokeStyle = alpha;
      ctx.lineWidth = .42+rand()*1.3;
      ctx.beginPath();
      ctx.moveTo(x,bottom);
      ctx.quadraticCurveTo(x+2*rand(),(h+bottom)/2,x+4*rand()-2,h);
      ctx.stroke();
    }
  });
  const jetMat = new THREE.MeshBasicMaterial({ map: jetMap, color: '#eff8f7', transparent: true, opacity: .49, depthWrite: false });
  const jet = mesh(new THREE.ConeGeometry(0.45, 4.2, 12, 1, true), jetMat, { cast: false });
  jet.rotation.x = Math.PI;
  jet.userData.noMerge = true;
  const fx = LAKE.x + 4;
  const fz = LAKE.z + 18;
  jet.position.set(fx, LAKE.water + 2.1, fz);
  scene.add(jet);
  const spray = new THREE.Sprite(new THREE.SpriteMaterial({ map: getGlowTexture(), color: '#ffffff', transparent: true, opacity: 0.4, depthWrite: false }));
  spray.position.set(fx, LAKE.water + 3.8, fz);
  spray.scale.setScalar(2.6);
  scene.add(spray);
  animators.push((t) => {
    const k = 0.92 + Math.sin(t * 3.1) * 0.06 + Math.sin(t * 7.3) * 0.03;
    jet.scale.set(1, k, 1);
    jet.position.y = LAKE.water + 2.1 * k;
    spray.position.y = LAKE.water + 4.0 * k;
    spray.material.opacity = 0.3 + Math.sin(t * 5) * 0.08;
  });
  // 둘레의 굽은 소나무
  let placed = 0;
  for (let i = 0; i < 40 && placed < 11; i++) {
    const a = (i / 40) * Math.PI * 2 + 0.3;
    let r = 4;
    while (r < 70 && pondEdge(LAKE.x + Math.cos(a) * r, LAKE.z + Math.sin(a) * r) < 3.5) r += 0.5;
    const x = LAKE.x + Math.cos(a) * r;
    const z = LAKE.z + Math.sin(a) * r;
    if (pathDistance(x, z) < 1.2 || houseEdge(x, z) < 5 || (i * 7) % 3 !== 0) continue;
    const t = makeSculptedPine(300 + i, 0.75 + (i % 3) * 0.12);
    t.position.set(x, H(x, z), z);
    t.rotation.y = a + Math.PI / 2;
    scene.add(t);
    addCollider(x, z, 0.4);
    placed++;
  }
}

// ───────────────────────── 수석 정원 (선돌) ─────────────────────────
const KEEP_CLEAR = [
  [BANQUET_POOL, 9],
  [SPIRIT_PAV, 5.5],
  [STAR_TOWER, 6.5],
  [GODFALL_PAV, 5],
  [POOL, POOL.r + 2],
  [OASIS, 7],
  [JESUS, 11],
  [{ x: 60, z: -48 }, 19], // 연회장 마당
  [MEMORIAL, 11],
  [GODHALL, 22],
];
function buildRockGarden(scene, { quality = 'high' } = {}) {
  const rand = rng(777);
  const geo = rockGeometry(21, 1, 0.24);
  const items = [];
  const want = quality === 'low' ? 520 : 980;
  const near = (x, z) => {
    if (inTerrace(x,z) || northBank(x,z) || onSpiritBank(x,z) || stairDist(x,z)<9 || spiritChannel(x,z)) return true;
    if (x>GODFALL_PAV.x-4 && x<SPILLWAY.end+3 && Math.abs(z-POOL.z)<7.5) return true;
    if (pathDistance(x, z) < 1.6) return true;
    if (pondEdge(x, z) < 3) return true;
    if (Math.hypot(x - POOL.x, z - POOL.z) < POOL.r + 3) return true;
    if (Math.hypot(x - HANOK.x, z - HANOK.z) < 16) return true;
    if (houseEdge(x, z) < 6) return true;
    for (const l of LANDMARKS) if (Math.hypot(x - l.x, z - l.z) < 4.5) return true;
    for (const [p, r] of KEEP_CLEAR) if (Math.hypot(x - p.x, z - p.z) < r) return true;
    return false;
  };
  let tries = 0;
  while (items.length < want && tries++ < 60000) {
    let x;
    let z;
    const r = rand();
    if (r < 0.45) {
      x = 28 + rand() * 122;
      z = -140 + rand() * 88;
    } else if (r < 0.75) {
      x = -72 + rand() * 48;
      z = -22 + rand() * 64;
    } else if (r < 0.87) {
      // 월명호 둑 (사진처럼 선돌과 철쭉이 빙 둘러섬): 서쪽·북쪽·남쪽
      x = LAKE.x - 45 + rand() * 70;
      z = LAKE.z - 50 + rand() * 100;
      const e = pondEdge(x, z);
      if (e < 3.5 || e > 8.5 || houseEdge(x, z) < 8) continue;
      if (z > BRIDGE.z0 - 3 && z < BRIDGE.z1 + 3 && x > BRIDGE.x0) continue;
    } else {
      // 운동장 둘레 띠 (북쪽·동쪽·서쪽)
      x = -180 + rand() * 210;
      z = -150 + rand() * 150;
      const e = plazaEdge(x, z);
      if (e < 2 || e > 12) continue;
    }
    if (!inRockGarden(x, z) && r < 0.75) continue;
    if (inBanquet(x, z)) continue; // 연회장은 평평한 빈 마당
    if (r >= 0.75 && r < 0.87 && pathDistance(x, z) < 1.2) continue;
    if (near(x, z)) continue;
    const tall = rand();
    const sy = .47 + Math.pow(tall, 2.1) * 1.63;
    const sx = .53 + rand() * .88;
    const sz = 0.3 + rand() * 0.5;
    items.push({ x, z, y: H(x, z) + sy * 0.7, sx, sy, sz, r: rand() * 6.28, c: rand(), lean: (rand() - 0.5) * 0.15 });
    addCollider(x, z, Math.max(sx, sz) * 0.9);
  }
  const m = new THREE.InstancedMesh(geo, lam('#ffffff', { flatShading: true }), items.length);
  const m4 = new THREE.Matrix4();
  const col = new THREE.Color();
  const tones = ['#9c978c', '#8a857b', '#b2ab9c', '#6f6c66', '#a6865f', '#c9c3b5', '#7d756a', '#d6d1c4'];
  items.forEach((s, i) => {
    m4.compose(new THREE.Vector3(s.x, s.y, s.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(s.lean, s.r, s.lean * 0.5)), new THREE.Vector3(s.sx, s.sy, s.sz));
    m.setMatrixAt(i, m4);
    m.setColorAt(i, col.set(tones[Math.floor(s.c * tones.length)]));
  });
  m.castShadow = true;
  m.receiveShadow = true;
  m.computeBoundingSphere();
  scene.add(m);
  // 정원 속 작은 청기와 정자들과 흰 돌기둥 (위성사진의 파란 지붕 자리)
  smallPavilion(scene, 112, -84, { R: 2.0 });
  const pillar = new THREE.Group();
  pillar.add(cyl(0.45, 0.55, 6, 16, WHITE(), 0, 3, 0));
  pillar.add(box(1.2, 0.5, 1.2, WHITE(), 0, 6.2, 0));
  pillar.add(box(1.4, 0.4, 1.4, GRANITE(), 0, 0.2, 0));
  place(pillar, 80, -76);
  scene.add(pillar);
  addCollider(80, -76, 0.7);
}

const fallVert = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const fallFrag = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform float uTime, uNight, uFroth;
uniform sampler2D uFlow;
varying vec2 vUv;
float noise2(vec2 p) {
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  vec4 n=fract(sin(dot(i,vec2(127.1,311.7))+vec4(0.,127.1,311.7,438.8))*43758.5453);
  return mix(mix(n.x,n.y,f.x),mix(n.z,n.w,f.x),f.y);
}
void main() {
  float drift=uTime*.62;
  float wobble=noise2(vec2(vUv.x*17.,vUv.y*3.8+drift));
  float x=vUv.x+.012*(wobble-.5);
  float stream=noise2(vec2(x*39.,vUv.y*1.8+drift));
  float fibers=noise2(vec2(x*137.,vUv.y*5.+drift*2.1));
  vec2 flowUv=vec2(.405+.070*x, .47+.19*fract(vUv.y*.57+drift*.13));
  float film=dot(texture2D(uFlow,flowUv).rgb,vec3(.30,.57,.13));
  float foam=smoothstep(.60,.91,.30*stream+.28*fibers+.42*film)+.24*pow(max(0.,1.-vUv.y),3.);
  float edge=smoothstep(.002,.055,x)*(1.-smoothstep(.945,.998,x));
  vec3 c=mix(vec3(.28,.42,.41),vec3(.95,.97,.92),clamp(.24*film+foam,0.,1.));
  c=mix(c,mix(vec3(.025,.23,.32),vec3(.58,.89,1.),clamp(.27*film+foam,0.,1.)),uNight);
  float a=edge*clamp(.14+.30*stream+.20*fibers+.44*foam,.14,.92);
  // The lower tongues in the Oasis guide photograph contain broken white
  // spray, dark gaps and finer threads than the long exposure at its crest.
  vec2 down=vec2(313.+108.*clamp(x+.025*(wobble-.5),0.,1.),315.+51.*clamp(1.-vUv.y,0.,1.));
  down+=vec2(2.4*sin(vUv.y*6.+drift),2.8*sin(drift+5.*x));
  float streak=dot(texture2D(uFlow,vec2(down.x/640.,1.-down.y/427.)).rgb,vec3(.29,.58,.13));
  float flecks=noise2(vec2(x*63.+wobble*1.7,vUv.y*15.+drift*3.9));
  float spray=smoothstep(.21,.79,.46*streak+.32*flecks+.22*fibers);
  #ifdef OASIS_FLOW
    float fringe=.046+.10*noise2(vec2(vUv.y*10.+drift,4.7));
    edge=smoothstep(fringe-.04,fringe+.035,x)*(1.-smoothstep(.94-fringe,.99-fringe,x));
    float upper=smoothstep(.55,.88,vUv.y);
    a=edge*(.22+.55*spray+.13*upper+.11*foam);
    c=mix(mix(vec3(.38,.48,.46),vec3(.13,.37,.45),uNight),mix(vec3(.90,.94,.92),vec3(.64,.86,.97),uNight),.34+.60*spray);
  #endif
  #ifdef SPIRIT_CASCADE
    // One broken veil over a wet dark face. Only the toe of the fall forms a full weir.
    float streamX=x+.045*sin(vUv.y*6.8)+.023*sin(13.*vUv.y+4.*x);
    float threads=noise2(vec2(streamX*6.7,vUv.y*4.5+drift*.20));
    float vein=smoothstep(.28,.83,.46*threads+.54*spray);
    float lowWeir=1.-smoothstep(.128,.175,vUv.y);
    float upper=1.-.76*smoothstep(.92,1.3,vUv.y);
    a=edge*mix((.028+.66*vein)*upper,.22+.28*spray,lowWeir);
    c=mix(mix(vec3(.38,.45,.43),vec3(.13,.38,.44),uNight),mix(vec3(.89,.93,.90),vec3(.55,.82,.97),uNight),.28+.66*vein);
  #endif
  #ifdef CREST_CURTAIN
    float strands=noise2(vec2(x*103.+wobble*.55,vUv.y*3.2+drift));
    float lace=smoothstep(.42,.81,fibers*.48+strands*.52);
    a=edge*(.13+.51*lace+.12*foam);
    c=mix(c,mix(vec3(.81,.89,.89),vec3(.56,.86,1.),uNight),.43+.31*lace);
  #endif
  #ifdef BROKEN_WATER
    float fringe=.045+.12*noise2(vec2(vUv.y*5.+drift*.19,x*2.+9.));
    edge=smoothstep(fringe-.045,fringe+.045,x)*(1.-smoothstep(.97-fringe,1.02-fringe,x));
    a=edge*(.09+.60*spray+.16*fibers);
    c=mix(c,mix(vec3(.89,.93,.90),vec3(.62,.85,.95),uNight),.31+.43*spray);
  #endif
  float rush=uFroth*(.45+.5*fibers+.20*foam);
  c=mix(c,mix(vec3(.88,.94,.93),vec3(.63,.82,.89),uNight),rush);
  gl_FragColor = vec4(c, min(1.,a+edge*rush*.37));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;


function buildWaterfall(scene) {
  // 하나님 폭포 (사진처럼): 꼭대기 정자 아래 넓은 물 커튼 → 가운데 소(POOL) → 여러 단의 넓은 계단 폭포 → 월명호
  const mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uNight: {value:0}, uFroth: {value:0} }]),
    vertexShader: fallVert,
    fragmentShader: fallFrag,
    transparent: true,
    depthWrite: false,
    fog: true,
    side: THREE.DoubleSide,
  });
  const wetPhoto=new THREE.TextureLoader().load('/wol/works/oasis-falls-o1.fed296ae.webp');
  wetPhoto.colorSpace=THREE.SRGBColorSpace;wetPhoto.anisotropy=4;
  mat.uniforms.uFlow={value:wetPhoto};
  const mineral=new THREE.MeshStandardMaterial({map:wetPhoto,roughness:.56,metalness:.04,side:THREE.DoubleSide,
    emissiveMap:wetPhoto,emissive:'#1887ad',emissiveIntensity:.03});
  mineral.userData.dayIntensity=.13;mineral.userData.nightWash=1.25;nightMaterials.push(mineral);
  const wetBlocks = wetGraniteBlocks();
  const g = new THREE.Group();
  const wet=(x,y,z,w,h,d,angle,id)=>{
    const stone=mesh(wetBlocks[id%wetBlocks.length],mineral);
    stone.position.set(x,y,z);stone.rotation.y=angle;stone.scale.set(w,h,d);g.add(stone);
    return stone;
  };
  const greys = ['#b6b4ae', '#9e9c96', '#c9c7c1', '#8a8882', '#6f6d68'].map((c) => lam(c, { flatShading: true }));
  const rand = rng(91);
  const curtain = mat.clone();
  curtain.uniforms = mat.uniforms;
  curtain.defines = { CREST_CURTAIN: 1 };
  const rapids = mat.clone();
  rapids.defines = { BROKEN_WATER: 1 };
  rapids.uniforms = { ...mat.uniforms, uFroth: { value: .24 } };
  const sheetAt = (x, yTop, z, w, h, water = mat) => {
    const surface=new THREE.PlaneGeometry(w,h,14,5),pos=surface.attributes.position;
    for(let i=0;i<pos.count;i++){
      const u=surface.attributes.uv.getX(i),v=surface.attributes.uv.getY(i);
      pos.setZ(i,.035*Math.sin(6.2*u+z)+.19*(1-v)*(1-v));
      const taper=water===rapids ? 1-(1-v)*(.17+.18*Math.sin(1.1*z+2.8*v)) : 1;
      pos.setX(i,pos.getX(i)*taper+.035*Math.sin(15*u+3*v+x));
    }
    const sh = new THREE.Mesh(surface, water);
    sh.position.set(x, yTop - h / 2, z);
    sh.rotation.y = Math.PI / 2; // 동쪽(월명호) 을 바라봄
    sh.renderOrder = 2;
    g.add(sh);
  };
  g.name = '하나님폭포·월명호 물길';
  // 1) 위: 넓은 물 커튼 (폭 7m)
  const W = 7;
  const cx = POOL.x - POOL.r - 0.6;
  const top = FALL_CREST;
  const hh = top - POOL.water;
  // Uneven interlocking shelves. Their front faces sit behind, never across, the falling film.
  const levels=[POOL.water, POOL.water+hh*.28, POOL.water+hh*.58, top];
  const faces=[cx+1.68,cx+.86,cx+.02];
  const basalt = mineral.clone();
  basalt.color.set('#535f60');
  nightMaterials.push(basalt);
  for(let row=0;row<3;row++){
    const low=levels[row],high=levels[row+1],front=faces[row],width=W+(2-row)*.37;
    for(let j=0;j<5;j++){
      const z=POOL.z-width/2+(j+.5)*width/5;
      const lift=(rand()-.5)*.22;
      const face = wet(front-1.20,low-.44,z,2.30,high-low+.48+lift,width/5*1.18,(rand()-.5)*.09,row*5+j);
      if (row === 2) face.material = basalt;
    }
    const channels=row===2 ? [[0,.98]] : row===1 ? [[-.33,.25],[-.025,.18],[.275,.28]] : [[-.32,.16],[-.07,.25],[.30,.22]];
    for(const [off,span] of channels)sheetAt(front+.095,high+.05,POOL.z+off*width,span*width,high-low+.15,row===2 ? curtain : rapids);
    if(row>0) {
      const bed=new THREE.Mesh(new THREE.PlaneGeometry(.99,width*.87).rotateX(-Math.PI/2),mat);
      bed.position.set(front+.43,low+.065,POOL.z);bed.renderOrder=2;g.add(bed);
    }
  }
  // The pavilion's white footings meet the granite at the lip.
  for(let j=0;j<6;j++) wet(cx-1.4,top-.30,POOL.z+(j-2.5)*1.43,1.87,.88+rand()*.57,1.64,(rand()-.5)*.26,j);
  // The upper curtain is set between two continuous shoulders of granite.
  const banks = stoneGroup(scene, '하나님폭포의 양쪽 암벽', waterfallGranite());
  for (const side of [-1, 1]) {
    for (let column = 0; column < 4; column++) {
      const z = POOL.z + side * (W / 2 + 1.06 + column * 1.75),
        x = cx + 0.32 - 0.52 * column;
      const yaw = (rand() - 0.5) * 0.48,
        w = 2.7 + rand() * 0.57,
        d = 2.19 + rand() * 0.61;
      let bottom = Math.min(footing(x, z, w, d, yaw), POOL.water - 0.4);
      const crown = Math.max(H(x, z) + 0.9, top - 0.37 - column * 0.68 + rand() * 0.51);
      const rise = (crown - bottom) / 3;
      for (let tier = 0; tier < 3; tier++) {
        banks.add(
          tier === 2 ? 'block' : 'slab',
          x - tier * 0.25,
          bottom,
          z,
          w - tier * 0.18,
          rise + 0.21,
          d - tier * 0.13,
          yaw,
          ['#7d8584', '#979b94', '#b2b1a7'][tier],
          side * (rand() - 0.5) * 0.045,
        );
        bottom += rise;
      }
      if (column % 2 === 0)
        banks.add('blade', x - 0.55, bottom - 0.24, z, 0.93, 1.6 + rand() * 1.44, 1.18, yaw, '#a7aaa4', side * 0.055);
    }
    addCollider(cx - 0.5, POOL.z + side * (W / 2 + 1.4), 1.6);
  }
  addCollider(cx - 1.4, POOL.z, 3.2);
  // 2) 가운데 소 둘레 돌
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    if (Math.cos(a) > 0.75) continue; // 동쪽은 아래 폭포로 열림
    const rx = POOL.x + Math.cos(a) * (POOL.r + 0.7);
    const rz = POOL.z + Math.sin(a) * (POOL.r + 0.7);
    g.add(rock(0.9 + rand() * 0.5, 0.55 + rand() * 0.4, 0.8, rx, POOL.water + 0.3, rz, 460 + i, greys[i % greys.length]));
  }
  // 3) 아래: 소에서 월명호 쪽으로 넓은 계단 폭포 (폭 8m)
  const x0 = SPILLWAY.start, x1 = SPILLWAY.end;
  const steps = 6, W2 = SPILLWAY.halfWidth * 2;
  let y = POOL.water;
  const yEnd = LAKE.water;
  const dx = (x1 - x0) / steps;
  const dy = (y - yEnd) / steps;
  for (let i = 0; i < steps; i++) {
    const xa = x0 + i * dx;
    const ny = y - dy;
    // Each tread has a shallow moving film over staggered slabs, and a split overfall at its toe.
    for(let j=0;j<3;j++) {
      const z=POOL.z+(j-1)*W2/3;
      wet(xa+dx*.47,ny-.49,z,dx*1.12,y-ny+.46,W2*.39,(rand()-.5)*.06,i+j);
    }
    // The lower rapids fan out around the panda's boulder; dry stone stays
    // visible between the two tongues. Widths and lip offsets vary by tread.
    const split = i / (steps - 1), bend = Math.sin(i * 1.67);
    const close = .15 + .095*split;
    for(const side of [-1,1]){
      const span=W2*(.46+.055*side*bend-.09*Math.sin(Math.PI*split));
      const z=POOL.z + side*W2*(close+.07) + .28*bend;
      const wat=new THREE.Mesh(new THREE.PlaneGeometry(dx+.1,span).rotateX(-Math.PI/2),mat);
      wat.position.set(xa+dx*.5,y+.055,z);wat.renderOrder=2;g.add(wat);
      sheetAt(xa+dx+.055,y+.05,z,span,dy+.16,rapids);
    }
    // 단 사이 돌 기둥과 둥근 바위
    for (const side of [-1, 1]) {
      const bankX=Math.max(xa+dx*.5,FALL_BRIDGE.x+FALL_BRIDGE.halfWidth+.94);
      g.add(rock(0.9, 0.9 + rand() * 0.6, 0.9, bankX, y + 0.4, POOL.z + side * (W2 / 2 + 0.5), 470 + i * 2 + side, greys[(i + 2) % greys.length]));
      if (i % 2 === 0) g.add(box(0.45, 2.2 + rand(), 0.45, greys[4], xa + dx * 0.3, y + 1.0, POOL.z + side * (W2 / 2 + 1.4)));
      addCollider(bankX, POOL.z + side * (W2 / 2 + 0.6), 0.9);
    }
    y = ny;
  }
  // 소 앞을 가로지르는 산책 다리 (청록 유리 난간, 양쪽 돌기둥)
  {
    const bx = FALL_BRIDGE.x;
    const by = FALL_BRIDGE.y - 0.125;
    const span = FALL_BRIDGE.halfLength * 2;
    const deck = box(FALL_BRIDGE.halfWidth * 2, 0.25, span, lam('#d8d6d0'), bx, by, FALL_BRIDGE.z);
    g.add(deck);
    const glass = new THREE.MeshLambertMaterial({ color: '#60cbb8', transparent: true, opacity: 0.43, depthWrite:false });
    for (const off of [-0.85, 0.85]) {
      const gl = mesh(new THREE.BoxGeometry(0.06, 1.0, span), glass, { cast: false });
      gl.position.set(bx + off, by + 0.6, POOL.z);
      gl.userData.noMerge = true;
      g.add(gl);
      const rail = lam('#8baba4');
      g.add(box(.07,.062,span,rail,bx+off,by+1.13,POOL.z));
      for(let j=0;j<=8;j++) g.add(box(.055,1.02,.055,rail,bx+off,by+.61,POOL.z-span/2+j*span/8));
    }
    for (const s2 of [-1, 1]) g.add(box(0.5, 2.6, 0.5, lam('#8f8c86', { flatShading: true }), bx + 1.2, by + 1.1, POOL.z + s2 * 2.2));
  }
  // 아래 계단 폭포 가운데 바위 위 판다 조각
  {
    const px = x0 + (x1 - x0) * 0.55;
    const py = POOL.water - (POOL.water - LAKE.water) * .5 + .5;
    g.add(rock(1.1, 0.9, 1.0, px, py - 0.6, POOL.z + 0.6, 499, greys[3]));
    const white = lam('#f2f1ec');
    const black = lam('#222');
    g.add(mesh(new THREE.SphereGeometry(0.35, 10, 8), white).translateX(px).translateY(py + 0.35).translateZ(POOL.z + 0.6));
    g.add(mesh(new THREE.SphereGeometry(0.24, 10, 8), white).translateX(px + 0.3).translateY(py + 0.72).translateZ(POOL.z + 0.6));
    for (const s2 of [-1, 1]) g.add(mesh(new THREE.SphereGeometry(0.08, 6, 5), black).translateX(px + 0.3).translateY(py + 0.95).translateZ(POOL.z + 0.6 + s2 * 0.15));
  }
  // Broad lower courses carry the split upright faces on both shoulders of the falls.
  {
    const tones = ['#979993', '#767d7b', '#bdbbb1', '#a5aaa4', '#656e70'];
    const tint = () => tones[Math.floor(rand() * tones.length)];
    for (const side of [-1, 1])
      for (let row = 0; row < 5; row++) {
        for (let x = cx - 7; x < x1; x += 2.0 + rand() * 0.72) {
          const off = W2 / 2 + 1.3 + row * 2.28 + rand() * 0.62;
          const z = POOL.z + side * off;
          if (pondEdge(x, z) < 2 || pathDistance(x, z) < 1.9) continue;
          const yaw = (rand() - 0.5) * 0.8,
            w = 2.1 + rand() * 0.94,
            d = 1.8 + rand() * 0.7;
          const base = footing(x, z, w, d, yaw),
            shoulder = 0.72 + rand() * 0.83;
          banks.add('slab', x, base, z, w, H(x, z) - base + shoulder, d, yaw, tint());
          if (rand() < 0.52) {
            const bladeHeight = Math.max(1, 3 - Math.max(0, x - cx) * 0.09) * (0.55 + rand());
            banks.add(
              'blade',
              x,
              H(x, z) + shoulder - 0.2,
              z,
              w * (0.27 + rand() * 0.23),
              bladeHeight,
              d * 0.52,
              yaw + 0.23,
              tint(),
              (rand() - 0.5) * 0.12,
            );
          }
        }
      }
    banks.finish();
    for (let i = 0; i < 8; i++) {
      const side = i % 2 ? 1 : -1;
      const tx = cx - 4 + rand() * (x1 - cx);
      const tz = POOL.z + side * (W2 / 2 + 3 + rand() * 8);
      if (pondEdge(tx, tz) < 2 || pathDistance(tx, tz)<1.3) continue;
      const t = makeSculptedPine(1300 + i, 0.55 + rand() * 0.25, true);
      t.position.set(tx, H(tx, tz), tz);
      scene.add(t);
    }
  }
  // 아래 소 (월명호로 이어지는 얕은 물)
  const foot = mesh(new THREE.CircleGeometry(W2 / 2 + 1, 24).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({color:0xaac6bd,transparent:true,opacity:.25,depthWrite:false}), { cast: false });
  foot.scale.set(0.7, 1, 1);
  foot.position.set(x1 + 0.3, yEnd + 0.025, POOL.z);
  g.add(foot);
  addCollider(x0 + (x1 - x0) / 2, POOL.z, 2.5);
  // 둘레 둥근 회색 바위와 선돌
  for (let i = 0; i < 26; i++) {
    const side = i % 2 ? 1 : -1;
    const along = rand() * (x1 - cx + 4) + cx - 3;
    const off = W2 / 2 + 2.5 + rand() * 5;
    const rx = along;
    const rz = POOL.z + side * off;
    if (pondEdge(rx, rz) < 2 || pathDistance(rx,rz)<1.4) continue;
    const tall = rand() < 0.3;
    const sz = 0.8 + rand() * 0.9;
    g.add(rock(tall ? sz * 0.5 : sz * 1.1, tall ? 1.6 + rand() * 2 : sz * 0.8, sz * 0.8, rx, H(rx, rz) + (tall ? 1.2 : sz * 0.4), rz, 480 + i, greys[i % greys.length], 1));
  }
  scene.add(occlude(g));
  const mist = [];
  for (let i = 0; i < 3; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: getGlowTexture(), color: '#ffffff', transparent: true, opacity: 0.3, depthWrite: false }));
    sp.position.set(cx + 1.2, POOL.water + 0.5, POOL.z + (i - 1) * 1.6);
    sp.scale.setScalar(2.6);
    sp.userData.phase = i * 1.7;
    scene.add(sp);
    mist.push(sp);
  }
  return { mat, mist, pos: new THREE.Vector3(POOL.x, POOL.water + 2, POOL.z) };
}

// ───────────────────────── 형상돌 (자연석) ─────────────────────────
function buildSaintRock() {
  // 둥근 받침 위의 커다란 주황빛 바위, 둘레는 흰 자갈 원
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(7.2, 7.2, 0.12, 40), lam('#e3e0d8'), { cast: false }).translateY(0.06));
  g.add(mesh(new THREE.CylinderGeometry(3.9, 4.2, 0.6, 16), GRANITE()).translateY(0.3));
  const r = mesh(strataRock(5, ['#c98a52', '#b5713f', '#d9a46e', '#a8653a'], 2, 0.2), lam('#ffffff', { vertexColors: true, flatShading: true }));
  r.scale.set(4.4, 2.5, 3.0);
  r.position.y = 0.6 + 2.2;
  g.add(r);
  return g;
}
function buildBigFace() {
  // 켜켜이 쌓인 갈색 사암 (옆에서 보면 얼굴)
  const g = new THREE.Group();
  const cols = ['#9c7c5e', '#8a6c50', '#ab8b6b', '#7d6249'];
  const layers = [
    [3.2, 1.0, 2.6, 0, 1.0, 0],
    [3.4, 1.0, 2.5, 0.3, 2.6, 0.1],
    [3.0, 0.95, 2.3, 0.6, 4.0, -0.1],
    [2.3, 0.8, 2.0, 0.2, 5.1, 0],
  ];
  layers.forEach(([sx, sy, sz, x, y, z], i) => {
    const m = mesh(strataRock(30 + i, cols, 2, 0.25), lam('#ffffff', { vertexColors: true, flatShading: true }));
    m.scale.set(sx, sy, sz);
    m.position.set(x, y, z);
    m.rotation.y = i * 0.2;
    g.add(m);
  });
  return g;
}
function buildElephant() {
  // 잔디 위 회색 선바위: 앞쪽 아래로 늘어진 '코'
  const g = new THREE.Group();
  const s = lam('#76736c', { flatShading: true });
  g.add(mesh(new THREE.CircleGeometry(5.5, 24).rotateX(-Math.PI / 2), lam('#6faa4c'), { cast: false }).translateY(0.05));
  g.add(rock(1.9, 2.8, 1.5, 0, 2.6, 0, 61, s, 2));
  g.add(rock(1.2, 1.1, 1.1, 0, 4.6, 0.4, 62, s, 2));
  g.add(rock(0.6, 1.5, 0.55, 0, 1.6, 1.2, 63, s, 1));
  return g;
}
function placeSculpture(scene, id, builder, rotY, colR, at = null) {
  const l = LANDMARK_BY_ID[id];
  const off = at || sideOffset(l.x, l.z, colR + 2.5);
  const g = builder();
  place(g, off[0], off[1], rotY);
  scene.add(occlude(g));
  addCollider(off[0], off[1], colR);
  l.focus = off;
  return g;
}

/**
 * 실제 사진으로 만든 부조 모델을 얹고, 사진을 다 받으면 대신 쓰던 모델(proxy)을 숨긴다.
 * 정면은 순간이동 자리(spot) 쪽, 없으면 명소 자리, 그것도 겹치면 운동장 쪽을 본다.
 */
function photoWork(scene, id, proxy, pos, height, opts = {}) {
  const l = LANDMARK_BY_ID[id];
  if (!l || !l.work || !hasCutout(l.work)) return null;
  proxy.userData.proxy = true;
  const far = (p) => p && Math.hypot(p[0] - pos[0], p[1] - pos[1]) > 3;
  const field = LANDMARK_BY_ID.field;
  const view = far(l.spot) ? l.spot : far([l.x, l.z]) ? [l.x, l.z] : [field.x, field.z];
  const yaw = Math.atan2(view[0] - pos[0], view[1] - pos[1]);
  if (!far(l.spot)) l.spot = [pos[0] + Math.sin(yaw) * (height * 1.4 + 6), pos[1] + Math.cos(yaw) * (height * 1.4 + 6)];
  return buildRelief(scene, l.work, { x: pos[0], z: pos[1], yaw, height, ...opts, onReady: () => (proxy.visible = false) });
}

/** 길에서 벗어난 근처 자리 찾기 (성령길·성자길의 차도와 갓길 위는 피한다) */
function sideOffset(x, z, dist) {
  let best = [x, z];
  let bestScore = -1e9;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const tx = x + Math.cos(a) * dist;
    const tz = z + Math.sin(a) * dist;
    const score = Math.min(pathDistance(tx, tz), 6) - Math.abs(H(tx, tz) - H(x, z)) * 0.3 - (pondEdge(tx, tz) < 2 ? 50 : 0) - (onTrail(tx, tz, 0.6) ? 50 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = [tx, tz];
    }
  }
  return best;
}

// ───────────────────────── 작품나무: 굽은 적송 ─────────────────────────
export function makeSculptedPine(seed = 1, scale = 1, sunlit = false) {
  const rand = rng(seed * 97 + 13);
  const g = new THREE.Group();
  const bark = lam('#9b5a3a');
  const barkLow = lam('#6e5646');
  const leaf = pineBough(sunlit);
  const lean = (rand() - 0.5) * 2.2;
  const pts = [new THREE.Vector3(0, 0, 0)];
  let px = 0;
  let pz = 0;
  for (let i = 1; i <= 5; i++) {
    px += lean * (i < 3 ? 0.9 : -0.4) + (rand() - 0.5) * 0.8;
    pz += (rand() - 0.5) * 0.9;
    pts.push(new THREE.Vector3(px, i * 1.15, pz));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  g.add(mesh(new THREE.TubeGeometry(curve, 24, 0.32, 8), barkLow));
  const upper = new THREE.CatmullRomCurve3(pts.slice(2));
  g.add(mesh(new THREE.TubeGeometry(upper, 16, 0.24, 8), bark));
  // 가지와 잎 무리
  const nb = 4 + Math.floor(rand() * 2);
  for (let b = 0; b < nb; b++) {
    const t = 0.45 + (b / nb) * 0.5;
    const start = curve.getPointAt(t);
    const a = rand() * Math.PI * 2;
    const L = 1.8 + rand() * 1.6;
    const end = start.clone().add(new THREE.Vector3(Math.cos(a) * L, 0.2 + rand() * 0.6, Math.sin(a) * L));
    const mid = start.clone().lerp(end, 0.5).add(new THREE.Vector3(0, 0.35, 0));
    g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([start, mid, end]), 6, 0.09, 5), bark));
    const pad = mesh(leaf.shape, leaf.mat);
    pad.scale.set(1.05 + rand() * .60, .87, 1.05 + rand() * .40);
    pad.rotation.y = a;
    pad.position.copy(end).add(new THREE.Vector3(0, 0.25, 0));
    g.add(pad);
    if (sunlit) {
      const tip = mesh(leaf.shape, leaf.mat);
      tip.position.copy(end).add(new THREE.Vector3(.76*Math.cos(a+.8), .58, .76*Math.sin(a+.8)));
      tip.scale.set(.83,.70,.68);
      tip.rotation.y = a+1.15;
      g.add(tip);
    }
  }
  const top = mesh(leaf.shape, leaf.mat);
  top.scale.set(1.55, 1.18, 1.4);
  top.position.copy(pts[pts.length - 1]).add(new THREE.Vector3(0, 0.3, 0));
  g.add(top);
  g.scale.setScalar(scale);
  return g;
}

// Three fused trunks and the spreading left crown follow the front and side photographs.
// A circular cross-section lets the same tree read correctly from the memorial and the lawn.
function symbolPine() {
  const tree = new THREE.Group(),
    bough = pineBough();
  const image = new THREE.TextureLoader().load('/wol/works/symbol-bark.0dba465d.webp');
  image.wrapT = image.wrapS = THREE.RepeatWrapping;
  image.colorSpace = THREE.SRGBColorSpace;
  image.anisotropy = 4;
  const bark = new THREE.MeshLambertMaterial({ map: image });
  function branch(points, radii) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    const n = Math.max(8, points.length * 4),
      frames = curve.computeFrenetFrames(n, false);
    const pos = [],
      uv = [],
      idx = [],
      rings = 9;
    const length = curve.getLength();
    for (let j = 0; j <= n; j++) {
      const t = j / n,
        center = curve.getPointAt(t),
        f = t * (radii.length - 1),
        k = Math.min(Math.floor(f), radii.length - 2);
      const radius = THREE.MathUtils.lerp(radii[k], radii[k + 1], f - k);
      for (let i = 0; i <= rings; i++) {
        const a = (i / rings) * Math.PI * 2;
        const p = center
          .clone()
          .addScaledVector(frames.normals[j], Math.cos(a) * radius)
          .addScaledVector(frames.binormals[j], Math.sin(a) * radius * 0.86);
        pos.push(...p.toArray());
        uv.push((i / rings) * 2, t * length * 0.61);
        if (j && i) {
          const b = j * (rings + 1) + i;
          idx.push(b - rings - 2, b - rings - 1, b, b - rings - 2, b, b - 1);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    tree.add(mesh(geo, bark));
  }
  const leaders = [
    [
      [0, -0.13, 0],
      [-0.45, 1.18, 0.06],
      [-1.17, 2.52, 0.12],
      [-1.27, 3.45, 0.02],
      [-1.06, 4.22, -0.12],
      [-1.35, 5.43, 0.06],
      [-2.48, 6.25, 0.28],
    ],
    [
      [0.1, -0.13, 0.06],
      [0.25, 1.17, 0.05],
      [0.02, 2.29, 0.08],
      [0.13, 3.51, 0.02],
      [0.27, 4.48, -0.21],
      [-0.13, 5.65, -0.22],
      [0.12, 6.95, -0.08],
    ],
    [
      [0.19, -0.12, -0.05],
      [0.58, 1.31, -0.32],
      [0.91, 2.46, -0.52],
      [0.82, 3.82, -0.74],
      [0.53, 4.96, -0.94],
      [1.12, 6.18, -1.02],
      [1.65, 6.74, -1.2],
    ],
  ];
  for (const path of leaders) branch(path, [0.4, 0.32, 0.26, 0.205, 0.157, 0.102, 0.039]);
  const sprays = [
    [-1.18, 3.86, 0.11, -3.67, 4.36, 1.0],
    [-1.32, 4.85, -0.08, -4.55, 5.78, 0.49],
    [-1.86, 5.85, 0.18, -3.4, 7.0, -0.49],
    [0.2, 4.7, -0.15, 1.98, 5.72, 0.68],
    [-0.16, 5.65, -0.18, -1.35, 7.22, -1.1],
    [0.08, 6.7, -0.08, 0.18, 8.12, 0.17],
    [0.84, 3.97, -0.74, 2.41, 5.16, -1.33],
    [0.82, 5.69, -0.96, 2.46, 6.66, -1.57],
    [1.31, 6.22, -1.07, 1.76, 7.64, -0.66],
  ];
  sprays.forEach(([x, y, z, ex, ey, ez], i) => {
    const end = [ex, ey, ez],
      bend = [x + (ex - x) * 0.49, y + 0.08, z + (ez - z) * 0.62];
    branch([[x, y, z], bend, [ex - 0.19, ey - 0.27, ez + 0.09], end], [0.135, 0.094, 0.055, 0.021]);
    for (let j = 0; j < 3; j++) {
      const a = i * 2.37 + j * 2.07,
        dx = Math.cos(a) * 0.65,
        dz = Math.sin(a) * 0.61;
      const tip = [ex + dx, ey + 0.12 + j * 0.1, ez + dz];
      branch([bend, [ex + dx * 0.48, ey - 0.05, ez + dz * 0.43], tip], [0.054, 0.032, 0.015]);
      const pad = mesh(bough.shape, bough.mat);
      pad.position.set(...tip);
      pad.rotation.y = a;
      pad.scale.set(1.04 + j * 0.09, 0.65, 1.12);
      tree.add(pad);
    }
  });
  tree.name = '생가터기념관 앞 상징솔';
  return tree;
}

function buildFeatureTrees(scene) {
  // [명소, 대신 쓸 나무 크기, 실제 사진 부조 높이(m)]
  const spec = [
    ['realize', 1.25, 3.8],
    ['spirit', 1.4, 5.0],
    ['symbol', 1, 0],
    ['kingchair', 1.3, 0],
    ['target', 2.12, 0],
  ];
  spec.forEach(([id, scale, photoH], i) => {
    const l = LANDMARK_BY_ID[id];
    // 상징솔은 생가터기념관 바로 앞 정확한 자리 (1~2m)
    const {x,z} = l;
    l.focus = [x, z];
    const t = id === 'symbol' ? symbolPine() : makeSculptedPine(17 + i * 5, scale);
    t.position.set(x, H(x, z) - 0.1, z);
    t.rotation.y = id === 'symbol' ? 0 : i * 1.3;
    scene.add(t);
    if (photoH) photoWork(scene, id, t, [x, z], photoH, { sink: 0.2, depth: photoH * 0.12 });
    addCollider(x, z, id === 'symbol' ? SYMBOL_TRUNK_RADIUS : 0.5 * scale);
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const rx = x + Math.cos(a) * 2.4;
      const rz = z + Math.sin(a) * 2.4;
      scene.add(rock(0.3, 0.2, 0.28, rx, H(rx, rz) + 0.1, rz, k + scale * 10, STONE(), 0));
    }
  });
  rootKingPine(scene,LANDMARK_BY_ID.rootpine,makeSculptedPine);
}

// ───────────────────────── 기도동산: 하얀 돌계단과 둥근 마당 ─────────────────────────
function buildPrayerHill(scene) {
  const { x, z } = LANDMARK_BY_ID.prayer;
  const y = H(x, z);
  // 꼭대기로 이어지는 길을 따라 흰 디딤돌 계단
  const steps = [];
  const curbs = [];
  for (const p of PATHS) {
    for (let i = 0; i < p.pts.length - 1; i++) {
      const [ax, az] = p.pts[i];
      const [bx, bz] = p.pts[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      const rot = Math.atan2(bx - ax, bz - az);
      const nx = Math.cos(rot);
      const nz = -Math.sin(rot);
      for (let d = 0; d < len; d += 0.9) {
        const sx = ax + ((bx - ax) * d) / len;
        const sz = az + ((bz - az) * d) / len;
        const r = Math.hypot(sx - x, sz - z);
        if (r < 10 || r > 48 || stairDist(sx,sz)<4.3) continue;
        steps.push([sx, H(sx, sz) + 0.08, sz, rot]);
        curbs.push([sx + nx * 1.7, H(sx + nx * 1.7, sz + nz * 1.7) + 0.2, sz + nz * 1.7, rot]);
        curbs.push([sx - nx * 1.7, H(sx - nx * 1.7, sz - nz * 1.7) + 0.2, sz - nz * 1.7, rot]);
      }
    }
  }
  const put = (geo, list, mat) => {
    if (!list.length) return;
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    const m4 = new THREE.Matrix4();
    list.forEach(([px, py, pz, r], i) => {
      m4.compose(new THREE.Vector3(px, py, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r, 0)), new THREE.Vector3(1, 1, 1));
      m.setMatrixAt(i, m4);
    });
    m.receiveShadow = true;
    m.computeBoundingSphere();
    scene.add(m);
  };
  put(new THREE.BoxGeometry(3.0, 0.22, 0.85), steps, lam('#e8e6df'));
  put(new THREE.BoxGeometry(0.3, 0.45, 0.95), curbs, GRANITE());
  // The upper flights pass through the edge of the clearing. Fit its paving to the bank
  // and leave that strip open so the stone treads stay visible all the way to the pine.
  const paving = [],
    sectors = 84,
    rings = 15;
  const point = (ring, i) => {
    const angle = (i * Math.PI * 2) / sectors,
      radius = (9.5 * ring) / rings;
    const px = x + Math.cos(angle) * radius,
      pz = z + Math.sin(angle) * radius;
    return [px, H(px, pz) + 0.045, pz];
  };
  function triangle(a, b, c) {
    if ([a, b, c].every(([px, , pz]) => stairDist(px, pz) > 1.62)) paving.push(...a, ...b, ...c);
  }
  for (let j = 0; j < rings; j++)
    for (let i = 0; i < sectors; i++) {
      const a = point(j, i),
        b = point(j, i + 1),
        c = point(j + 1, i),
        d = point(j + 1, i + 1);
      triangle(a, d, c);
      if (j > 0) triangle(a, b, d);
    }
  const surface = new THREE.BufferGeometry();
  surface.setAttribute('position', new THREE.Float32BufferAttribute(paving, 3));
  surface.computeVertexNormals();
  const clearing = mesh(surface, lam('#c9c1aa'), { cast: false });
  clearing.name = '기도동산 마당 포장';
  scene.add(clearing);
  scene.add(
    mesh(new THREE.CircleGeometry(4, 32).rotateX(-Math.PI / 2), lam('#c9c3b6'), { cast: false })
      .translateX(x)
      .translateY(y + 0.062)
      .translateZ(z),
  );
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const bx = x + Math.cos(a) * 6.2;
    const bz = z + Math.sin(a) * 6.2;
    if (stairDist(bx,bz)<2.6) continue;
    const b = box(1.3, 0.45, 0.5, GRANITE(), bx, y + 0.23, bz);
    b.rotation.y = -a + Math.PI / 2;
    scene.add(b);
    addCollider(bx, bz, 0.45);
  }
  const rand = rng(5);
  for (let i = 0; i < 9; i++) {
    const a = rand() * Math.PI * 2;
    const rx = x + Math.cos(a) * (8 + rand() * 1.5);
    const rz = z + Math.sin(a) * (8 + rand() * 1.5);
    if (pathDistance(rx, rz) < 2) continue;
    const s = 0.6 + rand() * 0.8;
    scene.add(rock(s * 1.2, s * 0.8, s, rx, H(rx, rz) + s * 0.4, rz, 500 + i));
    addCollider(rx, rz, s);
  }
  const marker = rock(1.3, 1.2, 0.6, x - 3, y + 1.0, z - 8.6, 51, STONE());
  scene.add(marker);
  addCollider(x - 3, z - 8.6, 1.2);
  // 돌에 붙인 이름판: 장소 이름을 따른다 (운영자가 이름을 바꾸면 다시 들어올 때 함께 바뀐다)
  const plate = mesh(new THREE.PlaneGeometry(1.8, 0.68), new THREE.MeshLambertMaterial({ map: makeSignTexture(LANDMARK_BY_ID.prayer.name), transparent: true }), { cast: false });
  plate.position.set(x - 3, y + 1.25, z - 7.92);
  scene.add(plate);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.2;
    const tx = x + Math.cos(a) * (13 + (i % 3) * 2);
    const tz = z + Math.sin(a) * (13 + (i % 3) * 2);
    if (pathDistance(tx, tz) < 2.5) continue;
    const t = makeSculptedPine(700 + i, 1.0 + (i % 4) * 0.12);
    t.position.set(tx, H(tx, tz) - 0.1, tz);
    t.rotation.y = a * 3;
    scene.add(t);
    addCollider(tx, tz, 0.45);
  }
}

// ───────────────────────── 전망대 (남쪽 골짜기를 바라봄) ─────────────────────────
function buildDeck(scene) {
  const { x: lx, z: lz } = LANDMARK_BY_ID.deck;
  const x0 = lx - 5;
  const x1 = lx + 5;
  const z0 = lz - 1;
  const z1 = lz + 9;
  const y = H(lx, lz) + 0.35;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const g = new THREE.Group();
  g.add(box(x1 - x0, 0.22, z1 - z0, WOOD(), cx, y - 0.11, cz));
  for (const px of [x0 + 0.3, cx, x1 - 0.3]) {
    for (const pz of [z0 + 0.3, cz, z1 - 0.3]) {
      const gy = H(px, pz);
      const h = y - gy + 0.3;
      if (h > 0.3) g.add(box(0.28, h, 0.28, WOOD_DARK(), px, gy + h / 2 - 0.3, pz));
    }
  }
  const rail = WOOD_DARK();
  g.add(box(x1 - x0, 0.1, 0.1, rail, cx, y + 1.0, z1));
  g.add(box(0.1, 0.1, z1 - z0, rail, x0, y + 1.0, cz));
  g.add(box(0.1, 0.1, z1 - z0, rail, x1, y + 1.0, cz));
  for (let t = 0; t <= 10; t++) {
    g.add(box(0.08, 1.0, 0.08, rail, x0 + t, y + 0.5, z1));
    g.add(box(0.08, 1.0, 0.08, rail, x0, y + 0.5, z0 + t));
    g.add(box(0.08, 1.0, 0.08, rail, x1, y + 0.5, z0 + t));
  }
  scene.add(g);
  addFloor({ x0, x1, z0: z0 - 0.5, z1, y });
  addWall(x0, z1, x1, z1, 0.25);
  addWall(x0, z0 + 1.2, x0, z1, 0.25);
  addWall(x1, z0 + 1.2, x1, z1, 0.25);
}

// ───────────────────────── 별봉정 ─────────────────────────
function buildStarPeak(scene) {
  const { x, z } = LANDMARK_BY_ID.starpeak;
  // 사진처럼: 흰 돌 2단 팔각 받침 + 붉은 기둥 + 갈색 지붕
  const pav = buildOctPavilion({ R: 2.8, colH: 2.9, base: 'stone2', baseH: 2.4, upper: false, roofColor: '#6b4a32' });
  place(pav, x, z, 0, -0.1);
  scene.add(pav);
  for (const f of pav.userData.floors) addFloor({ x, z, r: f.r, y: pav.position.y + f.y });
  for (const [cx, cz] of pav.userData.cols) addCollider(x + cx, z + cz, 0.22);
}

// ───────────────────────── 구상 미술관 (흰 건물) ─────────────────────────
// 설문·공식 안내도·항공사진에 따라 "지금은 없는 곳"으로 정리했다 (docs/WMD_CONTENT_REVIEW.md).
// 장소 정보의 '이용 가능'(available)이 꺼져 있으면 건물·충돌 벽·밤 조명을 모두 만들지 않는다. 자갈 마당과 숲의 빈터는 그대로 둔다.
function buildMuseum(scene) {
  if (!PLACE_BY_ID.museum || !PLACE_BY_ID.museum.available) return;
  const l = LANDMARK_BY_ID.museum;
  const [mx, mz] = l.focus;
  const g = new THREE.Group();
  g.add(box(24, 0.6, 14, GRANITE(), 0, 0.3, 0));
  g.add(box(22, 6.5, 12, WHITE(), 0, 3.85, 0));
  const glass = new THREE.MeshLambertMaterial({ color: '#5f8f8a', emissive: '#ffd59a', emissiveIntensity: 0.05 });
  nightMaterials.push(glass);
  g.add(box(16, 2.2, 0.1, glass, 0, 3.2, 6.05));
  g.add(box(23, 0.5, 13, lam('#d9d7cf'), 0, 7.35, 0));
  place(g, mx, mz, 0.45);
  scene.add(occlude(g));
  frameWalls({ x: mx, z: mz, yaw: 0.45 }, 11.5, 6.5, 0.6);
}

// ───────────────────────── 북편돌조경: 비탈의 돌 축대 ─────────────────────────
// ───────────────────────── 가로등 ─────────────────────────
/**
 * 길가 가로등 자리. 등은 길 차례대로 좌우 번갈아 놓이므로, 성령길·성자길을 넣기 전의 길 목록(BEFORE_TRAILS)으로 놓아
 * 본 구역의 등이 자리를 바꾸지 않게 한다. 새 길이 대신한 옛 길의 등(이제 길가가 아니거나 새 길 위)만 뺀다.
 */
export function lampSpots() {
  const pathLights = [];
  for (const p of BEFORE_TRAILS.paths) {
    if (p.kind === 'approach' || p.kind === 'parking') continue; // 사진 위치의 등주와 전신주를 쓴다
    const main = p.kind !== 'footway' && p.kind !== 'path';
    let acc = 6;
    for (let i = 0; i < p.pts.length - 1; i++) {
      const [ax, az] = p.pts[i];
      const [bx, bz] = p.pts[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      const nx = -(bz - az) / (len || 1);
      const nz = (bx - ax) / (len || 1);
      while (acc < len) {
        const t = acc / len;
        const x = ax + (bx - ax) * t;
        const z = az + (bz - az) * t;
        const d0 = Math.hypot(x - LAKE.x, z - LAKE.z + 50);
        if ((main && d0 < 260 && BEFORE_TRAILS.inWorld(x, z)) || (!main && d0 < 70)) {
          const side = pathLights.length % 2 ? 1 : -1;
          const lx = x + nx * side * (p.w / 2 + 0.8);
          const lz = z + nz * side * (p.w / 2 + 0.8);
          const bank = pondEdge(lx, lz);
          const [viewX, viewZ] = LANDMARK_BY_ID.lake.spot;
          if (
            bank > 1.5 &&
            (bank > 12 || BEFORE_TRAILS.pathDistance(lx, lz) > 0.25) &&
            Math.hypot(lx - viewX, lz - viewZ) > 6 &&
            plazaEdge(lx, lz) > 1 &&
            houseEdge(lx, lz) > 2
          )
            pathLights.push([lx, lz]);
        }
        acc += p.kind === 'ring' ? 14 : main ? 26 : 30;
      }
      acc -= len;
    }
  }
  // The mapped footpaths also cross two raised rock gardens. Their riverbeds
  // and the open apron around the Spirit pool have no pedestrian lamp posts.
  return pathLights.filter(([x, z]) => {
    if (pathDistance(x, z) > 1.2 || onTrail(x, z, 0.4)) return false; // 길이 바뀐 자리
    const channel = spiritChannel(x, z);
    if (channel && channel.offset < channel.width / 2 + 3) return false;
    if (Math.hypot(x - BANQUET_POOL.x, z - BANQUET_POOL.z) < 10.5) return false;
    return !(x > GODFALL_PAV.x - 3 && x < SPILLWAY.end + 4 && Math.abs(z - POOL.z) < 12);
  });
}
function buildLamps(scene, approachHeads) {
  const spots = lampSpots();
  const postGeo = new THREE.CylinderGeometry(0.05, 0.08, 3.0, 6);
  postGeo.translate(0, 1.5, 0);
  const headGeo = new THREE.BoxGeometry(0.32, 0.42, 0.32);
  headGeo.translate(0, 3.15, 0);
  const capGeo = new THREE.ConeGeometry(0.32, 0.22, 4);
  capGeo.rotateY(Math.PI / 4);
  capGeo.translate(0, 3.47, 0);
  const posts = new THREE.InstancedMesh(mergeGeometries([postGeo.toNonIndexed(), capGeo.toNonIndexed()]), lam('#2f2b26'), spots.length);
  const heads = new THREE.InstancedMesh(headGeo, glowMat('#ffcb73'), spots.length);
  const m4 = new THREE.Matrix4();
  const glowPos = new Float32Array((spots.length + approachHeads.length) * 3);
  spots.forEach(([x, z], i) => {
    const y = H(x, z);
    m4.makeTranslation(x, y, z);
    posts.setMatrixAt(i, m4);
    heads.setMatrixAt(i, m4);
    glowPos.set([x, y + 3.15, z], i * 3);
    addCollider(x, z, 0.15);
  });
  approachHeads.forEach((head, i) => head.toArray(glowPos, (spots.length + i) * 3));
  posts.castShadow = true;
  posts.computeBoundingSphere();
  heads.computeBoundingSphere();
  scene.add(posts, heads);
  const glowGeo = new THREE.BufferGeometry();
  glowGeo.setAttribute('position', new THREE.BufferAttribute(glowPos, 3));
  const glowMatP = new THREE.PointsMaterial({
    map: getGlowTexture(),
    color: '#ffc46b',
    size: 3.2,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  scene.add(new THREE.Points(glowGeo, glowMatP));
  return { glowMat: glowMatP, count: spots.length };
}

// ───────────────────────── 벤치 ─────────────────────────
function buildBenches(scene) {
  const seat = new THREE.BoxGeometry(1.8, 0.08, 0.45).translate(0, 0.45, 0);
  const back = new THREE.BoxGeometry(1.8, 0.4, 0.06).translate(0, 0.75, -0.22);
  const legs = [-0.75, 0.75].map((x) => new THREE.BoxGeometry(0.08, 0.45, 0.4).translate(x, 0.22, 0));
  const geo = mergeGeometries([seat, back, ...legs]);
  const spots = [];
  // 월명호 둘레 (연못을 바라봄)
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    let r = 4;
    while (r < 80 && pondEdge(LAKE.x + Math.cos(a) * r, LAKE.z + Math.sin(a) * r) < 9.5) r += 0.5;
    const x = LAKE.x + Math.cos(a) * r;
    const z = LAKE.z + Math.sin(a) * r;
    if (houseEdge(x, z) < 4 || pathDistance(x, z) < 0.5) continue;
    spots.push([x, z, Math.atan2(LAKE.x - x, LAKE.z - z)]);
  }
  // 운동장 가장자리 (마당을 바라봄)
  for (let i = 0; i < PLAZA_POLY.length - 1; i += 5) {
    const [px, pz] = PLAZA_POLY[i];
    const [qx, qz] = PLAZA_POLY[i + 1];
    const mx = (px + qx) / 2;
    const mz = (pz + qz) / 2;
    const nx = -(qz - pz);
    const nz = qx - px;
    const L = Math.hypot(nx, nz) || 1;
    let x = mx + (nx / L) * 1.5;
    let z = mz + (nz / L) * 1.5;
    if (plazaEdge(x, z) < 0) {
      x = mx - (nx / L) * 1.5;
      z = mz - (nz / L) * 1.5;
    }
    if (pathDistance(x, z) < 1 || inRockGarden(x, z) || Math.hypot(x-JESUS.x,z-JESUS.z)<11.5) continue;
    spots.push([x, z, Math.atan2(mx - x, mz - z)]);
  }
  const m = new THREE.InstancedMesh(geo, WOOD(), spots.length);
  const m4 = new THREE.Matrix4();
  spots.forEach(([x, z, r], i) => {
    m4.compose(new THREE.Vector3(x, H(x, z), z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r, 0)), new THREE.Vector3(1, 1, 1));
    m.setMatrixAt(i, m4);
    addCollider(x - Math.cos(r) * 0.5, z + Math.sin(r) * 0.5, 0.35);
    addCollider(x + Math.cos(r) * 0.5, z - Math.sin(r) * 0.5, 0.35);
  });
  m.castShadow = true;
  m.receiveShadow = true;
  m.computeBoundingSphere();
  scene.add(m);
}

// ───────────────────────── 표지판 ─────────────────────────
function buildSigns(scene) {
  const postGeo = new THREE.BoxGeometry(0.14, 2.3, 0.14).translate(0, 1.15, 0);
  const withoutBoard = new Set(['gate', 'prayer', 'house', 'field', 'lake', 'hanok', 'lawn', 'museum', 'godhall', 'memorial', 'banquet', 'jesus', 'oasis', 'jeong', 'master', 'spiritfalls', 'rockgarden', 'yasim-eagle', 'rootpine','falls']);
  // 숨긴 장소에는 표지판을 세우지 않는다. 글자는 운영자가 정한 이름, 자리는 운영자가 정한 좌표(PLACE_BY_ID)를 따른다
  const signed = LANDMARKS.filter(l => !l.stone && !withoutBoard.has(l.id) && !l.hidden);
  const columns = 4, rows = Math.ceil(signed.length / columns);
  // 오르막에서 멀리 보이는 표지판도 하나의 재질로 합쳐 그린다.
  const atlas = canvasTex(columns * 512, rows * 192, ctx => {
    signed.forEach((l, i) => {
      const tile = makeSignTexture(l.name, l.group);
      ctx.drawImage(tile.image, (i % columns) * 512, Math.floor(i / columns) * 192);
      tile.dispose();
    });
  });
  const material = new THREE.MeshLambertMaterial({ map: atlas });
  for (const [i, l] of signed.entries()) {
    const at = PLACE_BY_ID[l.id] || l;
    // 길 위의 장소(성령길·성자길)는 길 한가운데 점이다: 표지판을 포장 밖 길섶에 세운다 (성자길 들머리의 넓은 터는 폭 10 m)
    const road = l.trail ? nearTrail(at.x, at.z, 24, TRAIL_BY_ID[l.trail]) : null;
    const [x, z] = sideOffset(at.x, at.z, road ? Math.max(3.4, road.half + 1.4) : 3.4);
    const g = new THREE.Group();
    g.add(mesh(postGeo, WOOD_DARK()));
    const geometry = new THREE.BoxGeometry(1.6, 0.6, 0.07);
    const { uv, normal } = geometry.attributes;
    for (let k = 0; k < uv.count; k++) {
      const face = Math.abs(normal.getZ(k)) > 0.5;
      const u = face ? 0.002 + uv.getX(k) * 0.996 : 0.003;
      const v = face ? 0.005 + uv.getY(k) * 0.99 : 0.02;
      uv.setXY(k, (i % columns + u) / columns, (rows - 1 - Math.floor(i / columns) + v) / rows);
    }
    geometry.clearGroups();
    const board = mesh(geometry, material);
    // 판자를 기둥 앞(장소 쪽)에 붙인다. 기둥 한가운데에 끼워 두면 기둥이 이름 가운데 글자를 가린다
    board.position.set(0, 2.0, 0.105);
    g.add(board);
    place(g, x, z, Math.atan2(at.x - x, at.z - z));
    scene.add(g);
    addCollider(x, z, 0.2);
  }
}

// ───────────────────────── 모두 짓기 ─────────────────────────
export function buildStructures(scene, { quality = 'high' } = {}) {
  const approachHeads = buildApproach(scene, { quality });
  buildHouse(scene);
  buildBlueHouse(scene);
  buildLake(scene);
  buildRockGarden(scene, { quality });
  const falls = buildWaterfall(scene);
  const at = (id) => [LANDMARK_BY_ID[id].x, LANDMARK_BY_ID[id].z];
  photoWork(scene, 'saint', placeSculpture(scene, 'saint', buildSaintRock, 0.4, 4.0, at('saint')), at('saint'), 4.6, { sink: .3, grid: 56, depth: 2.0, stoneSurface: true });
  photoWork(scene, 'face', placeSculpture(scene, 'face', buildBigFace, -0.6, 2.8, at('face')), at('face'), 5.4, { sink: .3, grid: 64, depth: 2.3, stoneSurface: true });
  photoWork(scene, 'elephant', placeSculpture(scene, 'elephant', buildElephant, 0.9, 2.0, at('elephant')), at('elephant'), 4.8, { sink: .2, grid: 60, depth: 1.52, stoneSurface: true });
  buildLawnWalk(scene, quality);
  buildPrayerHill(scene);
  buildDeck(scene);
  buildStarPeak(scene);
  buildRidgeWalk(scene);
  buildMuseum(scene);
  buildFeatureTrees(scene);
  const lamps = buildLamps(scene, approachHeads);
  buildBenches(scene);
  buildSacred(scene, { fallMat: falls.mat, quality });
  buildSigns(scene);
  return { falls, lamps };
}
