// 위에서 내려다본 지도 (미니맵·큰 지도 공용 그리기)
//
//  · drawMapView(ctx, view, o) 가 그리기의 한 곳이다: 어떤 위치·배율(view)로도 같은 그림을 그린다.
//    미니맵과 옛 큰 지도는 drawMap(ctx, size, o) — 본 구역(예전 지도 범위)이 정사각형에 꽉 찬 보기, 길을 따라 밖으로 나가면 나까지 담게 넓힌 보기 — 로 부르고,
//    확대 지도(features/bigmap.js)는 끌고 확대한 보기를 넘긴다 (o.detail: 길·물·건물을 또렷하게, o.pins: 유형 아이콘·이름표).
//  · 지도에 담는 범위(MAP_CX·MAP_CZ·MAP_HALF)는 map.js 자료(경계·길·명소·inWorld)에서 구한다. 세계가 넓어지면 따라 넓어진다.
//  · 좌표 계산(보기·누르기·이름표 솎기·범위)은 mapview.js (순수 로직) 에 있다.
import { LAWN_WALK, MARBLE_WIDTH, OASIS_APRON, YASIM_FRONT, NORTH_FRONT, SPIRIT_RIDGE } from './aerial.js';
import { APPROACH_POINTS, PHOTO_STATIONS, approachAt, nearApproach, parkingEdges, uphillGuideEnd } from './approach.js';
import { NONGGOL_PATH, SHELTER_FOOTPATH } from './ridge-walk.js';
import { terrainHeight, demHeight, pathDistance, plazaEdge, lawnEdge, pondEdge, houseEdge, inPoly, inWorld, inBanquet, polyDist, POLY, POOL, ISLAND, BRIDGE, BOUNDARY, BANQUET_POLY, PATHS, landmarkPin, LANDMARKS, LANDMARK_BY_ID } from './map.js';
import { computeExtent, fitView, clampView, intersectBounds, boundsOf } from './mapview.js';
import { TRAILS, TRAIL_CORRIDOR, inTrailCorridor } from './trails-data.js';

// 지도 범위: 월명동 경계 전체 + 경계 밖으로 이어진 길 (자료에서 계산). 확대 지도는 이 범위 안에서 끌고 확대한다
const EXTENT = computeExtent({ boundary: BOUNDARY, paths: PATHS, pins: LANDMARKS.map((l) => landmarkPin(l)), inWorld, polyDist });
export const MAP_CX = EXTENT.cx;
export const MAP_CZ = EXTENT.cz;
export const MAP_HALF = EXTENT.half;
/** 지도 범위 (m) */
export const MAP_BOUNDS = { x0: EXTENT.x0, z0: EXTENT.z0, x1: EXTENT.x1, z1: EXTENT.z1 };

// 본 구역: 경계 상자 + 10 m 의 정사각형 (가운데 88, −95 · 반폭 475 — 성령길·성자길을 넣기 전의 지도 범위와 같다).
// 미니맵과 예전 큰 지도(확대 지도를 껐을 때)는 플레이어가 이 안에 있으면 이 범위를 예전과 똑같이 그리고,
// 길을 따라 밖으로 나가면 나를 담을 만큼만 넓힌다 (minimapView). 세계 전체는 확대 지도에서 본다.
const CORE = computeExtent({ boundary: BOUNDARY, inWorld: () => false, polyDist });
/** 미니맵의 본 구역 범위 (m): { cx, cz, half, x0, z0, x1, z1 } */
export const MINI_CORE = Object.freeze({ cx: CORE.cx, cz: CORE.cz, half: CORE.half, x0: CORE.x0, z0: CORE.z0, x1: CORE.x1, z1: CORE.z1 });
/** 미니맵이 본 구역 밖으로 넓어질 때 내 둘레에 남기는 여백 (m). 내 화살표(8u px)는 지도에서 약 24 m 다 */
export const MINI_PAD = 40;

// ───────────────────────── 바탕 그림 ─────────────────────────
// 한 점이 약 3.17 m (본 구역 950 m 를 300 점 — 예전과 같다). 바탕 그림은 둘이다:
//  · 본 구역 바탕 (MINI_CORE_FRAME): 예전 getMapBase 와 같은 점·같은 식·같은 덧그리기 순서. 미니맵이 본 구역을 그릴 때 쓴다.
//  · 전체 바탕 (MAP_BASE_FRAME): 지도 범위 전체. 점의 자리를 본 구역 바탕과 맞춰(본 구역 둘레로 정수 칸만큼 넓힘) 본 구역 부분은
//    다시 계산하지 않고 옮겨 오고, 본 구역 밖은 잔디밭·마당·물·건물을 묻지 않는다 (모두 본 구역 안에 있다 — test/mapview.test.js).
//    그래서 전체 바탕은 본 구역 밖의 점(길 둘레와 숲)만 새로 계산한다.
const BASE_M_PER_PX = 950 / 300;
const BASE_MAX = 520;
const CORE_N = Math.max(160, Math.min(BASE_MAX, Math.round((CORE.half * 2) / BASE_M_PER_PX)));
const CORE_S = (CORE.half * 2) / CORE_N;
/** 바탕 그림의 자리: 왼쪽 위 (x0, z0), 한 변 size (m), 점 n 개 */
export const MINI_CORE_FRAME = Object.freeze({ x0: CORE.cx - CORE.half, z0: CORE.cz - CORE.half, size: CORE.half * 2, n: CORE_N });
const WIDE = (() => {
  const lo = [Math.min(EXTENT.x0, CORE.x0), Math.min(EXTENT.z0, CORE.z0)];
  const hi = [Math.max(EXTENT.x1, CORE.x1), Math.max(EXTENT.z1, CORE.z1)];
  const pi = Math.ceil((MINI_CORE_FRAME.x0 - lo[0]) / CORE_S - 1e-9);
  const pj = Math.ceil((MINI_CORE_FRAME.z0 - lo[1]) / CORE_S - 1e-9);
  const x0 = MINI_CORE_FRAME.x0 - pi * CORE_S;
  const z0 = MINI_CORE_FRAME.z0 - pj * CORE_S;
  const n = Math.max(Math.ceil((hi[0] - x0) / CORE_S - 1e-9), Math.ceil((hi[1] - z0) / CORE_S - 1e-9));
  if (n <= BASE_MAX) return { x0, z0, s: CORE_S, n, pi, pj, aligned: true };
  // 세계가 아주 넓어지면 점을 성기게 하고(BASE_MAX) 본 구역도 새로 계산한다
  const span = Math.max(hi[0] - lo[0], hi[1] - lo[1]);
  return { x0: lo[0], z0: lo[1], s: span / BASE_MAX, n: BASE_MAX, pi: 0, pj: 0, aligned: false };
})();
export const MAP_BASE_FRAME = Object.freeze({ x0: WIDE.x0, z0: WIDE.z0, size: WIDE.n * WIDE.s, n: WIDE.n });

// 성령길(아스팔트)·성자길(콘크리트)과 곁길 (trails-data.js): 어두운 테두리 위에 포장 색, 흙길은 흙빛.
// 지도 범위는 따로 적지 않는다 — 길이 PATHS 에 들어 있어 computeExtent 가 끝까지 넓힌다.
const TRAIL_INK = { asphalt: '#8d8f93', concrete: '#f1efe8', dirt: '#c9a67c', gravel: '#c5bfb1' };
const TRAIL_TRACES = TRAILS.flatMap((t) => [
  [t.line, 'rgba(40,44,38,0.55)', t.width + 1.2, 2.2],
  [t.line, TRAIL_INK[t.surface] || '#c5bfb1', t.width, 1.45],
]);

/**
 * 바탕 그림 위에 선으로 덧그리는 길·돌조경 앞선: [점들, 색, 너비(m), 바탕 그림에서의 최소 너비(점, 없으면 0)].
 * 최소 너비는 3 m 점의 바탕 그림(미니맵)에서 폭 3~5 m 의 차도가 1 점보다 가늘어 보이지 않게 하는 것이다. 확대 지도는 실제 너비(m)로 그린다.
 * 쉼터누각 가는 길은 능선 구간이 성령길(아스팔트)이라, 아스팔트가 끝나는 곳부터의 오솔길만 흙빛으로 긋는다 (SHELTER_FOOTPATH).
 */
const TRACES = [
  ...TRAIL_TRACES,
  [APPROACH_POINTS, '#dbd6c6', 5.1],
  [LAWN_WALK, '#edeee2', MARBLE_WIDTH],
  [NONGGOL_PATH, '#c5b08b', 2.3],
  [SHELTER_FOOTPATH, '#c5b08b', 2.3],
  [YASIM_FRONT, '#868780', 4.5],
  [[...NORTH_FRONT, ...SPIRIT_RIDGE.slice(1)], '#878a82', 4],
];

let core = null; // 본 구역 바탕 { c, ctx, img, row, done, shade, world }
let wide = null; // 전체 바탕 { c, ctx, img, row, done, land }
let wantLand = false;
/**
 * 확대 지도가 쓰는 "땅만 있는 바탕"(숲과 비탈 음영, 세계 밖은 어둡게. 길·잔디밭·물·건물 없음)도 같이 만들게 한다.
 * 바탕 그림을 만들기 전에 부르면 한 번 훑을 때 둘 다 만들어진다 (features/bigmap.js 가 시작할 때 부른다).
 */
export function useMapLand() {
  wantLand = true;
}
function newLayer(n) {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const ctx = c.getContext('2d');
  return { c, ctx, img: ctx.createImageData(n, n) };
}
function coreState() {
  if (core) return core;
  const n = CORE_N;
  core = { ...newLayer(n), row: 0, done: false, shade: new Float64Array(n * n), world: new Uint8Array(n * n) };
  return core;
}
function wideState() {
  if (wide) return wide;
  wide = { ...newLayer(WIDE.n), row: 0, done: false, land: wantLand ? newLayer(WIDE.n) : null };
  return wide;
}
/** 바탕 그림 위에 길·앞선을 덧그린다. toPx(x, z) → 그림의 점 좌표, s = 한 점의 크기 (m) */
function drawTraces(ctx, toPx, s) {
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const [points, color, width, minPx = 0] of TRACES) {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(width / s, minPx);
    ctx.beginPath();
    points.forEach(([x, z], i) => {
      const [px, py] = toPx(x, z);
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    });
    ctx.stroke();
  }
}
/** 바탕 그림 한 점의 바탕색 (어둡게 하기 전): 숲 · 잔디밭 · 운동장·마당 · 포장 · 길 · 건물 · 청기와집 · 물 (예전 getMapBase 의 식 그대로) */
function featureColor(x, z, out) {
  let r = 62;
  let g = 98;
  let b = 52;
  if (lawnEdge(x, z) < 0) {
    r = 120;
    g = 184;
    b = 86;
  } else if (plazaEdge(x, z) < 0 || inPoly(OASIS_APRON, x, z)) {
    r = 226;
    g = 208;
    b = 165;
  } else if (pondEdge(x, z) < 12 || houseEdge(x, z) < 8 || inBanquet(x, z)) {
    r = 205;
    g = 203;
    b = 192;
  } else if (pathDistance(x, z) < 0.8) {
    r = 222;
    g = 205;
    b = 165;
  }
  if (houseEdge(x, z) < 0) {
    r = 240;
    g = 242;
    b = 238;
  }
  if (inPoly(POLY.hanok, x, z)) {
    r = 52;
    g = 140;
    b = 150;
  }
  if (pondEdge(x, z) < 0 || Math.hypot(x - POOL.x, z - POOL.z) < POOL.r) {
    r = 70;
    g = 168;
    b = 170;
  }
  out[0] = r;
  out[1] = g;
  out[2] = b;
  return out;
}
const rgb = [0, 0, 0];
/**
 * 본 구역 바탕을 줄 단위로 채운다 (예전 getMapBase 와 같은 식 — 점 하나까지 같아야 한다: 확대 지도 점검 F04).
 * deadline(ms, performance.now 기준)이 있으면 그때까지만 하고 돌아온다. 다 됐으면 true
 */
function buildCore(b, deadline) {
  const N = CORE_N;
  const img = b.img;
  const s = (CORE.half * 2) / N;
  while (b.row < N) {
    const j = b.row;
    for (let i = 0; i < N; i++) {
      const x = CORE.cx - CORE.half + (i + 0.5) * s;
      const z = CORE.cz - CORE.half + (j + 0.5) * s;
      const shade = 1 + (terrainHeight(x - 3, z - 3) - terrainHeight(x + 3, z + 3)) * 0.035;
      featureColor(x, z, rgb);
      const [r, g, b2] = rgb;
      const world = inWorld(x, z);
      const out = world ? 1 : 0.6;
      const k = (i + j * N) * 4;
      img.data[k] = Math.min(255, r * shade * out);
      img.data[k + 1] = Math.min(255, g * shade * out);
      img.data[k + 2] = Math.min(255, b2 * shade * out);
      img.data[k + 3] = 255;
      // 전체 바탕이 본 구역 부분을 옮겨 갈 때 쓴다 (땅만 있는 바탕의 음영)
      b.shade[i + j * N] = shade;
      b.world[i + j * N] = world ? 1 : 0;
    }
    b.row++;
    if (deadline && b.row < N && performance.now() >= deadline) return false;
  }
  // 점(img)은 전체 바탕이 옮겨 갈 때까지 둔다 (b.raster)
  b.ctx.putImageData(img, 0, 0);
  drawTraces(b.ctx, (x, z) => [((x - CORE.cx + CORE.half) / (CORE.half * 2)) * N, ((z - CORE.cz + CORE.half) / (CORE.half * 2)) * N], s);
  b.raster = img;
  b.img = null;
  b.done = true;
  return true;
}
/**
 * 전체 바탕용 inWorld: 값은 map.js inWorld 와 같다 (test/mapview.test.js 가 전체 바탕의 모든 점에서 견준다).
 * 경계 상자에서 30 m 넘게 떨어진 곳은 경계 둘레의 숲 띠(30 m)·쉼터 길이 닿지 않으므로 두 길의 통로만 보면 된다
 * (경계 다각형까지의 거리를 재는 일이 전체 바탕에서 가장 비싸다).
 */
const BOUNDARY_BOX = boundsOf(BOUNDARY);
export function baseInWorld(x, z) {
  const b = BOUNDARY_BOX;
  if (x < b.x0 - 31 || x > b.x1 + 31 || z < b.z0 - 31 || z > b.z1 + 31) return inTrailCorridor(x, z, TRAIL_CORRIDOR);
  return inWorld(x, z);
}
/** 전체 바탕을 줄 단위로 채운다. 본 구역 바탕을 먼저 다 만든 뒤에 부른다 */
function buildWide(b, deadline) {
  const N = WIDE.n;
  const s = WIDE.s;
  const img = b.img.data;
  const land = b.land && b.land.img ? b.land.img.data : null;
  const src = WIDE.aligned ? core.raster.data : null;
  while (b.row < N) {
    const j = b.row;
    const cj = j - WIDE.pj;
    for (let i = 0; i < N; i++) {
      const k = (i + j * N) * 4;
      const ci = i - WIDE.pi;
      if (src && ci >= 0 && ci < CORE_N && cj >= 0 && cj < CORE_N) {
        // 본 구역: 본 구역 바탕의 점을 그대로 (같은 자리의 같은 점)
        const c = ci + cj * CORE_N;
        img[k] = src[c * 4];
        img[k + 1] = src[c * 4 + 1];
        img[k + 2] = src[c * 4 + 2];
        img[k + 3] = 255;
        if (land) {
          const out = core.world[c] ? 1 : 0.6;
          land[k] = Math.min(255, 62 * core.shade[c] * out);
          land[k + 1] = Math.min(255, 98 * core.shade[c] * out);
          land[k + 2] = Math.min(255, 52 * core.shade[c] * out);
          land[k + 3] = 255;
        }
        continue;
      }
      const x = WIDE.x0 + (i + 0.5) * s;
      const z = WIDE.z0 + (j + 0.5) * s;
      const world = baseInWorld(x, z);
      // 걸을 수 없는 곳(전체 바탕의 대부분)은 음영을 고도 자료(demHeight)로 싸게 구한다 — 그곳의 땅은 고도 자료와 같다 (길의 깎기·쌓기는 통로 안)
      const height = world ? terrainHeight : demHeight;
      const shade = 1 + (height(x - 3, z - 3) - height(x + 3, z + 3)) * 0.035;
      // 본 구역 밖은 숲과 길만 묻는다 (잔디밭·마당·물·건물은 모두 본 구역 안에 있다)
      if (!src && x > CORE.x0 && x < CORE.x1 && z > CORE.z0 && z < CORE.z1) featureColor(x, z, rgb);
      else {
        const path = pathDistance(x, z) < 0.8;
        rgb[0] = path ? 222 : 62;
        rgb[1] = path ? 205 : 98;
        rgb[2] = path ? 165 : 52;
      }
      const out = world ? 1 : 0.6;
      img[k] = Math.min(255, rgb[0] * shade * out);
      img[k + 1] = Math.min(255, rgb[1] * shade * out);
      img[k + 2] = Math.min(255, rgb[2] * shade * out);
      img[k + 3] = 255;
      if (land) {
        // 땅만: 숲과 비탈 음영 (나머지는 확대 지도가 선과 면으로 또렷하게 그린다)
        land[k] = Math.min(255, 62 * shade * out);
        land[k + 1] = Math.min(255, 98 * shade * out);
        land[k + 2] = Math.min(255, 52 * shade * out);
        land[k + 3] = 255;
      }
    }
    b.row++;
    if (deadline && b.row < N && performance.now() >= deadline) return false;
  }
  b.ctx.putImageData(b.img, 0, 0);
  drawTraces(b.ctx, (x, z) => [(x - WIDE.x0) / s, (z - WIDE.z0) / s], s);
  b.img = null;
  if (b.land) {
    b.land.ctx.putImageData(b.land.img, 0, 0);
    b.land.img = null;
  }
  // 본 구역 바탕의 점과 음영은 이제 필요 없다
  core.raster = null;
  core.shade = null;
  core.world = null;
  b.done = true;
  return true;
}
/** 본 구역 바탕 그림 (미니맵이 본 구역을 그릴 때. 예전 바탕 그림과 같다) */
export function getCoreBase() {
  const b = coreState();
  if (!b.done) buildCore(b, 0);
  return b.c;
}
/** 지도 범위 전체의 바탕 그림 (위성사진처럼 숲·모래 마당·잔디·연못·건물). 자리는 MAP_BASE_FRAME */
export function getMapBase() {
  getCoreBase();
  const b = wideState();
  if (!b.done) buildWide(b, 0);
  return b.c;
}
/** 땅만 있는 바탕 (확대 지도용, 자리는 MAP_BASE_FRAME). useMapLand() 를 미리 부르지 않았으면 여기서 한 번 더 훑어 만든다 */
function getMapLand() {
  const b = wideState();
  if (!b.done) getMapBase();
  if (!b.land) {
    const layer = newLayer(WIDE.n);
    const d = layer.img.data;
    const N = WIDE.n;
    const s = WIDE.s;
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const x = WIDE.x0 + (i + 0.5) * s;
        const z = WIDE.z0 + (j + 0.5) * s;
        const k = (i + j * N) * 4;
        const f = (1 + (terrainHeight(x - 3, z - 3) - terrainHeight(x + 3, z + 3)) * 0.035) * (inWorld(x, z) ? 1 : 0.6);
        d[k] = Math.min(255, 62 * f);
        d[k + 1] = Math.min(255, 98 * f);
        d[k + 2] = Math.min(255, 52 * f);
        d[k + 3] = 255;
      }
    }
    layer.ctx.putImageData(layer.img, 0, 0);
    layer.img = null;
    b.land = layer;
  }
  return b.land.c;
}
/**
 * 바탕 그림을 조금씩 미리 만들어 둔다 (한 번에 budgetMs 쯤). 본 구역 바탕을 먼저, 그다음 전체 바탕. 다 됐으면 true.
 * 미리 만들어 두지 않으면 지도를 처음 그릴 때 한꺼번에 만든다 (본 구역에 있으면 본 구역 바탕만 — 예전과 같은 양).
 */
export function prepareMapBase(budgetMs = 5) {
  const deadline = performance.now() + budgetMs;
  const c = coreState();
  if (!c.done && !buildCore(c, deadline)) return false;
  if (performance.now() >= deadline) return wideState().done;
  const b = wideState();
  return b.done || buildWide(b, deadline);
}

export function worldToMap(x, z, size) {
  return [((x - MAP_CX + MAP_HALF) / (MAP_HALF * 2)) * size, ((z - MAP_CZ + MAP_HALF) / (MAP_HALF * 2)) * size];
}
export function mapToWorld(px, py, size) {
  return [(px / size) * MAP_HALF * 2 - MAP_HALF + MAP_CX, (py / size) * MAP_HALF * 2 - MAP_HALF + MAP_CZ];
}
/** 지도 범위 전체가 size × size 에 꽉 차는 보기 */
export function wholeView(size) {
  // half: 전체 보기 표시. viewTransform 이 예전 worldToMap 과 똑같은 식으로 계산하게 한다
  return { cx: MAP_CX, cz: MAP_CZ, scale: size / (MAP_HALF * 2), w: size, h: size, half: MAP_HALF };
}
/**
 * 미니맵·예전 큰 지도의 보기 (size × size).
 *  · 내가 본 구역(MINI_CORE) 안에 있으면 본 구역 전체 — 예전 지도와 같은 보기·같은 식(half)이라 그림이 예전과 한 점도 다르지 않다.
 *  · 길을 따라 본 구역 밖으로 나가면 본 구역과 내 둘레(MINI_PAD)를 함께 담게 넓힌다. 넓히는 양은 경계에서 0 부터 늘어나
 *    (본 구역 밖으로 나간 거리의 두 배, MINI_PAD 까지) 보기가 갑자기 뛰지 않는다. 보기는 지도 범위(MAP_BOUNDS) 안에 둔다.
 */
export function minimapView(size, me = null) {
  if (me && Number.isFinite(me.x) && Number.isFinite(me.z)) {
    const out = Math.max(CORE.x0 - me.x, me.x - CORE.x1, CORE.z0 - me.z, me.z - CORE.z1);
    if (out > 0) {
      const pad = Math.min(MINI_PAD, out * 2);
      const b = intersectBounds(
        { x0: Math.min(CORE.x0, me.x - pad), z0: Math.min(CORE.z0, me.z - pad), x1: Math.max(CORE.x1, me.x + pad), z1: Math.max(CORE.z1, me.z + pad) },
        MAP_BOUNDS,
      );
      return clampView(fitView(b, size, size), MAP_BOUNDS);
    }
  }
  return { cx: CORE.cx, cz: CORE.cz, scale: size / (CORE.half * 2), w: size, h: size, half: CORE.half };
}
/** 보기가 본 구역 안만 보는가 (그러면 본 구역 바탕 그림으로 그린다) */
function withinCore(view) {
  const hw = view.half || view.w / 2 / view.scale;
  const hh = view.half || view.h / 2 / view.scale;
  const e = 1e-6;
  return view.cx - hw >= CORE.x0 - e && view.cx + hw <= CORE.x1 + e && view.cz - hh >= CORE.z0 - e && view.cz + hh <= CORE.z1 + e;
}

/**
 * 보기 → 화면 좌표 함수 { X(x), Y(z) }.
 * 전체 보기(wholeView·본 구역의 minimapView, half 가 있음)는 예전 worldToMap 과 **똑같은 식**으로 계산한다. 수학적으로 같은 식이라도
 * 계산 순서가 다르면 마지막 자리(1e-14 px)가 달라지고, GPU 로 그리는 캔버스에서는 그 차이로 테두리 한 점의 색이 1 달라질 수 있다
 * (운영자 PC 점검 F04). 미니맵·예전 지도는 고치기 전과 한 점도 다르지 않아야 하므로 식을 그대로 둔다.
 */
export function viewTransform(view) {
  const { w, h, scale, half } = view;
  if (half) return { X: (x) => ((x - view.cx + half) / (half * 2)) * w, Y: (z) => ((z - view.cz + half) / (half * 2)) * h };
  return { X: (x) => w / 2 + (x - view.cx) * scale, Y: (z) => h / 2 + (z - view.cz) * scale };
}

// ───────────────────────── 또렷한 윤곽 (확대 지도) ─────────────────────────
// 바탕 그림은 한 점이 3 m 라 확대하면 흐리다. 그래서 확대 지도는 "땅만 있는 바탕"(숲과 비탈 음영) 위에
// 같은 자료(길·잔디밭·물·마당·건물)를 선과 면으로 그려 어떤 배율에서도 또렷하게 한다.
// 색과 덮는 순서는 바탕 그림의 규칙과 같다: 길 < 포장 < 운동장 < 잔디밭 < 성자 사랑의 집 < 청기와집 < 물.
// 월명호 안의 섬(월명정)과 다리는 바탕 그림(3 m 점)에는 없지만 걸어갈 수 있는 곳이라 확대 지도에는 그린다.
let detail = null;
function polyPath(pts) {
  const p = new Path2D();
  pts.forEach(([x, z], i) => (i ? p.lineTo(x, z) : p.moveTo(x, z)));
  p.closePath();
  return p;
}
function linePath(p, pts) {
  pts.forEach(([x, z], i) => (i ? p.lineTo(x, z) : p.moveTo(x, z)));
  return p;
}
/** 길을 세계 안에 있는 토막과 밖에 있는 토막으로 나눈다 (밖은 바탕 그림처럼 어둡게 그린다) */
function splitByWorld(pts) {
  const inside = [];
  const outside = [];
  const cross = (a, b) => {
    // a 는 안, b 는 밖: 경계를 반씩 좁혀 찾는다
    let lo = 0;
    let hi = 1;
    for (let k = 0; k < 10; k++) {
      const m = (lo + hi) / 2;
      if (inWorld(a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m)) lo = m;
      else hi = m;
    }
    return [a[0] + (b[0] - a[0]) * lo, a[1] + (b[1] - a[1]) * lo];
  };
  let run = null;
  let runIn = false;
  let prev = null;
  for (const p of pts) {
    const isIn = inWorld(p[0], p[1]);
    if (!run) {
      run = [p];
      (isIn ? inside : outside).push(run);
    } else if (isIn === runIn) run.push(p);
    else {
      const edge = isIn ? cross(p, prev) : cross(prev, p);
      run.push(edge);
      run = [edge, p];
      (isIn ? inside : outside).push(run);
    }
    runIn = isIn;
    prev = p;
  }
  return [inside.filter((r) => r.length > 1), outside.filter((r) => r.length > 1)];
}
function getDetail() {
  if (detail) return detail;
  // 길: 너비별로 한 묶음
  const inW = new Map();
  const outW = new Map();
  const bucket = (m, w) => {
    if (!m.has(w)) m.set(w, new Path2D());
    return m.get(w);
  };
  for (const { w, pts } of PATHS) {
    const [inside, outside] = splitByWorld(pts);
    for (const run of inside) linePath(bucket(inW, w), run);
    for (const run of outside) linePath(bucket(outW, w), run);
  }
  const pond = polyPath(POLY.pond);
  const house = polyPath(POLY.house);
  const pool = new Path2D();
  pool.arc(POOL.x, POOL.z, POOL.r, 0, Math.PI * 2);
  const island = new Path2D();
  island.arc(ISLAND.x, ISLAND.z, ISLAND.r, 0, Math.PI * 2);
  island.rect(BRIDGE.x0, BRIDGE.z0, BRIDGE.x1 - BRIDGE.x0, BRIDGE.z1 - BRIDGE.z0);
  const byWide = (m) => [...m.entries()].sort((a, b) => b[0] - a[0]);
  detail = {
    paths: byWide(inW),
    pathsOut: byWide(outW),
    pond,
    house,
    pool,
    island,
    lawn: polyPath(POLY.lawn),
    banquet: polyPath(BANQUET_POLY),
    plaza: polyPath(POLY.plaza),
    oasis: polyPath(OASIS_APRON),
    hanok: polyPath(POLY.hanok),
    traces: TRACES.map(([pts, color, width]) => [linePath(new Path2D(), pts), color, width]),
  };
  return detail;
}
/** 확대 지도를 처음 열 때 끊기지 않게 윤곽 자료를 미리 만들어 둔다 */
export function prepareMapDetail() {
  getDetail();
}
function drawDetail(ctx, view) {
  const d = getDetail();
  const s = view.scale;
  const thin = 1.8 / s; // 작게 볼 때도 길이 보이게 (화면에서 1.8 px 보다 가늘어지지 않게)
  ctx.save();
  ctx.translate(view.w / 2 - view.cx * s, view.h / 2 - view.cz * s);
  ctx.scale(s, s);
  ctx.lineCap = ctx.lineJoin = 'round';
  // 길 → 포장(월명호 둘레·성자 사랑의 집 둘레·연회장) → 운동장·오아시스 앞마당 → 잔디밭
  ctx.strokeStyle = '#857b63'; // 세계 밖의 길 (바탕 그림처럼 어둡게)
  for (const [w, path] of d.pathsOut) {
    ctx.lineWidth = Math.max(w, thin);
    ctx.stroke(path);
  }
  ctx.strokeStyle = '#decda5';
  for (const [w, path] of d.paths) {
    ctx.lineWidth = Math.max(w, thin);
    ctx.stroke(path);
  }
  ctx.fillStyle = ctx.strokeStyle = '#cdcbc0';
  ctx.lineWidth = 24;
  ctx.stroke(d.pond);
  ctx.lineWidth = 16;
  ctx.stroke(d.house);
  ctx.fill(d.house);
  ctx.fill(d.banquet);
  ctx.fillStyle = '#e2d0a5';
  ctx.fill(d.plaza);
  ctx.fill(d.oasis);
  ctx.fillStyle = '#78b856';
  ctx.fill(d.lawn);
  ctx.fillStyle = '#f0f2ee';
  ctx.fill(d.house);
  ctx.fillStyle = '#348c96';
  ctx.fill(d.hanok);
  ctx.fillStyle = '#46a8aa';
  ctx.fill(d.pond);
  ctx.fill(d.pool);
  ctx.fillStyle = '#cdcbc0'; // 월명정 섬과 다리
  ctx.fill(d.island);
  for (const [path, color, width] of d.traces) {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(width, thin);
    ctx.stroke(path);
  }
  ctx.restore();
}

// ───────────────────────── 장소 핀 (확대 지도: 유형 아이콘·이름표) ─────────────────────────
/** 핀 크기와 글꼴 (화면 px). 자리 계산(mapview.layoutPins)과 그리기가 같은 값을 쓴다 */
export const PIN = {
  iconR: 11,
  sep: 24,
  labelH: 16,
  labelPad: 4,
  font: '600 12px "Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif',
  emoji: '13px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif',
};
const sprites = new Map();
/** 유형 아이콘 딱지를 한 번만 그려 두고 찍는다 (그릴 때마다 글자를 다시 그리지 않게) */
function pinSprite(icon, state, dpr) {
  const key = icon + '|' + state + '|' + dpr;
  let s = sprites.get(key);
  if (s) return s;
  const r = PIN.iconR + (state === 'sel' ? 3 : 0);
  const size = (r + 3) * 2;
  const c = document.createElement('canvas');
  c.width = c.height = Math.ceil(size * dpr);
  const g = c.getContext('2d');
  g.scale(dpr, dpr);
  g.translate(size / 2, size / 2);
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.fillStyle = state === 'sel' ? 'rgba(46,38,16,0.96)' : 'rgba(22,28,46,0.92)';
  g.fill();
  g.lineWidth = state === 'sel' ? 2.5 : state === 'near' ? 2 : 1.5;
  g.strokeStyle = state === 'sel' ? '#ffdb86' : state === 'near' ? '#e8c872' : 'rgba(255,246,220,0.85)';
  g.stroke();
  g.font = state === 'sel' ? PIN.emoji.replace('13px', '15px') : PIN.emoji;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#fff8e6';
  g.fillText(icon || '•', 0, 1);
  s = { c, size };
  sprites.set(key, s);
  return s;
}
function drawPins(ctx, layout, dpr) {
  ctx.save();
  // 덜 중요한 것부터 그려 중요한 것이 위에 오게 한다
  for (let i = layout.dots.length - 1; i >= 0; i--) {
    const p = layout.dots[i];
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.minor ? 2.4 : 3.2, 0, Math.PI * 2);
    ctx.fillStyle = p.near ? '#e8c872' : p.minor ? 'rgba(214,190,150,0.9)' : 'rgba(255,246,220,0.92)';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(20,24,36,0.6)';
    ctx.stroke();
  }
  for (let i = layout.icons.length - 1; i >= 0; i--) {
    const p = layout.icons[i];
    const s = pinSprite(p.icon, p.forced ? 'sel' : p.near ? 'near' : '', dpr);
    ctx.drawImage(s.c, p.x - s.size / 2, p.y - s.size / 2, s.size, s.size);
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  for (let i = layout.labels.length - 1; i >= 0; i--) {
    const l = layout.labels[i];
    const p = l.pin;
    if (p.forced) {
      ctx.fillStyle = '#262e29';
      ctx.fillRect(l.x, l.y, l.w, l.h);
      ctx.font = PIN.font.replace('600', 'bold');
      ctx.fillStyle = '#ffe6a8';
      ctx.fillText(p.text, l.tx, l.ty + 0.5);
      continue;
    }
    ctx.font = PIN.font;
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(15,20,32,.87)';
    ctx.strokeText(p.text, l.tx, l.ty + 0.5);
    ctx.fillStyle = p.near ? '#e8c872' : '#fff8e6';
    ctx.fillText(p.text, l.tx, l.ty + 0.5);
  }
  ctx.restore();
}

// ───────────────────────── 길 안내 ─────────────────────────
/** 길 안내 상태에서 경로 점들([[x, z]…])을 꺼낸다. 옛 모양 { id, x, z, name } 에는 경로가 없다 */
function routeOf(g) {
  const r = g && g.route;
  const pts = Array.isArray(r) ? r : r && Array.isArray(r.points) ? r.points : null;
  return pts && pts.length > 1 ? pts : null;
}
/** 길 안내 목적지의 좌표. 옛 모양 { x, z } 와 새 모양 { target: 장소 id | { x, z }, route } 를 모두 받는다 */
function goalOf(g, route) {
  if (!g) return null;
  if (Number.isFinite(g.x) && Number.isFinite(g.z)) return g;
  const t = g.target;
  if (t && Number.isFinite(t.x) && Number.isFinite(t.z)) return t;
  if (typeof t === 'string' && LANDMARK_BY_ID[t]) return LANDMARK_BY_ID[t];
  if (route) return { x: route[route.length - 1][0], z: route[route.length - 1][1] };
  return null;
}

// ───────────────────────── 그리기 ─────────────────────────
const snap = (v) => (Math.abs(v - Math.round(v)) < 1e-6 ? Math.round(v) : v);

/**
 * 지도 한 장 그리기 (미니맵·큰 지도 공용).
 * @param {CanvasRenderingContext2D} ctx
 * @param {{cx:number, cz:number, scale:number, w:number, h:number}} view  w·h 는 ctx 좌표계에서 그릴 영역의 크기
 * @param {object} o
 *   u        표식 크기 단위 (px). 기본: 짧은 변 ÷ 320
 *   layers   'all'(기본) | 'static'(바탕·길·장소) | 'live'(사람·나·안내 — 이미 그려 둔 그림 위에 덧그릴 때)
 *   detail   길·물·건물 윤곽을 또렷하게 (확대 지도)
 *   me { x, z, rot }, others [{ x, z }], yaw(카메라 방위), target(길 안내 상태), route([[x, z]…] — 없으면 target.route)
 *   labels, highlight, selection   옛 방식: 명소 점과 이름표
 *   pins     mapview.layoutPins 결과: 유형 아이콘·이름표 (주면 옛 방식 점 대신 그린다),  pinsAt: 핀 좌표의 원점 [x, y],  dpr: 아이콘을 또렷하게 그릴 화면 배율
 * @returns 이름표 상자들 (옛 방식에서 누른 곳을 찾을 때 쓴다)
 */
export function drawMapView(ctx, view, o = {}) {
  const { me = null, others = [], yaw = null, labels = false, target = null, highlight = null, selection = null, pins = null } = o;
  const { w, h, scale } = view;
  const layers = o.layers || 'all';
  const fixed = layers !== 'live';
  const live = layers !== 'static';
  const u = o.u ?? Math.min(w, h) / 320;
  const { X, Y } = viewTransform(view);
  const route = o.route === undefined ? routeOf(target) : o.route;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  if (fixed) {
    ctx.clearRect(0, 0, w, h);
    // 본 구역만 보는 보기(미니맵·예전 지도)는 본 구역 바탕 그림으로 (예전과 같은 그림), 그 밖은 전체 바탕 그림으로 그린다
    const core = !o.detail && withinCore(view);
    const frame = core ? MINI_CORE_FRAME : MAP_BASE_FRAME;
    const img = o.detail ? getMapLand() : core ? getCoreBase() : getMapBase();
    const k = frame.size * scale; // 바탕 그림 전체의 화면 크기
    const bx = snap(X(frame.x0));
    const by = snap(Y(frame.z0));
    if (bx >= -1 && by >= -1 && bx + k <= w + 1 && by + k <= h + 1) ctx.drawImage(img, bx, by, snap(k), snap(k));
    else {
      // 확대했을 때: 보이는 부분만 잘라서 그린다
      const n = img.width;
      const px = k / n;
      const i0 = Math.max(0, Math.floor(-bx / px) - 1);
      const j0 = Math.max(0, Math.floor(-by / px) - 1);
      const i1 = Math.min(n, Math.ceil((w - bx) / px) + 1);
      const j1 = Math.min(n, Math.ceil((h - by) / px) + 1);
      if (i1 > i0 && j1 > j0) ctx.drawImage(img, i0, j0, i1 - i0, j1 - j0, bx + i0 * px, by + j0 * px, (i1 - i0) * px, (j1 - j0) * px);
    }
    if (o.detail) drawDetail(ctx, view);
    if (route) {
      // 길 안내 경로선 (큰 지도에서는 어두운 테두리를 둘러 바탕과 구분한다)
      ctx.save();
      ctx.lineJoin = ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i < route.length; i++) {
        if (i) ctx.lineTo(X(route[i][0]), Y(route[i][1]));
        else ctx.moveTo(X(route[i][0]), Y(route[i][1]));
      }
      if (3 * u >= 2.5) {
        ctx.strokeStyle = 'rgba(16,22,40,0.6)';
        ctx.lineWidth = 5.4 * u;
        ctx.stroke();
      }
      ctx.strokeStyle = '#a6bafa';
      ctx.lineWidth = 3 * u;
      ctx.stroke();
      ctx.restore();
    }
  }
  const hits = [];
  const names = [];
  const labelBox = (text, x, baseline, landmark) => {
    const width = ctx.measureText(text).width + 9 * u;
    const cx = Math.max(width / 2 + u, Math.min(w - width / 2 - u, x));
    return { x: cx - width / 2, y: baseline - 12 * u, w: width, h: 16 * u, cx, baseline, landmark };
  };
  let selectedBox;
  if (fixed && selection) {
    const [sx, sz] = landmarkPin(selection.landmark);
    const x = X(sx);
    const y = Y(sz);
    ctx.font = `bold ${Math.round(11 * u)}px sans-serif`;
    selectedBox = labelBox(selection.label, x, y < 28 * u ? y + 21 * u : y - 11 * u, selection.landmark);
    hits.push(selectedBox);
  }
  if (live && !route && target?.id === 'house' && me) {
    // 옛 길 안내: 성자 사랑의 집까지는 오름길을 따라가는 선
    const from = nearApproach(me.x, me.z);
    const end = uphillGuideEnd(from, target);
    if (end) {
      ctx.strokeStyle = '#a6bafa';
      ctx.lineWidth = 3 * u;
      ctx.lineJoin = ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(X(me.x), Y(me.z));
      for (let s = from.s; s < end.s; s += 5) {
        const p = approachAt(s);
        ctx.lineTo(X(p.x), Y(p.z));
      }
      const p = approachAt(end.s);
      ctx.lineTo(X(p.x), Y(p.z));
      ctx.lineTo(X(target.x), Y(target.z));
      ctx.stroke();
    }
  }
  if (fixed && pins) {
    // 유형 아이콘·이름표 (자리는 mapview.layoutPins 가 정해 준 것. pinsAt: 그 좌표의 원점이 화면 어디인지)
    ctx.save();
    if (o.pinsAt) ctx.translate(o.pinsAt[0], o.pinsAt[1]);
    drawPins(ctx, pins, o.dpr || 1);
    ctx.restore();
  } else if (fixed) {
    if (labels) {
      const s = PHOTO_STATIONS[6];
      const [left, right] = parkingEdges(s);
      const p = approachAt(s, (left + right) / 2);
      const x = X(p.x);
      const y = Y(p.z);
      ctx.fillStyle = '#436d88';
      ctx.beginPath();
      ctx.arc(x, y, 4.7 * u, 0, 2 * Math.PI);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.font = `bold ${Math.round(7.5 * u)}px sans-serif`;
      ctx.fillText('P', x, y + 2.6 * u);
    }
    // 명소
    for (const l of LANDMARKS) {
      if (l.hidden) continue;
      const [lx, lz] = landmarkPin(l);
      const px = X(lx);
      const py = Y(lz);
      ctx.fillStyle = l.id === highlight ? '#e8c872' : l.stone ? 'rgba(214,190,150,0.85)' : 'rgba(255,246,220,0.9)';
      ctx.beginPath();
      ctx.arc(px, py, (l.stone ? 1.5 : labels ? 3.2 : 2.4) * u, 0, Math.PI * 2);
      ctx.fill();
      if (labels && (!l.stone || l.id === highlight) && l !== selection?.landmark) names.push({ l, px, py });
    }
    if (names.length) {
      const [fx, fz] = selection ? landmarkPin(selection.landmark) : [0, 0];
      const focusX = selection ? X(fx) : 0;
      const focusY = selection ? Y(fz) : 0;
      const priority = ({ l, px, py }) => (l.id === highlight ? -1 : selection ? Math.hypot(px - focusX, py - focusY) : 0);
      names.sort((a, b) => priority(a) - priority(b));
      ctx.font = `600 ${Math.round(10 * u)}px "Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 2.8 * u;
      ctx.strokeStyle = 'rgba(15,20,32,.87)';
      for (const { l, px, py } of names) {
        for (const dy of [-6, 15]) {
          const box = labelBox(l.name, px, py + dy * u, l);
          if (
            box.y < 0 ||
            box.y + box.h > h ||
            hits.some((r) => box.x < r.x + r.w && r.x < box.x + box.w && box.y < r.y + r.h && r.y < box.y + box.h)
          )
            continue;
          hits.push(box);
          ctx.strokeText(l.name, box.cx, box.baseline);
          ctx.fillStyle = l.id === highlight ? '#e8c872' : '#fff8e6';
          ctx.fillText(l.name, box.cx, box.baseline);
          break;
        }
      }
    }
  }
  if (live) {
    // 다른 사람
    ctx.fillStyle = 'rgba(120,200,255,0.95)';
    for (const p of others) {
      ctx.beginPath();
      ctx.arc(X(p.x), Y(p.z), 2.2 * u, 0, Math.PI * 2);
      ctx.fill();
    }
    const goal = goalOf(target, route);
    if (goal) {
      ctx.strokeStyle = '#e8c872';
      ctx.lineWidth = 2 * u;
      ctx.beginPath();
      ctx.arc(X(goal.x), Y(goal.z), 7 * u, 0, Math.PI * 2);
      ctx.stroke();
    }
    // 나 (바라보는 방향 화살표)
    // 예전 drawMap 과 **같은 명령 순서·같은 상태**로 그린다: save/restore 대신 옮겼다가 원래 변환으로 되돌리고,
    // 색·선 굵기는 예전처럼 그대로 남긴다 (미니맵·예전 지도가 고치기 전과 한 점도 다르지 않게 — 운영자 PC 점검 F04).
    // 원래 변환은 예전에는 늘 단위 행렬이었고, 확대 지도는 화면 배율(dpr)을 걸어 두고 부르므로 그것으로 되돌린다
    if (me) {
      const px = X(me.x);
      const py = Y(me.z);
      const back = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null;
      const reset = () => (back && !back.isIdentity ? ctx.setTransform(back) : ctx.setTransform(1, 0, 0, 1, 0, 0));
      ctx.translate(px, py);
      // 지도는 북쪽(-z)이 위: 방향 rot 은 (sin, cos) = (x, z)
      ctx.rotate(Math.PI - me.rot);
      ctx.fillStyle = '#ffd36b';
      ctx.strokeStyle = 'rgba(20,20,20,0.7)';
      ctx.lineWidth = 1.5 * u;
      ctx.beginPath();
      ctx.moveTo(0, -8 * u);
      ctx.lineTo(5.5 * u, 6 * u);
      ctx.lineTo(0, 3 * u);
      ctx.lineTo(-5.5 * u, 6 * u);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      reset();
      if (yaw !== null) {
        // 카메라 시야
        ctx.translate(px, py);
        ctx.rotate(-yaw);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 34 * u);
        g.addColorStop(0, 'rgba(255,220,140,0.35)');
        g.addColorStop(1, 'rgba(255,220,140,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 34 * u, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5);
        ctx.closePath();
        ctx.fill();
        reset();
      }
    }
  }
  if (fixed && selection) {
    const [sx, sz] = landmarkPin(selection.landmark);
    ctx.beginPath();
    ctx.arc(X(sx), Y(sz), 6 * u, 0, 2 * Math.PI);
    ctx.strokeStyle = '#1e231f';
    ctx.lineWidth = 4 * u;
    ctx.stroke();
    ctx.strokeStyle = '#ffdb86';
    ctx.lineWidth = 2 * u;
    ctx.stroke();
    ctx.font = `bold ${Math.round(11 * u)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#262e29';
    ctx.fillRect(selectedBox.x, selectedBox.y, selectedBox.w, selectedBox.h);
    ctx.fillStyle = '#ffe6a8';
    ctx.fillText(selection.label, selectedBox.cx, selectedBox.baseline);
  }
  ctx.restore();
  return hits;
}

/**
 * 미니맵·예전 큰 지도를 size × size 에 그린다: 본 구역에서는 예전과 똑같이, 길을 따라 밖으로 나가면 나까지 담게 넓혀서 (minimapView).
 * 누른 자리를 세계 좌표로 바꿀 때는 같은 보기(minimapView(size, o.me))를 쓴다.
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} o  drawMapView 의 o 와 같다
 */
export function drawMap(ctx, size, o = {}) {
  return drawMapView(ctx, minimapView(size, o.me), { ...o, u: size / 320 });
}
