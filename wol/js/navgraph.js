// 길 찾기 (순수 로직). three.js·DOM 을 쓰지 않아 `node --test` 로 시험한다.
//
// 걸을 수 있는 세계를 2 m 칸으로 보고, **게임이 실제로 쓰는 이동 함수**(resolveMove)와 바닥 높이(groundHeight)로
// "정말 걸어서 갈 수 있는 칸"끼리만 이어 길을 찾는다. 그래서 건물·물·세계 밖·절벽을 직선으로 가로지르는 길은 나오지 않는다.
//
//   const nav = createNav({ groundHeight, resolveMove, inWater, inWorld, pathDistance, cell: 2 });
//   const route = await nav.findRoute([x0, z0], [x1, z1]);
//   // route = { points: [[x, z], …], length(m), eta(초), steps: [{ at: [x, z], dist, kind, text }], profile }  또는 null (길 없음)
//
//  · 칸은 **가 본 곳만** 만든다 (칸 번호 → 칸 자료의 해시). 세계의 크기를 정해 두지 않으므로 지도가 넓어져도 고칠 것이 없다.
//  · 칸과 칸 사이(모서리)는 0.5 m 이하 걸음으로 resolveMove 를 실제로 불러 보고(충돌체·물·세계 경계), 한 걸음에 높이가
//    0.8 m 넘게 달라지면(절벽·담 같은 턱) 못 가는 것으로 본다. 게임은 0.9 m 넘게 낮아지면 캐릭터가 공중에 뜨므로 그보다 조금 엄격하다.
//    계단·다리는 한 걸음의 높이 차가 작아 그대로 지나간다.
//  · 검사는 필요할 때만 하고(늦은 검사) 결과를 기억한다. 같은 곳을 다시 찾을 때는 훨씬 빠르다.
//  · 길(PATHS)·계단·다리 위는 싸게, 숲·비탈은 비싸게 쳐서 길을 먼저 쓴다. 급한 비탈은 더 비싸다. (길의 종류는 가리지 않는다)
//  · 찾은 길은 곧게 편 뒤(같은 "걸어 보기" 검사, 길 위 구간은 길 밖으로 내보내지 않는다) 0.25 m 걸음으로 한 번 더 걸어 본다.
//  · 계산은 잘게 나눠서 한다 (한 조각 4 ms 를 넘기면 쉬고, 그 사이에 화면이 그려진다). 시험에서는 schedule 을 바꿔 한 번에 돌린다.
//  · 예상 시간 eta = 길이 ÷ 걷는 속도(3.8 m/s). 임의의 숫자를 쓰지 않는다.
import { groundHeight as mapGroundHeight, resolveMove as mapResolveMove, inWater as mapInWater, inWorld as mapInWorld, pathDistance as mapPathDistance } from './map.js';
// 아래 둘은 "있으면 쓰는" 자료다 (돌 조경 구역·트인 마당). 이름이 바뀌거나 없어져도 길 찾기는 돌아가도록 통째로 받아 확인하고 쓴다.
import * as mapData from './map.js';
import * as stairData from './prayer-steps.js';
import { TRAILS, TRAIL_CORRIDOR, nearTrail, trailAt } from './trails-data.js';

/** 걷는 속도 (m/s). player.js 의 WALK 와 같다 */
export const WALK_SPEED = 3.8;

const SUB = 0.5; // 모서리를 걸어 볼 때의 걸음 (m)
const FINE = 0.25; // 마지막 확인 때의 걸음 (m)
const SIDE = 0.35; // 곧게 펼 때 양옆으로 함께 보는 폭 (m) — 몸 반지름
const TOL2 = 0.06 * 0.06; // 가려던 자리에서 이만큼 넘게 밀려나면 막힌 것
const F_OFF = 5; // 길이 아닌 곳(숲·비탈)의 비용 배수
const F_OPEN = 1.12; // 길은 아니지만 걷기 좋은 트인 곳(운동장·잔디밭·마당)
const D_BLEND = 4; // 길에서 이만큼 떨어지면 완전히 '길 아님'
const K_PATH = 1.5; // 비탈 벌점 (길 위) — 비용 × (1 + K × 기울기²)
const K_OFF = 9; // 비탈 벌점 (길 아님)
const STEEP_FROM = 0.6; // 이 기울기부터는 길 위라도 많이 비싸다
const STEEP_K = 40;
const PATH_EDGE = 0.3; // 길 가장자리에서 이만큼까지는 길 위로 본다
const ZONE_MARGIN = 0.3; // 길 위는 피할 구역(돌 조경)에서 뺀다
const POCKET_NODES = 240; // 도착 칸 둘레로 이만큼 이어져 있으면 닫힌 곳이 아니다 (2 m 칸이면 960 ㎡)
const MAX_EXPAND = 200000; // 이만큼 살펴도 못 찾으면 길이 없는 것으로 본다
const LIMIT = 16384; // 칸 번호의 한계 (±16384 칸). 세계의 크기가 아니라 번호를 한 숫자로 묶는 방법의 한계다

// 칸 상태
const EVAL = 1;
const FREE = 2;
const ZONE = 4; // 지나가지 않을 구역 (돌 조경 등)
const OPENW = 8; // 넓은 곳과 이어져 있음을 이미 확인함
const OPENG = 16; // 길이 아니어도 걷기 좋은 트인 곳
// 이웃 8방향 (k 와 k+4 는 서로 반대 방향)
const DX = [1, 1, 0, -1, -1, -1, 0, 1];
const DZ = [0, 1, 1, 1, 0, -1, -1, -1];
// (dx, dz) → 방향 번호
const DIRK = new Int8Array(9).fill(-1);
for (let k = 0; k < 8; k++) DIRK[(DZ[k] + 1) * 3 + DX[k] + 1] = k;
// 칸 가운데가 막혔을 때 대신 써 볼 자리 (좁은 다리·틈)
const OX = [0, 1, -1, 0, 0, 1, -1, 1, -1];
const OZ = [0, 0, 0, 1, -1, 1, 1, -1, -1];

/** 비탈 벌점: 완만하면 거의 1, 기울기 0.6(약 31°)부터 가파르게 비싸진다 (계단은 0.3~0.55) */
function slopeCost(k, s) {
  const a = s < 0 ? -s : s;
  const steep = a > STEEP_FROM ? a - STEEP_FROM : 0;
  return 1 + k * a * a + STEEP_K * steep * steep;
}
const DEFAULT_SCHEDULE = (fn, ms = 0) => setTimeout(fn, ms);
const DEFAULT_NOW = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());

/**
 * 길 찾기 도구를 만든다.
 * @param {object} world
 *   groundHeight(x,z), resolveMove(px,pz,x,z) → [x,z], inWater(x,z), inWorld(x,z), pathDistance(x,z) (길 가장자리까지 거리, 길 위는 0 이하), cell = 2
 *   선택: avoid(x,z)(지나가지 않을 곳) · open(x,z)(길이 아니어도 걷기 좋은 곳) · maxStep(한 걸음에 허용하는 높이 차, 0.8)
 *         · speed(3.8) · weight(1.4) · schedule(fn, ms) · now() · sliceMs(4)
 *         · roadLeg(x,z) → null | { id, points: [[x,z]…](길의 이음점 → (x,z) 에 가장 가까운 중심선 위 점), end }:
 *           본 구역 밖으로 멀리 뻗은 길 위의 점이면, 그 구간은 칸을 뒤지지 않고 길의 중심선을 그대로 쓴다 (roadLegs)
 */
export function createNav(world = {}) {
  const { groundHeight, resolveMove } = world;
  const roadLeg = typeof world.roadLeg === 'function' ? world.roadLeg : null;
  if (typeof groundHeight !== 'function' || typeof resolveMove !== 'function') throw new TypeError('createNav: groundHeight 와 resolveMove 가 필요합니다');
  const inWater = world.inWater || (() => false);
  const inWorld = world.inWorld || (() => true);
  const pathDistance = world.pathDistance || (() => 20);
  const avoid = world.avoid || null;
  const open = world.open || null;
  const cell = world.cell > 0 ? world.cell : 2;
  const maxStep = world.maxStep > 0 ? world.maxStep : 0.8;
  const speed = world.speed > 0 ? world.speed : WALK_SPEED;
  // 어림값의 가중치: 1 이면 가장 싼 길을 찾지만 넓게 뒤진다. 1.4 는 살펴보는 칸을 40 % 쯤 줄이고 길의 값은 2~3 % 쯤 는다 (실제 지형에서 잰 값)
  const weight = world.weight >= 1 ? world.weight : 1.4;
  const schedule = world.schedule || DEFAULT_SCHEDULE;
  const now = world.now || DEFAULT_NOW;
  const sliceMs = world.sliceMs > 0 ? world.sliceMs : 4;
  const Q = cell * 0.3; // 대신 써 볼 자리까지 거리

  // ───────────── 칸 자료: 가 본 칸만 만든다 (칸 번호 → 차례 번호의 해시, 자료는 차례대로 늘어나는 배열) ─────────────
  const index = new Map();
  let cap = 0;
  let count = 0;
  let cix = null; // 칸 번호 (x)
  let ciz = null; // 칸 번호 (z)
  let nf = null; // 상태
  let ncand = null; // 칸 안의 어느 자리를 쓰는지
  let nh = null; // 바닥 높이
  let nfq = null; // 비용 배수 (1 + q/50)
  let nsq = null; // 비탈 벌점 (q/8)
  let ne = null; // 모서리 4개 × 2비트 (0 모름, 1 됨, 2 막힘). 방향 4~7 은 이웃 칸에 적는다
  // 찾기 한 번에 쓰는 것
  let gs = null;
  let par = null;
  let stamp = null;
  let closed = null;
  let seen = null; // 넓은 곳 확인용
  let sid = 0;
  let floodId = 0;
  let epoch = 0;
  const stats = { searches: 0, found: 0, evaluated: 0, validated: 0, expanded: 0, lastMs: 0, lastSlices: 0, lastMaxSliceMs: 0, maxSliceMs: 0, slices: 0, slicesOver8: 0, sliceHist: [0, 0, 0, 0, 0], unbent: 0, retries: 0, nodes: 0, bytes: 0 };
  // sliceHist: 계산 조각의 길이 분포 [5 ms 이하, 8 ms 이하, 16 ms 이하, 50 ms 이하, 그보다 긺]
  // unbent: 마지막 확인에서 떨어져 칸 길로 되돌린 곧은 구간 수 · retries: 칸 사이 모서리가 떨어져 다시 찾은 횟수
  const BYTES_PER_NODE = 4 + 4 + 1 + 1 + 4 + 1 + 1 + 1 + 4 + 4 + 2 + 2 + 2;

  function grow() {
    const next = cap ? cap * 2 : 2048;
    const up = (a, T) => {
      const b = new T(next);
      if (a) b.set(a);
      return b;
    };
    cix = up(cix, Int32Array);
    ciz = up(ciz, Int32Array);
    nf = up(nf, Uint8Array);
    ncand = up(ncand, Uint8Array);
    nh = up(nh, Float32Array);
    nfq = up(nfq, Uint8Array);
    nsq = up(nsq, Uint8Array);
    ne = up(ne, Uint8Array);
    gs = up(gs, Float32Array);
    par = up(par, Int32Array);
    stamp = up(stamp, Uint16Array);
    closed = up(closed, Uint16Array);
    seen = up(seen, Uint16Array);
    cap = next;
    stats.bytes = cap * BYTES_PER_NODE;
  }
  /** 칸 (ix, iz) 의 차례 번호. 처음 보는 칸이면 만든다 (아직 살피지는 않는다) */
  function nodeAt(ix, iz) {
    if (ix < -LIMIT || ix >= LIMIT || iz < -LIMIT || iz >= LIMIT) return -1;
    const key = (ix + LIMIT) * 32768 + iz + LIMIT;
    let i = index.get(key);
    if (i === undefined) {
      if (count === cap) grow();
      i = count++;
      index.set(key, i);
      cix[i] = ix;
      ciz[i] = iz;
      stats.nodes = count;
    }
    return i;
  }
  const cellOf = (x, z) => nodeAt(Math.floor(x / cell), Math.floor(z / cell));
  /** u 의 k 방향 이웃 칸 */
  const neighbor = (u, k) => nodeAt(cix[u] + DX[k], ciz[u] + DZ[k]);
  /** u → v 가 몇 번 방향인지 (이웃이 아니면 -1) */
  function dirOf(u, v) {
    const dx = cix[v] - cix[u];
    const dz = ciz[v] - ciz[u];
    return dx < -1 || dx > 1 || dz < -1 || dz > 1 ? -1 : DIRK[(dz + 1) * 3 + dx + 1];
  }
  /** 칸 번호를 한 숫자로 (같은 f·g 일 때 순서를 정하는 데 쓴다 — 칸을 만든 차례와 무관하게 결과가 같도록) */
  const tieOf = (i) => (i < 0 ? -1 : (cix[i] + LIMIT) * 32768 + ciz[i] + LIMIT);
  function nextSid() {
    if (++sid > 65000) {
      stamp.fill(0);
      closed.fill(0);
      sid = 1;
    }
    return sid;
  }
  function nextFlood() {
    if (++floodId > 65000) {
      seen.fill(0);
      floodId = 1;
    }
    return floodId;
  }

  // ───────────── 칸 ─────────────
  const nodeX = (i) => (cix[i] + 0.5) * cell + OX[ncand[i]] * Q;
  const nodeZ = (i) => (ciz[i] + 0.5) * cell + OZ[ncand[i]] * Q;
  /**
   * 충돌체에 밀려나지 않고 그 자리에 설 수 있는가. 바로 옆(5 cm)에서 그 자리로 한 걸음 옮겨 보아 정확히 닿는지로 가린다.
   * (제자리에서 제자리로 옮겨 보면, 밀려난 곳이 물·세계 밖일 때 이동 함수가 "제자리"를 돌려주어 설 수 있는 것처럼 보인다)
   */
  function lands(x, z) {
    const r = resolveMove(x + 0.05, z + 0.05, x, z);
    const dx = r[0] - x;
    const dz = r[1] - z;
    return dx * dx + dz * dz < 1e-6;
  }
  /** 그 자리에 설 수 있는가: 세계 안, 물 밖, 충돌체에 밀려나지 않음 */
  function isFree(x, z) {
    return inWorld(x, z) && !inWater(x, z) && lands(x, z);
  }
  /** 길에서 떨어진 정도 0(길 위)~1(길 아님) */
  const offPath = (d) => (d <= 0 ? 0 : d >= D_BLEND ? 1 : d / D_BLEND);
  /** 그 자리의 걷기 비용: fac(거리 배수) · k(비탈 벌점) · zone(지나가지 않을 구역) */
  function surfaceAt(x, z, out) {
    const d = pathDistance(x, z);
    const t = offPath(d);
    const isOpen = t > 0 && open ? !!open(x, z) : false;
    out.d = d;
    out.fac = 1 + ((isOpen ? F_OPEN : F_OFF) - 1) * t;
    out.k = K_PATH + (K_OFF - K_PATH) * (isOpen ? t * 0.5 : t);
    out.zone = !!avoid && d > ZONE_MARGIN && !!avoid(x, z);
    return out;
  }
  /** 같은 값을 빨리: 트인 곳·피할 구역은 그 칸에 기억해 둔 것을 쓴다 (곧게 펴기에서 0.5 m 마다 부른다) */
  function surfaceFast(x, z, out) {
    const d = pathDistance(x, z);
    const t = offPath(d);
    const i = cellOf(x, z);
    const fl = i < 0 ? 0 : flagsOf(i);
    const isOpen = t > 0 && (fl & OPENG) !== 0;
    out.d = d;
    out.fac = 1 + ((isOpen ? F_OPEN : F_OFF) - 1) * t;
    out.k = K_PATH + (K_OFF - K_PATH) * (isOpen ? t * 0.5 : t);
    out.zone = (fl & ZONE) !== 0 && d > ZONE_MARGIN;
    return out;
  }
  /**
   * 칸 하나를 살핀다. 설 자리는 보통 칸 가운데지만,
   *  · 가운데가 막혔으면(충돌체·물) 둘레 8자리 가운데 설 수 있는 곳 (좁은 다리·틈을 놓치지 않게),
   *  · 좁은 길 곁이면 길 한가운데에 가장 가까운 자리 (좁은 계단·오솔길에서 줄이 끊기지 않고, 안내선이 길 가운데로 가게),
   *  · 피할 구역(돌 조경) 안이면 구역 밖 자리가 있는지 (구역을 지나는 좁은 계단)
   * 를 고른다.
   */
  // 칸 안의 아홉 자리를 살피는 차례 (evalNode 가 쓴다)
  const candD = new Float64Array(9);
  const candOrder = new Uint8Array(9);
  function evalNode(i) {
    stats.evaluated++;
    const cx = (cix[i] + 0.5) * cell;
    const cz = (ciz[i] + 0.5) * cell;
    let flags = EVAL;
    // 가운데가 세계 밖이면 둘레 자리도 보지 않는다 (경계는 좁은 통로가 아니다)
    if (inWorld(cx, cz)) {
      const d0 = pathDistance(cx, cz);
      const nearPath = d0 > -1 && d0 < 0.9;
      // 살피는 차례: 좁은 길 곁이면 길 한가운데에 가까운 자리부터, 아니면 가운데부터 (길까지 거리는 싸게 구할 수 있어 먼저 다 구한다)
      candD[0] = d0;
      for (let c = 0; c < 9; c++) candOrder[c] = c;
      if (nearPath) {
        for (let c = 1; c < 9; c++) candD[c] = pathDistance(cx + OX[c] * Q, cz + OZ[c] * Q);
        for (let a = 1; a < 9; a++) {
          const c = candOrder[a];
          const key = Math.max(candD[c], -1);
          let b = a - 1;
          while (b >= 0 && Math.max(candD[candOrder[b]], -1) > key) {
            candOrder[b + 1] = candOrder[b];
            b--;
          }
          candOrder[b + 1] = c;
        }
      }
      let best = -1;
      let bestZone = false;
      for (let a = 0; a < 9; a++) {
        const c = candOrder[a];
        const x = cx + OX[c] * Q;
        const z = cz + OZ[c] * Q;
        if (inWater(x, z) || (c > 0 && !inWorld(x, z)) || !lands(x, z)) continue;
        if (!nearPath && c > 0) candD[c] = pathDistance(x, z);
        const zone = !!avoid && candD[c] > ZONE_MARGIN && !!avoid(x, z);
        if (!zone) {
          // 구역 밖에서 설 수 있는 첫 자리가 가장 좋은 자리다
          best = c;
          bestZone = false;
          break;
        }
        if (best < 0) {
          best = c;
          bestZone = true;
        }
      }
      if (best >= 0) {
        const x = cx + OX[best] * Q;
        const z = cz + OZ[best] * Q;
        const t = offPath(candD[best]);
        const isOpen = open ? !!open(x, z) : false;
        flags |= FREE;
        ncand[i] = best;
        nh[i] = groundHeight(x, z);
        nfq[i] = Math.round(((t > 0 && isOpen ? F_OPEN : F_OFF) - 1) * t * 50); // 0~200
        nsq[i] = Math.round((K_PATH + (K_OFF - K_PATH) * (isOpen ? t * 0.5 : t)) * 8);
        if (bestZone) flags |= ZONE;
        if (isOpen) flags |= OPENG;
      }
    }
    nf[i] = flags;
    return flags;
  }
  const flagsOf = (i) => nf[i] || evalNode(i);

  /**
   * (ax,az) → (bx,bz) 를 실제 이동 함수로 걸어 본다 (칸과 칸 사이처럼 짧은 구간용):
   *  · 0.5 m 이하 걸음마다 가려던 자리에 그대로 닿는지 (충돌체·물·세계 경계),
   *  · 한 걸음(0.5 m)에 높이가 maxStep 넘게 달라지지 않는지 (절벽·담). 높이는 먼저 1 m 간격으로 재고,
   *    그 사이에 많이 오르내릴 때만 가운데를 더 잰다 (완만한 땅에서 높이 계산을 절반으로 줄인다).
   * 다 만든 길은 fineWalk 가 0.25 m 걸음으로 한 번 더 걸어 본다.
   */
  function walkable(ax, az, ah, bx, bz, bh) {
    stats.validated++;
    const L = Math.sqrt((bx - ax) * (bx - ax) + (bz - az) * (bz - az));
    const n = Math.max(1, Math.ceil(L / SUB - 1e-9));
    let px = ax;
    let pz = az;
    let ph = ah; // 직전에 높이를 잰 자리의 높이
    let skipped = false; // 높이를 재지 않고 지나온 걸음이 있는지 (그 자리는 px, pz)
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const tx = ax + (bx - ax) * t;
      const tz = az + (bz - az) * t;
      const r = resolveMove(px, pz, tx, tz);
      const dx = r[0] - tx;
      const dz = r[1] - tz;
      if (dx * dx + dz * dz > TOL2) return false;
      if (k === n || ((n - k) & 1) === 0) {
        const h = k === n ? bh : groundHeight(tx, tz);
        if (Math.abs(h - ph) > maxStep) {
          if (!skipped) return false;
          const hm = groundHeight(px, pz);
          if (Math.abs(hm - ph) > maxStep || Math.abs(h - hm) > maxStep) return false;
        }
        ph = h;
        skipped = false;
      } else skipped = true;
      px = tx;
      pz = tz;
    }
    return true;
  }

  const edgeState = (u, v, k) => (k < 4 ? (ne[u] >> (k * 2)) & 3 : (ne[v] >> ((k - 4) * 2)) & 3);
  function edgeMark(u, v, k, s) {
    if (k < 4) ne[u] = (ne[u] & ~(3 << (k * 2))) | (s << (k * 2));
    else ne[v] = (ne[v] & ~(3 << ((k - 4) * 2))) | (s << ((k - 4) * 2));
  }
  /** 두 이웃 칸 사이를 걸을 수 있는지 (모르면 걸어 보고 기억). 두 칸 모두 설 수 있는 칸이어야 한다 */
  function edgeOk(u, v, k) {
    let s = edgeState(u, v, k);
    if (s === 0) {
      s = walkable(nodeX(u), nodeZ(u), nh[u], nodeX(v), nodeZ(v), nh[v]) ? 1 : 2;
      edgeMark(u, v, k, s);
    }
    return s === 1;
  }
  function edgeCost(u, v) {
    const dx = nodeX(v) - nodeX(u);
    const dz = nodeZ(v) - nodeZ(u);
    const L = Math.sqrt(dx * dx + dz * dz);
    return L * (1 + (nfq[u] + nfq[v]) / 100) * slopeCost((nsq[u] + nsq[v]) / 16, (nh[v] - nh[u]) / L);
  }

  // ───────────── 우선순위 큐 (f 가 작은 것부터. 같으면 g 큰 것 → 칸 위치 → 부모 칸 위치: 결과가 늘 같게) ─────────────
  let hf = new Float64Array(2048);
  let hg = new Float32Array(2048);
  let hn = new Int32Array(2048);
  let hp = new Int32Array(2048);
  let hk = new Int32Array(2048); // 칸 위치 (tieOf)
  let hq = new Int32Array(2048); // 부모 칸 위치
  let hsize = 0;
  let popG = 0;
  let popN = 0;
  let popP = 0;
  function hless(f, g, k, q, j) {
    const f2 = hf[j];
    if (f !== f2) return f < f2;
    const g2 = hg[j];
    if (g !== g2) return g > g2;
    const k2 = hk[j];
    if (k !== k2) return k < k2;
    return q < hq[j];
  }
  function hmove(i, j) {
    hf[i] = hf[j];
    hg[i] = hg[j];
    hn[i] = hn[j];
    hp[i] = hp[j];
    hk[i] = hk[j];
    hq[i] = hq[j];
  }
  function hpush(f, g, n, p) {
    if (hsize === hf.length) {
      const up = (a) => {
        const b = new a.constructor(a.length * 2);
        b.set(a);
        return b;
      };
      hf = up(hf);
      hg = up(hg);
      hn = up(hn);
      hp = up(hp);
      hk = up(hk);
      hq = up(hq);
    }
    const k = tieOf(n);
    const q = tieOf(p);
    let i = hsize++;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!hless(f, g, k, q, parent)) break;
      hmove(i, parent);
      i = parent;
    }
    hf[i] = f;
    hg[i] = g;
    hn[i] = n;
    hp[i] = p;
    hk[i] = k;
    hq[i] = q;
  }
  function hpop() {
    popG = hg[0];
    popN = hn[0];
    popP = hp[0];
    const last = --hsize;
    if (last <= 0) return;
    const f = hf[last];
    const g = hg[last];
    const n = hn[last];
    const p = hp[last];
    const k = hk[last];
    const q = hq[last];
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= last) break;
      if (c + 1 < last && hless(hf[c + 1], hg[c + 1], hk[c + 1], hq[c + 1], c)) c++;
      if (hless(f, g, k, q, c)) break;
      hmove(i, c);
      i = c;
    }
    hf[i] = f;
    hg[i] = g;
    hn[i] = n;
    hp[i] = p;
    hk[i] = k;
    hq[i] = q;
  }

  // ───────────── 시작·도착을 칸에 붙이기 ─────────────
  /**
   * (x,z) 둘레의 설 수 있는 칸을 가까운 고리부터 훑는다. visit(칸, 거리) 가 true 를 돌려준 고리의 다음 고리까지만 본다.
   * (칸 하나를 살필 때마다 쉬어 갈 수 있다)
   */
  function* ringNodes(x, z, maxRing, visit) {
    const cx = Math.floor(x / cell);
    const cz = Math.floor(z / cell);
    let hitRing = -1;
    for (let r = 0; r <= maxRing; r++) {
      if (hitRing >= 0 && r > hitRing + 1) break;
      for (let dz = -r; dz <= r; dz++) {
        const stepX = Math.abs(dz) === r ? 1 : 2 * r || 1;
        for (let dx = -r; dx <= r; dx += stepX) {
          const i = nodeAt(cx + dx, cz + dz);
          if (i < 0) continue;
          if (flagsOf(i) & FREE && visit(i, Math.hypot(nodeX(i) - x, nodeZ(i) - z)) && hitRing < 0) hitRing = r;
          yield;
        }
      }
    }
  }

  /** 도착 칸이 넓은 곳과 이어져 있는지 (닫힌 좁은 곳이면 false). 시작 칸에 닿으면 바로 true */
  function* floodOpen(goal, isStart) {
    if (nf[goal] & OPENW) return true;
    const id = nextFlood();
    const queue = [goal];
    seen[goal] = id;
    let head = 0;
    while (head < queue.length) {
      const c = queue[head++];
      if (isStart(c) || queue.length >= POCKET_NODES) {
        for (const q of queue) nf[q] |= OPENW;
        return true;
      }
      for (let k = 0; k < 8; k++) {
        const p = neighbor(c, k);
        if (p < 0 || seen[p] === id) continue;
        const fl = flagsOf(p);
        if (!(fl & FREE) || fl & ZONE) continue;
        if (!edgeOk(c, p, k)) continue;
        seen[p] = id;
        queue.push(p);
        if (nf[p] & OPENW) {
          for (const q of queue) nf[q] |= OPENW;
          return true;
        }
        yield;
      }
      yield;
    }
    return false;
  }

  /**
   * 잘게(FINE) 걸어 보기: 게임의 한 걸음과 비슷한 간격으로 같은 검사를 한다.
   * rec 를 주면 지나간 자리의 (x, 높이, z) 를 차례로 적는다 (안내선을 땅에 붙이는 데 쓴다. 첫 점은 적지 않는다).
   */
  function* fineWalk(ax, az, ah, bx, bz, rec) {
    const L = Math.sqrt((bx - ax) * (bx - ax) + (bz - az) * (bz - az));
    const n = Math.max(1, Math.ceil(L / FINE - 1e-9));
    let px = ax;
    let pz = az;
    let ph = ah;
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const x = ax + (bx - ax) * t;
      const z = az + (bz - az) * t;
      const r = resolveMove(px, pz, x, z);
      const dx = r[0] - x;
      const dz = r[1] - z;
      if (dx * dx + dz * dz > TOL2) return false;
      const h = groundHeight(x, z);
      if (Math.abs(h - ph) > maxStep) return false;
      if (rec) rec.push(x, h, z);
      px = x;
      pz = z;
      ph = h;
      if ((k & 3) === 0) yield;
    }
    return true;
  }

  // ───────────── 길 찾기 본체 (조금씩 나눠 돌 수 있게 generator) ─────────────
  function* plan(from, to, o) {
    const fx = +from[0];
    const fz = +from[1];
    const tx = +to[0];
    const tz = +to[1];
    const why = (reason) => {
      if (o.report) o.report.reason = reason;
      return null;
    };
    if (!Number.isFinite(fx) || !Number.isFinite(fz) || !Number.isFinite(tx) || !Number.isFinite(tz)) return why('bad-input');
    const maxSnap = o.maxSnap > 0 ? o.maxSnap : 16;
    const maxExpand = o.maxExpand > 0 ? o.maxExpand : MAX_EXPAND;
    const fh = groundHeight(fx, fz);
    const fs = surfaceAt(fx, fz, { d: 0, fac: 1, k: K_PATH, zone: false });
    const fromZone = fs.zone;

    // 바로 옆이면 곧장 (시작 = 도착 포함)
    const direct = Math.hypot(tx - fx, tz - fz);
    if (direct < 0.6) return finish([[fx, fz], [tx, tz]], true, 0, 0, null);
    const toFree = isFree(tx, tz);
    const ts = surfaceAt(tx, tz, { d: 0, fac: 1, k: K_PATH, zone: false });
    const th = toFree ? groundHeight(tx, tz) : 0;
    if (toFree && !ts.zone && direct <= cell * 2 && walkable(fx, fz, fh, tx, tz, th)) {
      const rec = [fx, fh, fz];
      if (yield* fineWalk(fx, fz, fh, tx, tz, rec)) return finish([[fx, fz], [tx, tz]], true, 0, direct * fs.fac, rec);
    }

    // 마지막 확인(잘게 걸어 보기)에서 떨어진 시작 칸·도착 칸은 다음 시도에서 뺀다
    const banStart = new Set();
    const banGoal = new Set();
    let total = 0;
    for (let attempt = 0; attempt < 6; attempt++) {
      // 1) 시작: 지금 자리에서 곧장 걸어갈 수 있는 가까운 칸들
      const starts = [];
      yield* ringNodes(fx, fz, 3, (i) => {
        if (banStart.has(i) || (nf[i] & ZONE && !fromZone)) return false;
        if (!walkable(fx, fz, fh, nodeX(i), nodeZ(i), nh[i])) return false;
        starts.push(i);
        return true;
      });
      if (!starts.length) return why('start-blocked'); // 지금 자리에서 한 걸음도 나갈 수 없다
      const isStart = (i) => starts.includes(i);

      // 2) 도착: 그 자리에 설 수 있으면 그 자리까지, 아니면(건물·돌·물 속) 가장 가까운 걸을 수 있는 칸까지
      let goal = -1;
      let exact = false;
      if (toFree && !ts.zone) {
        let bd2 = Infinity;
        yield* ringNodes(tx, tz, 3, (i, d) => {
          if (banGoal.has(i) || nf[i] & ZONE) return false;
          if (!walkable(nodeX(i), nodeZ(i), nh[i], tx, tz, th)) return false;
          if (d < bd2) {
            bd2 = d;
            goal = i;
          }
          return true;
        });
        if (goal >= 0) {
          exact = true;
          // 설 수는 있지만 벽으로 닫힌 곳이면 길이 없다
          if (!(yield* floodOpen(goal, isStart))) return why('goal-closed');
        }
      }
      if (goal < 0) {
        const cands = [];
        yield* ringNodes(tx, tz, Math.ceil(maxSnap / cell), (i, d) => {
          if (nf[i] & ZONE || d > maxSnap) return false;
          cands.push([d, tieOf(i), i]);
          return true;
        });
        cands.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        for (const [, , i] of cands.slice(0, 12)) {
          if (yield* floodOpen(i, isStart)) {
            goal = i;
            break;
          }
        }
        if (goal < 0) return why(cands.length ? 'goal-closed' : 'goal-blocked'); // 닫힌 곳뿐이거나, 가까이에 설 자리가 없다
      }
      const gx = exact ? tx : nodeX(goal);
      const gz = exact ? tz : nodeZ(goal);

      // 3) A* (모서리는 큐에서 꺼낼 때 검사한다: 쓰지 않을 모서리는 걸어 보지 않는다)
      const id = nextSid();
      hsize = 0;
      const heur = (i) => {
        const dx = nodeX(i) - gx;
        const dz = nodeZ(i) - gz;
        return weight * Math.sqrt(dx * dx + dz * dz);
      };
      const offer = (v, g, p) => {
        const gv = Math.fround(g);
        if (stamp[v] === id && gv >= gs[v]) return;
        stamp[v] = id;
        gs[v] = gv;
        hpush(gv + heur(v), gv, v, p);
      };
      for (const s of starts) {
        const L = Math.hypot(nodeX(s) - fx, nodeZ(s) - fz);
        offer(s, L * (1 + nfq[s] / 50), -1);
      }
      let found = false;
      let expanded = 0;
      while (hsize > 0) {
        hpop();
        const v = popN;
        const u = popP;
        const g = popG;
        if (closed[v] === id || g > gs[v]) continue;
        if (u >= 0 && !edgeOk(u, v, dirOf(u, v))) {
          // 이 길은 막혔다 → 이미 지나온 이웃들에서 다시 이어 본다
          gs[v] = Infinity;
          for (let j = 0; j < 8; j++) {
            const c = neighbor(v, j);
            if (c < 0 || c === u || closed[c] !== id) continue;
            if (nf[v] & ZONE && !(nf[c] & ZONE)) continue;
            if (edgeState(v, c, j) === 2) continue;
            offer(v, gs[c] + edgeCost(c, v), c);
          }
          yield;
          continue;
        }
        closed[v] = id;
        par[v] = u;
        if (v === goal) {
          found = true;
          break;
        }
        if (++expanded > maxExpand) break;
        const vz = nf[v] & ZONE;
        for (let k = 0; k < 8; k++) {
          const w = neighbor(v, k);
          if (w < 0 || closed[w] === id) continue;
          const fl = flagsOf(w);
          if (!(fl & FREE)) continue;
          if (fl & ZONE && !vz) continue; // 돌 조경 같은 구역에는 들어가지 않는다 (안에 있었다면 나올 수는 있다)
          if (edgeState(v, w, k) === 2) continue;
          offer(w, g + edgeCost(v, w), v);
        }
        yield;
      }
      stats.expanded += expanded;
      total += expanded;
      if (!found) return why(expanded > maxExpand ? 'too-far' : 'no-path'); // 한도까지 살폈거나, 이어진 길이 없다

      // 4) 지나온 칸을 거꾸로 따라가 선으로 만들고, 곧게 편다
      const chain = [];
      for (let i = goal; i >= 0; i = par[i]) chain.push(i);
      chain.reverse();
      const raw = [{ x: fx, z: fz, h: fh, fac: fs.fac, k: fs.k, node: -1 }];
      for (const i of chain) raw.push({ x: nodeX(i), z: nodeZ(i), h: nh[i], fac: 1 + nfq[i] / 50, k: nsq[i] / 8, node: i });
      if (exact) raw.push({ x: tx, z: tz, h: th, fac: ts.fac, k: ts.k, node: -2 });
      const line = yield* smooth(raw, fromZone);

      // 5) 마지막 확인: 다 만든 선을 잘게(0.25 m) 실제로 걸어 본다. 걸으면서 잰 높이는 안내선(땅 위 띠)에 쓴다.
      //    곧게 편 구간이 떨어지면 그 구간만 칸 길로 되돌리고, 칸과 칸 사이가 떨어지면 그 모서리를 막힌 것으로 적고 다시 찾는다.
      let retry = false;
      let j = 1;
      const rec = [fx, fh, fz];
      const corners = [0]; // rec 에서 꺾이는 점의 번호
      while (j < line.length) {
        const a = raw[line[j - 1]];
        const b = raw[line[j]];
        const mark = rec.length;
        if (yield* fineWalk(a.x, a.z, a.h, b.x, b.z, rec)) {
          corners.push(rec.length / 3 - 1);
          j++;
        } else if (line[j] - line[j - 1] > 1) {
          rec.length = mark;
          stats.unbent++;
          const back = [];
          for (let q = line[j - 1] + 1; q < line[j]; q++) back.push(q);
          line.splice(j, 0, ...back);
        } else {
          if (a.node >= 0 && b.node >= 0) edgeMark(a.node, b.node, dirOf(a.node, b.node), 2);
          else if (a.node === -1 && b.node >= 0) banStart.add(b.node);
          else if (b.node === -2 && a.node >= 0) banGoal.add(a.node);
          else return why('no-path');
          retry = true;
          stats.retries++;
          break;
        }
      }
      if (!retry) return finish(line.map((q) => [raw[q].x, raw[q].z]), exact, total, gs[goal], rec, corners);
    }
    return why('no-path');
  }

  /**
   * 안내선용 높이 자료를 줄인다: 곧은 비탈은 2 m 에 한 점, 계단·턱처럼 높이가 꺾이는 곳은 그대로 남긴다.
   * @returns {Float32Array} x, y, z 가 차례로
   */
  function thin(rec, corners) {
    const n = rec.length / 3;
    const keep = [0];
    const corner = new Set(corners);
    let a = 0;
    while (a < n - 1) {
      let b = a + 1;
      const ax = rec[a * 3];
      const ay = rec[a * 3 + 1];
      const az = rec[a * 3 + 2];
      // a 에서 얼마나 멀리까지 한 선분으로 볼 수 있는지
      while (b < n - 1 && !corner.has(b)) {
        const c = b + 1;
        const L = Math.hypot(rec[c * 3] - ax, rec[c * 3 + 2] - az);
        if (L > 2) break;
        let fits = true;
        for (let q = a + 1; q < c; q++) {
          const t = Math.hypot(rec[q * 3] - ax, rec[q * 3 + 2] - az) / (L || 1);
          if (Math.abs(ay + (rec[c * 3 + 1] - ay) * t - rec[q * 3 + 1]) > 0.03) {
            fits = false;
            break;
          }
        }
        if (!fits) break;
        b = c;
      }
      keep.push(b);
      a = b;
    }
    const out = new Float32Array(keep.length * 3);
    keep.forEach((q, i) => {
      out[i * 3] = rec[q * 3];
      out[i * 3 + 1] = rec[q * 3 + 1];
      out[i * 3 + 2] = rec[q * 3 + 2];
    });
    return out;
  }

  function finish(points, exact, expanded, cost, rec, corners) {
    let length = 0;
    for (let i = 1; i < points.length; i++) length += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    let profile;
    if (rec) profile = thin(rec, corners || [0, rec.length / 3 - 1]);
    else {
      profile = new Float32Array(points.length * 3);
      points.forEach((p, i) => {
        profile[i * 3] = p[0];
        profile[i * 3 + 1] = groundHeight(p[0], p[1]);
        profile[i * 3 + 2] = p[1];
      });
    }
    return { points, length, eta: length / speed, steps: null, exact, expanded, cost, profile };
  }

  /**
   * 곧게 펴기: 멀리 있는 점까지 곧장 걸을 수 있으면 사이 점을 뺀다. 같은 "걸어 보기" 검사를 쓰고,
   * 원래 길 위에 있던 구간은 길 밖으로 나가지 않게 한다 (지름길이 원래보다 '길 아닌 곳'을 더 지나면 버린다).
   * 턱(다리·마루 가장자리)을 스치지 않도록 양옆 0.35 m 의 높이도 함께 본다.
   * @returns {number[]} 남긴 점의 번호 (raw 의 색인)
   */
  function* smooth(raw, fromZone) {
    const n = raw.length;
    if (n <= 2) return raw.map((_, i) => i);
    // 원래 길의 누적 비용
    const cum = new Float64Array(n);
    for (let i = 1; i < n; i++) {
      const a = raw[i - 1];
      const b = raw[i];
      const L = Math.hypot(b.x - a.x, b.z - a.z);
      const s = L > 0 ? (b.h - a.h) / L : 0;
      cum[i] = cum[i - 1] + L * ((a.fac + b.fac) / 2) * slopeCost((a.k + b.k) / 2, s);
    }
    const sf = { d: 0, fac: 1, k: K_PATH, zone: false };
    /**
     * i → j 를 곧장: 걸을 수 있고, 길을 벗어나지 않고, 원래보다 비싸지 않으면 true.
     * 0.5 m 걸음마다 실제 이동 함수로 걸어 보고, 1 m 이하 간격으로 높이(가운데·양옆)와 바닥 종류를 본다.
     */
    function* shortcut(i, j, maxFac) {
      const a = raw[i];
      const b = raw[j];
      const L = Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.z - a.z) * (b.z - a.z));
      if (!(L > 0)) return true;
      const steps = Math.max(1, Math.ceil(L / SUB - 1e-9));
      const limit = (cum[j] - cum[i]) * 1.03 + 0.05;
      const seg = L / steps;
      // 옆으로 0.35 m
      const sx = (-(b.z - a.z) / L) * SIDE;
      const sz = ((b.x - a.x) / L) * SIDE;
      let px = a.x;
      let pz = a.z;
      let ph = a.h;
      let cost = 0;
      let ch = a.h; // 비탈은 칸 크기만큼 묶어서 본다 (계단의 턱 하나하나를 급경사로 세지 않게)
      let cfac = 0;
      let ck = 0;
      let crun = 0;
      let pfac = a.fac;
      let pk = a.k;
      let lastQ = 0;
      let skipped = false; // 높이를 재지 않고 지나온 걸음이 있는지 (그 자리는 px, pz)
      stats.validated++;
      for (let q = 1; q <= steps; q++) {
        const t = q / steps;
        const x = a.x + (b.x - a.x) * t;
        const z = a.z + (b.z - a.z) * t;
        const r = resolveMove(px, pz, x, z);
        const dx = r[0] - x;
        const dz = r[1] - z;
        if (dx * dx + dz * dz > TOL2) return false;
        const last = q === steps;
        if (!last && ((steps - q) & 1) === 1) {
          px = x;
          pz = z;
          skipped = true;
          continue;
        }
        const h = last ? b.h : groundHeight(x, z);
        if (Math.abs(h - ph) > maxStep) {
          // 1 m 사이에 많이 오르내린다: 가운데를 재서 한 걸음(0.5 m)마다의 차이로 다시 본다
          if (!skipped) return false;
          const hm = groundHeight(px, pz);
          if (Math.abs(hm - ph) > maxStep || Math.abs(h - hm) > maxStep) return false;
        }
        px = x;
        pz = z;
        skipped = false;
        let fac = b.fac;
        let k = b.k;
        if (!last) {
          if (Math.abs(groundHeight(x + sx, z + sz) - h) > maxStep || Math.abs(groundHeight(x - sx, z - sz) - h) > maxStep) return false;
          surfaceFast(x, z, sf);
          if (sf.zone && !fromZone) return false;
          fac = sf.fac;
          k = sf.k;
        }
        if (fac > maxFac + 0.04) return false;
        const run = seg * (q - lastQ);
        lastQ = q;
        cfac += ((pfac + fac) / 2) * run;
        ck += ((pk + k) / 2) * run;
        crun += run;
        if (crun >= cell - 1e-6 || last) {
          cost += cfac * slopeCost(ck / crun, (h - ch) / crun);
          if (cost > limit) return false;
          ch = h;
          cfac = 0;
          ck = 0;
          crun = 0;
        }
        ph = h;
        pfac = fac;
        pk = k;
        yield;
      }
      return true;
    }
    const out = [0];
    // 먼 곳부터 본다: 트인 곳에서는 한 번에 멀리 가고, 굽은 길에서는 실패가 금방 드러나 검사가 짧다
    const JUMPS = [48, 24, 12, 6, 4, 3, 2];
    const maxFacTo = (i, j) => {
      let m = raw[i].fac;
      for (let q = i + 1; q <= j; q++) if (raw[q].fac > m) m = raw[q].fac;
      return m;
    };
    let i = 0;
    while (i < n - 1) {
      let best = i + 1;
      let failed = n; // best 보다 멀리에서 실패한 가장 가까운 번호
      for (const jump of JUMPS) {
        const j = Math.min(n - 1, i + jump);
        if (j <= i + 1) continue;
        if (j >= failed) continue;
        const ok = yield* shortcut(i, j, maxFacTo(i, j));
        yield;
        if (ok) {
          best = j;
          break;
        }
        failed = j;
      }
      // best 와 그다음 실패 사이를 두 번만 더 좁혀 본다
      let lo = best;
      let hi = failed;
      for (let r = 0; r < 2 && hi - lo > 1 && hi < n; r++) {
        const mid = (lo + hi) >> 1;
        if (yield* shortcut(i, mid, maxFacTo(i, mid))) lo = mid;
        else hi = mid;
        yield;
      }
      best = lo;
      out.push(best);
      i = best;
    }
    return out;
  }

  // ───────────── 일 줄 세우기: 한 번에 하나씩, 잘게 나눠서 ─────────────
  const jobs = [];
  let running = null;
  let ticking = false;
  let again = false;
  function startNext() {
    if (running || !jobs.length) return;
    let bi = 0;
    for (let i = 1; i < jobs.length; i++) if (jobs[i].priority > jobs[bi].priority) bi = i;
    running = jobs.splice(bi, 1)[0];
    running.gen = null;
    schedule(tick, 0);
  }
  function settle(job, value) {
    stats.searches++;
    if (value) stats.found++;
    stats.lastMs = job.ms;
    stats.lastSlices = job.slices;
    stats.lastMaxSliceMs = job.maxSlice;
    if (job.maxSlice > stats.maxSliceMs) stats.maxSliceMs = job.maxSlice;
    if (value) value.stats = { ms: job.ms, slices: job.slices, maxSliceMs: job.maxSlice, expanded: value.expanded };
    running = null;
    job.resolve(value);
    startNext();
  }
  function slice() {
    const job = running;
    if (!job) return;
    if (job.signal && job.signal.aborted) {
      settle(job, null);
      return;
    }
    // 급한 일이 들어오면 하던 일은 미뤘다가 처음부터 다시 한다 (기억해 둔 검사 결과 덕분에 금방 따라온다)
    if (jobs.some((j) => j.priority > job.priority)) {
      running = null;
      jobs.push(job);
      startNext();
      return;
    }
    if (!job.gen || job.epoch !== epoch) {
      job.epoch = epoch;
      job.gen = run(job);
    }
    const t0 = now();
    let done = null;
    try {
      for (;;) {
        const r = job.gen.next();
        if (r.done) {
          done = r;
          break;
        }
        if (now() - t0 >= sliceMs) break;
      }
    } catch (err) {
      running = null;
      job.reject(err);
      startNext();
      return;
    }
    const dt = now() - t0;
    job.ms += dt;
    job.slices++;
    if (dt > job.maxSlice) job.maxSlice = dt;
    stats.slices++;
    if (dt > 8) stats.slicesOver8++;
    stats.sliceHist[dt <= 5 ? 0 : dt <= 8 ? 1 : dt <= 16 ? 2 : dt <= 50 ? 3 : 4]++;
    if (done) settle(job, done.value);
    else schedule(tick, job.gap); // 급하지 않은 일은 조각 사이를 더 띄워 화면에 시간을 준다
  }
  function tick() {
    // schedule 이 바로 부르는 함수(시험용)여도 깊이 들어가지 않게 한 겹에서 돈다
    if (ticking) {
      again = true;
      return;
    }
    ticking = true;
    do {
      again = false;
      slice();
    } while (again);
    ticking = false;
  }
  /**
   * 멀리 뻗은 길(roadLeg) 을 낀 길 찾기: 출발·도착이 그런 길 위면, 칸으로는 길의 이음점(본 구역 쪽)까지만 찾고 나머지는 길의 중심선을 따른다.
   * 둘 다 같은 길 위이거나 어느 쪽도 아니면 보통의 plan 과 같다.
   */
  function* planVia(from, to, o) {
    const fx = +from[0];
    const fz = +from[1];
    const tx = +to[0];
    const tz = +to[1];
    const a = Number.isFinite(fx) && Number.isFinite(fz) ? roadLeg(fx, fz) : null;
    const b = Number.isFinite(tx) && Number.isFinite(tz) ? roadLeg(tx, tz) : null;
    if ((!a && !b) || (a && b && a.id === b.id)) return yield* plan(from, to, o);
    const parts = [];
    // 길 위의 점까지 (길 위에 서 있으면 칸으로 찾지 않는다)
    const toward = function* (p, q) {
      if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.6) return { points: [p, q] };
      return yield* plan(p, q, o);
    };
    if (a) {
      const lead = yield* toward([fx, fz], a.end);
      if (!lead) return null;
      parts.push(lead, { points: a.points.slice().reverse() });
    }
    const mid = yield* plan(a ? a.points[0] : [fx, fz], b ? b.points[0] : [tx, tz], o);
    if (!mid) return null;
    parts.push(mid);
    let exact = mid.exact;
    if (b) {
      parts.push({ points: b.points });
      const tail = yield* toward(b.end, [tx, tz]);
      if (!tail) return null;
      parts.push(tail);
      exact = tail.exact !== false;
    }
    // 이어 붙이기: 점·높이 줄(profile)을 차례로 (이음점은 한 번만)
    const points = [];
    const prof = [];
    let expanded = 0;
    let cost = 0;
    const same = (p, q) => Math.abs(p[0] - q[0]) < 1e-6 && Math.abs(p[1] - q[1]) < 1e-6;
    for (const part of parts) {
      for (const p of part.points) if (!points.length || !same(points[points.length - 1], p)) points.push([p[0], p[1]]);
      const pr = part.profile;
      if (pr) for (let i = 0; i < pr.length; i += 3) prof.push(pr[i], pr[i + 1], pr[i + 2]);
      else for (const p of part.points) prof.push(p[0], groundHeight(p[0], p[1]), p[1]);
      expanded += part.expanded || 0;
      cost += part.cost || 0;
    }
    let length = 0;
    for (let i = 1; i < points.length; i++) length += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    const profile = [];
    for (let i = 0; i < prof.length; i += 3) {
      const n = profile.length;
      if (n && Math.abs(profile[n - 3] - prof[i]) < 1e-6 && Math.abs(profile[n - 1] - prof[i + 2]) < 1e-6) continue;
      profile.push(prof[i], prof[i + 1], prof[i + 2]);
    }
    return { points, length, eta: length / speed, steps: null, exact, expanded, cost, profile: new Float32Array(profile), road: (a || b).id };
  }
  function* run(job) {
    const route = yield* (roadLeg ? planVia(job.from, job.to, job.opts) : plan(job.from, job.to, job.opts));
    if (!route) return null;
    if (job.opts.steps !== false) route.steps = yield* buildStepsGen(route.points, { groundHeight, inWater, pathDistance });
    else route.steps = [];
    return route;
  }

  /**
   * 길 찾기. from·to: [x, z].
   * opts: { priority(클수록 먼저, 기본 0), signal({aborted}), maxSnap(도착점을 옮겨도 되는 거리, 16 m), steps(false 면 안내 문장 생략),
   *         gap(계산 조각 사이에 쉬는 시간 ms, 기본 0 — 급하지 않은 계산에 준다), maxExpand(살펴볼 칸 수 한도),
   *         report({} 를 주면 길이 없을 때 까닭을 report.reason 에 적는다: 'goal-blocked'(가까이에 설 자리 없음) · 'goal-closed'(닫힌 곳)
   *                · 'start-blocked' · 'no-path'(이어진 길 없음) · 'too-far'(한도까지 살핌) · 'bad-input') }
   * @returns {Promise<{points, length, eta, steps, exact, profile, stats} | null>}
   */
  function findRoute(from, to, opts = {}) {
    return new Promise((resolve, reject) => {
      jobs.push({ from, to, opts, priority: opts.priority || 0, gap: opts.gap > 0 ? opts.gap : 0, signal: opts.signal || null, resolve, reject, gen: null, epoch, ms: 0, slices: 0, maxSlice: 0 });
      startNext();
    });
  }
  /** 나누지 않고 한 번에 계산 (시험·측정용. 화면이 그만큼 멈춘다) */
  function findRouteSync(from, to, opts = {}) {
    if (running) running.gen = null; // 나눠 돌던 일은 같은 기억 장소를 쓰므로 처음부터 다시 하게 한다
    const t0 = now();
    const gen = run({ from, to, opts });
    let r = gen.next();
    while (!r.done) r = gen.next();
    if (r.value) r.value.stats = { ms: now() - t0, slices: 1, maxSliceMs: now() - t0, expanded: r.value.expanded };
    return r.value;
  }
  /** 충돌체·바닥·길이 바뀌었을 때: 기억해 둔 검사 결과를 버린다 */
  function invalidate() {
    epoch++;
    if (!count) return;
    for (const a of [nf, ncand, nh, nfq, nsq, ne, gs, par, stamp, closed, seen]) a.fill(0, 0, count);
    index.clear();
    count = 0;
    sid = 0;
    floodId = 0;
    stats.nodes = 0;
  }
  /** 두 점 사이를 곧장 걸을 수 있는지 (같은 검사) */
  function canWalk(ax, az, bx, bz) {
    return isFree(bx, bz) && walkable(ax, az, groundHeight(ax, az), bx, bz, groundHeight(bx, bz));
  }
  return {
    findRoute,
    findRouteSync,
    invalidate,
    canWalk,
    isFree,
    stats,
    cell,
    /** 검수용: 칸 상태를 본다 (0 모름 · 1 못 감 · 2 갈 수 있음 · 3 피하는 구역) */
    peek(x, z, evaluate = false) {
      const key = (Math.floor(x / cell) + LIMIT) * 32768 + Math.floor(z / cell) + LIMIT;
      let i = index.get(key);
      if (i === undefined) {
        if (!evaluate) return 0;
        i = cellOf(x, z);
        if (i < 0) return 1;
      }
      const fl = evaluate ? flagsOf(i) : nf[i];
      return !fl ? 0 : !(fl & FREE) ? 1 : fl & ZONE ? 3 : 2;
    },
  };
}

// ───────────────────────── 안내 문장 (갈림길·계단·다리·도착) ─────────────────────────
const ICON = { left: '↰', right: '↱', straight: '↑', 'stairs-up': '↗', 'stairs-down': '↘', bridge: '🌉', arrive: '📍' };
const SAY = {
  left: '왼쪽으로 가세요',
  right: '오른쪽으로 가세요',
  straight: '곧장 가세요',
  'stairs-up': '계단을 올라가세요',
  'stairs-down': '계단을 내려가세요',
  bridge: '다리를 건너세요',
  arrive: '목적지에 도착해요',
};
const WORD = { left: '왼쪽', right: '오른쪽', straight: '곧장' };

/** 거리 어림: 100 m 까지는 5 m, 그 위는 10 m 단위 */
export function roundDistance(m) {
  if (!(m > 0)) return 0;
  if (m < 10) return Math.max(1, Math.round(m));
  if (m < 100) return Math.round(m / 5) * 5;
  return Math.round(m / 10) * 10;
}
/** "320 m" · "1.2 km" */
export function formatDistance(m) {
  if (!(m >= 0)) return '';
  if (m < 995) return `${roundDistance(m)} m`;
  return `${(m / 1000).toFixed(1)} km`;
}
/** "1분 안쪽" · "약 3분" (초 → 글자) */
export function formatDuration(sec) {
  if (!(sec >= 0)) return '';
  if (sec < 50) return '1분 안쪽';
  return `약 ${Math.max(1, Math.round(sec / 60))}분`;
}
/**
 * 지금 화면에 보여 줄 한 줄: ahead = 그 안내 지점까지 남은 거리.
 * 예) "↱ 40 m 앞 갈림길에서 오른쪽" · "↗ 계단을 올라가세요" · "📍 곧 도착해요"
 */
export function formatStep(step, ahead) {
  if (!step) return '';
  const icon = ICON[step.kind] || '';
  const near = !(ahead >= 10);
  const dist = near ? '' : `${roundDistance(ahead)} m 앞`;
  if (step.kind === 'arrive') return near ? `${icon} 곧 도착해요` : `${icon} 목적지까지 ${roundDistance(ahead)} m`;
  if (WORD[step.kind]) {
    if (near) return `${icon} ${step.junction ? '갈림길에서 ' : ''}${SAY[step.kind]}`;
    return `${icon} ${dist}${step.junction ? ' 갈림길' : ''}에서 ${WORD[step.kind]}`;
  }
  return near ? `${icon} ${SAY[step.kind]}` : `${icon} ${dist}에서 ${SAY[step.kind]}`;
}

/** 선 위에서 처음부터 s 만큼 간 자리 → [x, z, 구간 번호] */
function pointAt(points, cum, s, hint = 0) {
  let i = hint;
  const n = points.length;
  if (s <= 0) return [points[0][0], points[0][1], 0];
  if (s >= cum[n - 1]) return [points[n - 1][0], points[n - 1][1], Math.max(0, n - 2)];
  while (i < n - 2 && cum[i + 1] < s) i++;
  while (i > 0 && cum[i] > s) i--;
  const L = cum[i + 1] - cum[i] || 1;
  const t = (s - cum[i]) / L;
  return [points[i][0] + (points[i + 1][0] - points[i][0]) * t, points[i][1] + (points[i + 1][1] - points[i][1]) * t, i];
}

/** 그 자리에서 길이 몇 갈래로 뻗는지 (반지름 6 m 고리에서 길 위인 호의 수. 가운데와 이어진 것만) */
function pathArms(pathDistance, x, z) {
  if (pathDistance(x, z) > 0.5) return 0;
  const R = 6;
  const M = 24;
  const on = [];
  for (let a = 0; a < M; a++) {
    const ang = (a / M) * Math.PI * 2;
    const sx = Math.sin(ang);
    const sz = Math.cos(ang);
    on.push(pathDistance(x + sx * R, z + sz * R) <= PATH_EDGE && pathDistance(x + sx * R * 0.5, z + sz * R * 0.5) <= 0.6);
  }
  let arms = 0;
  for (let a = 0; a < M; a++) if (on[a] && !on[(a + M - 1) % M]) arms++;
  return on.every(Boolean) ? 0 : arms;
}

function* buildStepsGen(points, world) {
  const { groundHeight, inWater = () => false, pathDistance = () => 20 } = world;
  const n = points.length;
  const cum = new Float64Array(n);
  for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  const total = cum[n - 1];
  const steps = [];
  const add = (s, kind, extra) => {
    const [x, z] = pointAt(points, cum, s);
    steps.push({ at: [x, z], dist: s, kind, ...extra });
  };
  if (total > 1) {
    // 1) 방향이 바뀌는 곳: 앞뒤 6 m 를 보고 꺾인 각을 잰다 (굽은 길의 잔 꺾임을 하나로 본다)
    const A = 6;
    const turnAt = (s) => {
      const a = pointAt(points, cum, s - A);
      const b = pointAt(points, cum, s);
      const c = pointAt(points, cum, s + A);
      const ix = b[0] - a[0];
      const iz = b[1] - a[1];
      const ox = c[0] - b[0];
      const oz = c[1] - b[1];
      if (Math.hypot(ix, iz) < 1 || Math.hypot(ox, oz) < 1) return 0;
      // 지도(북쪽이 위, 동쪽이 오른쪽)에서 오른쪽으로 꺾이면 +
      return Math.atan2(ix * oz - iz * ox, ix * ox + iz * oz);
    };
    const turns = [];
    for (let i = 1; i < n - 1; i++) {
      const s = cum[i];
      if (s < 2 || total - s < 2) continue;
      const ang = turnAt(s);
      const last = turns[turns.length - 1];
      if (last && s - last.s < 8) {
        if (Math.abs(ang) > Math.abs(last.ang)) {
          last.s = s;
          last.ang = ang;
        }
      } else turns.push({ s, ang });
    }
    yield;
    // 2) 갈림길: 길 위를 가는 동안 3 m 마다 갈래 수를 센다 (세 갈래 넘게 보이는 구간의 가운데가 갈림길)
    const forks = [];
    let hint = 0;
    for (let s = 3; s < total - 3; s += 3) {
      const p = pointAt(points, cum, s, hint);
      hint = p[2];
      const arms = pathArms(pathDistance, p[0], p[1]);
      if (arms >= 3) {
        const last = forks[forks.length - 1];
        if (last && s - last.s1 < 10) {
          last.s1 = s;
          last.s = (last.s0 + s) / 2;
          if (arms > last.arms) last.arms = arms;
        } else forks.push({ s, s0: s, s1: s, arms });
      }
      yield;
    }
    for (const t of turns) {
      const deg = (Math.abs(t.ang) * 180) / Math.PI;
      const fork = forks.find((f) => !f.used && Math.abs(f.s - t.s) < 9);
      if (fork) fork.used = true;
      if (deg >= 35 || (fork && deg >= 18)) add(t.s, t.ang > 0 ? 'right' : 'left', { junction: !!fork, angle: Math.round(deg) });
      else if (fork) add(t.s, 'straight', { junction: true, angle: Math.round(deg) });
    }
    for (const f of forks) {
      if (f.used) continue;
      const deg = (Math.abs(turnAt(f.s)) * 180) / Math.PI;
      if (deg < 18) add(f.s, 'straight', { junction: true, angle: Math.round(deg) });
    }
    yield;
    // 3) 계단: 바닥 높이가 '평평하다가 턱'을 되풀이하는 구간. 4) 다리: 양옆이 물인 구간
    const FINE_STEP = 0.125;
    const STAIR_GAP = 12; // 계단참·굽이로 끊겨도 이 안에서 다시 이어지면 한 계단으로 본다
    let stair = null; // { s0, s1, rise }
    let bridge = null;
    let prevH = groundHeight(points[0][0], points[0][1]);
    hint = 0;
    const closeStair = () => {
      // 한두 단을 스치는 것은 안내하지 않는다 (0.9 m 넘게 오르내릴 때만)
      if (stair && stair.s1 - stair.s0 >= 1.5 && Math.abs(stair.rise) >= 0.9) add(Math.max(0, stair.s0 - 0.5), stair.rise > 0 ? 'stairs-up' : 'stairs-down', { length: stair.s1 - stair.s0 });
      stair = null;
    };
    const closeBridge = () => {
      if (bridge && bridge.s1 - bridge.s0 >= 3) add(Math.max(0, bridge.s0 - 0.5), 'bridge', { length: bridge.s1 - bridge.s0 });
      bridge = null;
    };
    for (let s = 1; s <= total; s += 1) {
      const p = pointAt(points, cum, s, hint);
      hint = p[2];
      const h = groundHeight(p[0], p[1]);
      // 다리: 진행 방향의 양옆 2 m·3.5 m 가 물
      const q = pointAt(points, cum, Math.min(total, s + 0.5), hint);
      let dx = q[0] - p[0];
      let dz = q[1] - p[1];
      const dl = Math.hypot(dx, dz);
      if (dl > 1e-6) {
        dx /= dl;
        dz /= dl;
        const side = (sg) => inWater(p[0] - dz * 2 * sg, p[1] + dx * 2 * sg) || inWater(p[0] - dz * 3.5 * sg, p[1] + dx * 3.5 * sg);
        if (side(1) && side(-1)) {
          if (bridge && s - bridge.s1 <= 2) bridge.s1 = s;
          else {
            closeBridge();
            bridge = { s0: s, s1: s };
          }
        }
      }
      // 계단: 1 m 에 0.1 m 넘게 오르내리는 곳만 촘촘히 다시 본다
      if (Math.abs(h - prevH) >= 0.1) {
        let flat = 0;
        let jumps = 0;
        let moved = 0;
        let ph = prevH;
        let fh = hint;
        for (let f = s - 1 + FINE_STEP; f <= s + 1e-9; f += FINE_STEP) {
          const fp = pointAt(points, cum, f, fh);
          fh = fp[2];
          const hh = groundHeight(fp[0], fp[1]);
          const d = Math.abs(hh - ph);
          if (d < 0.012) flat++;
          else if (d >= 0.06) jumps++;
          moved += d;
          ph = hh;
        }
        // 고른 비탈이면 평평한 걸음이 거의 없다. 계단이면 걸음의 절반쯤이 평평하고 한두 번 크게 오른다
        if (flat >= 3 && jumps >= 1 && moved >= 0.1) {
          if (stair && s - stair.s1 <= STAIR_GAP && Math.sign(h - prevH) === Math.sign(stair.rise)) {
            stair.s1 = s;
            stair.rise += h - prevH;
          } else {
            closeStair();
            stair = { s0: s - 1, s1: s, rise: h - prevH };
          }
        }
      }
      if (stair && s - stair.s1 > STAIR_GAP) closeStair();
      if (bridge && s - bridge.s1 > 2) closeBridge();
      prevH = h;
      yield;
    }
    closeStair();
    closeBridge();
  }
  // 정리: 가까이 겹친 안내는 중요한 것만 (계단·다리 > 갈림길에서 꺾기 > 꺾기 > 갈림길 곧장)
  const rank = (st) => (st.kind === 'bridge' || st.kind.startsWith('stairs') ? 3 : st.kind === 'straight' ? 0 : st.junction ? 2 : 1);
  steps.sort((a, b) => a.dist - b.dist || rank(b) - rank(a));
  const out = [];
  for (const st of steps) {
    const last = out[out.length - 1];
    if (last && st.dist - last.dist < 6) {
      const feature = (x) => rank(x) === 3;
      if (feature(st) !== feature(last)) {
        // 계단·다리와 방향 안내는 둘 다 쓸모가 있다 (곧장 안내만 뺀다)
        if (st.kind === 'straight') continue;
        if (last.kind === 'straight') out.pop();
      } else if (rank(st) > rank(last)) {
        out[out.length - 1] = st;
        continue;
      } else continue;
    }
    out.push(st);
  }
  // 도착 직전(8 m 안)의 곧장 안내는 뺀다
  while (out.length && out[out.length - 1].kind === 'straight' && total - out[out.length - 1].dist < 8) out.pop();
  out.push({ at: [points[n - 1][0], points[n - 1][1]], dist: total, kind: 'arrive' });
  // 글자: 앞 안내에서 그 지점까지의 거리로 적는다 (목록용). 화면의 한 줄은 formatStep(step, 남은 거리)
  let prev = 0;
  for (const st of out) {
    st.icon = ICON[st.kind];
    st.say = SAY[st.kind];
    st.text = formatStep(st, st.dist - prev);
    prev = st.dist;
  }
  return out;
}

/** 선(points)에서 갈림길·계단·다리·도착 안내를 만든다 (한 번에 계산) */
export function buildSteps(points, world) {
  const gen = buildStepsGen(points, world);
  let r = gen.next();
  while (!r.done) r = gen.next();
  return r.value;
}

/**
 * 선 위에서 (x,z) 에 가장 가까운 자리. hint(앞서 찾은 구간 번호) 둘레부터 본다.
 * @returns {{ s: number, off: number, seg: number }} s = 처음부터 간 거리, off = 선에서 벗어난 거리
 */
export function projectOnRoute(points, cum, x, z, hint = -1) {
  const n = points.length;
  let best = Infinity;
  let bs = 0;
  let bi = 0;
  const lo = hint < 0 ? 0 : Math.max(0, hint - 3);
  const hi = hint < 0 ? n - 2 : Math.min(n - 2, hint + 6);
  const scan = (a, b) => {
    for (let i = a; i <= b; i++) {
      const ax = points[i][0];
      const az = points[i][1];
      const vx = points[i + 1][0] - ax;
      const vz = points[i + 1][1] - az;
      const L2 = vx * vx + vz * vz;
      let t = L2 > 0 ? ((x - ax) * vx + (z - az) * vz) / L2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = x - (ax + vx * t);
      const dz = z - (az + vz * t);
      const d = dx * dx + dz * dz;
      if (d < best) {
        best = d;
        bi = i;
        bs = cum[i] + Math.sqrt(L2) * t;
      }
    }
  };
  if (n < 2) return { s: 0, off: n ? Math.hypot(x - points[0][0], z - points[0][1]) : 0, seg: 0 };
  scan(lo, hi);
  // 둘레에서 멀리 벗어났으면 전체를 다시 본다 (순간이동·지름길)
  if (hint >= 0 && best > 36) scan(0, n - 2);
  return { s: bs, off: Math.sqrt(best), seg: bi };
}
/** 선의 누적 거리 */
export function cumulative(points) {
  const cum = new Float64Array(points.length);
  for (let i = 1; i < points.length; i++) cum[i] = cum[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  return cum;
}
export { pointAt as pointOnRoute };

// ───────────────────────── 기본 인스턴스 (실제 월명동 지도) ─────────────────────────
const boxOf = (P, pad = 0) => {
  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  for (const [x, z] of P) {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (z < z0) z0 = z;
    if (z > z1) z1 = z;
  }
  return { x0: x0 - pad, x1: x1 + pad, z0: z0 - pad, z1: z1 + pad };
};
const inBox = (b, x, z) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1;
const isPoly = (P) => Array.isArray(P) && P.length >= 3;
const hasPoly = typeof mapData.inPoly === 'function';
const OPEN_AREAS = hasPoly
  ? [
      ...[mapData.PLAZA_POLY, mapData.LAWN_POLY].filter(isPoly).map((poly) => ({ poly, box: boxOf(poly), cafe: false })),
      ...(Array.isArray(mapData.CLEARINGS) ? mapData.CLEARINGS : []).filter((c) => c && isPoly(c.poly)).map((c, i) => ({ poly: c.poly, box: boxOf(c.poly), cafe: i === 0 })),
    ]
  : [];
/** 길이 아니어도 걷기 좋은 트인 곳: 운동장·잔디밭·포장 마당 (map.js 의 plaza·lawn·CLEARINGS) */
export function openGround(x, z) {
  for (const a of OPEN_AREAS) {
    if (!inBox(a.box, x, z) || !mapData.inPoly(a.poly, x, z)) continue;
    // 월명호 남쪽 포장 마당은 청산관 뒤 돌 화단 쪽을 뺀다 (map.js clearingAt 과 같은 규칙)
    if (a.cafe && typeof mapData.cafeBank === 'function' && mapData.cafeBank(x, z) > 0) continue;
    return true;
  }
  return false;
}
const TERRACE_LIST = Array.isArray(mapData.TERRACES) && typeof mapData.inTerrace === 'function' ? mapData.TERRACES : [];
const depthOf = (t) => (typeof mapData.terraceDepth === 'function' ? mapData.terraceDepth(t) : (t.depth ?? 1.2 + (t.tiers || 0) * 2.4 + 1));
const plazaBox = isPoly(mapData.PLAZA_POLY) ? boxOf(mapData.PLAZA_POLY) : { x0: 0, x1: 0, z0: 0, z1: 0 };
// 돌 축대(TERRACES)가 있을 수 있는 범위: 띠 다각형이 있는 것은 그 둘레, 없는 것(기도동산 비탈)은 운동장 가장자리 밖
const TERRACE_BOXES = TERRACE_LIST.map((t) => (t.band ? boxOf(t.band, 1) : { x0: t.x0 - 3, x1: t.x1 + 3, z0: plazaBox.z0 - depthOf(t) - 15, z1: plazaBox.z1 + depthOf(t) + 15 }));
/**
 * 지나가지 않을 곳: 돌을 층층이 쌓은 조경(야심작·북편돌조경·기도동산 비탈), 성령폭포 수석 언덕, 기도동산 계단 양옆의 돌 정원.
 * 물리로는 걸어 들어갈 수 있지만 돌 속에 잠기므로(분석 COL-08) 길 안내는 이곳을 지나지 않는다. 길 위(계단·산책로)는 빼고 본다.
 */
export function rockGarden(x, z) {
  let zone = false;
  for (const b of TERRACE_BOXES) {
    if (inBox(b, x, z)) {
      zone = mapData.inTerrace(x, z);
      break;
    }
  }
  if (!zone && typeof mapData.onSpiritBank === 'function') zone = mapData.onSpiritBank(x, z);
  if (!zone && typeof stairData.nearStair === 'function') {
    // 계단 양옆 (계단의 맨 아래·맨 위 들머리는 막지 않는다)
    const st = stairData.nearStair(x, z);
    const half = stairData.STAIR_HALF_WIDTH || 1.42;
    zone = !!st && st.distance > half + 0.3 && st.distance < 4.8 && st.s > 1.5 && st.s < (stairData.PRAYER_LENGTH || Infinity) - 1.5;
  }
  // 그 안이라도 따로 놓은 바닥(계단·마루) 위는 걷는 곳이다
  return zone && !(typeof mapData.terrainHeight === 'function' && mapGroundHeight(x, z) - mapData.terrainHeight(x, z) > 0.02);
}

/**
 * 본 구역 밖으로 멀리 뻗은 길 (지금은 성령길 서쪽 약 800 m): 길을 넣기 전에도 걸을 수 있던 곳(BEFORE_TRAILS.inWorld)을 마지막으로 벗어난 뒤
 * ROAD_LEG_MIN 넘게 숲 속을 혼자 가는 길. 그 구간의 길 안내는 길의 중심선이다 — 통로(폭 30 m) 밖은 걸을 수 없으므로 다른 길이 없다.
 * 2 m 칸으로 뒤지면 숲까지 넓게 살펴 데스크톱에서도 3~4초(휴대폰은 그 몇 배) 걸렸다 (독립 검토 2026-11-30, 08-nav-timing).
 * 길의 이음점은 본 구역을 벗어나는 자리에서 10 m 안쪽, 이음점에서 ROAD_LEG_NEAR 안의 점은 칸으로 찾는다.
 */
const ROAD_LEG_MIN = 150;
const ROAD_LEG_NEAR = 40;
export function makeRoadLegs(trails = TRAILS, inOldWorld = mapData.BEFORE_TRAILS && mapData.BEFORE_TRAILS.inWorld) {
  if (typeof inOldWorld !== 'function' || !Array.isArray(trails)) return null;
  const legs = [];
  for (const t of trails) {
    if (t.ramp) continue;
    let last = -1;
    for (let s = t.length; s >= 0; s -= 1) {
      const p = trailAt(t, s);
      if (inOldWorld(p.x, p.z)) {
        last = s;
        break;
      }
    }
    if (last < 0 || t.length - last < ROAD_LEG_MIN) continue;
    legs.push({ trail: t, anchor: Math.max(0, last - 10) });
  }
  if (!legs.length) return null;
  const roadLeg = (x, z) => {
    const near = nearTrail(x, z, TRAIL_CORRIDOR);
    const leg = near && legs.find((l) => l.trail === near.trail);
    if (!leg || near.s < leg.anchor + ROAD_LEG_NEAR) return null;
    const a = trailAt(leg.trail, leg.anchor);
    const points = [[a.x, a.z]];
    for (const p of leg.trail.pts) if (p.s > leg.anchor + 0.5 && p.s < near.s - 0.5) points.push([p.x, p.z]);
    const e = trailAt(leg.trail, near.s);
    points.push([e.x, e.z]);
    return { id: leg.trail.id, points, end: [e.x, e.z] };
  };
  roadLeg.legs = legs.map((l) => ({ id: l.trail.id, anchor: l.anchor }));
  return roadLeg;
}

let defaultNav = null;
let defaultSig = '';
/** 충돌체·바닥·길의 개수 (장면을 더 지어 늘어나면 기억해 둔 검사 결과를 버린다) */
const worldSignature = () => `${mapData.colliders ? mapData.colliders.length : 0}:${mapData.floors ? mapData.floors.length : 0}:${mapData.PATHS ? mapData.PATHS.length : 0}`;
/** 실제 지도용 길 찾기 도구 (처음 부를 때 만든다. 브라우저에서는 3D 장면을 지은 뒤에 불러야 충돌체가 다 들어 있다) */
export function getNav() {
  if (!defaultNav) {
    defaultNav = createNav({
      groundHeight: mapGroundHeight,
      resolveMove: mapResolveMove,
      inWater: mapInWater,
      inWorld: mapInWorld,
      pathDistance: mapPathDistance,
      open: openGround,
      avoid: rockGarden,
      roadLeg: makeRoadLegs(),
      cell: 2,
    });
    defaultSig = worldSignature();
  } else {
    const sig = worldSignature();
    if (sig !== defaultSig) {
      defaultSig = sig;
      defaultNav.invalidate();
    }
  }
  return defaultNav;
}
/** 기본 인스턴스로 길 찾기: findRoute([x, z], [x, z]) → Promise<route | null> */
export function findRoute(from, to, opts) {
  return getNav().findRoute(from, to, opts);
}
/** 지도(충돌체·바닥)가 바뀌었을 때 */
export function invalidateNav() {
  if (defaultNav) defaultNav.invalidate();
}
