// 자연물: 소나무·단풍나무 숲, 바위, 꽃밭, 물
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { onTrail } from '../trails-data.js';
import { trailClearingAt, inRoadsideBand, plantationTrees, roadsideTrees, onTreeFreeVerge } from '../trails-layout.js';
import { BEFORE_TRAILS, terrainHeight, demHeight, pathDistance, fbm, rng, plazaEdge, lawnEdge, pondEdge, houseEdge, clearingAt, inBanquet, hillFrame, rearHill, onSpiritBank, northBank, spiritChannel, inWorld, LAKE, HOUSE, ISLAND, POOL, SPILLWAY, HANOK, LANDMARKS, LANDMARK_BY_ID, addCollider, GODHALL, MEMORIAL, JESUS, OASIS, OASIS_BOWL, oasisFrame, SPIRIT_PAV, STAR_TOWER, BANQUET_POOL, GODFALL_PAV, inTerrace, stairDist, cafeBank, tabletWalkAt } from '../map.js';
import { nearApproach, PHOTO_STATIONS } from '../approach.js';
import { drawWoodland, woodlandAt } from './woodland.js';
import { pondShape } from './terrain.js';

// ───────────────────────── 공용 도형 ─────────────────────────

function paint(geo, hexOrFn) {
  const n = geo.attributes.position.count;
  const col = new Float32Array(n * 3);
  const c = new THREE.Color();
  const p = geo.attributes.position;
  for (let i = 0; i < n; i++) {
    if (typeof hexOrFn === 'function') hexOrFn(p.getX(i), p.getY(i), p.getZ(i), c);
    else c.set(hexOrFn);
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

/** 울퉁불퉁한 바위 도형 */
export function rockGeometry(seed = 1, detail = 1, rough = 0.28) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = fbm(v.x * 1.7 + seed * 3.1, v.z * 1.7 + v.y * 1.3 - seed, 3);
    v.multiplyScalar(1 + (n - 0.5) * rough * 2);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** 한국 적송: 위로 갈수록 붉어지는 굽은 줄기, 옆으로 퍼진 납작한 잎 무리 */
function pineParts(detail = 0) {
  const trunk = new THREE.CylinderGeometry(0.12, 0.28, 6.2, 6, 5);
  trunk.translate(0, 3.1, 0);
  const tp = trunk.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const y = tp.getY(i);
    tp.setX(i, tp.getX(i) + Math.sin(y * 0.55) * 0.45);
    tp.setZ(i, tp.getZ(i) + Math.sin(y * 0.35 + 1) * 0.2);
  }
  trunk.computeVertexNormals();
  paint(trunk, (x, y, z, c) => c.set(y > 3 ? '#b4653d' : y > 1.4 ? '#8d5a3c' : '#6b5546'));

  const blobs = [];
  const spec = [
    [0.4, 6.4, 0.1, 2.3, 0.42],
    [1.9, 5.5, 0.9, 1.7, 0.4],
    [-1.4, 5.2, -0.9, 1.6, 0.4],
    [0.9, 7.2, -0.6, 1.4, 0.45],
    [-0.6, 4.6, 1.3, 1.2, 0.42],
  ];
  spec.forEach(([x, y, z, r, sy], i) => {
    const b = new THREE.IcosahedronGeometry(1, detail);
    b.scale(r, r * sy, r);
    b.translate(x, y, z);
    paint(b, (px, py, pz, c) => c.setScalar(0.66 + Math.min(0.34, (py - y + r * sy) * 0.3) + (i % 2) * 0.04));
    blobs.push(b);
  });
  return { trunk, canopy: mergeGeometries(blobs) };
}

function mapleParts(detail = 1) {
  const trunk = new THREE.CylinderGeometry(0.1, 0.2, 3.6, 6, 2);
  trunk.translate(0, 1.8, 0);
  paint(trunk, '#5f4636');
  const blobs = [];
  [
    [0, 4.0, 0, 1.7],
    [1.0, 3.4, 0.4, 1.25],
    [-0.9, 3.3, -0.3, 1.2],
    [0.2, 4.7, -0.5, 1.1],
  ].forEach(([x, y, z, r]) => {
    const b = new THREE.IcosahedronGeometry(r, detail);
    b.translate(x, y, z);
    paint(b, (px, py, pz, c) => c.setScalar(0.75 + Math.min(0.25, (py - y + r) * 0.12)));
    blobs.push(b);
  });
  return { trunk, canopy: mergeGeometries(blobs) };
}

let PINE = null;
let PINE_HI = null;
let MAPLE = null;
let MAPLE_HI = null;
export function getTreeParts() {
  if (!PINE) PINE = pineParts(0);
  if (!PINE_HI) PINE_HI = pineParts(1);
  if (!MAPLE) MAPLE = mapleParts(0);
  if (!MAPLE_HI) MAPLE_HI = mapleParts(1);
  return { PINE, PINE_HI, MAPLE, MAPLE_HI };
}

// 나무를 심지 않을 곳
const at = (id) => LANDMARK_BY_ID[id];
const STAR_CLEAR = { x: at('starpeak').x, z: at('starpeak').z, r: 15 };
const STRUCT_CLEAR = [
  { x: HANOK.x, z: HANOK.z, r: 20 }, // 청기와집
  { x: at('prayer').x, z: at('prayer').z, r: 12 },
  STAR_CLEAR,
  { x: at('deck').x, z: at('deck').z, r: 10 },
  { x: POOL.x, z: POOL.z, r: 9 },
  { x: at('gate').x, z: at('gate').z, r: 14 },
  { x: at('stonegarden').x, z: at('stonegarden').z, r: 10 },
  { x: at('master').x, z: at('master').z, r: 8 },
  { x: GODHALL.x, z: GODHALL.z, r: 26 }, // 하나님전과 돌출부의 처마
  { x: MEMORIAL.x, z: MEMORIAL.z, r: 12 },
  { x: JESUS.x - 3, z: JESUS.z, r: 10 },
  { x: OASIS.x, z: OASIS.z, r: 8 },
  { x: SPIRIT_PAV.x, z: SPIRIT_PAV.z, r: 8 },
  { x: STAR_TOWER.x, z: STAR_TOWER.z, r: 7 },
  { x: BANQUET_POOL.x, z: BANQUET_POOL.z - 6, r: 10 },
  { x: GODFALL_PAV.x, z: GODFALL_PAV.z, r: 6 },
  { x: 60, z: -48, r: 22 }, // 연회장 마당
  { x: at('museum').x + 18, z: at('museum').z - 14, r: 18 },
];
/** beforeTrails: 성령길·성자길을 넣기 전의 자리로 판정한다 (숲의 난수열 유지용 — buildForest 의 sow) */
export function isClearZone(x, z, margin = 0, beforeTrails = false) {
  const walk = tabletWalkAt(x, z);
  if (walk && walk.distance < 3.7 + margin) return true;
  // The photographed forecourt below God Hall is planted with shaped pines rather than full-height forest.
  const hallDepth = z - GODHALL.z;
  if (hallDepth > 1 && hallDepth < 49 && Math.abs(x - GODHALL.x) < 16.8 - 0.11 * hallDepth + margin) return true;
  const road = nearApproach(x, z);
  if (road && road.distance < (road.side < 0 ? 20 : 12) + margin && road.s < PHOTO_STATIONS[17] + 6) return true;
  if (plazaEdge(x, z) < 8 + margin) return true;
  const prayerWood = z < MEMORIAL.z - 8 && x > MEMORIAL.x - 67 && x < MEMORIAL.x + 33;
  if (inTerrace(x, z) && !prayerWood) return true;
  if (stairDist(x, z) < (prayerWood ? 5.7 : 10)) return true; // 기도동산 대리석 계단 둘레의 돌 정원
  if (lawnEdge(x, z) < 6 + margin) return true;
  if (pondEdge(x, z) < 15 + margin) return true;
  if (houseEdge(x, z) < 12 + margin) return true;
  const cl = clearingAt(x, z);
  if (cl && cl.d < 3 + margin) return true;
  for (const c of STRUCT_CLEAR) {
    const [cx, cz] = beforeTrails && c === STAR_CLEAR ? BEFORE_TRAILS.starPeak : [c.x, c.z];
    if (Math.hypot(x - cx, z - cz) < c.r + margin) return true;
  }
  for (const l of LANDMARKS) if (!(beforeTrails && l.trail) && Math.hypot(x - l.x, z - l.z) < 6) return true;
  return false;
}
/** 성령길·성자길의 차도와 길섶 (나무를 심지 않는다). margin 을 주지 않으면 포장마다 정한 길섶 폭 (trails-layout.js TREE_FREE_VERGE) */
function onTrailVerge(x, z, margin) {
  return margin === undefined ? onTreeFreeVerge(x, z) : onTrail(x, z, margin);
}
/** 수석 정원 (위성사진의 회색 돌 지대): 운동장 동북쪽 언덕, 월명호 서쪽 폭포 둘레 */
export function inRockGarden(x, z) {
  if (x > 28 && x < 150 && z > -140 && z < -52) return true;
  // 운동장 북동쪽 가장자리 돌조경 띠 (청기와집 아래 ~ 성령폭포)
  if (x > -10 && x < 30 && z < -72 && z > -150) {
    const e = plazaEdge(x, z);
    if (e > 1.5 && e < 14) return true;
  }
  if (x > -72 && x < -24 && z > -22 && z < 42) return true;
  return false;
}

// ───────────────────────── 숲 ─────────────────────────
const FOREST_C = [-50, -50];

export function buildForest(scene, { quality = 'high' } = {}) {
  const low = quality === 'low',
    trees = [];
  // Each distance band has its own seed. The same named slopes remain wooded in both qualities.
  // 성령길·성자길을 넣으면서 길과 명소 자리가 바뀌었지만, 난수는 예전 판정(BEFORE_TRAILS)대로 뽑는다.
  // 그래야 길 둘레가 아닌 숲이 나무 한 그루까지 그대로 남는다. 달라진 칸만 따로 처리한다:
  //   · 예전에는 심었지만 이제 길·명소 자리인 칸 → 난수는 그대로 쓰고 나무만 심지 않는다
  //   · 예전에는 비웠지만 이제 심을 수 있는 칸(없어진 오솔길 자리 등) → 그 칸만의 난수로 심는다
  function sow(radius, previous, spacing, seed) {
    const stream = rng(seed),
      reach = Math.ceil(radius / spacing);
    for (let ix = -reach; ix < reach; ix++)
      for (let iz = -reach; iz < reach; iz++) {
        let rand = stream;
        const x = FOREST_C[0] + (ix + rand()) * spacing;
        const z = FOREST_C[1] + (iz + rand()) * spacing;
        const distance = Math.hypot(x - FOREST_C[0], z - FOREST_C[1]);
        if (distance > radius || distance <= previous) continue;
        const local = distance < 420,
          zone = local ? woodlandAt(x, z) : '';
        const bare = local && (onSpiritBank(x, z) || !!spiritChannel(x, z));
        const wasOpen = bare || (local && (isClearZone(x, z, 0, true) || BEFORE_TRAILS.pathDistance(x, z) < 2.3));
        const open = bare || (local && (isClearZone(x, z) || pathDistance(x, z) < 2.3)) || onTrailVerge(x, z);
        if (wasOpen) {
          if (open) continue;
          rand = rng(seed ^ Math.imul(ix + 4096, 73856093) ^ Math.imul(iz + 4096, 19349663));
        }
        const hill = local && rearHill(x, z) > 0.24;
        if (local && !zone && inRockGarden(x, z) && rand() > 0.17) continue;
        const mix = fbm(x * 0.016 + 3, z * 0.016 - 5, 3);
        const pineRate = zone === 'cafe' ? 0.31 : zone === 'north' ? 0.79 : zone === 'prayer' ? 0.74 : zone === 'yasim' ? 0.66 : 0.41 + 0.29 * mix;
        const pine = rand() < pineRate;
        const far = distance > 420;
        const size =
          (zone === 'yasim' ? 1.17 : zone === 'prayer' || zone === 'north' ? 1.11 : 1) *
          (pine ? 10.1 + rand() * 5.0 : 8.8 + rand() * 5.3) *
          (far ? spacing / 7.6 : 0.92 + 0.22 * mix);
        const width = size * (pine ? 0.89 + rand() * 0.32 : 0.94 + rand() * 0.25);
        const variant = (pine ? 0 : 2) + (rand() < 0.49 ? 0 : 1);
        const autumn = !pine && mix > 0.47 && rand() < (zone === 'cafe' ? 0.62 : zone ? 0.11 : 0.32);
        const y = terrainHeight(x, z) - size * 0.083;
        const tree = { x, z, y, w: width, h: size, variant, autumn, color: rand(), spin: rand() < 0.5 ? -1 : 1 };
        // 길가의 트인 곳(조림지·마당)과, 먼 숲 가운데 길가 숲이 따로 맡는 띠에는 심지 않는다 (난수는 그대로 쓴다 — 다른 나무의 자리가 바뀌지 않게)
        if (!open && !trailClearingAt(x, z, 1.5) && !(far && inRoadsideBand(x, z))) {
          trees.push(tree);
          if (local && inWorld(x, z)) addCollider(x, z, 0.22 + size * 0.008);
        }
        // Between tall stems the smaller, shadier broadleaf crowns close the lower canopy.
        if (zone && !low && rand() < (hill ? .24 : .40)) {
          const a = rand() * Math.PI * 2,
            xx = x + Math.cos(a) * 2.4,
            zz = z + Math.sin(a) * 2.4;
          if (rand === stream ? isClearZone(xx, zz, 0, true) || BEFORE_TRAILS.pathDistance(xx, zz) < 2.3 : isClearZone(xx, zz) || pathDistance(xx, zz) < 2.3) continue;
          const under = size * (0.39 + rand() * 0.22);
          const shrub = {
            x: xx,
            z: zz,
            y: terrainHeight(xx, zz) - under * 0.082,
            w: under * 1.15,
            h: under,
            variant: 2,
            autumn: false,
            color: rand() * 0.64,
            spin: 1,
          };
          if (!(isClearZone(xx, zz) || pathDistance(xx, zz) < 2.3 || onTrailVerge(xx, zz))) trees.push(shrub);
        }
      }
  }
  // Low woodland reaches the rock at the rear of the café, including the wooded toe of the slope.
  const verge = rng(2481);
  for (let i = 0; i < (low ? 270 : 510); i++) {
    const x = -42 + verge() * 69,
      z = 52 + verge() * 59,
      d = cafeBank(x, z);
    if (d < 1.4 || d > 20 || isClearZone(x, z) || pathDistance(x, z) < 1.1) continue;
    const size = 2.0 + verge() * 4.1;
    trees.push({
      x,
      z,
      y: terrainHeight(x, z) - size * 0.18,
      w: size * 1.34,
      h: size,
      variant: 2 + Math.floor(verge() * 2),
      autumn: verge() < 0.24,
      color: verge(),
      spin: verge() < 0.5 ? -1 : 1,
    });
  }
  // In the close view from the yard, overlapping pines rise immediately behind the tiled eaves.
  // Taller trees sit uphill of the bamboo, keeping the gravel apron and both gables visible.
  const back = rng(21544);
  for (const v of [-13.5, -19.5, -27.2])
    for (let u = -19; u < 24; u += 5.3) {
      const [x, z] = hillFrame(u + back() * 1.6, v - back() * 1.9);
      if (pathDistance(x, z) < 1.9 || stairDist(x, z) < 5.8 || Math.hypot(x - GODHALL.x, z - GODHALL.z) < 19) continue;
      const height = 8.2 + back() * 4.5,
        pine = back() < 0.76;
      trees.push({
        x,
        z,
        y: terrainHeight(x, z) - 0.065 * height,
        w: height * (0.91 + back() * 0.2),
        h: height,
        variant: (pine ? 0 : 2) + Math.floor(back() * 2),
        autumn: !pine && back() < 0.2,
        color: back(),
        spin: back() < 0.5 ? -1 : 1,
      });
      addCollider(x, z, 0.26);
    }
  // Young trees grow on both lips of the narrow path behind the hanok. Their crowns
  // fill the slope between the bamboo stems at eye level and the pines on the ridge.
  for (const v of [-7.8, -12.8, -16.4, -21.5]) {
    for (let u = -24; u < 26; u += low ? 3.5 : 2.7) {
      const [x, z] = hillFrame(u + back() * 1.65, v + (back() - 0.5) * 1.75);
      const inset = pathDistance(x, z);
      if (inset < 0.65 || stairDist(x, z) < 4.8) continue;
      const nearEaves = v > -9;
      const height = (nearEaves ? 6.6 : 2.3) + back() * (nearEaves ? 3.8 : 3.3);
      trees.push({
        x,
        z,
        y: terrainHeight(x, z) - 0.12 * height,
        w: height * (0.94 + 0.3 * back()),
        h: height,
        variant: nearEaves && back() < 0.3 ? 1 : 2 + Math.floor(back() * 2),
        autumn: false,
        color: 0.36 + 0.62 * back(),
        spin: back() < 0.5 ? -1 : 1,
      });
    }
  }
  // 성령길 북쪽 비탈의 조림지: 줄 맞춘 둥근 나무 (위성사진). 자리는 품질과 무관하고, 걸을 수 있는 통로 안의 나무에는 충돌체를 둔다
  for (const t of plantationTrees()) {
    trees.push({ ...t, y: terrainHeight(t.x, t.z) - t.h * t.sink });
    if (t.solid) addCollider(t.x, t.z, 0.22 + t.h * 0.008);
  }
  // 성령길·성자길의 길가 숲 (낱낱의 나무를 심는 숲 밖에서 먼 숲 대신 길가 띠를 맡는 나무, trails-layout.js roadsideTrees).
  // 숲과 함께 처음에 심어 늘 보인다 — 길 토막(scene/trails.js)을 숨겨도 먼 곳에서 본 길가가 비지 않는다. 같은 수관 묶음(span)에 들어가 그리기 수가 거의 늘지 않는다.
  // 충돌체는 품질과 무관하게 걸을 수 있는 곳의 나무 모두. 걸어갈 수 없는 곳의 나무 일부(thin)만 low 에서 솎는다
  for (const t of roadsideTrees()) {
    if (t.solid) addCollider(t.x, t.z, 0.22 + t.h * 0.008);
    if (low && t.thin) continue;
    trees.push({ ...t, y: terrainHeight(t.x, t.z) - t.h * t.sink });
  }
  sow(225, 0, low ? 5.9 : 5.0, 202612);
  sow(420, 225, low ? 7.7 : 6.6, 202613);
  sow(800, 420, low ? 14 : 11.5, 202614);
  // Outlying ridges carry groups of neighbouring crowns. A stand has a much wider
  // footprint than an individual pine, while its trees retain an ordinary height.
  const stands = [],
    rand = rng(39542),
    step = low ? 51 : 43;
  for (let dx = -2250; dx <= 2250; dx += step)
    for (let dz = -2250; dz <= 2250; dz += step) {
      const x = FOREST_C[0] + dx + rand() * step,
        z = FOREST_C[1] + dz + rand() * step;
      const r = Math.hypot(x - FOREST_C[0], z - FOREST_C[1]);
      if (r < 772 || r > 2220 || rand() > 0.83) continue;
      const h = 18 + rand() * 10;
      stands.push({
        x,
        z,
        y: demHeight(x, z) - h * 0.16,
        w: step * (1.25 + rand() * 0.73),
        h,
        variant: Math.floor(rand() * 4),
        color: rand(),
        autumn: rand() < 0.17,
        spin: rand() < 0.5 ? -1 : 1,
      });
    }
  return { count: trees.length, meshes: [...drawWoodland(scene, trees), ...drawWoodland(scene, stands, true)] };
}

/** 이름 있는 작품나무 (크고 독특하게) */
export function makeFeatureTree(kind = 'pine', scale = 2, color = '#3f6b35') {
  const { PINE_HI, MAPLE_HI } = getTreeParts();
  const parts = kind === 'pine' ? PINE_HI : MAPLE_HI;
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(parts.trunk, new THREE.MeshLambertMaterial({ vertexColors: true }));
  const canopy = new THREE.Mesh(parts.canopy, new THREE.MeshLambertMaterial({ vertexColors: true, color }));
  trunk.castShadow = canopy.castShadow = true;
  g.add(trunk, canopy);
  g.scale.setScalar(scale);
  return g;
}

// ───────────────────────── 바위 ─────────────────────────

/**
 * 바위 자리: [{ x, z, y, s(크기), rot, sy, k(예전 판정으로 센 차례) }].
 * 난수와 "몇 개를 뽑을지"는 성령길·성자길을 넣기 전의 판정(BEFORE_TRAILS)대로 센다 — 예전 판정을 통과한 바위가 target 개가 될 때까지 뽑고,
 * 그 가운데 새 길·길섶·새 명소 자리에 놓이는 것만 뺀다. 그래서 길에서 먼 바위는 길을 넣기 전과 하나도 다르지 않고(자리·크기·충돌체),
 * 길 둘레의 바위는 빠지기만 한다 (빠진 만큼 다른 곳에 새로 놓지 않는다 — test/trails-scene.test.js).
 */
export function boulderSpots(quality = 'high') {
  const rand = rng(77);
  const list = [];
  const target = quality === 'low' ? 220 : 420;
  let accepted = 0; // 예전 판정을 통과한 수
  let tries = 0;
  while (accepted < target && tries++ < 30000) {
    const x = FOREST_C[0] + (rand() - 0.5) * 760;
    const z = FOREST_C[1] + (rand() - 0.5) * 760;
    if (!BEFORE_TRAILS.inWorld(x, z) || isClearZone(x, z, 2, true)) continue;
    const pd = BEFORE_TRAILS.pathDistance(x, z);
    const h = terrainHeight(x, z);
    // 길가와 산비탈에 주로
    const p = pd < 6 ? 0.35 : 0.12;
    if (pd < 1.5 || rand() > p) continue;
    const s = 0.35 + Math.pow(rand(), 2.2) * 2.4;
    // k: 예전 판정으로 센 차례 (바위 빛깔도 이 차례로 고른다 — 빠진 바위 뒤의 바위가 빛깔을 바꾸지 않게)
    const rock = { x, z, y: h - s * 0.3, s, rot: rand() * 6.28, sy: 0.55 + rand() * 0.4, k: accepted };
    accepted++;
    if (isClearZone(x, z, 2) || pathDistance(x, z) < 1.5 || onTrailVerge(x, z, 1.5)) continue;
    list.push(rock);
  }
  return list;
}

export function buildBoulders(scene, { quality = 'high' } = {}) {
  const geo = rockGeometry(5, 1, 0.3);
  const mat = new THREE.MeshLambertMaterial({ color: '#9a958a', flatShading: true });
  const list = boulderSpots(quality);
  for (const rock of list) if (rock.s > 0.7) addCollider(rock.x, rock.z, rock.s * 0.8);
  const mesh = new THREE.InstancedMesh(geo, mat, list.length);
  const m = new THREE.Matrix4();
  const col = new THREE.Color();
  const tones = ['#a49f93', '#8f8a80', '#b3ab9b', '#7f7c75'];
  list.forEach((b, i) => {
    m.compose(
      new THREE.Vector3(b.x, b.y, b.z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, b.rot, 0)),
      new THREE.Vector3(b.s * 1.2, b.s * b.sy, b.s),
    );
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, col.set(tones[b.k % tones.length]));
  });
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  scene.add(mesh);
  return mesh;
}

// ───────────────────────── 관목 (정원 둥근 나무) ─────────────────────────
/** 월명호 둑·수석 정원·건물 둘레의 둥글게 다듬은 관목 (사진의 회양목·철쭉 덤불) */
export function buildShrubs(scene, { quality = 'high' } = {}) {
  const rand = rng(909);
  const geo = new THREE.IcosahedronGeometry(1, 1);
  geo.scale(1, 0.62, 1);
  geo.translate(0, 0.45, 0);
  paint(geo, (x, y, z, c) => c.setScalar(0.7 + Math.min(0.3, y * 0.35)));
  const items = [];
  const want = quality === 'low' ? 500 : 1100;
  let tries = 0;
  while (items.length < want && tries++ < 40000) {
    const k = rand();
    let x;
    let z;
    if (k < 0.45) {
      x = LAKE.x - 50 + rand() * 100;
      z = LAKE.z - 55 + rand() * 120;
      const e = pondEdge(x, z);
      if (e < 2.5 || e > 14) continue;
    } else if (k < 0.75) {
      x = 28 + rand() * 122;
      z = -140 + rand() * 88;
    } else if (k < 0.88) {
      x = -72 + rand() * 48;
      z = -22 + rand() * 64;
    } else {
      x = HANOK.x - 26 + rand() * 52;
      z = HANOK.z - 26 + rand() * 52;
      if (Math.hypot(x - HANOK.x, z - HANOK.z) < 12) continue;
    }
    if (inBanquet(x,z) || onSpiritBank(x,z) || northBank(x,z) || spiritChannel(x,z) || rearHill(x,z)>.25 || pathDistance(x, z) < 1.0 || pondEdge(x, z) < 2.5 || houseEdge(x, z) < 4 || plazaEdge(x, z) < 1) continue;
    if (z>GODHALL.z+7&&z<GODHALL.z+44&&Math.abs(x-GODHALL.x)<17.5)continue;
    const s = 0.45 + rand() * 0.75;
    const t = rand();
    // 대부분 초록, 가을이라 붉게 물든 철쭉, 드물게 꽃
    const color = t < 0.62 ? ['#3e6b34', '#4c7d3a', '#355d2e'][Math.floor(rand() * 3)] : t < 0.88 ? ['#a8452f', '#c0623a', '#8f3b2c'][Math.floor(rand() * 3)] : ['#e0307a', '#f28ab8', '#ffffff'][Math.floor(rand() * 3)];
    const cascadeBank = x > GODFALL_PAV.x - 13 && x < SPILLWAY.end + 12 && Math.abs(z - POOL.z) < 20;
    const leafColor = cascadeBank ? ['#46642e', '#6a793d', '#4d6738'][Math.min(2, Math.floor(t * 3))] : color;
    items.push({ x, z, y: terrainHeight(x, z) - 0.1, s: cascadeBank ? s * .84 : s, r: rand() * 6.28, color: leafColor });
  }
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }), items.length);
  const m = new THREE.Matrix4();
  const col = new THREE.Color();
  items.forEach((b, i) => {
    m.compose(new THREE.Vector3(b.x, b.y, b.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, b.r, 0)), new THREE.Vector3(b.s * 1.2, b.s, b.s));
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, col.set(b.color));
  });
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  scene.add(mesh);
  return mesh;
}

// ───────────────────────── 꽃밭 ─────────────────────────

export function buildFlowers(scene, { quality = 'high' } = {}) {
  const rand = rng(4242);
  const petal = new THREE.OctahedronGeometry(0.1, 0);
  petal.scale(1, 0.6, 1);
  petal.translate(0, 0.36, 0);
  const stem = new THREE.CylinderGeometry(0.012, 0.016, 0.36, 3).toNonIndexed();
  stem.translate(0, 0.18, 0);
  paint(petal, '#ffffff');
  paint(stem, '#4f7a34');
  const geo = mergeGeometries([petal, stem]);
  // 철쭉 꽃밭: 월명호 둘레(사진처럼 빙 둘러), 성자 사랑의 집 앞, 기도동산, 청기와집 앞, 입구, 수석 정원 사이
  const pr = at('prayer');
  const patches = [
    { pond: true },
    { house: true },
    { x: pr.x, z: pr.z, ring: true },
    { x: HANOK.x + HANOK.nx * 10, z: HANOK.z + HANOK.nz * 10, rx: 8, rz: 3 },
    { x: -40, z: 10, rx: 12, rz: 22 },
    { x: 60, z: -90, rx: 30, rz: 18 },
  ];
  const palette = ['#e0307a', '#c42d8f', '#ff5a8a', '#b04ad0', '#f28ab8', '#e8455a', '#ffffff'];
  const items = [];
  const per = quality === 'low' ? 260 : 600;
  for (const pt of patches) {
    for (let i = 0; i < per; i++) {
      let x;
      let z;
      if (pt.ring) {
        const a = rand() * Math.PI * 2;
        const d = 11.5 + rand() * 1.8;
        x = pt.x + Math.cos(a) * d;
        z = pt.z + Math.sin(a) * d;
      } else if (pt.pond) {
        // 연못 가장자리에서 9~13m 띠
        x = LAKE.x + (rand() - 0.5) * 110;
        z = LAKE.z + (rand() - 0.5) * 120;
        const e = pondEdge(x, z);
        if (e < 3.5 || e > 13.5 || (e > 8.5 && e < 10)) continue;
      } else if (pt.house) {
        x = LAKE.x + 30 + (rand() - 0.5) * 50;
        z = LAKE.z + (rand() - 0.5) * 80;
        const e = houseEdge(x, z);
        if (e < 5 || e > 8) continue;
      } else {
        x = pt.x + (rand() * 2 - 1) * pt.rx;
        z = pt.z + (rand() * 2 - 1) * pt.rz;
      }
      if (inBanquet(x,z) || onSpiritBank(x,z) || northBank(x,z) || spiritChannel(x,z) || pathDistance(x, z) < 0.6) continue;
      if (pondEdge(x, z) < 2) continue;
      items.push({ x, z, y: terrainHeight(x, z), s: 0.7 + rand() * 0.7, c: palette[Math.floor(rand() * palette.length)], r: rand() * 6 });
    }
  }
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }), items.length);
  const m = new THREE.Matrix4();
  const col = new THREE.Color();
  items.forEach((f, i) => {
    m.compose(new THREE.Vector3(f.x, f.y, f.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, f.r, 0)), new THREE.Vector3(f.s, f.s, f.s));
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, col.set(f.c));
  });
  mesh.computeBoundingSphere();
  scene.add(mesh);
  return mesh;
}

// ───────────────────────── 물 ─────────────────────────

const waterVert = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
varying vec3 vWorld;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const waterFrag = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform float uTime;
uniform vec3 uDeep;
uniform float uNight;
uniform vec2 uOutlet;
uniform float uInletRipples, uWoodReflection, uLake;
uniform vec4 uHouse;
uniform vec2 uIsland;
uniform vec3 uSky;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uOpacity;
varying vec3 vWorld;
float wave(vec2 p) {
  return sin(p.x * 0.9 + uTime * 1.3) * 0.5 + sin(p.y * 1.3 - uTime * 1.1) * 0.5
       + sin((p.x + p.y) * 2.3 + uTime * 2.1) * 0.22 + sin((p.x - p.y) * 3.7 - uTime * 2.7) * 0.1;
}
void main() {
  vec2 p = vWorld.xz;
  float e = 0.12;
  float h = wave(p);
  vec3 n = normalize(vec3(-(wave(p + vec2(e, 0.0)) - h) / e * 0.07, 1.0, -(wave(p + vec2(0.0, e)) - h) / e * 0.07));
  if(uLake>.5){
    // Broad wind patches modulate small, differently oriented capillary ripples.
    // Filter short wavelengths in the distance so the far shore does not shimmer.
    vec2 q=p+vec2(1.3*sin(.35*p.y+.14*p.x),.8*sin(.27*p.x-.18*p.y));
    float fine=1.-smoothstep(.035,.24,max(fwidth(p.x),fwidth(p.y)));
    float t=uTime;
    vec2 rippleNormal=.014*vec2(cos(dot(q,vec2(2.8,1.4))+.98*t),cos(dot(q,vec2(-.9,3.7))-1.22*t));
    rippleNormal+=fine*(.016*vec2(cos(dot(q,vec2(6.7,9.1))-2.1*t),cos(dot(q,vec2(-7.2,11.3))+1.69*t))
                         +.009*vec2(cos(dot(q,vec2(13.,-7.1))+2.6*t),cos(dot(q,vec2(2.8,17.1))-2.9*t)));
    n=normalize(vec3(rippleNormal.x,1.,rippleNormal.y));
  }
  vec3 V = normalize(cameraPosition - vWorld);
  float fres = pow(1.0 - max(dot(n, V), 0.0), 3.0);
  // The small ornamental pool has a blue-lined basin and reflects the wooded bank.
  float skyMix=(.18+.7*fres)*(1.-.40*uInletRipples);
  vec3 sky=mix(uSky,vec3(.105,.143,.070)*(.84+.16*h),uWoodReflection);
  vec3 col = mix(uDeep, sky, skyMix);
  vec3 R = reflect(-V, n);
  if(uLake>.5){
    // The wooded horizon, the curved colonnade and the island have fixed positions in world space.
    // Intersect the reflected ray with those banks so the reverse view has a different reflection.
    vec2 ray=normalize(R.xz+vec2(.0001));
    float horizon=.20+.07*sin(5.*atan(ray.x,ray.y))+.035*cos(13.*atan(ray.x,ray.y));
    float woods=1.-smoothstep(horizon-.13,horizon+.12,R.y);
    vec3 reflection=mix(uSky*.80,vec3(.095,.15,.101),woods);
    float toward=dot(R.xz,uHouse.zw);
    if(toward<-.008){
      vec2 facade=uHouse.xy+uHouse.zw*10.;
      float t=dot(facade-p,uHouse.zw)/toward;
      vec2 hit=p+t*R.xz-facade;
      float u=dot(hit,vec2(uHouse.w,-uHouse.z)),y=vWorld.y+t*R.y;
      if(t>0. && abs(u)<26. && y>3. && y<23.){
        float pillar=1.-smoothstep(.5,.83,abs(mod(u+2.75,5.5)-2.75));
        vec3 glass=mix(vec3(.105,.185,.157),vec3(.36,.40,.34),pillar);
        reflection=mix(reflection,y>20.?vec3(.19,.32,.24):glass,
                       smoothstep(0.,1.7,26.-abs(u))*smoothstep(0.,1.,23.-y));
      }
    }
    vec2 toIsland=uIsland-p;
    float ahead=dot(toIsland,ray), side=abs(toIsland.x*ray.y-toIsland.y*ray.x);
    if(ahead>0. && side<4.7){
      float y=vWorld.y+ahead*R.y/max(.01,length(R.xz));
      if(y<7.6-side*.42){
        if(y>5.3)reflection=vec3(.045,.18,.16);
        else if(y>2.8)reflection=mix(vec3(.28,.17,.095),vec3(.11,.094,.077),smoothstep(.15,.75,abs(sin(side*2.8))));
        else reflection=mix(vec3(.25,.28,.21),vec3(.55,.57,.49),smoothstep(.65,.9,abs(cos(side*2.7))));
      }
    }
    float daylight=1.-uNight;
    float bankShade=woods*.36+.13*(.5+.5*sin(p.x*.09+p.y*.046));
    vec3 body=mix(uDeep,vec3(.116,.38,.37),.8-bankShade);
    col=mix(col,mix(body,reflection,.19+fres*.49),daylight);
  }
  float spec = pow(max(dot(R, uSunDir), 0.0), 90.0);
  col += uSunColor * spec * 1.4 * (1.-.76*uWoodReflection);
  // Reflection stretches from the lit western outlet toward the viewer, broken by ripples.
  vec2 axis=normalize(cameraPosition.xz-uOutlet+vec2(.001));
  vec2 d=vWorld.xz-uOutlet;
  float along=dot(d,axis),across=abs(d.x*axis.y-d.y*axis.x);
  float band=exp(-across*across/(1.8+.17*max(along,0.))) * exp(-abs(along)*.052) * smoothstep(-2.,1.,along);
  float shortWave=sin(along*13.7+1.4*sin(across*2.8+along*.7)+h*1.9+uTime*2.6);
  float ripple=.09+.91*pow(.5+.5*shortWave,6.)*(.38+.62*pow(.5+.5*sin(d.y*4.7-d.x*2.1+uTime),2.));
  col=mix(col,col*vec3(.22,.29,.37),uNight) + uNight*band*ripple*(1.-uWoodReflection)*vec3(.08,.63,.91);
  float dist=length((p-uOutlet)*vec2(1.09,.75));
  float ring=pow(.5+.5*cos(13.*dist-uTime*3.3+h*.86),9.);
  col+=uInletRipples*exp(-dist*.42)*ring*vec3(.22,.34,.33);
  gl_FragColor = vec4(col, uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export function makeWaterMaterial(deep = '#2f5d6b') {
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uTime: { value: 0 },
        uNight: { value: 0 },
        uOutlet: {value:new THREE.Vector2(SPILLWAY.end,POOL.z)},
        uDeep: { value: new THREE.Color(deep) },
        uSky: { value: new THREE.Color('#bcd6e6') },
        uSunDir: { value: new THREE.Vector3(0.3, 0.8, 0.4).normalize() },
        uSunColor: { value: new THREE.Color('#fff3d6') },
        uOpacity: { value: 0.92 },
        uInletRipples: { value: 0 },
        uWoodReflection: { value: 0 },
        uLake: { value: 0 }, uHouse:{value:new THREE.Vector4(HOUSE.x,HOUSE.z,HOUSE.nx,HOUSE.nz)}, uIsland:{value:new THREE.Vector2(ISLAND.x,ISLAND.z)},
      },
    ]),
    vertexShader: waterVert,
    fragmentShader: waterFrag,
    transparent: true,
    fog: true,
    depthWrite: false,
  });
}

export function buildWater(scene) {
  const mats = [];
  // 사진 속 월명호처럼 맑은 청록빛 (바닥 자갈이 비침)
  const lakeMat = makeWaterMaterial('#486553');
  lakeMat.uniforms.uOpacity.value = .92;
  lakeMat.uniforms.uLake.value = 1;
  // 실제 연못 윤곽 그대로
  const lake = new THREE.Mesh(pondShape(), lakeMat);
  lake.position.y = LAKE.water;
  lake.renderOrder = 1;
  scene.add(lake);
  mats.push(lakeMat);

  const poolMat = makeWaterMaterial('#2d6470');
  const pool = new THREE.Mesh(new THREE.CircleGeometry(POOL.r * 1.12, 40).rotateX(-Math.PI / 2), poolMat);
  pool.position.set(POOL.x, POOL.water, POOL.z);
  pool.renderOrder = 1;
  scene.add(pool);
  mats.push(poolMat);
  const outline = BANQUET_POOL.outline.map(([x, z]) => new THREE.Vector2(x, -z));
  const spiritMat = makeWaterMaterial('#3b8585');
  spiritMat.uniforms.uOutlet.value.set(BANQUET_POOL.x, BANQUET_POOL.z - 5);
  spiritMat.uniforms.uInletRipples.value = 1;
  const spirit = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(outline)).rotateX(-Math.PI / 2), spiritMat);
  spirit.position.y = BANQUET_POOL.water;
  spirit.name = '성령폭포 옥빛 못';
  spirit.renderOrder = 1;
  scene.add(spirit);
  mats.push(spiritMat);
  const oasisMat = makeWaterMaterial('#4e6239'),
    [ox, oz] = oasisFrame(0.97, 2.11);
  oasisMat.uniforms.uOpacity.value = 0.91;
  oasisMat.uniforms.uInletRipples.value = .16;
  oasisMat.uniforms.uWoodReflection.value=.88;
  oasisMat.uniforms.uOutlet.value.set(ox, oz);
  const edge = OASIS_BOWL.rim.map(([x, z]) => new THREE.Vector2(x, -z));
  const bowl = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(edge)).rotateX(-Math.PI / 2), oasisMat);
  bowl.position.y = OASIS_BOWL.water;
  bowl.renderOrder = 1;
  bowl.name = '제1폭포 물받이';
  scene.add(bowl);
  mats.push(oasisMat);
  return { mats, lake, pool };
}
