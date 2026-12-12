// 성령길·성자길을 화면에 올리는 데 쓰는 배치 계산: 통로의 지형 칸, 길 표면(띠)의 꼭짓점, 길가의 트인 곳과 나무.
// three.js 에 기대지 않는 순수 모듈이라 장면(scene/trails.js·terrain.js·nature.js)과 시험이 같이 쓴다.
//   · 좌표: 원점 = 월명호 중심, x 동(+), z 남(+), y = 해발 − 335 m (map.js 와 같다).
//   · "칸" = 12 m 격자의 한 칸. 지형 메시의 촘촘한 격자(2·3 m)와 바깥 고리(6·12 m)가 모두 이 격자에 맞는다.
//     길 둘레의 칸을 두 지형 메시에서 도려내고, 그 자리를 가까울 때는 촘촘한 지형으로, 멀 때는 원래 성긴 칸으로 메운다.
import { TRAILS, TRAIL_CORRIDOR, TRAIL_SHOULDER, nearTrail, onTrail, onTrailStrip, trailAt, trailDistance } from './trails-data.js';
import { terrainHeight, baseTerrainHeight, rng, fbm, inPoly, polyDist, inWorld, pathDistance, BEFORE_TRAILS } from './map.js';
import { TRAIL_CHOICES } from './trail-choices.js';
import { ZONE_SECTIONS } from './zones.js';

// ───────────────────────── 지형 격자의 틀 ─────────────────────────
/** 촘촘한 지형 격자 (scene/terrain.js): 한 변 660 m, 품질에 따라 2 m·3 m */
export const TERRAIN_CORE = { x0: -388, z0: -380, sizeX: 660, sizeZ: 660 };
/**
 * 바깥 고리 (6 m·12 m). 성령길의 서쪽 끝(x −727)이 예전 고리(x −640 부터) 밖이라 서쪽으로 240 m 늘렸다.
 * −880 은 먼 산 격자(80 m·160 m)의 꼭짓점과 맞는 값이다.
 */
export const TERRAIN_MID = { x0: -880, z0: -800, sizeX: 1680, sizeZ: 1440 };
/** 칸의 크기 (m) */
export const CELL = 12;
/** 길 중심선에서 이 거리 안에 걸치는 칸은 촘촘한 지형으로 바꾼다 */
export const CELL_REACH = 18.5;
/** 중심선에서 여기까지는 보이는 땅 = terrainHeight (걸을 수 있는 통로 15 m + 여유). 그 밖은 칸의 가장자리까지 성긴 지형에 섞인다 */
export const EXACT_REACH = TRAIL_CORRIDOR + 1;
/** 포장 밑의 땅은 이만큼 내려 그린다 (길 표면이 그 위를 덮는다 — 성긴 삼각형이 포장 위로 솟지 않게) */
export const ROAD_SINK = 0.25;
/** 포장 가장자리에서 이만큼 안쪽부터 내린다 */
export const ROAD_SINK_INSET = 0.2;
/** 길 표면을 땅 위로 띄우는 높이 (m) */
export const ROAD_LIFT = 0.05;

const smooth = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
const isPaved = (trail) => trail.surface === 'asphalt' || trail.surface === 'concrete';
/**
 * 나무를 심지 않는 길섶의 폭 (포장 가장자리에서, m).
 * 드론 사진의 성자길은 양옆 몇 m 가 베어져 길이 위에서 훤히 보이고, 위성사진의 성령길은 나무 사이로 가늘게 보인다.
 */
export const TREE_FREE_VERGE = { concrete: 5, asphalt: 3.2, dirt: 2.3, gravel: 2.3 };
const isConcrete = (trail) => trail.surface === 'concrete';
const isAsphalt = (trail) => trail.surface === 'asphalt';
/** 길과 그 길섶(나무를 심지 않는 곳)인지 */
export function onTreeFreeVerge(x, z) {
  return onTrail(x, z, TREE_FREE_VERGE.concrete, isConcrete) || onTrail(x, z, TREE_FREE_VERGE.asphalt, isAsphalt) || onTrail(x, z, TREE_FREE_VERGE.dirt);
}
/** 포장(아스팔트·콘크리트)의 띠 위인지 (길 끝 너머의 반원은 띠가 덮지 않으므로 뺀다) */
export const onPavement = (x, z, margin = 0) => onTrailStrip(x, z, margin, isPaved);
/** 길 표면 밑에서 지형을 내려 그리는 깊이 */
export const roadSink = (x, z) => (onPavement(x, z, -ROAD_SINK_INSET) ? ROAD_SINK : 0);

const inCore = (x, z) => x > TERRAIN_CORE.x0 && x < TERRAIN_CORE.x0 + TERRAIN_CORE.sizeX && z > TERRAIN_CORE.z0 && z < TERRAIN_CORE.z0 + TERRAIN_CORE.sizeZ;
const cellKey = (i, j) => i * 4096 + j;
const cellOf = (x, z) => [Math.floor((x - TERRAIN_MID.x0) / CELL), Math.floor((z - TERRAIN_MID.z0) / CELL)];

const lineDistance = (line, x, z) => {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1];
    const vx = line[i][0] - ax;
    const vz = line[i][1] - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz || 1)));
    const d = Math.hypot(x - ax - vx * t, z - az - vz * t);
    if (d < best) best = d;
  }
  return best;
};
/** (x, z) 에서 가장 가까운 토막 (zones.js ZONE_SECTIONS). 지형 칸과 길가 나무를 토막에 나눠 담는 데 쓴다 */
export function nearestSection(x, z) {
  let best = null;
  let bd = Infinity;
  for (const s of ZONE_SECTIONS) {
    const b = s.bounds;
    if (x < b.x0 - 40 || x > b.x1 + 40 || z < b.z0 - 40 || z > b.z1 + 40) continue;
    const d = lineDistance(s.line, x, z);
    if (d < bd) {
      bd = d;
      best = s;
    }
  }
  return best;
}

/**
 * 통로의 지형 칸: 길 중심선에서 CELL_REACH 안에 걸치는 12 m 칸. 칸마다 { i, j, x0, z0, core(촘촘한 격자 안인지), section(토막 id) }.
 * 품질과 무관하다 (지형 메시가 품질에 따라 2·3 m, 6·12 m 로 달라도 칸은 같다).
 */
export const CORRIDOR_CELLS = new Map();
{
  const seen = new Set();
  for (const trail of TRAILS) {
    for (const p of trail.pts) {
      const [ci, cj] = cellOf(p.x, p.z);
      for (let i = ci - 3; i <= ci + 3; i++) {
        for (let j = cj - 3; j <= cj + 3; j++) {
          const key = cellKey(i, j);
          if (seen.has(key)) continue;
          seen.add(key);
          const x0 = TERRAIN_MID.x0 + i * CELL;
          const z0 = TERRAIN_MID.z0 + j * CELL;
          // 칸 안 2 m 간격 표본에서 가장 가까운 길까지의 거리 (표본 사이의 오차 1.45 m 를 더한다)
          let d = Infinity;
          for (let a = 0; a <= 6; a++) {
            for (let b = 0; b <= 6; b++) {
              const near = nearTrail(x0 + a * 2, z0 + b * 2, 24);
              if (near && near.distance < d) d = near.distance;
            }
          }
          if (d > CELL_REACH + 1.45) continue;
          const section = nearestSection(x0 + CELL / 2, z0 + CELL / 2);
          CORRIDOR_CELLS.set(key, { i, j, x0, z0, core: inCore(x0 + CELL / 2, z0 + CELL / 2), section: section.id });
        }
      }
    }
  }
}
/** (x, z) 가 든 칸이 통로의 지형 칸인지 (지형 메시가 그 칸을 도려낸다) */
export function corridorCellAt(x, z) {
  const [i, j] = cellOf(x, z);
  return CORRIDOR_CELLS.get(cellKey(i, j)) || null;
}
/** 토막 id → 그 토막의 지형 칸들 */
export const SECTION_CELLS = new Map(ZONE_SECTIONS.map((s) => [s.id, []]));
for (const cell of CORRIDOR_CELLS.values()) SECTION_CELLS.get(cell.section).push(cell);

// ───────────────────────── 성긴 지형(부모 격자)에서 읽기 ─────────────────────────
/**
 * 지형 메시 하나(촘촘한 격자 또는 바깥 고리)의 꼭짓점 자료에서 임의의 점을 읽는 도구.
 *   grid = { x0, z0, step, nx(가로 꼭짓점 수), nz }, arrays = { position, color, normal, lawn?, stoneBank? } (Float32Array)
 * 격자선 위에서는 그 메시의 변과 똑같은 값(선형 보간)이 나오므로, 도려낸 칸의 가장자리를 틈 없이 맞출 수 있다.
 */
export function gridSampler(grid, arrays) {
  const { x0, z0, step, nx, nz } = grid;
  const weights = (x, z) => {
    let u = (x - x0) / step;
    let v = (z - z0) / step;
    let i = Math.floor(u + 1e-7);
    let j = Math.floor(v + 1e-7);
    if (i >= nx - 1) i = nx - 2;
    if (j >= nz - 1) j = nz - 2;
    if (i < 0) i = 0;
    if (j < 0) j = 0;
    u = Math.min(1, Math.max(0, u - i));
    v = Math.min(1, Math.max(0, v - j));
    const a = j * nx + i;
    return [a, a + 1, a + nx, a + nx + 1, (1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v];
  };
  const read = (array, size, offset, w) => array[w[0] * size + offset] * w[4] + array[w[1] * size + offset] * w[5] + array[w[2] * size + offset] * w[6] + array[w[3] * size + offset] * w[7];
  return {
    grid,
    arrays,
    weights,
    read,
    height: (x, z) => read(arrays.position, 3, 1, weights(x, z)),
  };
}

// ───────────────────────── 통로의 촘촘한 지형 ─────────────────────────
/**
 * 토막들의 촘촘한 지형을 짓는 도구를 만든다.
 *   step      촘촘한 간격 (m). 부모 격자의 간격을 나누는 값이어야 가장자리가 틈 없이 맞는다 (low 1.5, high 1)
 *   core, mid gridSampler (촘촘한 격자, 바깥 고리)
 *   shade     (x, z, h, slope, out[5]) → out = [r, g, b, lawn, stoneBank]  (terrainHeight 그대로인 곳의 땅 색)
 * build(sectionId) → { position, color, normal, lawn, stoneBank, index, vertices, triangles }
 * begin(sectionId) → { step(deadline), done, result() } — 같은 것을 여러 번에 나눠 짓는다 (scene/trails.js 가 프레임마다 몇 ms 씩, 칸의 줄 단위로)
 *
 * 높이: 중심선에서 EXACT_REACH 안은 terrainHeight (포장 밑은 ROAD_SINK 만큼 내림), 그 밖은 CELL_REACH 까지 부모의 성긴 면에 섞이고,
 * 도려낸 칸 무리의 바깥 가장자리에서는 부모의 변과 똑같다. 색·법선·잔디·돌 비탈 값도 같은 가중치로 섞는다.
 */
export function createCorridorTerrain({ step, core, mid, shade }) {
  const n = Math.round(CELL / step);
  const heights = new Map(); // 촘촘한 격자점 → 높이 (법선을 구할 때 이웃 토막과 같은 값을 쓰려고 모아 둔다)
  const fineKey = (fi, fj) => fi * 16384 + fj;
  const X = (fi) => TERRAIN_MID.x0 + fi * step;
  const Z = (fj) => TERRAIN_MID.z0 + fj * step;
  // 격자점의 부모: 촘촘한 격자 안(가장자리 포함)이면 core, 아니면 mid
  const parentAt = (x, z) => (x >= TERRAIN_CORE.x0 - 1e-6 && x <= TERRAIN_CORE.x0 + TERRAIN_CORE.sizeX + 1e-6 && z >= TERRAIN_CORE.z0 - 1e-6 && z <= TERRAIN_CORE.z0 + TERRAIN_CORE.sizeZ + 1e-6 ? core : mid);
  // 격자점이 도려낸 칸 무리의 가장자리(둘레에 도려내지 않은 칸이 있음)이면 그 칸의 부모를, 안쪽이면 null 을 준다.
  // 가장자리에서는 그 부모의 변과 똑같은 값을 써야 틈이 없다. 촘촘한 격자의 테두리에서는 맞닿은 칸이 어느 메시의 것인지가 중요하다
  // (테두리 위에서 두 메시의 높이가 서로 다르다: 한쪽은 terrainHeight 3 m, 다른 쪽은 demHeight 12 m).
  const edgeParent = (fi, fj) => {
    const i0 = Math.floor((fi - 0.5) / n);
    const i1 = Math.floor((fi + 0.5) / n);
    const j0 = Math.floor((fj - 0.5) / n);
    const j1 = Math.floor((fj + 0.5) / n);
    let found = null;
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        if (CORRIDOR_CELLS.has(cellKey(i, j))) continue;
        if (inCore(TERRAIN_MID.x0 + (i + 0.5) * CELL, TERRAIN_MID.z0 + (j + 0.5) * CELL)) return core;
        found = mid;
      }
    }
    return found;
  };
  /** 격자점의 부모와, 성긴 면에 섞이는 정도 (0 = terrainHeight 그대로, 1 = 부모) */
  const blendAt = (fi, fj) => {
    const edge = edgeParent(fi, fj);
    if (edge) return [edge, 1];
    const x = X(fi);
    const z = Z(fj);
    const near = nearTrail(x, z, 24);
    return [parentAt(x, z), near ? smooth(EXACT_REACH, CELL_REACH, near.distance) : 1];
  };
  const heightAt = (fi, fj) => {
    const key = fineKey(fi, fj);
    let h = heights.get(key);
    if (h !== undefined) return h;
    const x = X(fi);
    const z = Z(fj);
    const [parent, w] = blendAt(fi, fj);
    h = w >= 1 ? parent.height(x, z) : (terrainHeight(x, z) - roadSink(x, z)) * (1 - w) + parent.height(x, z) * w;
    heights.set(key, h);
    return h;
  };
  const tint = [0, 0, 0, 0, 0];
  /**
   * 토막 하나를 짓는 일. step(deadline) 이 칸을 한 줄씩 짓다가 now() 가 deadline 을 넘으면 멈춘다 (한 프레임에 몇 ms 씩 나눠 짓게).
   * 나눠 지어도 한 번에 지은 것과 꼭짓점 하나까지 같다 (칸·줄의 차례가 같고, 높이는 토막과 무관하게 모아 둔 값을 쓴다).
   */
  function begin(sectionId, now = defaultNow) {
    const cells = SECTION_CELLS.get(sectionId) || [];
    const index = new Map();
    const position = [];
    const color = [];
    const normal = [];
    const lawn = [];
    const stoneBank = [];
    const triangles = [];
    const vertex = (fi, fj) => {
      const key = fineKey(fi, fj);
      let k = index.get(key);
      if (k !== undefined) return k;
      k = position.length / 3;
      index.set(key, k);
      const x = X(fi);
      const z = Z(fj);
      const h = heightAt(fi, fj);
      const [parent, w] = blendAt(fi, fj);
      position.push(x, h, z);
      const pw = parent.weights(x, z);
      const pa = parent.arrays;
      // 법선: 이웃 격자점의 높이 차 (이웃 토막도 같은 값을 쓰므로 토막 사이에 음영의 이음매가 없다)
      let nxv = heightAt(fi - 1, fj) - heightAt(fi + 1, fj);
      let nyv = 2 * step;
      let nzv = heightAt(fi, fj - 1) - heightAt(fi, fj + 1);
      const slope = Math.hypot(nxv, nzv) / (2 * step);
      const len = Math.hypot(nxv, nyv, nzv);
      nxv /= len;
      nyv /= len;
      nzv /= len;
      if (w >= 1) {
        // 가장자리: 부모의 변과 똑같이 (색·법선·잔디·돌 비탈)
        color.push(parent.read(pa.color, 3, 0, pw), parent.read(pa.color, 3, 1, pw), parent.read(pa.color, 3, 2, pw));
        normal.push(parent.read(pa.normal, 3, 0, pw), parent.read(pa.normal, 3, 1, pw), parent.read(pa.normal, 3, 2, pw));
        lawn.push(pa.lawn ? parent.read(pa.lawn, 1, 0, pw) : 0);
        stoneBank.push(pa.stoneBank ? parent.read(pa.stoneBank, 1, 0, pw) : 0);
      } else {
        shade(x, z, h, slope, tint);
        const mix = (own, k2, size, offset) => own * (1 - w) + (k2 ? parent.read(k2, size, offset, pw) : 0) * w;
        color.push(mix(tint[0], pa.color, 3, 0), mix(tint[1], pa.color, 3, 1), mix(tint[2], pa.color, 3, 2));
        normal.push(mix(nxv, pa.normal, 3, 0), mix(nyv, pa.normal, 3, 1), mix(nzv, pa.normal, 3, 2));
        lawn.push(mix(tint[3], pa.lawn, 1, 0));
        stoneBank.push(mix(tint[4], pa.stoneBank, 1, 0));
      }
      return k;
    };
    /** 칸 하나의 한 줄 (촘촘한 격자 n 칸) */
    const buildRow = (cell, b) => {
      const fi0 = cell.i * n;
      const fj0 = cell.j * n;
      for (let a = 0; a < n; a++) {
        const p = vertex(fi0 + a, fj0 + b);
        const q = vertex(fi0 + a + 1, fj0 + b);
        const r = vertex(fi0 + a, fj0 + b + 1);
        const s = vertex(fi0 + a + 1, fj0 + b + 1);
        // 부모 격자와 같은 대각선 (가장자리의 모양이 같게)
        triangles.push(p, r, q, q, r, s);
      }
    };
    let next = 0; // 짓고 있는 칸
    let row = 0; // 그 칸에서 지을 줄
    return {
      cells: cells.length,
      get done() {
        return next >= cells.length;
      },
      /**
       * 남은 칸을 짓는다. deadline(now() 기준 ms)을 넘으면 그때 짓던 줄(칸의 1/n)을 마친 뒤 멈춘다 — 칸 하나가 high 에서 3~7 ms 라
       * 칸 단위로 멈추면 한 번에 3 ms 를 한참 넘는다. 다 지었으면 true
       */
      step(deadline = Infinity) {
        while (next < cells.length) {
          buildRow(cells[next], row++);
          if (row >= n) {
            row = 0;
            next++;
          }
          if (next < cells.length && now() >= deadline) return false;
        }
        return true;
      },
      result() {
        return {
          position: new Float32Array(position),
          color: new Float32Array(color),
          normal: new Float32Array(normal),
          lawn: new Float32Array(lawn),
          stoneBank: new Float32Array(stoneBank),
          index: new Uint32Array(triangles),
          vertices: position.length / 3,
          triangles: triangles.length / 3,
        };
      },
    };
  }
  /** 토막 하나를 한 번에 짓는다 */
  function build(sectionId) {
    const job = begin(sectionId);
    job.step();
    return job.result();
  }
  return { build, begin, heightAt: (x, z) => heightAt(Math.round((x - TERRAIN_MID.x0) / step), Math.round((z - TERRAIN_MID.z0) / step)), step };
}
const defaultNow = () => performance.now();

// ───────────────────────── 길가의 땅 색 ─────────────────────────
/** 길가 흙의 색 (드론 사진의 붉은 흙 비탈, 위성사진의 마른 흙) — [r, g, b] 0~1, 선형 색이 아닌 화면 색(sRGB) */
export const VERGE_TONES = {
  concrete: [0.62, 0.47, 0.34], // 성자길: 깎아 낸 붉은 흙
  asphalt: [0.5, 0.46, 0.38], // 성령길: 잿빛 도는 마른 흙과 낙엽
  dirt: [0.6, 0.48, 0.35], // 흙길 바닥
  gravel: [0.62, 0.59, 0.53],
};
/**
 * 길 둘레의 땅을 칠하는 정도: { tone: VERGE_TONES 의 키, verge(길섶 흙 0~1), bank(깎기·쌓기 비탈의 드러난 흙 0~1), track(흙길 바닥 0~1) } 또는 null.
 * 포장(아스팔트·콘크리트)은 길 표면 메시가 따로 그리고, 흙길은 땅 색으로만 그린다.
 */
export function vergeAt(x, z) {
  const near = nearTrail(x, z, 20);
  if (!near) return null;
  const edge = near.distance - near.half;
  const paved = isPaved(near.trail);
  // 끝이 원래 땅으로 돌아가는 길(들머리·끝)은 그만큼 옅게
  let fade = 1;
  if (near.trail.fadeEnd) fade *= smooth(0, near.trail.fadeEnd, near.trail.length - near.s);
  const cut = Math.abs(terrainHeight(x, z) - baseTerrainHeight(x, z));
  const verge = paved ? smooth(TRAIL_SHOULDER + 1.5, TRAIL_SHOULDER + 0.2, edge) : 0;
  const track = paved ? 0 : smooth(0.5, -0.4, edge) * fade;
  const bank = edge > 0 ? smooth(0.35, 1.3, cut) * smooth(14, 9, edge) : 0;
  if (verge <= 0 && track <= 0 && bank <= 0) return null;
  return { tone: near.trail.surface, verge, bank, track, noise: fbm(x * 0.4 + 7, z * 0.4 - 3, 2) };
}

// ───────────────────────── 길 표면 (띠) ─────────────────────────
/** 콘크리트 판의 길이 (줄눈 간격, m) */
export const SLAB_LENGTH = 5;
const JOINT_HALF = 0.04;
const SKIRT_DROP = 0.4;
const SKIRT_OUT = 0.1;
/**
 * 포장된 길의 표면을 [from, to] 구간만큼 만든다. 꼭짓점 높이는 terrainHeight + ROAD_LIFT (노반 값을 그대로 쓰지 않는다 — 들머리·터 곁에서는 땅이 노반과 다르다).
 *   · 가로로는 1.5 m 안팎 간격의 열로 나눠, 굽이의 넓은 터에서 위아래 가닥의 높이 차도 따라간다.
 *   · 굽이 안쪽에서 띠가 접히거나 옆 가닥과 겹치지 않게, 열의 바깥 한계를 "이 길의 다른 자리가 더 가까워지는 선"으로 줄인다.
 *   · 콘크리트: SLAB_LENGTH 마다 줄눈(어두운 가는 띠)을 넣고 판마다 밝기를 조금 달리한다. 무늬 좌표는 세계 좌표(겹쳐도 어른거리지 않게).
 *   · 아스팔트: 무늬 좌표는 (가로 0~1, 세로 = 진행 거리 ÷ 12 m). 가장자리 선과 바퀴 자국은 재질의 무늬가 그린다.
 *   · 가장자리에는 아래로 내려가는 옆면(두께)을 붙여, 내려 그린 땅과의 사이가 비어 보이지 않게 한다.
 * @returns {{ position, color, uv, index, top: 표면 꼭짓점 수, rows, columns }}
 */
export function buildRibbon(trail, from = 0, to = trail.length, options = {}) {
  const job = createRibbon(trail, from, to, options);
  job.step();
  return job.result();
}
/**
 * buildRibbon 을 여러 번에 나눠 짓는 일 (scene/trails.js 가 프레임마다 몇 ms 씩). step(deadline) 은 줄을 하나씩 짓다가
 * now() 가 deadline 을 넘으면 멈춘다. 나눠 지어도 한 번에 지은 것과 꼭짓점 하나까지 같다 (줄의 차례·값이 같다).
 * → { rows: 줄 수, done, step(deadline) → 다 지었으면 true, result() → buildRibbon 의 결과 }
 */
export function createRibbon(trail, from = 0, to = trail.length, { along = 1.25 } = {}, now = defaultNow) {
  const concrete = trail.surface === 'concrete';
  const maxWidth = Math.max(...trail.pts.map((p) => p.w));
  const columns = Math.max(2, Math.ceil(maxWidth / 1.5));
  const tone = rng(trail.id.length * 977 + 31);
  const slabTones = [];
  for (let i = 0; i <= Math.ceil(trail.length / SLAB_LENGTH) + 1; i++) slabTones.push(0.94 + tone() * 0.1);
  // 줄을 놓을 자리: along 간격을 넘지 않고, 굽이에서는 방향이 0.14 rad 돌 때마다 (굽이 바깥 가장자리가 각지지 않게)
  const heading = (s) => {
    const a = trailAt(trail, s - 0.7);
    const b = trailAt(trail, s + 0.7);
    return Math.atan2(b.z - a.z, b.x - a.x);
  };
  const stops = [from];
  let turned = 0;
  let previous = heading(from);
  for (let s = from + 0.25; s < to - 0.125; s += 0.25) {
    const h = heading(s);
    turned += Math.abs(Math.atan2(Math.sin(h - previous), Math.cos(h - previous)));
    previous = h;
    if (turned >= 0.14 || s - stops[stops.length - 1] >= along) {
      stops.push(s);
      turned = 0;
    }
  }
  stops.push(to);
  // 줄 (진행 거리 s 와 그 줄의 밝기). 콘크리트는 줄눈마다 세 줄: 앞 판 끝, 줄눈, 뒤 판 시작
  const rows = [];
  let lastSlab = -1;
  stops.forEach((s, i) => {
    if (!concrete) return rows.push({ s, shade: 1 });
    const slab = Math.floor(s / SLAB_LENGTH);
    if (lastSlab >= 0 && slab !== lastSlab) {
      const js = slab * SLAB_LENGTH;
      if (js > from + JOINT_HALF && js < to - JOINT_HALF) {
        rows.push({ s: js - JOINT_HALF, shade: slabTones[lastSlab] }, { s: js, shade: 0.5 }, { s: js + JOINT_HALF, shade: slabTones[slab] });
      }
    }
    lastSlab = slab;
    const fromJoint = Math.min(s - slab * SLAB_LENGTH, (slab + 1) * SLAB_LENGTH - s);
    if (fromJoint < 0.4 && i > 0 && i < stops.length - 1) return; // 줄눈 바로 곁의 줄은 뺀다
    rows.push({ s, shade: slabTones[slab] });
  });
  const position = [];
  const color = [];
  const uv = [];
  const sides = []; // 줄마다 [왼쪽 한계, 오른쪽 한계, nx, nz, cx, cz, 잘렸는지 L, R]
  // 한쪽으로 뻗을 수 있는 한계: 그 점에서 이 길의 가장 가까운 자리가 여전히 "이 줄"인 동안
  const reach = (cx, cz, nx, nz, half) => {
    const ok = (o) => {
      const near = nearTrail(cx + nx * o, cz + nz * o, 24, trail);
      // 줄의 방향은 꺾인 중심선을 고른 값이라 0.9 배까지는 "이 줄"로 본다
      return !near || near.distance >= o * 0.9 - 0.05;
    };
    if (ok(half)) return [half, false];
    let lo = 0;
    let hi = half;
    for (let k = 0; k < 7; k++) {
      const m = (lo + hi) / 2;
      if (ok(m)) lo = m;
      else hi = m;
    }
    return [Math.min(half, lo + 0.12), true]; // 맞은편 가닥과 조금 겹치게 (틈이 보이지 않게)
  };
  const buildRow = (row) => {
    const c = trailAt(trail, row.s);
    const a = trailAt(trail, row.s - 0.7);
    const b = trailAt(trail, row.s + 0.7);
    let tx = b.x - a.x;
    let tz = b.z - a.z;
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    const nx = -tz;
    const nz = tx;
    const half = c.w / 2;
    const [right, cutR] = reach(c.x, c.z, nx, nz, half);
    const [left, cutL] = reach(c.x, c.z, -nx, -nz, half);
    sides.push([left, right, nx, nz, c.x, c.z, cutL, cutR]);
    for (let k = 0; k <= columns; k++) {
      const o = -left + ((left + right) * k) / columns;
      const x = c.x + nx * o;
      const z = c.z + nz * o;
      position.push(x, terrainHeight(x, z) + ROAD_LIFT, z);
      const v = row.shade;
      color.push(v, v, v);
      if (concrete) uv.push(x / 4, z / 4);
      else uv.push((o + half) / (2 * half), row.s / 12);
    }
  };
  let next = 0;
  let result = null;
  const finish = () => {
    const index = [];
    const per = columns + 1;
    for (let i = 1; i < rows.length; i++) {
      for (let k = 1; k <= columns; k++) {
        const d = i * per + k;
        const b = d - per;
        index.push(b - 1, b, d - 1, b, d, d - 1); // 위를 보는 면 (지형 메시와 같은 방향)
      }
    }
    const top = position.length / 3;
    // 옆면 (가장자리의 두께). 굽이 안쪽에서 잘린 쪽에는 붙이지 않는다
    for (const side of [-1, 1]) {
      let previous = -1;
      for (let i = 0; i < rows.length; i++) {
        const [left, right, nx, nz, cx, cz, cutL, cutR] = sides[i];
        if (side < 0 ? cutL : cutR) {
          previous = -1;
          continue;
        }
        const o = side < 0 ? -left : right;
        const k = (i * per + (side < 0 ? 0 : columns)) * 3;
        const base = position.length / 3;
        const ox = cx + nx * (o + side * SKIRT_OUT);
        const oz = cz + nz * (o + side * SKIRT_OUT);
        position.push(position[k], position[k + 1], position[k + 2], ox, position[k + 1] - SKIRT_DROP, oz);
        const v = rows[i].shade * 0.8;
        color.push(v, v, v, v * 0.8, v * 0.8, v * 0.8);
        uv.push(uv[(k / 3) * 2], uv[(k / 3) * 2 + 1], uv[(k / 3) * 2], uv[(k / 3) * 2 + 1]);
        if (previous >= 0) {
          // 바깥을 보는 면
          if (side < 0) index.push(previous, base, previous + 1, base, base + 1, previous + 1);
          else index.push(previous, previous + 1, base, base, previous + 1, base + 1);
        }
        previous = base;
      }
    }
    return { position: new Float32Array(position), color: new Float32Array(color), uv: new Float32Array(uv), index: new Uint32Array(index), top, rows: rows.length, columns };
  };
  return {
    rows: rows.length,
    get done() {
      return next >= rows.length;
    },
    /** 남은 줄을 짓는다. deadline(now() 기준 ms)을 넘으면 줄 하나를 마친 뒤 멈춘다. 다 지었으면 true */
    step(deadline = Infinity) {
      while (next < rows.length) {
        buildRow(rows[next++]);
        if (next < rows.length && now() >= deadline) return false;
      }
      return true;
    },
    result() {
      if (!result) result = finish();
      return result;
    },
  };
}

// ───────────────────────── 길가의 트인 곳 ─────────────────────────
/**
 * 위성사진·드론 사진에서 읽은, 두 길 둘레의 숲이 아닌 곳 (눈으로 읽은 약도 — 가장자리는 ±10 m 틀릴 수 있다).
 *   kind: 'plantation' 줄지어 심은 조림지(둥근 수관이 줄을 맞춘 곳) · 'bare' 맨땅·마당 · 'grass' 풀밭
 * 숲(scene/nature.js)은 이 안에 제멋대로 난 나무를 심지 않고, 조림지에는 줄 맞춘 나무를 심는다.
 */
export const TRAIL_CLEARINGS = [
  // 성령길 북쪽 비탈의 조림지 (하나님 전 북쪽 고갯마루에서 쉼터누각 갈림까지, 길 북쪽)
  { id: 'plantation-west', kind: 'plantation', poly: [[-396, -450], [-300, -458], [-205, -452], [-200, -362], [-250, -358], [-330, -362], [-372, -372], [-396, -392]], rows: 0.12 },
  { id: 'plantation-east', kind: 'plantation', poly: [[-196, -440], [-150, -432], [-118, -395], [-112, -330], [-128, -300], [-160, -302], [-188, -336], [-196, -360]], rows: 0.55 },
  // 쉼터누각 갈림 굽이 바깥의 맨땅
  { id: 'shelter-fork', kind: 'bare', poly: [[-396, -366], [-380, -370], [-368, -360], [-372, -350], [-388, -349], [-398, -356]] },
  // 성령길 서쪽 끝 남쪽의 넓은 마당 (위성사진의 밝은 흙·자갈)
  { id: 'west-yard', kind: 'bare', poly: [[-722, -338], [-700, -352], [-676, -338], [-640, -318], [-612, -298], [-602, -282], [-640, -270], [-690, -288], [-724, -318]] },
  // 성령길 서쪽 굽이(꼭짓점) 둘레의 트인 곳
  { id: 'west-hairpin', kind: 'bare', poly: [[-596, -334], [-572, -334], [-566, -318], [-590, -316]] },
  // 하나님 전 북쪽 굽이 안의 풀밭
  { id: 'loop-meadow', kind: 'grass', poly: [[-236, -264], [-212, -266], [-206, -252], [-226, -246], [-240, -252]] },
];
for (const c of TRAIL_CLEARINGS) {
  const xs = c.poly.map((p) => p[0]);
  const zs = c.poly.map((p) => p[1]);
  c.box = [Math.min(...xs) - 6, Math.max(...xs) + 6, Math.min(...zs) - 6, Math.max(...zs) + 6];
}
/**
 * 조림지가 (x, z) 에 들어설 수 있는가. 길을 넣기 전에도 걸을 수 있던 곳(본 구역)의 조림지는 운영자 선택이다
 * (trail-choices.js oldAreaPlantations: true = 지금처럼 심는다, false = 본 구역 안은 예전 숲 그대로 두고 그 밖에만 심는다)
 */
export function plantationAllowed(x, z, oldArea = TRAIL_CHOICES.oldAreaPlantations) {
  return oldArea !== false || !BEFORE_TRAILS.inWorld(x, z);
}
/** 길가의 트인 곳 안(또는 가장자리에서 margin 안)이면 그 구역 */
export function trailClearingAt(x, z, margin = 0) {
  for (const c of TRAIL_CLEARINGS) {
    if (x < c.box[0] || x > c.box[1] || z < c.box[2] || z > c.box[3]) continue;
    if (c.kind === 'plantation' && !plantationAllowed(x, z)) continue;
    if (inPoly(c.poly, x, z) || (margin > 0 && polyDist(c.poly, x, z) < margin)) return c;
  }
  return null;
}

// ───────────────────────── 길가의 나무 ─────────────────────────
/** 숲(scene/nature.js buildForest)의 중심과, 낱낱의 나무를 심는 반지름. 그 밖은 성긴 큰 나무뿐이라 길가는 여기서 따로 심는다 */
export const FOREST_CENTER = [-50, -50];
export const FOREST_LOCAL_RADIUS = 420;
/** 길 중심선에서 이 거리까지 길가 숲을 심는다 */
export const FLORA_REACH = 42;
/**
 * 본 구역(길을 넣기 전에도 걸을 수 있던 곳, map.js BEFORE_TRAILS.inWorld) 안에서는 길 중심선에서 이 거리 안만 길가 숲이 맡는다.
 * 그 밖은 예전의 먼 숲(충돌체 없는 큰 나무) 그대로 둔다 — 본 구역에서 걸어 지나가던 숲에 새 충돌체가 생기지 않게.
 */
export const OLD_AREA_REACH = 24;
/** 조림지의 줄 간격 (m) */
export const PLANTATION_SPACING = 7.5;

// 길 중심선까지의 거리 (FLORA_REACH 까지 — nearTrail 은 24 m 까지만 본다): 4 m 간격 표본을 16 m 격자에 담아 둔다
const SAMPLE_CELL = 16;
const samples = new Map();
for (const trail of TRAILS) {
  for (let s = 0; s <= trail.length; s += 4) {
    const p = trailAt(trail, s);
    const key = cellKey(Math.floor(p.x / SAMPLE_CELL) + 2048, Math.floor(p.z / SAMPLE_CELL) + 2048);
    if (!samples.has(key)) samples.set(key, []);
    samples.get(key).push([p.x, p.z, p.w / 2]);
  }
}
/** 가장 가까운 길 가장자리까지의 거리 (어림: 4 m 표본. 48 m 넘게 떨어지면 Infinity) */
export function trailEdgeDistanceWide(x, z) {
  const ci = Math.floor(x / SAMPLE_CELL) + 2048;
  const cj = Math.floor(z / SAMPLE_CELL) + 2048;
  let best = Infinity;
  for (let i = ci - 3; i <= ci + 3; i++) {
    for (let j = cj - 3; j <= cj + 3; j++) {
      const list = samples.get(cellKey(i, j));
      if (!list) continue;
      for (const [px, pz, half] of list) {
        const d = Math.hypot(x - px, z - pz) - half;
        if (d < best) best = d;
      }
    }
  }
  return best < 48 ? best : Infinity;
}
/**
 * 낱낱의 나무를 심는 숲 밖(먼 숲)에서, 길가 숲이 맡는 띠 안인지. 먼 숲의 큰 나무는 이 띠를 비운다.
 * 띠 = 길 가장자리에서 FLORA_REACH 안. 본 구역 안에서는 길 중심선에서 OLD_AREA_REACH 안만.
 */
export function inRoadsideBand(x, z) {
  if (Math.hypot(x - FOREST_CENTER[0], z - FOREST_CENTER[1]) <= FOREST_LOCAL_RADIUS || !(trailEdgeDistanceWide(x, z) < FLORA_REACH)) return false;
  return trailDistance(x, z) < OLD_AREA_REACH || !BEFORE_TRAILS.inWorld(x, z);
}

let roadside = null;
/**
 * 길가의 나무 (낱낱의 나무를 심는 숲 밖의 구간, inRoadsideBand). 품질과 무관하게 같은 목록이다.
 * 숲(scene/nature.js buildForest)이 처음에 함께 심어 늘 보인다 (토막을 숨겨도 먼 곳의 길가가 비지 않게):
 *   { x, z, w, h, variant, autumn, color, spin, sink(땅에 묻는 비율), section(토막 id), solid(걸을 수 있는 곳 → 충돌체), thin(low 품질에서 빼도 되는 나무) }
 * 걸을 수 있는 곳(map.js inWorld: 통로 15 m 와 본 구역 가장자리)의 나무는 두 품질 모두 그리고 충돌체를 둔다. 걸어갈 수 없는 곳의 나무만 low 에서 솎는다.
 */
export function roadsideTrees() {
  if (roadside) return roadside;
  roadside = [];
  const spacing = 6.1;
  const seen = new Set();
  for (const trail of TRAILS) {
    for (let s = 0; s <= trail.length; s += 5) {
      const p = trailAt(trail, s);
      if (Math.hypot(p.x - FOREST_CENTER[0], p.z - FOREST_CENTER[1]) < FOREST_LOCAL_RADIUS - FLORA_REACH) continue;
      const i0 = Math.floor((p.x - FLORA_REACH - 8) / spacing);
      const i1 = Math.ceil((p.x + FLORA_REACH + 8) / spacing);
      const j0 = Math.floor((p.z - FLORA_REACH - 8) / spacing);
      const j1 = Math.ceil((p.z + FLORA_REACH + 8) / spacing);
      for (let i = i0; i <= i1; i++) {
        for (let j = j0; j <= j1; j++) {
          const key = cellKey(i + 2048, j + 2048);
          if (seen.has(key)) continue;
          seen.add(key);
          // 칸마다의 난수 (놓는 차례·품질과 무관)
          const rand = rng(Math.imul(i + 4096, 73856093) ^ Math.imul(j + 4096, 19349663) ^ 0x5eed);
          const x = (i + 0.12 + rand() * 0.76) * spacing;
          const z = (j + 0.12 + rand() * 0.76) * spacing;
          if (!inRoadsideBand(x, z)) continue;
          const near = nearTrail(x, z, 24);
          const edge = near ? near.distance - near.half : trailEdgeDistanceWide(x, z);
          if (onTreeFreeVerge(x, z) || pathDistance(x, z) < 2.3) continue; // 차도와 길섶, 길과 만나는 오솔길은 비운다
          const clearing = trailClearingAt(x, z, 2);
          if (clearing) continue;
          const mix = fbm(x * 0.016 + 3, z * 0.016 - 5, 3);
          const concrete = near ? near.trail.surface !== 'asphalt' : z < -380 && x > -100;
          // 성자길 둘레는 드론 사진처럼 활엽수가 많고, 성령길 둘레는 소나무가 섞인 숲
          const pine = rand() < (concrete ? 0.22 + 0.2 * mix : 0.36 + 0.3 * mix);
          // 길섶 바로 곁은 어린 나무, 안쪽은 키 큰 나무
          const young = smooth(9, 3, edge);
          const size = (pine ? 10.1 + rand() * 5.0 : 8.8 + rand() * 5.3) * (0.92 + 0.22 * mix) * (1 - 0.38 * young * rand());
          const width = size * (pine ? 0.89 + rand() * 0.32 : 0.94 + rand() * 0.25);
          const tree = {
            x,
            z,
            w: width,
            h: size,
            variant: (pine ? 0 : 2) + (rand() < 0.49 ? 0 : 1),
            autumn: !pine && mix > 0.47 && rand() < 0.3,
            color: rand(),
            spin: rand() < 0.5 ? -1 : 1,
            sink: 0.083,
            section: nearestSection(x, z).id,
            solid: inWorld(x, z),
            thin: false,
          };
          tree.thin = !tree.solid && rand() < 0.36;
          roadside.push(tree);
        }
      }
    }
  }
  return roadside;
}

let plantation = null;
/**
 * 조림지의 줄 맞춘 나무 (TRAIL_CLEARINGS 의 plantation). 품질과 무관하게 같은 목록이다.
 * 위성사진의 둥근 수관이 7~8 m 간격으로 줄을 맞춰 서 있는 모습을 따른다 (나무 종류는 사진으로 알 수 없어 둥근 활엽수로 그린다).
 */
export function plantationTrees() {
  if (plantation) return plantation;
  plantation = [];
  for (const c of TRAIL_CLEARINGS) {
    if (c.kind !== 'plantation') continue;
    const cos = Math.cos(c.rows);
    const sin = Math.sin(c.rows);
    const cx = (c.box[0] + c.box[1]) / 2;
    const cz = (c.box[2] + c.box[3]) / 2;
    const span = Math.ceil(Math.hypot(c.box[1] - c.box[0], c.box[3] - c.box[2]) / 2 / PLANTATION_SPACING) + 1;
    const rand = rng(c.id.length * 7919 + 17);
    for (let a = -span; a <= span; a++) {
      for (let b = -span; b <= span; b++) {
        const u = (a + (rand() - 0.5) * 0.14) * PLANTATION_SPACING;
        const v = (b + (rand() - 0.5) * 0.14) * PLANTATION_SPACING;
        const size = 5.4 + rand() * 1.8;
        const tint = rand();
        const x = cx + u * cos - v * sin;
        const z = cz + u * sin + v * cos;
        if (!inPoly(c.poly, x, z) || onTreeFreeVerge(x, z) || rand() < 0.06 || !plantationAllowed(x, z)) continue;
        plantation.push({ x, z, w: size * 1.18, h: size, variant: 2 + ((a + b) & 1), autumn: false, color: 0.25 + tint * 0.5, spin: tint < 0.5 ? -1 : 1, sink: 0.1, section: nearestSection(x, z)?.id ?? null, solid: inWorld(x, z), thin: false });
      }
    }
  }
  return plantation;
}
