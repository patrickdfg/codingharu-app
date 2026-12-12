// 온라인 월명동의 지도 자료: 실제 지형 높이, 실제 배치(OpenStreetMap), 명소 위치, 길, 충돌 영역.
// three.js 에 의존하지 않는 순수 함수라 미니맵·충돌 계산·부하 시험 봇이 같이 쓴다.
// 좌표: 원점 = 월명호 중심, x = 동(+)/서(-), z = 남(+)/북(-), y = 해발 - 335m, 단위 m
// 자료: 고도 AWS Terrain Tiles(공개 DEM), 배치 © OpenStreetMap contributors (ODbL) — scripts/gen_geo.py
import { nearStair, STAIR_HALF_WIDTH, stepHeight, stairFrame, PRAYER_LENGTH } from './prayer-steps.js';
import { detail, wide, located, YASIM_FRONT, NORTH_FRONT, SPIRIT_RIDGE, BANQUET_OUTLINE, EAST_APRON, OASIS_APRON, PRAYER_WALK, LAWN_PAIR, LAWN_WALK, MARBLE_WIDTH, STONE_PIXELS } from './aerial.js';
import { NONGGOL, NONGGOL_FORK, NONGGOL_PATH, RHINO, RHINO_VIEW, SHELTER, SHELTER_APPROACH, onShelterTrail } from './ridge-walk.js';
import { GEO } from './geo-data.js';
import { ROAD_FORK, LAKE_TRACK_JOIN, APPROACH_POINTS, APPROACH_LENGTH, PHOTO_STATIONS, PARKING_END, approachAt, nearApproach, parkingEdges, roadHalfWidth } from './approach.js';
import { TRAILS, TRAIL_CORRIDOR, REPLACED_OSM_PATHS, gradeTrails, inTrailCorridor, nearTrail, trailAt } from './trails-data.js';
import { TRAIL_CHOICES, STAR_PEAK_SURVEYED } from './trail-choices.js';

// ───────────────────────── 잡음 ─────────────────────────
function hash2(ix, iz) {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
export function fbm(x, z, oct = 4) {
  let s = 0;
  let amp = 0.5;
  let f = 1;
  for (let i = 0; i < oct; i++) {
    s += amp * vnoise(x * f, z * f);
    f *= 2.03;
    amp *= 0.5;
  }
  return s;
}
/** 시드가 고정된 난수 (모든 사람이 같은 숲을 보도록) */
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;

// ───────────────────────── 실제 고도 (DEM) ─────────────────────────
function decodeGrid(g) {
  const bin = globalThis.atob(g.data);
  // 정사각형 격자(near·far)는 n, 덧댄 조각(patches)은 nx × nz
  const nx = g.nx ?? g.n;
  const nz = g.nz ?? g.n;
  const out = new Float32Array(nx * nz);
  for (let k = 0; k < nx * nz; k++) {
    const v = bin.charCodeAt(k * 2) | (bin.charCodeAt(k * 2 + 1) << 8);
    out[k] = ((v << 16) >> 16) / 10;
  }
  const x0 = g.x0 ?? g.cx - g.half;
  const z0 = g.z0 ?? g.cz - g.half;
  return { ...g, nx, nz, h: out, x0, z0, x1: x0 + (nx - 1) * g.step, z1: z0 + (nz - 1) * g.step };
}
const NEAR = decodeGrid(GEO.near);
const FAR = decodeGrid(GEO.far);
// 성령길·성자길 둘레에 덧댄 8m 격자 (scripts/gen_geo.py PATCHES). near 와 같은 눈금이라 겹치는 곳의 값이 같다.
const PATCHES = (GEO.patches || []).map(decodeGrid);
/** 조각 가장자리에서 이만큼 안쪽부터 쓰기 시작해(INSET) 이 폭(BLEND)에 걸쳐 조각 값으로 넘어간다 */
const PATCH_INSET = 16;
const PATCH_BLEND = 40;
export const DEM_PATCHES = PATCHES.map(({ id, x0, x1, z0, z1 }) => ({ id, x0, x1, z0, z1, inset: PATCH_INSET, blend: PATCH_BLEND }));

function cr(p0, p1, p2, p3, t) {
  return p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
}
/** 격자에서 부드럽게(바이큐빅) 읽기 */
function sampleGrid(G, x, z) {
  const nx = G.nx;
  const nz = G.nz;
  let fx = (x - G.x0) / G.step;
  let fz = (z - G.z0) / G.step;
  fx = Math.min(nx - 1.001, Math.max(0, fx));
  fz = Math.min(nz - 1.001, Math.max(0, fz));
  const i = Math.floor(fx);
  const j = Math.floor(fz);
  const tx = fx - i;
  const tz = fz - j;
  const h = G.h;
  const row = (jj) => {
    const r = Math.min(nz - 1, Math.max(0, jj)) * nx;
    const a = h[r + Math.max(0, i - 1)];
    const b = h[r + i];
    const c = h[r + Math.min(nx - 1, i + 1)];
    const d = h[r + Math.min(nx - 1, i + 2)];
    return cr(a, b, c, d, tx);
  };
  return cr(row(j - 1), row(j), row(j + 1), row(j + 2), tz);
}
/** 본 구역의 촘촘한 격자와 먼 산 격자만으로 읽은 높이 (조각을 덧대기 전의 값) */
function coreDem(x, z) {
  const ex = Math.abs(x - NEAR.cx) - (NEAR.half - 10);
  const ez = Math.abs(z - NEAR.cz) - (NEAR.half - 10);
  const e = Math.max(ex, ez);
  if (e < -60) return sampleGrid(NEAR, x, z);
  if (e > 0) return sampleGrid(FAR, x, z);
  return lerp(sampleGrid(NEAR, x, z), sampleGrid(FAR, x, z), smooth(-60, 0, e));
}
/** DEM 그대로의 높이 (손대지 않은 땅) */
export function demHeight(x, z) {
  let h = coreDem(x, z);
  for (const P of PATCHES) {
    // 가장자리 두 칸(16m)은 바이큐빅이 조각 밖 값을 끌어 쓰므로 쓰지 않는다. near 만 읽던 곳에서는 두 값이 같아 섞어도 그대로다.
    const d = Math.min(x - P.x0, P.x1 - x, z - P.z0, P.z1 - z);
    if (d > PATCH_INSET) h = lerp(h, sampleGrid(P, x, z), smooth(PATCH_INSET, PATCH_INSET + PATCH_BLEND, d));
  }
  return h;
}

// ───────────────────────── 다각형 도구 ─────────────────────────
export function inPoly(P, x, z) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, zi] = P[i];
    const [xj, zj] = P[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
function bbox(P, pad = 0) {
  return {
    x0: Math.min(...P.map((p) => p[0])) - pad,
    x1: Math.max(...P.map((p) => p[0])) + pad,
    z0: Math.min(...P.map((p) => p[1])) - pad,
    z1: Math.max(...P.map((p) => p[1])) + pad,
  };
}
/** 다각형 가장자리까지의 거리 (안쪽은 음수) */
export function polyDist(P, x, z) {
  let best = 1e9;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [ax, az] = P[j];
    const [bx, bz] = P[i];
    const vx = bx - ax;
    const vz = bz - az;
    let t = ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz || 1);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = x - (ax + vx * t);
    const dz = z - (az + vz * t);
    const d = dx * dx + dz * dz;
    if (d < best) best = d;
  }
  best = Math.sqrt(best);
  return inPoly(P, x, z) ? -best : best;
}
export function centroid(P) {
  let x = 0;
  let z = 0;
  const n = P[0][0] === P[P.length - 1][0] && P[0][1] === P[P.length - 1][1] ? P.length - 1 : P.length;
  for (let i = 0; i < n; i++) {
    x += P[i][0];
    z += P[i][1];
  }
  return [x / n, z / n];
}
function meanTerrainHeight(polygon) {
  const b = bbox(polygon);
  let total = 0, count = 0;
  for (let x = b.x0; x <= b.x1; x += 4) {
    for (let z = b.z0; z <= b.z1; z += 4) {
      if (inPoly(polygon, x, z)) {
        total += demHeight(x, z);
        count++;
      }
    }
  }
  return total / Math.max(1, count);
}

/** 한 변(a→b)을 뒤쪽으로 삼은 건물의 틀: 중심, 길이, 깊이, 앞쪽 방향 */
function frameFromEdge(P, a, b) {
  const ux = (b[0] - a[0]) / Math.hypot(b[0] - a[0], b[1] - a[1]);
  const uz = (b[1] - a[1]) / Math.hypot(b[0] - a[0], b[1] - a[1]);
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  // 앞쪽(다각형 안쪽) 법선
  const c = centroid(P);
  let nx = -uz;
  let nz = ux;
  if ((c[0] - a[0]) * nx + (c[1] - a[1]) * nz < 0) {
    nx = -nx;
    nz = -nz;
  }
  let depth = 0;
  for (const p of P) depth = Math.max(depth, (p[0] - a[0]) * nx + (p[1] - a[1]) * nz);
  return {
    x: (a[0] + b[0]) / 2 + (nx * depth) / 2,
    z: (a[1] + b[1]) / 2 + (nz * depth) / 2,
    len,
    depth,
    yaw: Math.atan2(nx, nz), // 이 각도로 돌리면 물체의 +z 가 앞쪽
    ux,
    uz,
    nx,
    nz,
  };
}

// ───────────────────────── 실제 배치 (OpenStreetMap) ─────────────────────────
export const POLY = GEO.polys;
export const PLAZA_POLY = POLY.plaza;
export const LAWN_POLY = POLY.lawn;
export const POND_POLY = POLY.pond;
export const BOUNDARY = POLY.boundary;
const PB = {
  plaza: bbox(POLY.plaza, 14),
  lawn: bbox(POLY.lawn, 32),
  pond: bbox(POLY.pond, 16),
  house: bbox(POLY.house, 14),
  hanok: bbox(POLY.hanok, 12),
};
const inB = (b, x, z) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1;

export const BANQUET_POLY = BANQUET_OUTLINE;
export const inBanquet = (x, z) => inPoly(BANQUET_POLY, x, z);
const banquetBox = bbox(BANQUET_POLY, 9);
const apronBox = bbox(EAST_APRON, 9);
const oasisBox = bbox(OASIS_APRON, 9);
const lawnGradeBox = bbox(POLY.lawn, 64);
const POND_C = centroid(POLY.pond);
const POND_RIM = meanTerrainHeight(POLY.pond) + 0.6;
export const LAKE = { x: POND_C[0], z: POND_C[1], water: POND_RIM - 0.8, rim: POND_RIM, poly: POLY.pond };
// 성자 사랑의 집: 동쪽 곧은 벽을 뒤로, 월명호 쪽(서북서)이 앞
const hp = POLY.house;
export const HOUSE = { ...frameFromEdge(hp, [77.1, -8.5], [60.7, 40.6]) };
// 사진처럼 연못 둘레길 높이에서 흰 기단층이 올라가고, 그 위에 기둥 회랑
HOUSE.y = LAKE.rim + 0.15;
export const PLAZA_Y = HOUSE.y;
export const BANQUET_Y = HOUSE.y;

// Centre of the café on the wide aerial. Its glazing looks across the upper court
// toward the lake and the southwest corner of the House of Love.
export const CHEONGSAN = { ...located(wide(947, 768)), yaw: 2.63, floor: PLAZA_Y, lower: PLAZA_Y - 3.05 };
const cafeCos = Math.cos(CHEONGSAN.yaw),
  cafeSin = Math.sin(CHEONGSAN.yaw);
export function cafePoint(u, v) {
  return [CHEONGSAN.x + u * cafeCos + v * cafeSin, CHEONGSAN.z - u * cafeSin + v * cafeCos];
}
// Signed distance behind the café and around the right-hand return of its stone garden.
export function cafeBank(x, z) {
  const dx = x - CHEONGSAN.x,
    dz = z - CHEONGSAN.z;
  if (Math.abs(dx) > 76 || Math.abs(dz) > 72) return -99;
  const u = dx * cafeCos - dz * cafeSin,
    v = dx * cafeSin + dz * cafeCos;
  return Math.max(Math.min(-v - 7.5, u + 13.2), Math.min(u - 14.3, 22 - v));
}
function cafeGrade(h, x, z) {
  const dx = x - CHEONGSAN.x,
    dz = z - CHEONGSAN.z;
  if (Math.abs(dx) > 40 || Math.abs(dz) > 41) return h;
  const u = dx * cafeCos - dz * cafeSin,
    v = dx * cafeSin + dz * cafeCos;
  // The terrace opens straight onto the north forecourt. The restroom entrance
  // is on the exposed downhill flank, with a separate graded approach.
  const frontTaper = 6 * smooth(19, 34, v);
  const upper = Math.max(-13 + frontTaper - u, u - 15 + frontTaper, -7.2 - v, v - 33);
  const lower = Math.max(Math.abs(u + 13.9) - 2.5, Math.abs(v + 1.8) - 5.4);
  const basement = (1 - smooth(0, 4.8, lower)) * (1 - smooth(1.0, 4.0, v));
  const apron = 1 - smooth(0, 10.5, upper);
  return lerp(lerp(h, CHEONGSAN.floor, apron), CHEONGSAN.lower, basement);
}
// 청기와집: 운동장 쪽(남서)이 앞
const kp = POLY.hanok;
export const HANOK = { ...frameFromEdge(kp, [-40.7, -154.8], [-55.6, -168.2]) };
// The field-facing photo places the single-storey hall on the first stone benches.
HANOK.y = Math.min(meanTerrainHeight(kp) + 0.3, PLAZA_Y + 3.65);
const pv = centroid(POLY.pavilion);
export const ISLAND = { x: pv[0], z: pv[1], r: 6.4 };
export const PAVILION_R = 4.6;

/** 운동장 가장자리까지 거리 (안쪽 음수) */
export function plazaEdge(x, z) {
  if (!inB(PB.plaza, x, z)) return 99;
  return polyDist(POLY.plaza, x, z);
}
export function inPlaza(x, z, margin = 0) {
  return plazaEdge(x, z) < margin;
}
export function lawnEdge(x, z) {
  if (!inB(PB.lawn, x, z)) return 99;
  return polyDist(POLY.lawn, x, z);
}
export function pondEdge(x, z) {
  if (!inB(PB.pond, x, z)) return 99;
  return polyDist(POLY.pond, x, z);
}
export function houseEdge(x, z) {
  if (!inB(PB.house, x, z)) return 99;
  return polyDist(POLY.house, x, z);
}

/** 위성사진에서 보이는 트인 곳 (OSM 에 없는 것): 종류 paving | sand | gravel */
export const CLEARINGS = [
  { kind: 'paving', poly: [[-30, 40], [40, 40], [44, 70], [30, 102], [-8, 104], [-28, 76]] }, // 월명호 남쪽 흰 포장 마당
  { kind: 'paving', poly: BANQUET_POLY },
  { kind: 'paving', poly: EAST_APRON },
  { kind: 'sand', poly: OASIS_APRON },
  { kind: 'gravel', poly: [[-50, -146], [-22, -150], [28, -132], [48, -134], [92, -142], [118, -112], [118, -86], [89, -86], [62, -84], [60, -108], [36, -108], [34, -84], [21, -80], [3, -76], [-6, -104], [-28, -126]] }, // 운동장 북동쪽 가장자리 ~ 성령폭포 수석 언덕
  { kind: 'sand', poly: [[144, -198], [196, -196], [204, -150], [184, -118], [146, -126]] }, // 미술관 옆 주차장
];
for (const c of CLEARINGS) c.box = bbox(c.poly, 6);
/** 트인 곳 안이면 그 종류와 가장자리 거리 */
export function clearingAt(x, z) {
  for (const c of CLEARINGS) {
    if (!inB(c.box, x, z)) continue;
    let d = polyDist(c.poly, x, z);
    if (c === CLEARINGS[0]) d = Math.max(d,cafeBank(x,z));
    if (d < 6) return { kind: c.kind, d };
  }
  return null;
}

// 폭포 (월명호 서쪽 수석 정원)와 아래 소
export const POOL = { ...located(detail(788, 1077)), r: 3.9, water: LAKE.rim + 2.65 };
const shoreCrossings = POND_POLY.slice(1).flatMap(([x,z], i) => {
  const [ax,az] = POND_POLY[i];
  if ((z > POOL.z) === (az > POOL.z)) return [];
  return [ax + (x-ax) * (POOL.z-az)/(z-az)];
});
export const SPILLWAY = { start: POOL.x + POOL.r - 0.3, end: Math.min(...shoreCrossings) + 1.5, halfWidth: 3.1 };
export const FALL_BRIDGE = { x: SPILLWAY.start + 0.6, z: POOL.z, halfWidth: 0.9, halfLength: SPILLWAY.halfWidth + 3, y: POOL.water + 0.675 };
export function onFallBridge(x, z) {
  return Math.abs(x - FALL_BRIDGE.x) <= FALL_BRIDGE.halfWidth && Math.abs(z - FALL_BRIDGE.z) <= FALL_BRIDGE.halfLength;
}
export const GODFALL_PAV = { x: POOL.x - POOL.r - 3.9, z: POOL.z };
export const FALL_CREST = Math.max(POOL.water + 7.2, demHeight(GODFALL_PAV.x, GODFALL_PAV.z) + 0.8);
export function spillLevel(x) {
  const t = Math.max(0, Math.min(1, (x - SPILLWAY.start) / (SPILLWAY.end - SPILLWAY.start)));
  return lerp(POOL.water, LAKE.water, t);
}
function courtDistance(x, z) {
  return Math.min(plazaEdge(x,z), houseEdge(x,z),
    inB(banquetBox,x,z) ? polyDist(BANQUET_POLY,x,z) : 99,
    inB(apronBox,x,z) ? polyDist(EAST_APRON,x,z) : 99,
    inB(oasisBox,x,z) ? polyDist(OASIS_APRON,x,z) : 99);
}

// The pointed inlet and rounded near end are visible separately on the detailed aerial.
export const BANQUET_POOL = {
  ...located(detail(1243, 533)),
  r: 3.2,
  water: BANQUET_Y + 0.32,
  outline: [
    [1241, 497],
    [1248, 500],
    [1255, 511],
    [1259, 528],
    [1262, 548],
    [1260, 559],
    [1254, 568],
    [1244, 571],
    [1234, 571],
    [1225, 568],
    [1219, 560],
    [1218, 550],
    [1222, 529],
    [1227, 512],
    [1233, 501],
  ].map((p) => detail(...p)),
};
const spiritPoolBox = bbox(BANQUET_POOL.outline, 1);
// Pool to headwater. The exposed drop is almost vertical just behind the low
// weir. A much narrower feeder winds up the rock garden behind the pines.
export const SPIRIT_FLOW = [
  [0, -5.0, 0, 4.9],
  [-0.04, -5.66, 0.98, 4.64],
  [-0.27, -6.58, 4.78, 3.85],
  [-0.56, -7.92, 6.18, 3.35],
  [-0.74, -10.42, 6.73, 1.8],
  [-1.04, -14.12, 7.48, 1.23],
  [-0.83, -18.66, 9.32, 0.97],
  [-0.31, -22.83, 12.35, 0.8],
  [0.32, -26.32, 15.55, 0.68],
  [0.44, -29.65, 18.35, 0.56],
].map(([dx, dz, up, width]) => ({ x: BANQUET_POOL.x + dx, z: BANQUET_POOL.z + dz, y: BANQUET_POOL.water + up, width }));
export function spiritChannel(x, z) {
  if (Math.abs(x - BANQUET_POOL.x) > 11 || z > SPIRIT_FLOW[0].z || z < SPIRIT_FLOW.at(-1).z - 1) return null;
  for (let i = 1; i < SPIRIT_FLOW.length; i++) {
    const low = SPIRIT_FLOW[i - 1],
      high = SPIRIT_FLOW[i];
    if (z < high.z && i < SPIRIT_FLOW.length - 1) continue;
    const t = Math.max(0, Math.min(1, (low.z - z) / (low.z - high.z)));
    return { offset: Math.abs(x - lerp(low.x, high.x, t)), width: lerp(low.width, high.width, t), level: lerp(low.y, high.y, t) };
  }
}
// Rockwork occupies the slopes between the aerial crest and the rim of the flat court.
const spiritBankOutline = [
  ...SPIRIT_RIDGE,
  ...[
    [1390, 617],
    [1312, 582],
    [1265, 553],
    [1235, 560],
    [1202, 575],
    [1150, 608],
    [1070, 638],
  ].map((p) => detail(...p)),
];
const spiritBankBox = bbox(spiritBankOutline, 2);
export function onSpiritBank(x, z) {
  return inB(spiritBankBox, x, z) && polyDist(spiritBankOutline, x, z) < 1 && !inBanquet(x, z);
}
const northSegments = NORTH_FRONT.slice(1).map(([bx, bz], i) => {
  const [x, z] = NORTH_FRONT[i],
    dx = bx - x,
    dz = bz - z;
  const run = Math.hypot(dx, dz);
  return { x, z, dx: dx / run, dz: dz / run, run };
});
const northBox = bbox(NORTH_FRONT, 25);
export function northBank(x, z) {
  if (!inB(northBox, x, z)) return null;
  let nearest = Infinity,
    side = 0;
  for (const seg of northSegments) {
    const dx = x - seg.x,
      dz = z - seg.z,
      along = Math.max(0, Math.min(seg.run, dx * seg.dx + dz * seg.dz));
    const d = Math.hypot(dx - along * seg.dx, dz - along * seg.dz);
    if (d < nearest) {
      nearest = d;
      side = dx * seg.dz - dz * seg.dx;
    }
  }
  return nearest < 24 ? { distance: nearest, side } : null;
}
// Coordinates in the field-facing elevation of the hanok; its front is positive v.
const hallCos = Math.cos(HANOK.yaw),
  hallSin = Math.sin(HANOK.yaw);
export function hillFrame(u, v) {
  return [HANOK.x + hallCos * u + hallSin * v, HANOK.z - hallSin * u + hallCos * v];
}
export function rearHill(x, z) {
  if (x < -118 || x > 117 || z < -266 || z > -83) return 0;
  const dx = x - HANOK.x,
    dz = z - HANOK.z;
  const u = hallCos * dx - hallSin * dz,
    v = hallSin * dx + hallCos * dz;
  return smooth(-45, -25, u) * (1 - smooth(100, 126, u)) * smooth(-88, -62, v) * (1 - smooth(-12, 1, v));
}

// 평평하게 다듬는 터
const PADS = [];
/** 논골정자 갈림에서 성령길 노반이 원래 땅(DEM)보다 높은 정도. scripts/geo/build-trails.mjs 가 같은 값으로 노반을 맞춘다 */
export const NONGGOL_FORK_RISE = 0.3;
function addPad(x, z, r, blend, y = null) {
  PADS.push({ x, z, r, blend, y: y ?? demHeight(x, z) });
}

// DEM의 길 양끝과 대표 촬영점 고도를 잇는다. 8m 격자의 숲 바닥이 포장을 가로질러 솟지 않게 한다.
const grade = [0, ...[3, 7, 10, 13, 14, 15].map(i => PHOTO_STATIONS[i]), APPROACH_LENGTH].map(s => {
  const { x, z } = approachAt(s);
  return { s, y: s === APPROACH_LENGTH ? LAKE.rim : demHeight(x, z) };
});
function gradedApproach(h, road) {
  const { s, side, distance } = road;
  const i = grade.findIndex(k => k.s >= s);
  const a = grade[Math.max(0, i - 1)], b = grade[i];
  const level = lerp(a.y, b.y, (s - a.s) / (b.s - a.s || 1));
  // 오른쪽 옹벽 뒤 잔디 비탈, 왼쪽 완만한 돌정원. 호숫가에서는 기존 지형에 합류한다.
  const bank = Math.max(0, side - roadHalfWidth(s) - 2.6) * 0.38 * (1 - smooth(PHOTO_STATIONS[14], PHOTO_STATIONS[15], s));
  const verge = side < -3 ? Math.max(-0.35, (side + 3) * 0.035) : 0;
  // 낮은 품질의 3m 지형 격자도 두 차로의 바닥을 덮을 수 있도록 가장자리 너머까지 같은 경사를 쓴다.
  const parkingReach = s < PARKING_END ? 9 - parkingEdges(s)[0] : 20;
  const reach = side < 0 ? parkingReach : 16 + 5 * smooth(PHOTO_STATIONS[14], PHOTO_STATIONS[15], s);
  const influence = (1 - smooth(reach - 5, reach, distance)) * (1 - smooth(APPROACH_LENGTH - 14, APPROACH_LENGTH, s));
  const belowFork = s === 0 ? Math.sqrt(Math.max(0, distance * distance - side * side)) : 0;
  return lerp(h, level + bank + verge, influence * (1 - smooth(0, 6, belowFork)));
}

/** 땅 모양. trails 가 false 면 성령길·성자길 노반을 다듬기 전의 땅 */
function shapeTerrain(x, z, trails) {
  let h = demHeight(x, z);
  // A rounded wooded shoulder above the north terraces, blending into the original DEM.
  const wood = rearHill(x, z);
  if (wood) {
    const dx = x - HANOK.x,
      dz = z - HANOK.z;
    const u = hallCos * dx - hallSin * dz,
      v = hallSin * dx + hallCos * dz;
    h += wood * (4.7 * Math.exp(-((u - 38) ** 2) / 1770 - (v + 47) ** 2 / 720) - 1.1);
    // The narrow path behind the low house sits below the wooded shoulder of the hill.
    if (v < -5.8 && v > -36 && Math.abs(u) < 26) {
      const rise = -v - 5.8;
      const shoulder = HANOK.y + 0.30 * rise + 0.022 * rise * rise;
      const blend = (1 - smooth(12, 26, Math.abs(u))) * (1 - smooth(25, 36, -v));
      h = lerp(h, Math.min(h, shoulder), blend);
    }
  }
  const hv = z - GODHALL.z,
    hu = x - GODHALL.x;
  if (hv > 9 && hv < 49 && Math.abs(hu) < 24) {
    const garden = 1 - smooth(12, 44, hv),
      blend = smooth(9, 14, hv) * (1 - smooth(43, 49, hv)) * (1 - smooth(13, 24, Math.abs(hu)));
    h = lerp(h, lerp(PLAZA_Y, GODHALL.y - 0.16, garden), blend);
  }
  const road = nearApproach(x, z);
  if (road) h = gradedApproach(h, road);
  if (inB(lawnGradeBox, x, z)) {
    const edge = polyDist(POLY.lawn, x, z);
    // The field opens into a shallow grassy bowl. The wooded ridge takes over beyond its upper end.
    const run = Math.max(0, LAWN_WALK[0][0] - x);
    const blendEnd = lerp(26, 64, smooth(26, 100, run));
    if (edge < blendEnd) {
      const valleyZ = lerp(-77, -96, smooth(0, 75, run));
      const bank = 3.8 * smooth(8, 41, Math.abs(z - valleyZ)) * smooth(5, 62, run);
      const rise = 0.045 * run + 0.00030 * run * run;
      h = lerp(PLAZA_Y + rise + bank, h, smooth(8, blendEnd, edge));
    }
  }
  const north = northBank(x, z);
  if (north && north.side > -2) {
    const depth = Math.max(0, north.side);
    const graded = PLAZA_Y + 0.33 * depth + 0.008 * depth * depth;
    h = lerp(h, Math.min(h, graded), 1 - smooth(11, 24, north.distance));
  }
  if (inB(PB.hanok, x, z)) {
    const d = polyDist(POLY.hanok, x, z);
    if (d < 12) h = lerp(HANOK.y, h, smooth(4, 12, d));
  }
  // 성령길·성자길: 노반과 갓길, 깎기·쌓기 비탈 (trails-data.js). 건물 터(아래 PADS)가 그 위에 놓인다.
  if (trails) h = gradeTrails(h, x, z);
  for (const p of PADS) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < p.r + p.blend) h = lerp(p.y, h, smooth(p.r, p.r + p.blend, d));
  }
  // 월명호: 둘레 산책로는 평평하게, 안쪽은 얕은 맑은 물
  if (inB(PB.pond, x, z)) {
    const d = polyDist(POLY.pond, x, z);
    if (d < 16) h = lerp(LAKE.rim, h, smooth(8, 16, d));
  }
  h = lerp(h,cafeGrade(h,x,z),road ? smooth(3.6,8,road.distance) : 1);
  const stairs = nearStair(x, z);
  if (stairs && stairs.distance < 4.8) {
    const { flight, run, distance } = stairs;
    const bed = stepHeight(flight, run) - 0.3;
    h = lerp(bed, h, smooth(STAIR_HALF_WIDTH + 0.5, 4.8, distance));
  }
  const channel = spiritChannel(x, z);
  if (channel && channel.offset < channel.width * 0.5 + 5) {
    const floor = Math.min(h, channel.level - 0.65);
    h = lerp(floor, h, smooth(channel.width * 0.5 + 0.4, channel.width * 0.5 + 5, channel.offset));
  }
  const court = courtDistance(x, z);
  if (court < 9) h = lerp(PLAZA_Y, h, smooth(0, 9, court));
  if (inB(PB.pond, x, z)) {
    const d = polyDist(POLY.pond, x, z);
    if (d < 0.5) h = Math.min(h, LAKE.water - 0.3 + Math.max(-1.6, d * 0.4));
    const di = Math.hypot(x - ISLAND.x, z - ISLAND.z);
    if (di < ISLAND.r + 1.2) h = Math.max(h, lerp(LAKE.water + 0.8, LAKE.water - 0.6, smooth(ISLAND.r - 1, ISLAND.r + 1.2, di)));
  }
  if (x >= POOL.x && x <= SPILLWAY.end && Math.abs(z - POOL.z) < SPILLWAY.halfWidth + 2) {
    h = lerp(Math.min(h, spillLevel(x) - 0.7), h, smooth(SPILLWAY.halfWidth, SPILLWAY.halfWidth + 2, Math.abs(z - POOL.z)));
  }
  // The two banks meet the ends of the glass-railed crossing while the channel stays below its deck.
  const bx = Math.abs(x - FALL_BRIDGE.x);
  const bz = Math.abs(z - FALL_BRIDGE.z);
  if (bz > SPILLWAY.halfWidth && bz < 16 && bx < 4) {
    const approach = (1 - smooth(1.1, 4, bx)) * (1 - smooth(FALL_BRIDGE.halfLength + 0.4, 16, bz));
    const bank = smooth(SPILLWAY.halfWidth, SPILLWAY.halfWidth + 0.8, bz);
    h = lerp(h, FALL_BRIDGE.y - 0.16, approach * bank);
  }
  // 폭포 아래 소
  const dp = Math.hypot(x - POOL.x, z - POOL.z) / POOL.r;
  if (dp < 1.6) {
    const bed = dp < 1 ? POOL.water - 0.3 - 0.8 * (1 - dp * dp) : POOL.water - 0.3 + (dp - 1) * 2.5;
    h = Math.min(h, bed);
  }
  return statueGardenGrade(h,x,z);
}
/** 발 아래 땅의 높이 (다듬은 지형) */
export function terrainHeight(x, z) {
  return shapeTerrain(x, z, true);
}
/** 성령길·성자길을 놓기 전의 땅. 길의 종단(노반 높이)을 정할 때 쓴다 (scripts/geo/build-trails.mjs) */
export function baseTerrainHeight(x, z) {
  return shapeTerrain(x, z, false);
}

// ───────────────────────── 명소 ─────────────────────────
// 위치: OSM 에 있는 것(월명호·운동장·잔디밭·성자사랑의집·청기와집·구상 미술관)은 실제 좌표,
// 나머지는 공식 사진·위성사진과 실제 봉우리(DEM) 위치로 추정
const PC = centroid(POLY.plaza);
const LC = centroid(POLY.lawn);
const MUSEUM = GEO.points['GU SANG Museum'] || [160, -151];
// 아래 위치는 월명동 '산책길·작품 안내' 지도를 실제 지도(OSM)·위성사진·고도에 맞춰 옮긴 것
/** 하나님 전: 운동장 북쪽 골짜기 끝의 큰 2층 청기와 전각, 남쪽 운동장을 바라봄 */
export const GODHALL = { ...located(detail(552, 88)), yaw: 0, y: 0 };
GODHALL.y = demHeight(GODHALL.x, GODHALL.z) + 0.2;
/** 생가터기념관: 운동장 서북쪽 가장자리의 작은 2층 청기와, 남쪽 운동장을 바라봄 (앞에 상징솔) */
export const MEMORIAL = { ...located(detail(365, 548)), yaw: 0, y: 0 };
// 기단 최외곽(깊이 7.5m + 돌출부 3.3m)에서 줄기 표면까지 1.5m.
export const SYMBOL_TRUNK_RADIUS = 0.45;
export const SYMBOL_PINE = { x: MEMORIAL.x - 5.5, z: MEMORIAL.z + 5.4 + 1.5 + SYMBOL_TRUNK_RADIUS };
/** 예수님 동상 (운동장에서 잔디밭으로 들어가는 길목, 동쪽 운동장을 바라봄) · 뒤의 자연성전 현판석 · 곁의 오아시스 폭포 */
// 위성사진 위치: 운동장 서쪽 끝 잔디밭 들머리, 운동장을 바라봄. 운동장에서 마주 보았을 때 현판석은 오른쪽 뒤, 제1폭포는 남쪽 비탈
export const JESUS = { ...located(detail(96,735)), yaw: 1.6 };
export const PLAQUE = located(detail(55,703));
export const OASIS = located(YASIM_FRONT[0]);
// The figure extends its arms toward the first waterfall at the edge of the field.
JESUS.faceYaw = Math.atan2(OASIS.x - JESUS.x, OASIS.z - JESUS.z);
const oasisDX = YASIM_FRONT[1][0] - OASIS.x,
  oasisDZ = YASIM_FRONT[1][1] - OASIS.z,
  oasisLength = Math.hypot(oasisDX, oasisDZ);
export const OASIS_YAW = Math.atan2(oasisDZ, -oasisDX);
export function oasisFrame(u, v) {
  return [
    OASIS.x - (u * oasisDX) / oasisLength + (v * oasisDZ) / oasisLength,
    OASIS.z - (u * oasisDZ) / oasisLength - (v * oasisDX) / oasisLength,
  ];
}
export const OASIS_BOWL = {
  water: PLAZA_Y + 0.22,
  rim: [
    [-3.55, 1.12],
    [-2.05, 0.83],
    [0.22, 1.04],
    [2.1, 1.31],
    [3.48, 1.91],
    [4.09, 3.57],
    [3.82, 4.8],
    [2.71, 5.55],
    [0.5, 5.88],
    [-1.21, 5.48],
    [-2.96, 4.95],
    [-3.87, 3.66],
    [-3.94, 2.13],
  ].map(([u, v]) => oasisFrame(u, v)),
};
const statueCos = Math.cos(JESUS.yaw),
  statueSin = Math.sin(JESUS.yaw);
export function statueFrame(u, v) {
  return [JESUS.x + u * statueCos + v * statueSin, JESUS.z - u * statueSin + v * statueCos];
}
// The marble walk runs diagonally behind the fenced plinth, below the inscription.
export const TABLET_WALK = {
  start: statueFrame(8.3, -1.85),
  end: statueFrame(-7.55, -8.15),
  halfWidth: 1.22,
  bottom: PLAZA_Y + 0.62,
  top: PLAZA_Y + 5.42,
};
const walkDX = TABLET_WALK.end[0] - TABLET_WALK.start[0],
  walkDZ = TABLET_WALK.end[1] - TABLET_WALK.start[1],
  walkLen2 = walkDX * walkDX + walkDZ * walkDZ;
export function tabletWalkAt(x, z) {
  if (Math.abs(x - JESUS.x) > 24 || Math.abs(z - JESUS.z) > 22) return null;
  const dx = x - TABLET_WALK.start[0],
    dz = z - TABLET_WALK.start[1],
    t = Math.min(1, Math.max(0, (dx * walkDX + dz * walkDZ) / walkLen2));
  return { distance: Math.hypot(dx - t * walkDX, dz - t * walkDZ), level: lerp(TABLET_WALK.bottom, TABLET_WALK.top, t) };
}
function statueGardenGrade(h, x, z) {
  const dx = x - JESUS.x,
    dz = z - JESUS.z;
  if (Math.abs(dx) > 32 || Math.abs(dz) > 26) return h;
  const u = dx * statueCos - dz * statueSin,
    depth = -dx * statueSin - dz * statueCos;
  const run = Math.max(0, depth - 3.4),
    crest = PLAZA_Y + 0.4 * run + 0.016 * Math.min(run, 14) ** 2;
  // The tablet's rock bank ends on the right before the lawn walk passes behind it.
  const flanks = smooth(-21, -12, u) * (1 - smooth(7.5, 11, u));
  h = lerp(h, crest, smooth(0, 6, depth) * flanks * (1 - smooth(18, 29, depth)));
  const path = tabletWalkAt(x, z);
  if (path && path.distance < 3.9) h = lerp(path.level - 0.24, h, smooth(TABLET_WALK.halfWidth + 0.4, 3.9, path.distance));
  return h;
}
/** 기도동산 (운동장 서북쪽에서 '하나님길'로 오르는 언덕 마당) */
export const PRAYER = { x: -165, z: -158 };
/** 기도동산으로 오르는 대리석 계단 (생가터기념관 뒤에서 기도표적소나무까지, 실제 길을 따라) — 둘레는 돌이 빽빽 */
export const PRAYER_STAIR = PRAYER_WALK;
export function stairDist(x, z) {
  return nearStair(x, z)?.distance ?? Infinity;
}
/** 연회장(성자 사랑의 집 북쪽 마당) 뒤 언덕: 성령폭포와 옥빛 연못, 폭포 위 정자, 첨성대 모형 */
export const SPIRIT_PAV = located(detail(1380,444));
export const STAR_TOWER = located(detail(1508,355));
export const SPIRIT_ROCKS = SPIRIT_RIDGE;
/**
 * 운동장 가장자리에서 비탈 위로 층층이 쌓은 돌 축대 (사진의 야심작, 생가터기념관 좌우~기도동산 비탈)
 * side: 운동장의 어느 쪽 가장자리인지, tiers: 단 수 (한 단 2.4m)
 */
export const TERRACES = [
  // 야심작: 오아시스 폭포(제1폭포)에서 운동장 남쪽 가장자리를 따라 하나님 폭포까지 끊김 없이
  { id: 'yasim', side: 'south', tiers: 7, depth: 13.5, pts: YASIM_FRONT },
  { id: 'prayer', x0: -164, x1: -90, side: 'north', tiers: 7 },
  { id: 'north', side: 'north', tiers: 6, depth: 13.5, pts: NORTH_FRONT },
];
// 가장자리 선(pts)에서 바깥쪽으로 depth 만큼 띠 다각형 (나무를 심지 않을 곳)
for (const t of TERRACES) {
  if (!t.pts) continue;
  const D = t.depth ?? 1.2 + t.tiers * 2.4 + 1;
  const out = t.pts.map(([x, z], i) => {
    const [ax, az] = t.pts[Math.max(0, i - 1)];
    const [bx, bz] = t.pts[Math.min(t.pts.length - 1, i + 1)];
    const L = Math.hypot(bx - ax, bz - az) || 1;
    let nx = -(bz - az) / L;
    let nz = (bx - ax) / L;
    if (t.side === 'south' ? nz < 0 : nz > 0) {
      nx = -nx;
      nz = -nz;
    }
    return [x + nx * D, z + nz * D];
  });
  t.band = [...t.pts, ...out.reverse()];
  Object.assign(t, bbox(t.band));
}
export const YASIM = {x0: TERRACES[0].x0, x1: TERRACES[0].x1};
export const terraceDepth = (t) => t.depth ?? 1.2 + t.tiers * 2.4 + 1;
/** 돌 축대 안인지 (나무를 심지 않을 곳) */
export function inTerrace(x, z) {
  for (const t of TERRACES) {
    if (x < t.x0 - 3 || x > t.x1 + 3) continue;
    if (t.band) {
      if (inPoly(t.band, x, z)) return true;
      continue;
    }
    if (t.side === 'south' ? z < -55 : z > -80) continue;
    const e = plazaEdge(x, z);
    if (e > 0 && e < terraceDepth(t)) return true;
  }
  return false;
}
/** 월명호 가운데 섬의 정자 */
// 서쪽 전망대는 OSM 지그재그 등산로 끝의 남쪽 턱.
// 동쪽 별봉정은 넓은 항공사진의 표식 wide(1038, 223) = (55.3, −227.7) 이다. 네이버 위성지도의 회색 팔각 지붕은 10.6m 서쪽 (44.7, −226.2) 이고
// 성자길 드론 사진으로 옮긴 자리 (45.1, −223.8) 와 3m 안에서 맞는다. 옮길지는 운영자 확인을 기다린다 (trail-choices.js starPeakMoved).
const OVERLOOK = [-239, -268];
const STAR_PEAK = TRAIL_CHOICES.starPeakMoved ? [...STAR_PEAK_SURVEYED] : wide(1038, 223);
const WOLMYEONGJEONG = [ISLAND.x, ISLAND.z];
const entry = approachAt(PHOTO_STATIONS[0]);
const booth = approachAt(PHOTO_STATIONS[1] + 5, -4.3);
const uphill = approachAt(PHOTO_STATIONS[2]);
/** 감나무 주차장 한가운데 (주차 진입로 위, 입구에서 74m) */
const parkingLot = (() => {
  const s = 74;
  const [left, right] = parkingEdges(s);
  return approachAt(s, (left + right) / 2);
})();
const trailPoint = (id, s) => {
  const { x, z } = trailAt(id, s);
  return { x, z };
};
export const LANDMARKS = [
  { id: 'gate', name: '입구 안내소', group: '입구', x: booth.x, z: booth.z, desc: '안내소를 왼쪽에 두고 오른편 콘크리트 길로 올라가세요. 돌정원과 소나무 굽이를 지나면 오른쪽에 성자 사랑의 집이 보여요.' },
  // 감나무 주차장: 입구(초소) 왼쪽으로 갈라지는 주차 진입로. 운영자가 네이버 지도에 표시해 준 자리다.
  // 네이버 지도의 P 표시 (125.2, 219.7) 는 이 진입로 중심선에서 3.8m, 이 명소 점에서 7.7m 다 (docs/dev/notes/roads-survey.md 2절의 고친 축척 기준.
  // 예전에 적었던 "0.8m 안" 은 축척을 0.93m/픽셀로 잘못 잡았을 때의 값).
  // 처음 접속하는 시작 지점(SPAWN, 입구)이 바로 이 주차장 들머리다.
  { id: 'parking', name: '감나무 주차장', group: '입구', x: parkingLot.x, z: parkingLot.z, desc: '입구 안내소 왼쪽으로 갈라지는 주차장. 온라인 월명동은 이 주차장 들머리(입구)에서 시작해요.' },
  { id: 'lake', name: '월명호', group: '비경', x: 26, z: 34, desc: '성자 사랑의 집 앞 옥빛 호수. 가운데 월명정까지 다리를 건너 보세요.' },
  { id: 'jeong', name: '월명정', group: '비경', x: WOLMYEONGJEONG[0] + 2.5, z: WOLMYEONGJEONG[1], desc: '월명호 가운데 섬 위의 2층 청기와 팔각정.' },
  { id: 'house', name: '성자 사랑의 집', group: '건물', x: 30, z: 22, desc: '하얀 기둥과 청록 지붕의 월명동 대표 건물. 월명호에 비친 모습이 아름다워요.' },
  { id: 'field', name: '운동장', group: '비경', x: PC[0], z: PC[1], desc: '수석 조경으로 둘러싸인 넓은 모래 마당. 많은 사람이 함께 모이는 곳이에요.' },
  { id: 'lawn', name: '잔디밭', group: '비경', x: LC[0], z: LC[1], desc: '운동장 서쪽의 넓은 잔디 비탈. 행사 때 많은 사람이 함께 앉아요.' },
  { id: 'godhall', name: '하나님 전', group: '건물', x: GODHALL.x + Math.sin(GODHALL.yaw) * 16, z: GODHALL.z + Math.cos(GODHALL.yaw) * 16, desc: '운동장 북쪽 숲 아래 자리한 2층 전각이에요. 긴 청기와 용마루 아래, 한 건물의 양 끝이 운동장 쪽으로 돌출되어 있어요.' },
  { id: 'hanok', name: '청기와집', group: '건물', x: HANOK.x + HANOK.nx * 12, z: HANOK.z + HANOK.nz * 12, desc: '하나님 전 아래, 운동장 북쪽의 1층 청기와집.' },
  { id: 'memorial', name: '생가터기념관', group: '건물', x: MEMORIAL.x + Math.sin(MEMORIAL.yaw) * 13, z: MEMORIAL.z + Math.cos(MEMORIAL.yaw) * 13, desc: '운동장 서북쪽 가장자리의 작은 2층 청기와 기념관. 앞에 상징솔이 있어요.' },
  { id: 'banquet', name: '연회장', group: '비경', x: 60, z: -58, desc: '성자 사랑의 집 북쪽의 넓은 마당. 뒤 언덕에 성령폭포와 옥빛 연못, 폭포 위 정자가 있어요.' },
  { id: 'spiritfalls', name: '성령폭포', group: '폭포', x: BANQUET_POOL.x + 4, z: BANQUET_POOL.z + 7, desc: '연회장 뒤 수석 언덕에서 옥빛 연못으로 쏟아지는 폭포. 위에 돌기둥 정자가 있어요.' },
  { id: 'jesus', name: '예수님 동상', group: '비경', x: JESUS.x + Math.sin(JESUS.yaw) * 9, z: JESUS.z + Math.cos(JESUS.yaw) * 9, desc: '운동장 서쪽 끝 잔디밭 들머리, 두 팔을 벌린 큰 예수님 동상. 운동장에서 바라보면 오른쪽 뒤에 자연성전 현판석이 있고, 제1폭포는 운동장과 야심작이 만나는 쪽에 있어요.' },
  { id: 'saint', name: '성자바위', group: '형상돌', work: 'seongja-bawi', ...located(detail(851,719)), desc: '운동장 동쪽 월명호 북쪽, 둥근 받침 위의 130톤 주황빛 바위.' },
  { id: 'face', name: '큰바위얼굴', group: '형상돌', work: 'keunbawi-eolgul', ...located(detail(763,788)), desc: '성자바위 바로 옆, 켜켜이 결이 난 104톤 바위. 보는 각도마다 얼굴이 달라요.' },
  { id: 'elephant', name: '코끼리바위', group: '형상돌', work: 'kokkiri-bawi', ...located(detail(741,827)), desc: '운동장에서 월명호 서북쪽으로 이어지는 산책로 곁의 회색 바위. 코를 늘어뜨린 코끼리를 닮았어요.' },
  { id: 'camel', name: '낙타바위', group: '형상돌', work: 'nakta-bawi', ...located(LAWN_PAIR.camel), desc: '잔디밭 위쪽 끝, 땅속에서 파낸 500톤 낙타 두 마리. 전망대 별봉을 바라봐요.' },
  { id: 'rockgarden', name: '성령폭포 돌조경', group: '비경', ...located(detail(1309,524)), desc: '북편돌조경에서 이어져 성령폭포를 둘러싼 크고 작은 돌 수백 개.' },
  { id: 'master', name: '야심작', group: '작품', ...located(YASIM_FRONT[4]), desc: '제1폭포에서 이어지는 돌조경. 가운데에 ‘생명을 사랑하라’가 새겨진 바위와 흰 쌍돌이 있어요.' },
  { id: 'falls', name: '하나님 폭포', group: '폭포', x: -34, z: 18, desc: '하나님정자 아래 큰 물줄기가 돌턱을 타고 월명호로 흘러들어요. 호수 안에는 월명정이 있어요.' },
  { id: 'oasis', name: '오아시스 폭포', group: '폭포', work: 'oasis-falls', x: OASIS.x + 7, z: OASIS.z - 3, desc: '잔디밭 현판석 옆 제1폭포. 여섯 계단 돌 위로 물이 흘러요.' },
  { id: 'cheongsan', name: '청산관', group: '건물', ...located(cafePoint(-1, 25)), desc: '월명호 남쪽, 하나님 폭포를 지나면 나오는 건물. 아래층은 화장실, 위층은 카페예요.' },
  { id: 'museum', name: '구상 미술관', group: '건물', x: MUSEUM[0] - 18, z: MUSEUM[1] + 14, desc: '동북쪽 넓은 마당 곁의 미술관.' },
  { id: 'stonegarden', name: '북편돌조경', group: '비경', ...located(detail(798,364)), desc: '청기와집 아래에서 운동장 북쪽 가장자리를 따라 층층이 쌓은 병풍 같은 돌 조경.' },
  { id: 'symbol', name: '상징솔', group: '작품나무', work: 'symbol-pine', ...SYMBOL_PINE, desc: '생가터기념관 바로 앞(1~2m), 월명동에서 가장 큰 600년 된 작품 소나무.' },
  { id: 'spirit', name: '성령사연소나무(성령솔)', group: '작품나무', work: 'spirit-pine', ...located(detail(646,371)), desc: '운동장 북쪽 조경 속 암반솔 (성령사연소나무).' },
  { id: 'realize', name: '깨닫다솔', group: '작품나무', work: 'realize-pine', ...located(detail(882,454)), desc: '운동장 북편 병풍 같은 돌조경 속 분재솔.' },
  { id: 'prayer', name: '기도동산', group: '비경', x: PRAYER.x, z: PRAYER.z, desc: '운동장 서북쪽 하나님길로 오르는 언덕의 기도 마당. 🙏 기도 동작으로 함께 기도해요.' },
  { id: 'target', name: '기도표적소나무', group: '작품나무', work: 'target-pine', ...located(PRAYER_STAIR.at(-1)), desc: '기도동산으로 오르는 길, 산불 속에서 살아난 소나무.' },
  { id: 'deck', name: '전망대', group: '별봉', work: 'star-shape', ...located(OVERLOOK), desc: '논골정자 남서쪽, 지그재그 산길 끝에서 운동장을 내려다보는 전망대. 다섯 골짜기가 모인 별 모양 봉우리예요.' },
  { id: 'starpeak', name: '별봉정', group: '별봉', work: 'star-shape', ...located(STAR_PEAK), desc: '왕의 의자솔 위 동북쪽 봉우리의 팔각 정자. 다섯 골짜기가 모인 별 모양 봉우리예요.' },
  { id: 'kingchair', name: '왕의 의자솔', group: '작품나무', x: 44.8, z: -191, desc: '별봉정 아래, 왕의 의자처럼 굽은 소나무.' },
  { id: 'rootpine', name: '뿌리왕솔(신부솔)', group: '작품나무', work: 'root-pine', x: -68.7, z: -231, desc: '하나님 전 뒤 산길, 바위 비탈에 드러난 거대한 뿌리 (뿌리왕솔).' },
  { id: 'nonggol', name: '논골정자', group: '산책길', ...located(NONGGOL), desc: '전망대 북동쪽 산길이 갈라지는 곳의 정자. 남동쪽 비탈에 코뿔소바위가 있어요.' },
  { id: 'shelter', name: '쉼터누각', group: '산책길', ...located(SHELTER), desc: '논골정자에서 서쪽 숲길을 따라가면 만나는 쉼터예요.' },
  { id: 'yasim-eagle', name: '야심작 독수리 형상바위', group: '야심작', ...located(detail(627, 915)), desc: '하나님폭포 쪽으로 휘는 야심작 석축에 자리한 독수리 형상바위예요.' },
  { id: 'pinetrail', name: '소나무산책로', group: '체험', x: -150, z: -238, desc: '붉은 줄기 소나무가 늘어선 북쪽 숲길.' },
  // 성령길·성자길 (trails-data.js). 자리는 본 구역 쪽 들머리. 설명에는 지도·사진으로 확인한 것만 적는다.
  { id: 'seongryeong-gil', name: '성령길', group: '산책길', trail: 'seongryeong', ...trailPoint('seongryeong', 12), desc: '하나님 전에서 서북쪽으로 이어지는 아스팔트 길. 논골정자와 쉼터누각 갈림을 지나 산 아래로 내려가요.' },
  { id: 'seongja-gil', name: '성자길', group: '산책길', trail: 'seongja', ...trailPoint('seongja', 6), desc: '동북쪽 마당 북쪽 끝에서 산비탈을 굽이굽이 내려가는 흰 콘크리트 길.' },
];
// 돌보석 28점 (형상돌 4점은 위 명소). 아래 형상 목록에 항공사진에서 식별한 위치를 적용한다
// [id, 이름, x, z, 크기(m), 모양, 바라보는 방향]
export const STONES = [
  ['dukkeobi-dol', '두꺼비돌', 25, -73, 3.0, 'toad', 0.4],
  ['33ton-bawi', '33톤 바위', 3, -70, 2.6, 'boulder', 2.6],
  ['horangi-dol', '호랑이 바위', -10, -60, 2.4, 'crouch', 2.8],
  ['gido-bawi', '기도바위', -40, -54, 3.4, 'flat', 2.6],
  ['daedunsan-sansugyeongseok', '대둔산 산수경석', -46.5, -29.5, 3.0, 'mountain', -1.6],
  ['bapsang-bawi', '밥상바위', -131, -36, 3.0, 'table', 3.0],
  ['hanggongmoham-suseok', '항공모함 수석', -136.5, -52, 2.4, 'carrier', 1.6],
  ['jeonpokgi-suseok', '전폭기 수석', -141, -56.5, 1.6, 'jet', 1.6],
  ['sansugyeongseok', '산수경석', -284, -93, 3.4, 'mountain', -0.6],
  ['wolmyeongseok', '월명석', -145.5, -61, 1.8, 'suseok', 1.6],
  ['seonghwaseok', '성화석', -142, -66, 1.3, 'torch', 1.6],
  ['saengmyeong-changjoseok', '생명창조석', -134, -71.5, 0.9, 'round', 1.6],
  ['gil-suseok', '길 수석', -128, -63, 0.6, 'suseok', 1.6],
  ['ojikju-hananim-bawi', '오직 주 하나님 바위', -148, -83, 3.6, 'stele', 0.4],
  ['100ton-sansuhwa-jogakdol', '100톤 산수화 조각돌', -143.5, -78.5, 3.6, 'slab', 0.4],
  ['163ton-bawi', '163톤 바위', -137, -83, 4.2, 'boulder', 0.2],
  ['doksuri-goeseok', '독수리 형상 괴석', -101.5, -100, 2.6, 'holey', 0.2],
  ['chogajip-dol', '초가집돌', -131, -86, 1.6, 'hut', 0.2],
  ['amnokgang-suseok', '압록강에서 온 수석', -88, -164, 1.1, 'suseok', 0],
  ['guyeon-gugok', '구연구곡', -80, -165, 1.6, 'mountain', 0],
  ['cheonjiam', '천지암', -76.5, -164, 1.6, 'basin', 0],
  ['saengmyeongseok', '생명석', -73, -163, 1.4, 'suseok', 0],
  ['igeulseok', '이글석', -86, -171, 1.2, 'suseok', 0],
  ['koppulso-bawi', '코뿔소 바위', ...RHINO, 2.7, 'rhino', Math.atan2(RHINO_VIEW[0] - RHINO[0], RHINO_VIEW[1] - RHINO[1])],
].map(([work, name, x, z, size, shape, rot]) => ({ id: 'st-' + work, work, name, group: '돌보석', x, z, size, shape, rot, stone: true, desc: '월명동의 돌보석. 「작품 보기」로 사진과 설명을 볼 수 있어요.' }));
for (const st of STONES) {
  const pin = STONE_PIXELS[st.work];
  if (st.work === 'koppulso-bawi') st.desc = '논골정자 남동쪽 숲길 곁에 누운 회백색 바위예요. 낮은 머리와 가느다란 뿔, 비스듬히 갈라진 몸통을 찾아보세요.';
  if (pin) Object.assign(st, located(detail(...pin)));
  if (st.work === 'sansugyeongseok') Object.assign(st, located(LAWN_PAIR.landscape), { rot: LAWN_PAIR.yaw + Math.PI, size: 4.5 });
}
LANDMARKS.push(...STONES);
export const LANDMARK_BY_ID = Object.fromEntries(LANDMARKS.map((l) => [l.id, l]));
/** 작품 id → 명소 */
export const LANDMARK_BY_WORK = {};
for (const l of LANDMARKS) if (l.work && !LANDMARK_BY_WORK[l.work]) LANDMARK_BY_WORK[l.work] = l;
// 지도 핀은 구조물의 실제 중심, spot은 관람객이 설 수 있는 위치다.
export function landmarkPin(l) {
  return l.pin || [l.x,l.z];
}
for (const [id, place] of Object.entries({
  house: HOUSE, hanok: HANOK, godhall: GODHALL, memorial: MEMORIAL, jesus: JESUS, oasis: OASIS,
  falls: POOL, spiritfalls: BANQUET_POOL, jeong: ISLAND, lake: LAKE, cheongsan: CHEONGSAN,
})) LANDMARK_BY_ID[id].pin = [place.x,place.z];
// 순간이동할 때 설 자리(spot)와 바라볼 곳(focus). 작품·작품나무는 장면을 지을 때 채워진다
const targetLanding = stairFrame(PRAYER_LENGTH - 7);
const VIEW = {
  gate: { spot: [entry.x, entry.z], focus: [uphill.x, uphill.z] },
  lake: { spot: [-37.5, -19.4], focus: [HOUSE.x, HOUSE.z - 1], photoView: {eyeHeight:3.15,targetY:HOUSE.y+5.6} },
  jeong: { spot: [ISLAND.x + 22, ISLAND.z + 4], focus: [ISLAND.x, ISLAND.z] },
  house: { spot: [28, 26], focus: [HOUSE.x, HOUSE.z], pitch: -0.04 },
  field: { spot: [PC[0] + 30, PC[1] + 30], focus: [GODHALL.x, GODHALL.z] },
  lawn: { spot: [-213, -87], focus: LAWN_PAIR.mid, pitch: -.045 },
  hanok: { spot: hillFrame(21, 39), focus: [HANOK.x, HANOK.z], pitch: -0.065 },
  godhall: { spot: [GODHALL.x + 1.8, GODHALL.z + 32], portraitSpot: [GODHALL.x + .8, GODHALL.z + 51.2], focus: [GODHALL.x, GODHALL.z], pitch: -.12 },
  symbol: { spot: [SYMBOL_PINE.x-3, SYMBOL_PINE.z+14], focus: [SYMBOL_PINE.x,SYMBOL_PINE.z], pitch: -.11 },
  memorial: { spot: [MEMORIAL.x + 6, MEMORIAL.z + 24], focus: [MEMORIAL.x, MEMORIAL.z] },
  parking: { focus: [uphill.x, uphill.z] },
  banquet: { spot: [52, -50], focus: [BANQUET_POOL.x, BANQUET_POOL.z - 8] },
  spiritfalls: {
    spot: [BANQUET_POOL.x - 3.5, BANQUET_POOL.z + 19.5],
    portraitSpot: [BANQUET_POOL.x - 3.5, BANQUET_POOL.z + 34],
    focus: [BANQUET_POOL.x + 6.2, BANQUET_POOL.z - 11],
    photoView: { eyeHeight: 1.85, targetY: BANQUET_Y + 10.1, frame: [38, 32] },
  },
  jesus: { spot: statueFrame(-3.5, 15.5), focus: statueFrame(1.65,-3.0), pitch: -.085 },
  target: { spot: [targetLanding.x, targetLanding.z], focus: PRAYER_STAIR.at(-1) },
  prayer: { spot: PRAYER_STAIR[0], focus: PRAYER_STAIR[2], pitch: -0.1 },
  deck: { spot: [OVERLOOK[0], OVERLOOK[1] - 4.5], focus: [OVERLOOK[0], OVERLOOK[1] + 8] },
  nonggol: { spot: [-194, -327], focus: NONGGOL, pitch: -.04 },
  shelter: { spot: [-356, -365], focus: SHELTER },
  rootpine: { spot: [-68.8, -238.3], focus: [-68.7, -231], pitch: -.08 },
  kingchair: { spot: [47.4, -198.1], focus: [44.8, -191] },
  'yasim-eagle': { spot: detail(655,864), focus: detail(627,915), pitch: -.05 },
  'st-koppulso-bawi': { spot: RHINO_VIEW, focus: RHINO, photoView: { width: 2.7, height: .31, pitch: 1.0 } },
  rockgarden: { spot: [48, -70], focus: [48, -115] },
  master: { spot: detail(488, 712), focus: detail(454, 886), photoView: { eyeHeight: 2.0, targetY: PLAZA_Y + 8.05, frame: [40.5, 24.7] } },
  falls: { spot: [25.5, 29.3], focus: [GODFALL_PAV.x, GODFALL_PAV.z], photoView: { eyeHeight: 3.7, targetY: FALL_CREST - 4.4, frame: [43, 24.5] } },
  oasis: { spot: oasisFrame(0.15, 14.7), focus: oasisFrame(-0.1, -2.0), photoView: { eyeHeight: 1.85, targetY: OASIS_BOWL.water + 4.45, frame: [17.6, 12.8] } },
  cheongsan: { spot: cafePoint(5, 23), focus: cafePoint(-.5, 3), pitch: -0.045 },
  camel: { spot: [LAWN_PAIR.mid[0]+8, LAWN_PAIR.mid[1]+3], focus: LAWN_PAIR.camel },
  museum: { focus: MUSEUM },
  starpeak: { spot: [STAR_PEAK[0] - 8, STAR_PEAK[1] + 8], focus: STAR_PEAK, pitch: -.1 },
  stonegarden: { spot: detail(744,535), focus: detail(816,378) },
  pinetrail: { focus: [-180, -250] },
  // 들머리에 서서 길이 뻗어 가는 쪽을 본다
  'seongryeong-gil': { focus: Object.values(trailPoint('seongryeong', 46)), pitch: -0.03 },
  'seongja-gil': { focus: Object.values(trailPoint('seongja', 34)), pitch: -0.06 },
};
for (const [id, v] of Object.entries(VIEW)) Object.assign(LANDMARK_BY_ID[id], v);

addPad(PRAYER.x, PRAYER.z, 9, 8); // 기도동산 마당
addPad(...NONGGOL, 2.8, 2, demHeight(...NONGGOL_FORK) + NONGGOL_FORK_RISE); // 논골정자: 바로 옆 성령길 갈림과 같은 높이 (길가의 정자)
addPad(...SHELTER, 2.8, 2);
addPad(...STAR_PEAK, 5.6, 4); // 별봉정
addPad(...OVERLOOK, 6, 5); // 전망대 별봉
addPad(GODHALL.x, GODHALL.z, 17, 10); // 하나님 전 터
MEMORIAL.y = terrainHeight(MEMORIAL.x, MEMORIAL.z + 16) + 0.15;
addPad(MEMORIAL.x, MEMORIAL.z, 9, 6, MEMORIAL.y); // 생가터기념관 (운동장 높이로 비탈을 깎음)
addPad(JESUS.x, JESUS.z, 6.5, 5, terrainHeight(JESUS.x + Math.sin(JESUS.yaw) * 8, JESUS.z + Math.cos(JESUS.yaw) * 8) + 0.1); // 예수님 동상 마당 (운동장 높이)
addPad(SPIRIT_PAV.x, SPIRIT_PAV.z, 5.5, 4, terrainHeight(SPIRIT_PAV.x, SPIRIT_PAV.z)); // 성령폭포 위 정자
addPad(STAR_TOWER.x, STAR_TOWER.z, 5.5, 4, terrainHeight(STAR_TOWER.x, STAR_TOWER.z)); // 첨성대 모형


export const COURSES = [
  { id: 'healing', name: '힐링코스', steps: ['gate', 'house', 'jeong', 'falls', 'master', 'symbol', 'jesus', 'oasis', 'lawn', 'camel'] },
  {
    id: 'thrill',
    name: '스릴코스',
    steps: ['gate', 'banquet', 'spiritfalls', 'saint', 'face', 'spirit', 'realize', 'hanok', 'godhall', 'rootpine', 'kingchair', 'starpeak', 'target', 'prayer', 'deck'],
  },
];

// ───────────────────────── 길 (OpenStreetMap) ─────────────────────────
const samePoint = (a, b) => a[0] === b[0] && a[1] === b[1];
// 성령길·성자길이 대신하는 기존 OSM 길: 같은 길을 두 번 그리지 않도록 겹치는 구간을 빼고, 끊긴 끝은 새 길의 중심선에 잇는다.
const replaced = []; // 빠진 구간 (끝이 여기에 닿아 있던 다른 길도 새 길에 이어 준다)
const onTrailLine = (p) => {
  const near = nearTrail(p[0], p[1], 10);
  if (!near) return null;
  const at = trailAt(near.trail, near.s);
  return near.distance > 0.3 ? [at.x, at.z] : null;
};
const segmentDistance = (p, a, b) => {
  const vx = b[0] - a[0],
    vz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vz) / (vx * vx + vz * vz || 1)));
  return Math.hypot(p[0] - a[0] - vx * t, p[1] - a[1] - vz * t);
};
const touchedReplaced = (p) => replaced.some((run) => run.some((b, i) => i && segmentDistance(p, run[i - 1], b) < 0.6));
function keptRuns(index, pts) {
  const edit = REPLACED_OSM_PATHS.find((e) => e.index === index && samePoint(pts[0], e.first));
  if (!edit) return [pts];
  const runs = edit.keep.map(([from, to]) => pts.slice(from, Math.min(pts.length, to + 1)));
  // 빠진 구간을 적어 둔다
  let from = 0;
  for (const [a, b] of [...edit.keep, [pts.length - 1, pts.length - 1]]) {
    if (a > from) replaced.push(pts.slice(from, a + 1));
    from = b;
  }
  // 잘린 끝을 새 길에 잇는다
  return runs.map((run, i) => {
    const [a, b] = edit.keep[i];
    const head = a > 0 ? onTrailLine(run[0]) : null;
    const tail = b < pts.length - 1 ? onTrailLine(run.at(-1)) : null;
    return [...(head ? [head] : []), ...run, ...(tail ? [tail] : [])];
  });
}
const pathsBeforeTrails = []; // 성령길·성자길을 넣기 전의 길 (아래 BEFORE_TRAILS)
export const PATHS = GEO.paths.flatMap(({ w, kind, pts }, index) => {
  // 기존 OSM 차도의 호숫가 부분은 보존하고, 갈림길로 내려가는 부분만 사진 경로로 대체한다.
  if (kind === 'track' && samePoint(pts[pts.length - 1], ROAD_FORK)) {
    const join = pts.findIndex(p => samePoint(p, LAKE_TRACK_JOIN));
    if (join >= 0) pts = pts.slice(0, join + 1);
  }
  // 기존 잔디 횡단 오솔길의 숲 구간은 보존하고, 들판 부분만 항공사진의 대리석 길로 잇는다.
  if (kind === 'footway' && samePoint(pts[0], [-312.3,-111.5])) pts = [pts[0], pts[1], LAWN_WALK.at(-1)];
  pathsBeforeTrails.push({ w, kind, pts });
  return keptRuns(index, pts).map((run) => ({ w, kind, pts: run }));
});
const osmPathCount = PATHS.length;
// 빠진 길에 끝이 닿아 있던 오솔길은 새 길의 가장자리에서 끊기지 않게 중심선까지 이어 준다.
for (const path of PATHS) {
  if (path.pts.length < 2) continue;
  const first = path.pts[0],
    last = path.pts.at(-1);
  const head = touchedReplaced(first) && onTrailLine(first);
  const tail = touchedReplaced(last) && onTrailLine(last);
  if (head) path.pts = [head, ...path.pts];
  if (tail) path.pts = [...path.pts, tail];
}
// 성령길(asphalt)·성자길(concrete)과 곁길. ws = 꼭짓점마다의 폭(굽이의 넓은 터), trail = trails-data.js 의 길 id
for (const trail of TRAILS) PATHS.push({ w: trail.width, kind: trail.kind, pts: trail.line, ws: trail.pts.map((q) => q.w), trail: trail.id });
PATHS.push({ w: 1.9, kind: 'path', pts: NONGGOL_PATH });
PATHS.push({ w: 1.8, kind: 'path', pts: [SHELTER_APPROACH.at(-2), SHELTER] });
PATHS.push({ w: STAIR_HALF_WIDTH * 2, kind: 'footway', pts: PRAYER_STAIR });
PATHS.push({ w: MARBLE_WIDTH, kind: 'marble', pts: LAWN_WALK });
PATHS.push({ w: 5.1, kind: 'approach', pts: APPROACH_POINTS });
const parkingLane = [];
for (let s = 0; s <= PARKING_END; s += 2) {
  const [left, right] = parkingEdges(s);
  const { x, z } = approachAt(s, (left + right) / 2);
  parkingLane.push([x, z]);
}
PATHS.push({ w: 5.6, kind: 'parking', pts: parkingLane });
// OSM 물가 바깥의 포장 중심선. 서안 수로에서는 기존 유리 난간 다리의 양 끝과 축을 공유한다.
const west = FALL_BRIDGE.x,
  crossingZ = FALL_BRIDGE.z;
const shoreCorners = [
  [26, -10],
  [24.9, 3],
  [23.8, 13.8],
  [27.2, 20],
  [26.7, 29.4],
  [20.4, 36.6],
  [9.4, 38.1],
  [-7.4, 36.5],
  [-15.6, 31.3],
  [-24.5, 29.3],
  [west, 26.6],
  [west, crossingZ + 7.3],
  [west, crossingZ - 7.3],
  [west, 2.8],
  [-32.5, -5.4],
  [-37.3, -17.6],
  [-39.4, -26.7],
  [-36.1, -37.2],
  [-29, -41.3],
  [-13.5, -41.5],
  [3.4, -43.4],
  [17.8, -40.8],
  [26.8, -33.3],
  [27.3, -24.4],
];
export const LAKE_WALK = [];
for (let i = 0; i < shoreCorners.length; i++) {
  const a = shoreCorners[(i + shoreCorners.length - 1) % shoreCorners.length],
    b = shoreCorners[i],
    c = shoreCorners[(i + 1) % shoreCorners.length];
  // Midpoint to midpoint quadratic. Adjacent collinear crossing points keep the deck straight.
  for (let j = 0; j < 10; j++) {
    const t = j / 10,
      u = 1 - t;
    LAKE_WALK.push([0, 1].map((k) => (a[k] + b[k]) * 0.5 * u * u + 2 * u * t * b[k] + (b[k] + c[k]) * 0.5 * t * t));
  }
}
LAKE_WALK.push(LAKE_WALK[0]);
export function lakeWalkWidth(x, z) {
  return x < -33 ? lerp(FALL_BRIDGE.halfWidth * 2, 3.65, smooth(6.2, 12, Math.abs(z - crossingZ))) : 3.65;
}
PATHS.push({ w: 3.65, kind: 'ring', pts: LAKE_WALK });

// ───────────────────────── 충돌 / 바닥 ─────────────────────────
export const colliders = []; // {x,z,r}
const CELL = 8;
const grid = new Map();
export function addCollider(x, z, r) {
  const c = { x, z, r };
  colliders.push(c);
  const x0 = Math.floor((x - r) / CELL);
  const x1 = Math.floor((x + r) / CELL);
  const z0 = Math.floor((z - r) / CELL);
  const z1 = Math.floor((z + r) / CELL);
  for (let i = x0; i <= x1; i++) {
    for (let j = z0; j <= z1; j++) {
      const k = i * 4096 + j;
      const list = grid.get(k);
      if (list) list.push(c);
      else grid.set(k, [c]);
    }
  }
  return c;
}
/** 선분 모양 벽을 작은 원 여러 개로 등록 */
export function addWall(x0, z0, x1, z1, r = 0.6) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(1, Math.ceil(len / r));
  for (let i = 0; i <= n; i++) addCollider(lerp(x0, x1, i / n), lerp(z0, z1, i / n), r);
}

/**
 * 정자 마루·전망대·기단처럼 지형보다 높은 바닥. 모양은 넷 가운데 하나:
 *   {x,z,r,y} 원 · {x,z,yaw,hw,hd,y} 돌려 놓은 직사각형 · {x0,z0,x1,z1,y} 축에 나란한 직사각형 ·
 *   {poly:[[x,z],…],y} 다각형 — 눈에 보이는 판의 외곽선을 그대로 넘긴다 (손으로 맞춘 직사각형을 쓰지 않는다)
 */
export const floors = [];
export function addFloor(f) {
  if (f.poly) {
    // 다각형 바닥: 꼭짓점을 풀어 담고 둘레 상자를 미리 구해 둔다 (groundHeight 는 프레임마다 여러 번 불린다)
    const n = f.poly.length;
    f.px = new Float64Array(n);
    f.pz = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      f.px[i] = f.poly[i][0];
      f.pz[i] = f.poly[i][1];
    }
    f.box = bbox(f.poly);
  }
  floors.push(f);
  return f;
}
/** inPoly 와 같은 판정 (꼭짓점을 풀어 담은 배열용) */
function inFlatPoly(px, pz, x, z) {
  let c = false;
  for (let i = 0, j = px.length - 1; i < px.length; j = i++) {
    if (pz[i] > z !== pz[j] > z && x < ((px[j] - px[i]) * (z - pz[i])) / (pz[j] - pz[i]) + px[i]) c = !c;
  }
  return c;
}

export const BODY_R = 0.35;

/** 월명호 다리: 팔각정 섬에서 동쪽 물가(성자 사랑의 집 쪽)로 */
export const BRIDGE = (() => {
  let x1 = ISLAND.x + 4;
  while (x1 < ISLAND.x + 60 && inPoly(POLY.pond, x1, ISLAND.z)) x1 += 0.5;
  return { x0: ISLAND.x + ISLAND.r - 1.5, x1: x1 + 1.5, z0: ISLAND.z - 1.6, z1: ISLAND.z + 1.6 };
})();
export function islandBridgeHeight(x) {
  const t = Math.max(0,Math.min(1,(x - (BRIDGE.x0 - 1)) / (BRIDGE.x1 - BRIDGE.x0 + 1)));
  return lerp(LAKE.water + 2.05,LAKE.rim + .1,t) + Math.sin(t*Math.PI)*.9;
}
export function onBridge(x, z) {
  if (Math.hypot(x - ISLAND.x, z - ISLAND.z) < ISLAND.r - 0.4) return true;
  return z > BRIDGE.z0 + 0.3 && z < BRIDGE.z1 - 0.3 && x > BRIDGE.x0 && x < BRIDGE.x1;
}

/** 물 속인지 (다리·섬 위는 제외) */
export function inWater(x, z) {
  if (inB(spiritPoolBox,x,z) && inPoly(BANQUET_POOL.outline,x,z)) return true;
  if (Math.abs(x-OASIS.x)<8 && Math.abs(z-OASIS.z)<8 && inPoly(OASIS_BOWL.rim,x,z)) return true;
  if (pondEdge(x, z) < -0.8 && !onBridge(x, z)) return true;
  if (x > SPILLWAY.start && x < SPILLWAY.end && Math.abs(z - POOL.z) < SPILLWAY.halfWidth - 0.25)
    return !onFallBridge(x, z);
  return Math.hypot(x - POOL.x, z - POOL.z) < POOL.r - 0.6;
}

const WALK = BOUNDARY;
/** 걸어다닐 수 있는 곳: 월명동 경계 + 30m, 그리고 경계 밖으로 나가는 성령길·성자길의 통로(중심선에서 TRAIL_CORRIDOR) */
export function inWorld(x, z) {
  return onShelterTrail(x, z) || inPoly(WALK, x, z) || polyDist(WALK, x, z) < 30 || inTrailCorridor(x, z, TRAIL_CORRIDOR);
}

function pushOut(x, z) {
  for (let iter = 0; iter < 3; iter++) {
    const i = Math.floor(x / CELL);
    const j = Math.floor(z / CELL);
    let moved = false;
    for (let a = -1; a <= 1; a++) {
      for (let b = -1; b <= 1; b++) {
        const list = grid.get((i + a) * 4096 + (j + b));
        if (!list) continue;
        for (const c of list) {
          const dx = x - c.x;
          const dz = z - c.z;
          const rr = c.r + BODY_R;
          const d2 = dx * dx + dz * dz;
          if (d2 < rr * rr) {
            const d = Math.sqrt(d2) || 0.0001;
            x = c.x + (dx / d) * rr;
            z = c.z + (dz / d) * rr;
            moved = true;
          }
        }
      }
    }
    if (!moved) break;
  }
  return [x, z];
}

/** (px,pz) 에서 (x,z) 로 가려 할 때 실제로 갈 수 있는 위치 */
export function resolveMove(px, pz, x, z) {
  const ok = (a, b) => !inWater(a, b) && inWorld(a, b);
  let [nx, nz] = pushOut(x, z);
  if (ok(nx, nz)) return [nx, nz];
  // 물가·경계에서는 따라 미끄러지듯 이동
  [nx, nz] = pushOut(x, pz);
  if (ok(nx, nz)) return [nx, nz];
  [nx, nz] = pushOut(px, z);
  if (ok(nx, nz)) return [nx, nz];
  return [px, pz];
}

/** 순간이동할 때 쓸 수 있는 가까운 빈 자리 */
export function findOpenSpot(x, z, seed = Math.random()) {
  for (let i = 0; i < 40; i++) {
    const a = seed * 6.283 + i * 2.4;
    const d = i === 0 ? 0 : 1.5 + i * 0.35;
    const [nx, nz] = pushOut(x + Math.cos(a) * d, z + Math.sin(a) * d);
    if (!inWater(nx, nz) && inWorld(nx, nz)) return [nx, nz];
  }
  return [SPAWN.x, SPAWN.z];
}

export function groundHeight(x, z) {
  let h = terrainHeight(x, z);
  const path=tabletWalkAt(x,z);
  if(path && path.distance<=TABLET_WALK.halfWidth) h=Math.max(h,path.level);
  const stairs=nearStair(x,z);
  if (stairs && stairs.distance <= STAIR_HALF_WIDTH+0.05) h=Math.max(h,stepHeight(stairs.flight,stairs.run));
  if (x >= BRIDGE.x0-1 && x <= BRIDGE.x1 && Math.abs(z-ISLAND.z) <= 1.3) h=Math.max(h,islandBridgeHeight(x));
  if (onFallBridge(x, z)) h = Math.max(h, FALL_BRIDGE.y);
  for (const f of floors) {
    if (f.box !== undefined) {
      // 다각형 바닥: 둘레 상자 밖이거나 이미 더 높은 바닥 위면 다각형 검사를 하지 않는다
      const b = f.box;
      if (f.y > h && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && inFlatPoly(f.px, f.pz, x, z)) h = f.y;
    } else if (f.r !== undefined) {
      if (Math.hypot(x - f.x, z - f.z) < f.r) h = Math.max(h, f.y);
    } else if (f.yaw !== undefined) {
      // 돌려 놓은 직사각형 바닥
      const dx = x - f.x;
      const dz = z - f.z;
      const u = dx * Math.cos(f.yaw) - dz * Math.sin(f.yaw);
      const v = dx * Math.sin(f.yaw) + dz * Math.cos(f.yaw);
      if (Math.abs(u) < f.hw && Math.abs(v) < f.hd) h = Math.max(h, f.y);
    } else if (x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1) h = Math.max(h, f.y);
  }
  return h;
}

// 길까지 거리 빨리 구하기: 선분을 16m 격자에 나눠 담음
const PCELL = 16;
function indexPaths(paths) {
  const grid = new Map();
  for (const p of paths) {
    for (let i = 0; i < p.pts.length - 1; i++) {
      const [ax, az] = p.pts[i];
      const [bx, bz] = p.pts[i + 1];
      const half = (p.ws ? Math.max(p.ws[i], p.ws[i + 1]) : p.w) * 0.5; // 성자길 굽이처럼 넓어지는 곳은 그 폭까지
      const seg = [ax, az, bx - ax, bz - az, half, p.kind];
      const r = half + 2;
      const i0 = Math.floor((Math.min(ax, bx) - r) / PCELL);
      const i1 = Math.floor((Math.max(ax, bx) + r) / PCELL);
      const j0 = Math.floor((Math.min(az, bz) - r) / PCELL);
      const j1 = Math.floor((Math.max(az, bz) + r) / PCELL);
      for (let a = i0; a <= i1; a++) {
        for (let b = j0; b <= j1; b++) {
          const k = a * 8192 + b;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push(seg);
        }
      }
    }
  }
  return grid;
}
let nearestKind;
function edgeDistance(grid, x, z, skipKind) {
  let best = 20;
  nearestKind = undefined;
  const ci = Math.floor(x / PCELL);
  const cj = Math.floor(z / PCELL);
  for (let a = -1; a <= 1; a++) {
    for (let b = -1; b <= 1; b++) {
      const list = grid.get((ci + a) * 8192 + (cj + b));
      if (!list) continue;
      for (const [ax, az, vx, vz, hw, kind] of list) {
        if (kind === skipKind) continue;
        let t = ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz || 1);
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const dx = x - (ax + vx * t);
        const dz = z - (az + vz * t);
        const d = Math.sqrt(dx * dx + dz * dz) - hw;
        if (d < best) {
          best = d;
          nearestKind = kind;
        }
      }
    }
  }
  return best;
}
const pgrid = indexPaths(PATHS);
/** 가장 가까운 길 가장자리까지 거리 (멀면 최대 20). lastPathFoot: 그 길이 숲속 오솔길인지 */
export let lastPathFoot = 0;
export function pathDistance(x, z, skipKind) {
  const best = edgeDistance(pgrid, x, z, skipKind);
  lastPathFoot = nearestKind === 'footway' || nearestKind === 'path' ? 1 : 0;
  return best;
}
/**
 * 성령길·성자길을 넣기 전의 길·자리. 장면을 지을 때 난수열과 놓는 차례를 그때와 같게 유지하는 데만 쓴다
 * (scene/nature.js 의 숲·바위, scene/structures.js 의 가로등): 길이 생긴 둘레만 바뀌고 나머지는 나무 한 그루까지 예전 그대로 남는다.
 */
pathsBeforeTrails.push(...PATHS.slice(osmPathCount).filter((p) => !p.trail));
const pgridBeforeTrails = indexPaths(pathsBeforeTrails);
export const BEFORE_TRAILS = {
  starPeak: wide(1038, 223),
  paths: pathsBeforeTrails,
  pathDistance: (x, z) => edgeDistance(pgridBeforeTrails, x, z),
  inWorld: (x, z) => onShelterTrail(x, z) || inPoly(WALK, x, z) || polyDist(WALK, x, z) < 30,
};

/** 처음 들어오는 곳 (입구, 북쪽을 바라봄). rot 은 바라보는 방향(π = 북쪽) */
/** 저장해 둔 위치가 아직 맞는지 가리는 지도 판 번호. 충돌체·지형·길이 바뀌어 예전 위치가 틀릴 수 있을 때 올린다 (features/start.js) */
// 3: 성령길·성자길 (길 둘레의 땅·길·걸을 수 있는 범위가 바뀜). trail-choices.js 의 선택을 바꾸면 하나 더 올린다
export const MAP_VERSION = 3;
export const SPAWN = { x: entry.x, z: entry.z, rot: Math.atan2(uphill.x - entry.x, uphill.z - entry.z) };

export function nearestLandmark(x, z, maxDist = 30) {
  let best = null;
  let bd = maxDist;
  for (const l of LANDMARKS) {
    if (l.hidden) continue; // 운영자가 숨긴 장소 (public/js/places.js)
    const d = Math.hypot(l.x - x, l.z - z);
    if (d < bd) {
      bd = d;
      best = l;
    }
  }
  return best;
}
