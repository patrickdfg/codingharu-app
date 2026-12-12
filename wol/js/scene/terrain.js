// 실제 고도(DEM)로 만든 지형: 가까운 곳은 촘촘히(2m), 바깥은 성기게, 8km 밖 산줄기까지
import * as THREE from 'three';
import { ridgeMaterial } from './woodland.js';
import { grassMaterial } from './lawn.js';
import { gardenGranite } from './rockwork.js';
import * as MAP from '../map.js';
import { nearApproach, PHOTO_STATIONS } from '../approach.js';
import { terrainHeight, demHeight, pathDistance, fbm, plazaEdge, lawnEdge, pondEdge, houseEdge, clearingAt, LAKE, POOL, HANOK } from '../map.js';
import { TERRAIN_CORE, TERRAIN_MID, corridorCellAt } from '../trails-layout.js';

const C = (hex) => new THREE.Color(hex);
const COL = {
  lawnA: C('#739143'),
  lawnB: C('#597d3b'),
  sand: C('#d9c69c'),
  sandB: C('#cbb68a'),
  paving: C('#d8d4c9'),
  road: C('#d3cfc5'),
  garden: C('#5f8f45'),
  path: C('#cdbb95'),
  pathEdge: C('#a8986f'),
  rock: C('#8e887b'),
  bed: C('#8fa59a'),
  gravel: C('#b3ad9e'),
  farRock: C('#7f7a6e'),
};
const tmp = new THREE.Color();
const pineLitter = C('#887555'), understory = C('#69804a');
const smooth = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

// 숲: 짙은 초록에 단풍 얼룩 (위성사진처럼 빽빽한 나무 지붕)
const CANOPY = ['#4b6649', '#536c4c', '#627252', '#475f43', '#787749', '#81694d', '#84634e', '#898150'].map((h) => new THREE.Color(h));
function canopyColor(x, z, out) {
  const n = fbm(x * 0.11 + 31, z * 0.11 - 17, 2);
  const m = fbm(x * 0.022 - 9, z * 0.022 + 4, 2);
  let i = Math.floor(n * 4.2) % 4;
  if (m > 0.56 && n > 0.47) i = 4 + (Math.floor(n * 37) % 4);
  return out.copy(CANOPY[i]);
}

/** 가까운 땅 색 */
export function groundColor(x, z, h, slope, out) {
  canopyColor(x, z, out);
  const wood=MAP.rearHill(x,z);
  // 가파른 곳은 바위
  out.lerp(COL.rock, smooth(1.0, 2.0, slope) * 0.75);
  // 잔디밭 (깎은 줄무늬)
  const le = lawnEdge(x, z);
  if (le < 3) {
    const bladeTone = .3 + .42 * fbm(x*.055,z*.055,3) + .13*Math.sin(x*.3+z*.09);
    tmp.copy(COL.lawnA).lerp(COL.lawnB,bladeTone);
    out.lerp(tmp, smooth(3, -1, le));
  }
  // 월명호 둘레: 포장된 산책로와 잔디·꽃밭
  const pe = pondEdge(x, z);
  if (pe < 15) {
    // 물가 자갈 → 선돌·철쭉 정원(초록) → 둘레길
    tmp.copy(pe < 2.5 ? COL.gravel : COL.garden).lerp(COL.lawnB, fbm(x * 0.3, z * 0.3, 2) * 0.4);
    out.lerp(tmp, smooth(15, 11, pe));
  }
  // 운동장: 고운 모래 마당
  const ce = plazaEdge(x, z);
  if (ce < 2) {
    tmp.copy(COL.sand).lerp(COL.sandB, fbm(x * 0.08, z * 0.08, 2));
    out.lerp(tmp, smooth(2, -1.5, ce));
  }
  // 성자 사랑의 집 앞마당 (흰 돌 포장)
  const he = houseEdge(x, z);
  if (he < 10) out.lerp(COL.paving, smooth(10, 7, he));
  // 청기와집 마당
  const kd = Math.hypot(x - HANOK.x, z - HANOK.z);
  if (kd < 20) out.lerp(COL.sand, smooth(20, 14, kd));
  // 위성사진의 트인 곳 (포장 마당·수석 정원 자갈 마당·주차장)
  const cl = clearingAt(x, z);
  if (cl) {
    if (cl.kind === 'gravel') {
      // 수석 정원 마당: 자갈 사이사이 풀과 관목
      const n = fbm(x * 0.15, z * 0.15, 2);
      tmp.copy(COL.gravel).lerp(COL.garden, smooth(0.45, 0.6, n) * 0.8);
    } else tmp.copy(cl.kind === 'paving' ? COL.paving : COL.sand).lerp(COL.sandB, fbm(x * 0.1, z * 0.1, 2) * 0.3);
    out.lerp(tmp, smooth(4, -1, cl.d));
  }
  const cafeBank=MAP.cafeBank(x,z);
  if (cafeBank>0) {
    const cover=fbm(x*.18,z*.19,3);
    out.lerp(tmp.copy(pineLitter).lerp(understory,.37+.6*cover),smooth(0,4,cafeBank));
  } else if (cl?.kind==='paving' && Math.hypot(x-MAP.CHEONGSAN.x,z-MAP.CHEONGSAN.z)<32) {
    out.lerp(COL.paving,.78);
  }
  const north=MAP.northBank(x,z), waterfallBank=MAP.onSpiritBank(x,z);
  if (((north && north.side > 0) || waterfallBank) && ce > 0 && !MAP.inBanquet(x, z)) {
    const cover = fbm(x * 0.26 + 12, z * 0.23, 3);
    tmp
      .copy(pineLitter)
      .lerp(COL.rock, 0.34 + 0.33 * cover)
      .lerp(understory, 0.62 * smooth(0.31, 0.77, cover));
    out.lerp(tmp, waterfallBank ? 0.93 : (1 - smooth(11, 24, north.distance)) * 0.92);
  }
  if (wood) out.lerp(tmp.copy(pineLitter).lerp(understory, fbm(x * 0.18, z * 0.17, 3)), wood * 0.9);
  const approach = nearApproach(x, z);
  if (approach && approach.s < PHOTO_STATIONS[17] && approach.distance < 19) {
    const gravel = approach.s > PHOTO_STATIONS[14] && approach.side > 4 && approach.s > PHOTO_STATIONS[15] - 14;
    tmp.copy(gravel ? COL.gravel : COL.garden).lerp(COL.lawnA, fbm(x * 0.1, z * 0.1, 2) * 0.8);
    out.lerp(tmp, smooth(19, 12, approach.distance));
  }
  // 길: 차도·마당 길은 뚜렷이, 숲속 오솔길은 나무 그늘 아래라 은은하게
  // The lawn walk has its own 2.2 m stone surface. Turf continues right up to its edge.
  const pd = pathDistance(x, z, 'marble');
  if (pd < 1.0) {
    const foot = MAP.lastPathFoot;
    tmp.copy(foot ? COL.pathEdge : COL.road).lerp(COL.path, fbm(x * 0.2, z * 0.2, 2) * 0.5);
    out.lerp(tmp, smooth(1.0, -0.4, pd) * (foot ? 0.55 : 0.95));
  }
  // 물 속
  if (pe < 0) out.lerp(COL.bed, smooth(0, -2, pe));
  const dp = Math.hypot(x - POOL.x, z - POOL.z) / POOL.r;
  if (dp < 1.3) out.lerp(COL.rock, smooth(1.3, 1.0, dp));
  return out;
}

// Exposed bedrock between the modelled stones. The flat courts, pool and
// lakeside walkway have their own surfaces and stay outside this material.
function waterfallBankWeight(x, z, h, slope) {
  if (slope < 0.22) return 0;
  const god = x > MAP.GODFALL_PAV.x - 8 && x < MAP.SPILLWAY.end + 1 && Math.abs(z - POOL.z) < 21 && pondEdge(x, z) > 2;
  const spirit = h > MAP.BANQUET_Y + 0.5 && MAP.onSpiritBank(x, z);
  const dx = x - MAP.OASIS.x,
    dz = z - MAP.OASIS.z;
  const oasis = Math.abs(dx) < 16 && Math.abs(dz) < 13 && h > MAP.OASIS_BOWL.water + 0.5;
  return god || spirit || oasis ? smooth(0.22, 0.78, slope) : 0;
}

function farColor(x, z, h, slope, out) {
  canopyColor(x * 0.5, z * 0.5, out);
  return out.lerp(COL.farRock, smooth(0.8, 1.8, slope) * 0.7);
}

/** 촘촘한 격자에만 있는 꼭짓점 값: 잔디(깎은 결)와 폭포 둘레의 돌 비탈. 통로의 촘촘한 지형(scene/trails.js)도 같은 값을 쓴다 */
export function groundExtras(x, z, h, slope, out) {
  out[0] = smooth(1, -2, lawnEdge(x, z));
  out[1] = waterfallBankWeight(x, z, h, slope);
  return out;
}

/**
 * 격자 하나 만들기
 * @param {object} o {x0,z0,sizeX,sizeZ,segs(가로 칸 수), height(x,z), color(...), hole: {x0,x1,z0,z1,drop}, skip(x,z): 그 칸을 그리지 않을지}
 * 그리지 않는 칸(skip)의 꼭짓점과 법선은 그대로 남는다 — 그 자리를 메우는 메시(scene/trails.js)가 같은 값을 읽어 쓴다.
 */
function buildGrid({ x0, z0, size, sizeX = size, sizeZ = size, segs, height, color, hole, skip }) {
  const n = segs + 1;
  const step = sizeX / segs;
  const segsZ = Math.round(sizeZ / step);
  const nz = segsZ + 1;
  const pos = new Float32Array(n * nz * 3);
  const col = new Float32Array(n * nz * 3);
  const turf = !hole && color === groundColor ? new Float32Array(n * nz) : null;
  const bank = turf ? new Float32Array(n * nz) : null;
  const c = new THREE.Color();
  const extras = [0, 0];
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < n; i++) {
      const x = x0 + i * step;
      const z = z0 + j * step;
      let h = height(x, z);
      // 안쪽 고리는 더 촘촘한 지형이 덮으므로 아래로 숨김
      if (hole && x > hole.x0 + 0.01 && x < hole.x1 - 0.01 && z > hole.z0 + 0.01 && z < hole.z1 - 0.01) h -= hole.drop;
      const k = (j * n + i) * 3;
      pos[k] = x;
      pos[k + 1] = h;
      pos[k + 2] = z;
    }
  }
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < n; i++) {
      const k = (j * n + i) * 3;
      const hl = pos[(j * n + Math.max(0, i - 1)) * 3 + 1];
      const hr = pos[(j * n + Math.min(n - 1, i + 1)) * 3 + 1];
      const hu = pos[(Math.max(0, j - 1) * n + i) * 3 + 1];
      const hd = pos[(Math.min(nz - 1, j + 1) * n + i) * 3 + 1];
      const slope = Math.hypot(hr - hl, hd - hu) / (2 * step);
      color(pos[k], pos[k + 2], pos[k + 1], slope, c);
      if (turf) {
        groundExtras(pos[k], pos[k + 2], pos[k + 1], slope, extras);
        turf[k / 3] = extras[0];
        bank[k / 3] = extras[1];
      }
      col[k] = c.r;
      col[k + 1] = c.g;
      col[k + 2] = c.b;
    }
  }
  const idx = new Uint32Array(segs * segsZ * 6);
  let kept = skip ? new Uint32Array(segs * segsZ * 6) : null;
  let o = 0;
  let q = 0;
  for (let j = 0; j < segsZ; j++) {
    for (let i = 0; i < segs; i++) {
      const a = j * n + i;
      const b = a + 1;
      const d = a + n;
      const e = d + 1;
      idx[o++] = a;
      idx[o++] = d;
      idx[o++] = b;
      idx[o++] = b;
      idx[o++] = d;
      idx[o++] = e;
      if (kept && !skip(x0 + (i + 0.5) * step, z0 + (j + 0.5) * step)) {
        kept.set(idx.subarray(o - 6, o), q);
        q += 6;
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if(turf) g.setAttribute('lawn',new THREE.BufferAttribute(turf,1));
  if(bank) g.setAttribute('stoneBank',new THREE.BufferAttribute(bank,1));
  // 법선은 모든 칸으로 구한 뒤에 칸을 도려낸다 (도려낸 자리의 가장자리도 예전과 같은 음영)
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  if (kept) g.setIndex(new THREE.BufferAttribute(kept.slice(0, q), 1));
  g.computeBoundingSphere();
  /** 이 격자의 틀 (trails-layout.js gridSampler 가 읽는다) */
  g.userData.grid = { x0, z0, step, nx: n, nz };
  return g;
}

// 고리들의 경계가 서로 꼭짓점에서 만나도록 맞춘 크기 (값은 trails-layout.js — 통로의 지형 칸이 같은 틀을 쓴다)
export const CORE = { ...TERRAIN_CORE, size: TERRAIN_CORE.sizeX };
const MID = TERRAIN_MID;
const FAR = { x0: -7920, z0: -7920, size: 15840 };
/** 품질별 격자 간격 (m) */
export const TERRAIN_STEP = { low: { core: 3, mid: 12 }, high: { core: 2, mid: 6 } };
/** 성령길·성자길 둘레의 칸은 도려낸다: 가까울 때는 촘촘한 지형이, 멀 때는 원래 칸이 그 자리를 메운다 (scene/trails.js) */
const inCorridorCell = (x, z) => !!corridorCellAt(x, z);

export function buildTerrain(scene, { quality = 'high' } = {}) {
  const low = quality === 'low';
  const mat = ridgeMaterial();
  const core = new THREE.Mesh(
    buildGrid({ ...CORE, segs: low ? 220 : 330, height: terrainHeight, color: groundColor, skip: inCorridorCell }),
    grassMaterial(gardenGranite().map),
  );
  core.receiveShadow = true;
  core.name = 'terrain';
  scene.add(core);
  const mid = new THREE.Mesh(
    buildGrid({
      ...MID,
      segs: MID.sizeX / (low ? 12 : 6),
      height: demHeight,
      color: groundColor,
      hole: { x0: CORE.x0, x1: CORE.x0 + CORE.size, z0: CORE.z0, z1: CORE.z0 + CORE.size, drop: 60 }, // 깎아 낸 곳(연회장 등) 위로 솟지 않게 깊이 내림
      skip: inCorridorCell,
    }),
    mat,
  );
  mid.receiveShadow = true;
  mid.name = 'terrain-mid';
  scene.add(mid);
  const far = new THREE.Mesh(
    buildGrid({
      ...FAR,
      segs: low ? 99 : 198,
      height: demHeight,
      color: farColor,
      hole: { x0: MID.x0, x1: MID.x0 + MID.sizeX, z0: MID.z0, z1: MID.z0 + MID.sizeZ, drop: 30 },
    }),
    mat,
  );
  far.name = 'far-mountains';
  scene.add(far);
  return { core, mid, far };
}

/** 월명호 물 모양 (실제 연못 윤곽) */
export function pondShape() {
  const shape = new THREE.Shape();
  LAKE.poly.forEach(([x, z], i) => (i ? shape.lineTo(x, -z) : shape.moveTo(x, -z)));
  const g = new THREE.ShapeGeometry(shape, 8);
  g.rotateX(-Math.PI / 2);
  return g;
}
