// 성령길(아스팔트)·성자길(콘크리트)과 그 곁길: 중심선, 폭, 포장, 노반 높이(종단), 그리고 길 둘레의 땅을 다듬는 함수.
// three.js·map.js 에 기대지 않는 순수 모듈이라 지형·충돌·지도·장면·시험이 같이 쓴다.
//   · 좌표 자료는 trails-points.js (자동 생성: scripts/geo/build-trails.mjs ← scripts/geo/trails-trace.json).
//     조사 과정과 근거는 docs/dev/notes/roads-survey.md, 독립 검수는 roads-survey-check.md.
//   · 좌표: 원점 = 월명호 중심, x 동(+), z 남(+), y = 해발 − 335 m (map.js 와 같다).
//   · s = 길의 시작점(본 구역 쪽)에서 잰 거리(m), side = 가는 방향의 오른쪽으로 떨어진 거리(m).
import * as POINTS from './trails-points.js';
import { TRAIL_CHOICES } from './trail-choices.js';

/** 차도 가장자리 바깥으로 노반과 같은 높이를 유지하는 갓길 폭 (m) */
export const TRAIL_SHOULDER = 0.6;
/** 깎기·쌓기 비탈의 기울기 (높이/수평). 노반과 산비탈의 높이 차가 클수록 비탈이 넓어진다 */
export const TRAIL_BANK_SLOPE = 0.75;
/** 갓길 끝에서 산비탈로 섞이는 폭의 범위 (m) */
export const TRAIL_BLEND_MIN = 3;
export const TRAIL_BLEND_MAX = 12;
/** 길 중심선에서 이만큼까지 걸을 수 있다 (본 구역 경계 밖으로 나가는 통로의 반폭, m) */
export const TRAIL_CORRIDOR = 15;
/** 길 표면의 종류 → PATHS 의 kind. 길 찾기는 asphalt·concrete 를 먼저 쓴다 */
export const TRAIL_KIND = { asphalt: 'asphalt', concrete: 'concrete', gravel: 'track', dirt: 'track' };

const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
const smooth = (e0, e1, x) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

/**
 * 길 목록. 하나의 길:
 *   id, name, surface('asphalt'|'concrete'|'gravel'|'dirt'), kind(PATHS 종류), main(성령길·성자길 본 길), parent(곁길이 갈라지는 길),
 *   zone(구역 id), width(차도 기본 폭), length, fadeStart·fadeEnd(끝에서 원래 땅으로 돌아가는 거리),
 *   pts: [{ x, z, y(노반 높이), w(그 자리의 폭), s }], line: [[x, z]…], marks: [{ s, name }](굽이·갈림), note
 */
const expand = (raw) => {
  let s = 0;
  const pts = raw.pts.map(([x, z, y, w], i, all) => {
    if (i) s += Math.hypot(x - all[i - 1][0], z - all[i - 1][1]);
    return { x, z, y, w, s };
  });
  return { ...raw, kind: TRAIL_KIND[raw.surface], pts, line: pts.map((p) => [p.x, p.z]), length: s };
};
export const TRAILS = POINTS.TRAIL_POINTS.filter((raw) => !raw.ramp).map(expand);
/**
 * 이음 비탈: 기존 오솔길이 새 길과 만나거나 가로지르는 곳에서, 길 가장자리부터 오솔길을 따라 놓은 완만한 비탈.
 * 길이 아니라 땅 모양일 뿐이다 — 땅을 다듬는 데(gradeTrails)만 쓰이고 PATHS·통로·구역·nearTrail 에는 들지 않는다.
 * ramp 값: 'junction'(오솔길의 끝이 새 길에 닿는 갈림) · 'crossing'(가로지르는 곳) · 'between'(굽잇길의 두 가닥 사이를 잇는 오솔길)
 */
export const TRAIL_RAMPS = POINTS.TRAIL_POINTS.filter((raw) => raw.ramp).map(expand);
export const TRAIL_BY_ID = Object.fromEntries(TRAILS.map((t) => [t.id, t]));
/** 본 길 둘 (성령길, 성자길) */
export const ROADS = TRAILS.filter((t) => t.main);

/**
 * 새 길이 대신하는 기존 OSM 길 (geo-data.js GEO.paths 의 번호). 같은 길을 오솔길과 차도로 두 번 그리지 않으려는 것이다.
 *   first = 그 길의 첫 꼭짓점 (OSM 을 새로 받아 번호가 바뀌면 맞지 않으므로 그때는 아무것도 빼지 않는다 → test/trails.test.js 가 알려 준다)
 *   keep  = 남길 꼭짓점 구간 [처음, 끝] 들. 잘린 끝은 map.js 가 새 길의 중심선에 이어 준다.
 */
export const REPLACED_OSM_PATHS = [
  { index: 48, first: [-83.5, -136.2], keep: [[0, 4]] }, // 운동장 → 하나님 전 서쪽 차도: 하나님 전 서남 모서리까지만 (그 위는 성령길)
  // 하나님 전 북쪽 굽이 오솔길 → 성령길 (운영자 선택 1 이 곧은 선이면 오솔길은 그대로 남는다)
  ...(TRAIL_CHOICES.godhallNorth === 'curve' ? [{ index: 49, first: [-136, -227.9], keep: [] }] : []),
  { index: 96, first: [124, -219.9], keep: [[0, 28], [33, Infinity]] }, // 능선 산길 가운데 논골정자 아래 60 m → 성령길
  { index: 74, first: [-196.1, -329.2], keep: [] }, // 논골정자 ~ 쉼터누각 갈림 오솔길 → 성령길
  { index: 63, first: [-372.7, -349.3], keep: [[42, Infinity]] }, // 쉼터누각 갈림 ~ 서쪽 끝 차도 → 성령길 (그 너머 공도는 그대로)
  // 옛 산길 가운데 공도 끝 ~ 포장 끝 → 성자길 아래 흙길 (운영자 선택 3 이 콘크리트 끝에서 멈추면 옛 산길은 그대로)
  ...(TRAIL_CHOICES.seongjaLowerEnd === 'road-end' ? [{ index: 21, first: [83.9, -709], keep: [[0, 2], [17, Infinity]] }] : []),
];
/** 길 자료(trails-points.js)를 만들 때 쓴 운영자 선택. trail-choices.js 와 다르면 자료를 다시 만들어야 한다 (scripts/geo/build-trails.mjs) */
export const TRAIL_DATA_CHOICES = POINTS.TRAIL_POINTS_CHOICES || null;

// ───────────────────────── 가까운 길 찾기 ─────────────────────────
// 선분을 24m 격자에 나눠 담아 둘레의 선분만 본다 (approach.js 와 같은 방식).
const CELL = 24;
const REACH = 24;
const GRADE_REACH = Math.max(...POINTS.TRAIL_POINTS.flatMap((t) => t.pts.map((p) => p[3] / 2)), 0) + TRAIL_SHOULDER + TRAIL_BLEND_MAX;
const cells = new Map();
const key = (i, j) => i * 8192 + j;
for (const trail of [...TRAILS, ...TRAIL_RAMPS]) {
  for (let i = 1; i < trail.pts.length; i++) {
    const a = trail.pts[i - 1];
    const b = trail.pts[i];
    const vx = b.x - a.x;
    const vz = b.z - a.z;
    const seg = { trail, ax: a.x, az: a.z, vx, vz, inv: 1 / (vx * vx + vz * vz || 1), len: Math.hypot(vx, vz), s0: a.s, y0: a.y, dy: b.y - a.y, h0: a.w / 2, dh: (b.w - a.w) / 2 };
    const i0 = Math.floor((Math.min(a.x, b.x) - REACH) / CELL);
    const i1 = Math.floor((Math.max(a.x, b.x) + REACH) / CELL);
    const j0 = Math.floor((Math.min(a.z, b.z) - REACH) / CELL);
    const j1 = Math.floor((Math.max(a.z, b.z) + REACH) / CELL);
    for (let ci = i0; ci <= i1; ci++) {
      for (let cj = j0; cj <= j1; cj++) {
        const k = key(ci, cj);
        const list = cells.get(k);
        if (list) list.push(seg);
        else cells.set(k, [seg]);
      }
    }
  }
}
const segmentsNear = (x, z) => cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));

/**
 * 가장 가까운 길. 중심선에서 reach(최대 24m) 안에 길이 없으면 null.
 * @returns {{ trail, s, side, distance, y, half } | null}  y = 그 자리의 노반 높이, half = 차도 반폭
 */
export function nearTrail(x, z, reach = REACH, only = null) {
  const list = segmentsNear(x, z);
  if (!list) return null;
  let best = reach * reach;
  let hit = null;
  let frac = 0;
  for (const g of list) {
    if (g.trail.ramp || (only && g.trail !== only)) continue;
    const t = clamp01(((x - g.ax) * g.vx + (z - g.az) * g.vz) * g.inv);
    const dx = x - (g.ax + g.vx * t);
    const dz = z - (g.az + g.vz * t);
    const d2 = dx * dx + dz * dz;
    if (d2 < best) {
      best = d2;
      hit = g;
      frac = t;
    }
  }
  if (!hit) return null;
  const side = ((x - hit.ax) * -hit.vz + (z - hit.az) * hit.vx) / (hit.len || 1);
  return { trail: hit.trail, s: hit.s0 + hit.len * frac, side, distance: Math.sqrt(best), y: hit.y0 + hit.dy * frac, half: hit.h0 + hit.dh * frac };
}
/** 가장 가까운 길 중심선까지의 거리 (24m 넘게 떨어져 있으면 Infinity) */
export function trailDistance(x, z) {
  const near = nearTrail(x, z);
  return near ? near.distance : Infinity;
}
/** 가장 가까운 길의 노반 높이. 길 둘레(24m)가 아니면 null */
export function trailBed(x, z) {
  const near = nearTrail(x, z);
  return near ? near.y : null;
}
/**
 * 길 위(차도 폭 + margin 안)인지. 굽이의 넓은 터처럼 가까운 중심선이 다른 길(좁은 곁길)이어도 어느 길이든 그 폭 안이면 참.
 * accept(trail) 를 주면 그 길들만 본다 (예: 포장된 길만 — scene/trails.js 가 포장 밑의 땅을 내릴 때)
 */
export function onTrail(x, z, margin = 0, accept = null) {
  const list = segmentsNear(x, z);
  if (!list) return false;
  for (const g of list) {
    if (g.trail.ramp || (accept && !accept(g.trail))) continue;
    const t = clamp01(((x - g.ax) * g.vx + (z - g.az) * g.vz) * g.inv);
    const dx = x - (g.ax + g.vx * t);
    const dz = z - (g.az + g.vz * t);
    const reach = g.h0 + g.dh * t + margin;
    if (reach > 0 && dx * dx + dz * dz <= reach * reach) return true;
  }
  return false;
}
/**
 * onTrail 과 같되 길의 두 끝 너머(끝점을 중심으로 한 반원)는 뺀다. 길 표면의 띠(trails-layout.js buildRibbon)가 실제로 덮는 곳이다
 * (띠는 끝에서 가로로 잘려 있다). 포장 밑의 땅을 내려 그릴 곳을 가릴 때 쓴다 — 끝 너머를 내리면 띠가 없는 자리에 홈이 파인다.
 */
export function onTrailStrip(x, z, margin = 0, accept = null) {
  const list = segmentsNear(x, z);
  if (!list) return false;
  for (const g of list) {
    if (g.trail.ramp || (accept && !accept(g.trail))) continue;
    let t = ((x - g.ax) * g.vx + (z - g.az) * g.vz) * g.inv;
    // 길을 따라 잰 자리가 길의 처음 앞이나 끝 뒤면 뺀다 (첫·끝 마디의 반원, 그리고 끝 가까운 꼭짓점의 원이 끝 너머로 비어져 나온 곳)
    const along = g.s0 + g.len * t;
    if (along < 0 || along > g.trail.length) continue;
    t = clamp01(t);
    const dx = x - (g.ax + g.vx * t);
    const dz = z - (g.az + g.vz * t);
    const reach = g.h0 + g.dh * t + margin;
    if (reach > 0 && dx * dx + dz * dz <= reach * reach) return true;
  }
  return false;
}
/** 길 통로 안인지: 중심선에서 half(기본 TRAIL_CORRIDOR) 안. 걸을 수 있는 범위(map.js inWorld)에 더해진다 */
export function inTrailCorridor(x, z, half = TRAIL_CORRIDOR) {
  const list = segmentsNear(x, z);
  if (!list) return false;
  const limit = half * half;
  for (const g of list) {
    if (g.trail.ramp) continue;
    const t = clamp01(((x - g.ax) * g.vx + (z - g.az) * g.vz) * g.inv);
    const dx = x - (g.ax + g.vx * t);
    const dz = z - (g.az + g.vz * t);
    if (dx * dx + dz * dz <= limit) return true;
  }
  return false;
}

/** s 지점의 중심선: 위치, 노반 높이, 폭, 가는 방향(tx, tz)과 오른쪽 방향(nx, nz). side 만큼 옆으로 옮길 수 있다 */
export function trailAt(id, s, side = 0) {
  const trail = typeof id === 'string' ? TRAIL_BY_ID[id] : id;
  const pts = trail.pts;
  s = Math.min(trail.length, Math.max(0, s));
  let lo = 0;
  let hi = pts.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (s < pts[m].s) hi = m;
    else lo = m;
  }
  const a = pts[lo];
  const b = pts[hi];
  const len = b.s - a.s || 1;
  const t = (s - a.s) / len;
  const tx = (b.x - a.x) / len;
  const tz = (b.z - a.z) / len;
  return { x: a.x + (b.x - a.x) * t - tz * side, z: a.z + (b.z - a.z) * t + tx * side, y: a.y + (b.y - a.y) * t, w: a.w + (b.w - a.w) * t, tx, tz, nx: -tz, nz: tx };
}

// ───────────────────────── 길 둘레의 땅 다듬기 ─────────────────────────
/** 노반과 원래 땅의 높이 차(cut, m)에 따른 비탈 폭: 갓길 끝에서 이 폭에 걸쳐 산비탈로 돌아간다 */
export function trailBlendWidth(cut) {
  return Math.min(TRAIL_BLEND_MAX, Math.max(TRAIL_BLEND_MIN, Math.abs(cut) / TRAIL_BANK_SLOPE));
}
/** 길의 양 끝에서 원래 땅으로 돌아가는 정도 (0 = 원래 땅, 1 = 노반) */
function endFade(trail, s) {
  let f = 1;
  if (trail.fadeStart) f *= smooth(0, trail.fadeStart, s);
  if (trail.fadeEnd) f *= smooth(0, trail.fadeEnd, trail.length - s);
  return f;
}
/**
 * 길을 놓은 땅의 높이. h = 길을 놓기 전의 높이.
 *   · 차도와 갓길(중심선에서 반폭 + TRAIL_SHOULDER)은 노반 높이로 평평하고, 그 바깥은 trailBlendWidth 에 걸쳐 원래 땅으로 돌아간다 (깎기·쌓기).
 *   · 굽잇길에서 위아래 가닥이 가까우면 가까운 가닥을 따르고 그 사이는 가파른 비탈이 된다. 높이는 어디서도 끊기지 않는다:
 *     둘레의 모든 선분을 거리의 −4제곱으로 가중 평균하므로 가닥이 바뀌는 자리에서도 값이 이어진다.
 *   · 길의 끝에서 원래 땅으로 돌아가는 정도(endFade)는 선분마다가 아니라 "그 길에서 가장 가까운 자리"로 정한다.
 *     그래야 끝을 지나친 자리에서 끝 바로 앞 선분의 영향이 남아 턱이 생기지 않는다.
 */
let stamp = 0;
export function gradeTrails(h, x, z) {
  const list = segmentsNear(x, z);
  if (!list) return h;
  const far = GRADE_REACH * GRADE_REACH;
  // 1. 끝이 흐려지는 길마다 가장 가까운 자리(s)를 찾는다
  stamp++;
  for (const g of list) {
    const trail = g.trail;
    if (!trail.fadeStart && !trail.fadeEnd) continue;
    const t = clamp01(((x - g.ax) * g.vx + (z - g.az) * g.vz) * g.inv);
    const dx = x - (g.ax + g.vx * t);
    const dz = z - (g.az + g.vz * t);
    const d2 = dx * dx + dz * dz;
    if (trail.seen !== stamp || d2 < trail.nearest) {
      trail.seen = stamp;
      trail.nearest = d2;
      trail.fade = endFade(trail, g.s0 + g.len * t);
    }
  }
  // 2. 선분마다의 노반 높이를 가중 평균한다
  let sum = 0;
  let total = 0;
  let top = 0;
  for (const g of list) {
    const fade = g.trail.seen === stamp ? g.trail.fade : 1;
    if (fade <= 0) continue;
    const t = clamp01(((x - g.ax) * g.vx + (z - g.az) * g.vz) * g.inv);
    const dx = x - (g.ax + g.vx * t);
    const dz = z - (g.az + g.vz * t);
    const d2 = dx * dx + dz * dz;
    if (d2 >= far) continue;
    const bed = g.y0 + g.dy * t;
    const edge = g.h0 + g.dh * t + TRAIL_SHOULDER;
    const d = Math.sqrt(d2);
    let w = fade;
    if (d > edge) {
      const blend = trailBlendWidth(h - bed);
      if (d >= edge + blend) continue;
      w *= 1 - smooth(edge, edge + blend, d);
    }
    const k = (w * w) / ((d2 + 0.01) * (d2 + 0.01));
    sum += k * bed;
    total += k;
    if (w > top) top = w;
  }
  return total > 0 ? h + (sum / total - h) * top : h;
}
