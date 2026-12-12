// 성자 사랑의 집의 평면 — 숫자와 함수뿐이다 (three.js 를 쓰지 않는다).
//
// 보이는 메시(scene/house.js)와 충돌 자료(scene/house-collision.js)가 **이 한 곳의 값**을 같이 쓴다.
// 그래서 눈에 보이는 기단 판의 외곽선과 충돌 바닥의 외곽선이 어긋날 수 없다 (docs/dev/CONTRACTS.md 2.1).
// 치수를 바꿀 때는 여기만 고친다. house.js 나 house-collision.js 에 같은 숫자를 다시 적지 않는다.
//
// 좌표: 집의 틀. u = 건물 길이 방향, v = 앞쪽(월명호 쪽)이 +, 원점 = 건물 중심.
//       높이는 기단 밑(= map.js HOUSE.y)에서 잰다. 세계 좌표로는 house-collision.js 의 frameToWorld.

/** 둥근 앞선을 나누는 수 */
export const SLAB_SAMPLES = 24;

/**
 * 앞이 둥글고(v = front(u)) 뒤가 곧은(v = -back) 판의 외곽선. 시계 반대 방향, 첫 점을 되풀이하지 않는다.
 * flat = { half, v } 를 주면 |u| ≤ half 에서는 앞선이 곧은 선 v 가 되고, 꺾이는 자리(u = ±half)에 점을 넣는다.
 * @returns {[number, number][]} [u, v] 점들: 뒤 왼쪽 → 뒤 오른쪽 → 앞 오른쪽 … 앞 왼쪽
 */
export function slabOutline(halfL, back, front, flat = null) {
  const pts = [[-halfL, -back], [halfL, -back]];
  let gateOpen = false;
  for (let i = 0; i <= SLAB_SAMPLES; i++) {
    const u = halfL - (2 * halfL * i) / SLAB_SAMPLES;
    if (flat && Math.abs(u) <= flat.half) {
      if (!gateOpen) {
        // 곡선 → 곧은 선으로 꺾이는 곳 (계단 옆벽 바깥면 바로 뒤)
        pts.push([flat.half, front(flat.half)], [flat.half, flat.v], [-flat.half, flat.v], [-flat.half, front(-flat.half)]);
        gateOpen = true;
      }
      continue;
    }
    pts.push([u, front(u)]);
  }
  return pts;
}

/**
 * @param {number} L 길이 (m)
 * @param {number} D 깊이 (m)
 */
export function housePlan(L, D) {
  const halfL = L / 2;
  const halfD = D / 2;
  const bulge = 2.4; // 정면이 월명호 쪽으로 볼록한 정도
  // 회랑 기둥 줄 (앞은 볼록한 곡선)
  const colHalf = halfL - 1.2;
  const colBack = halfD - 1.2;
  const colFront = (u) => halfD - 1.2 - bulge * (u / colHalf) ** 2;
  // 유리 본체
  const coreHalf = colHalf - 3.2;
  const coreBack = colBack - 3.2;
  const coreFront = (u) => colFront(u) - 3.2;

  // ── 기단 (연못 쪽에서 보면 한 층 높이)
  const podH = 4.4;
  const podHalf = halfL + 1.5; // 몸통의 양 끝
  const podBack = halfD + 1.5; // 몸통의 뒤
  const podOut = 3.4; // 기둥 줄에서 몸통 앞면까지
  const capThick = 0.35; // 덮개판 두께
  const bodyTop = podH - capThick; // 몸통은 덮개판 밑까지만 올린다 → 기단 윗면(podH)은 덮개판 한 장뿐
  const capOver = 0.2; // 덮개판이 몸통보다 내민 폭

  // ── 앞 계단: 연못 둘레길에서 회랑까지
  const steps = 24;
  const rise = podH / steps;
  const tread = 0.35;
  const top = colFront(0) + podOut; // 맨 윗단이 시작하는 선 (기단 앞선의 한가운데)
  const lap = 0.003; // 디딤판끼리 겹치는 여유 (판 깊이 = tread + 2·lap)
  const half = 9; // 디딤판의 반폭
  const sideU = half + 0.1; // 옆벽의 가운데 선
  const sideW = 0.31; // 옆벽 두께
  const sideOut = sideU + sideW / 2 + 0.005; // 기단 앞선이 곧은 구간의 끝: 옆벽 바깥면 바로 바깥
  const stairs = {
    steps,
    rise,
    tread,
    top,
    lap,
    back: top - lap, // 맨 윗단 디딤판의 뒷면 = 기단 앞면 (계단 폭 안)
    bottom: top + steps * tread, // 맨 아랫단의 앞 끝
    half,
    sideU,
    sideW,
    sideOut,
    railU: 8.78, // 난간 손잡이
    /** i 번째 단(0 = 맨 위)의 윗면 높이 */
    stepTop: (i) => podH - i * rise,
    /** i 번째 단의 가운데 선 */
    stepV: (i) => top + (i + 0.5) * tread,
  };
  // 계단 폭 안에서는 기단 앞선이 곧다 (맨 윗단 뒷면과 맞닿아 틈이 없다). 그 밖은 기둥 줄을 따라 둥글다.
  const flat = { half: sideOut, v: stairs.back };
  const podCurve = (u) => colFront(u) + podOut;
  const capCurve = (u) => colFront(u) + podOut + capOver;
  const podFront = (u) => (Math.abs(u) <= sideOut ? stairs.back : podCurve(u));
  const capFront = (u) => (Math.abs(u) <= sideOut ? stairs.back : capCurve(u));
  /** 기단 몸통의 외곽선 = 걸어다니는 바닥의 외곽선 = 둘레 벽이 서는 선 */
  const podium = slabOutline(podHalf, podBack, podCurve, flat);
  /** 덮개판(기단 윗면)의 외곽선: 몸통보다 capOver 넓고, 계단 폭 안에서는 내밀지 않는다 */
  const cap = slabOutline(podHalf + capOver, podBack + capOver, capCurve, flat);

  // ── 회랑 기둥 26개: 앞줄 10 · 뒷줄 10 · 양옆 3 + 3
  const columnR = 0.62;
  const columns = [];
  for (let i = 0; i < 10; i++) {
    const u = -colHalf + (2 * colHalf * i) / 9;
    columns.push([u, colFront(u)]);
  }
  for (let i = 0; i < 10; i++) columns.push([-colHalf + (2 * colHalf * i) / 9, -colBack]);
  for (const sx of [-1, 1]) {
    for (let i = 1; i < 4; i++) columns.push([sx * colHalf, -colBack + ((colFront(sx * colHalf) + colBack) * i) / 4]);
  }

  // ── 남쪽 차양 겸 테라스: 윗면이 기단 윗면과 같은 높이, 세 변에 난간, 작은 행사 천막 둘.
  //    밑은 기둥 사이로 열려 있어 땅에서 그 아래를 걸어 지나간다 (그래서 윗면에는 충돌 바닥을 두지 않는다 — house-collision.js)
  const canopyWidth = 5.6; // 난간이 두른 폭 (기단 쪽 0.3m 는 기단 위에 걸친다)
  const canopyDepth = 13;
  const canopyV = 2.5;
  const railInner = halfL + 1.4; // 난간이 기단 쪽으로 닿는 곳 (기단 가장자리 위)
  const tentU = railInner + canopyWidth / 2; // 차양 폭의 가운데
  const terraceOuter = tentU + canopyWidth / 2;
  const terrace = {
    u0: podHalf + capOver, // 윗면은 덮개판 끝에서 시작한다 (같은 높이의 두 면이 겹치지 않게)
    u1: terraceOuter,
    v0: canopyV - canopyDepth / 2,
    v1: canopyV + canopyDepth / 2,
    thick: 0.58,
    width: canopyWidth,
    depth: canopyDepth,
    centerU: tentU,
    centerV: canopyV,
    railInner,
    /** 차양을 받치는 기둥 (테라스 아래, 땅에 서 있다) */
    columns: [-5, 5].map((dv) => [terraceOuter - 0.76, canopyV + dv]),
    columnR: 0.43,
    /** 행사 천막: 가운데 [u, v], 지붕 색 */
    tents: [
      { u: tentU, v: -1.1, tint: '#3c6baf' },
      { u: tentU, v: 4.0, tint: '#f2f1e9' },
    ],
    tentHalf: 1.97, // 천막 기둥이 가운데에서 떨어진 거리
  };

  /** 기단 둘레 벽에서 비워 두는 변: podium[podiumGate] → podium[podiumGate + 1] (계단 폭 안의 곧은 앞선) */
  const podiumGate = podium.findIndex((p, i) => p[1] === stairs.back && podium[(i + 1) % podium.length][1] === stairs.back);

  return {
    L, D, halfL, halfD, bulge,
    colHalf, colBack, colFront,
    coreHalf, coreBack, coreFront,
    podH, bodyTop, podHalf, podBack, podOut, capThick, capOver,
    podFront, capFront, podium, cap,
    podiumGate, stairs, columns, columnR, terrace,
  };
}
