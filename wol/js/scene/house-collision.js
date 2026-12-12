// 성자 사랑의 집의 충돌 자료 — three.js 를 쓰지 않는다 (node --test 로 브라우저 없이 시험한다: test/collision.test.js).
//
// 보이는 메시(scene/house.js)와 같은 평면(scene/house-plan.js)에서 바닥·벽·기둥을 등록한다.
//   바닥  = 보이는 기단 판의 외곽선 그대로 (다각형 바닥)
//   둘레 벽 = 그 외곽선 위. 앞 계단이 닿는 곧은 앞선만 비운다
//   계단  = 단마다 바닥, 옆벽 선에 벽 (계단 옆으로 떨어지거나 옆에서 올라타지 못한다)
//   기둥  = 회랑 26개 전부
// 규칙은 docs/dev/CONTRACTS.md 2.1 에 있다.
import { addCollider, addFloor, addWall, terrainHeight } from '../map.js';

/** 틀 기준 좌표(u: 길이 방향, v: 앞쪽) → 세계 좌표 [x, z] */
export function frameToWorld(fr, u, v) {
  const c = Math.cos(fr.yaw);
  const s = Math.sin(fr.yaw);
  return [fr.x + c * u + s * v, fr.z - s * u + c * v];
}
/** 세계 좌표 → 틀 기준 좌표 [u, v] */
export function worldToFrame(fr, x, z) {
  const c = Math.cos(fr.yaw);
  const s = Math.sin(fr.yaw);
  const dx = x - fr.x;
  const dz = z - fr.z;
  return [dx * c - dz * s, dx * s + dz * c];
}

export const HOUSE_COLLISION = {
  rimR: 0.5, // 기단 둘레 벽 (난간이 없는 가장자리에서 한 걸음 안쪽에 선다)
  stairSideR: 0.2, // 계단 옆벽
  coreR: 0.6, // 유리 본체
  columnR: 0.7, // 회랑 기둥 (기둥받침 포함)
  headroom: 1.8, // 차양 밑에서 설 수 있는 가장 낮은 천장 높이
};

/**
 * @param {{x:number, z:number, yaw:number, y:number}} fr 집의 틀 (map.js HOUSE)
 * @param {ReturnType<import('./house-plan.js').housePlan>} plan
 * @returns 등록한 것의 요약 (시험·검수용)
 */
export function registerHouseCollision(fr, plan) {
  const C = HOUSE_COLLISION;
  const W = (u, v) => frameToWorld(fr, u, v);
  const wall = (a, b, r) => {
    const [x0, z0] = W(a[0], a[1]);
    const [x1, z1] = W(b[0], b[1]);
    addWall(x0, z0, x1, z1, r);
  };
  const top = fr.y + plan.podH;
  const { stairs, terrace } = plan;

  // ── 바닥: 기단 윗면. 보이는 기단 몸통의 외곽선을 그대로 쓴다 (예전에는 그보다 작은 직사각형이라 가장자리에서 빠졌다)
  const outline = plan.podium.map(([u, v]) => W(u, v));
  const floor = addFloor({ poly: outline, y: top });

  // ── 둘레 벽: 외곽선의 변마다. 계단 폭 안의 곧은 앞선(podiumGate)만 비운다.
  // 벽은 작은 원을 줄지어 놓은 것이고 map.js pushOut 은 먼저 놓인 원부터 밀어낸다. 그래서 벽을 똑바로 밀면
  // 원을 놓은 순서 쪽으로 미끄러진다. 계단 꼭대기 둘레는 그 순서를 정해 둔다:
  //   · 꼭대기 옆의 꺾인 벽을 맨 먼저, 계단 선에서 기단 안쪽으로   · 둥근 앞 벽은 계단 쪽으로   · 계단 옆벽은 아래에서 위로
  // → 계단 꼭대기에서 옆으로 걷다 벽에 닿으면 계단 아래로 떠밀리지 않고 기단 위로 돌아 나간다.
  const n = plan.podium.length;
  const gate = plan.podiumGate;
  const jogs = [(gate + n - 1) % n, (gate + 1) % n]; // 곧은 앞선 양옆의 꺾인 변
  const edges = [...jogs];
  for (let i = 0; i < n; i++) if (i !== gate && !jogs.includes(i)) edges.push(i);
  for (const i of edges) {
    let a = plan.podium[i];
    let b = plan.podium[(i + 1) % n];
    const front = i >= 2 && i <= n - 2; // 앞 오른쪽 모서리(2)부터 앞 왼쪽 모서리(n-1)까지의 변
    if (front && (a[0] === b[0] ? a[1] < b[1] : Math.abs(a[0]) < Math.abs(b[0]))) [a, b] = [b, a];
    wall(a, b, C.rimR);
  }

  // ── 앞 계단: 한 칸씩 걸어 오르도록 단마다 바닥
  // 맨 윗단과 기단 바닥이 맞닿는 선에 빈 줄이 생기지 않도록 둘에 걸친 띠를 하나 둔다 (셋 다 같은 높이)
  const seam = W(0, stairs.top - 0.14);
  addFloor({ x: seam[0], z: seam[1], yaw: fr.yaw, hw: stairs.half, hd: 0.16, y: top });
  for (let i = 0; i < stairs.steps; i++) {
    const [sx, sz] = W(0, stairs.stepV(i));
    addFloor({ x: sx, z: sz, yaw: fr.yaw, hw: stairs.half, hd: stairs.tread / 2 + 0.002, y: fr.y + stairs.stepTop(i) });
  }
  // 계단 옆벽: 맨 아랫단부터 꼭대기까지 (난간·옆벽을 지나 옆으로 떨어지지 않고, 옆 땅에서 계단으로 솟아오르지 않는다).
  // 아래에서 위로 놓는다 — 옆벽을 밀면 아래가 아니라 위(기단 쪽)로 미끄러진다.
  for (const s of [-1, 1]) wall([s * stairs.sideU, stairs.bottom], [s * stairs.sideU, stairs.back], C.stairSideR);

  // ── 회랑 기둥 26개 (앞줄만이 아니라 뒷줄·양옆까지)
  for (const [u, v] of plan.columns) {
    const [x, z] = W(u, v);
    addCollider(x, z, C.columnR);
  }

  // ── 유리 본체는 들어갈 수 없다 (회랑과 기단 위는 걸을 수 있다)
  const { coreHalf, coreBack, coreFront } = plan;
  const core = [];
  for (let i = 0; i <= 12; i++) {
    const u = -coreHalf + (2 * coreHalf * i) / 12;
    core.push([u, coreFront(u)]);
  }
  for (let i = 0; i < core.length - 1; i++) wall(core[i], core[i + 1], C.coreR);
  wall([-coreHalf, -coreBack], [coreHalf, -coreBack], C.coreR);
  wall([-coreHalf, -coreBack], core[0], C.coreR);
  wall([coreHalf, -coreBack], core[core.length - 1], C.coreR);

  // ── 남쪽 차양(테라스): 밑이 열려 있어 땅에서 그 아래를 걸어 지나간다.
  // 충돌은 한 자리에 높이 하나뿐이라 윗면을 바닥으로 등록하면 밑으로 지나던 사람이 4.4m 솟는다.
  // 그래서 윗면은 걷는 곳으로 두지 않고(기단 남쪽 끝 벽이 보이는 가장자리에서 막는다) 받침 기둥만 막는다.
  for (const [u, v] of terrace.columns) {
    const [x, z] = W(u, v);
    addCollider(x, z, terrace.columnR);
  }
  // 차양 밑 뒤쪽은 비탈이 차양 밑면 가까이 올라온다. 천장이 키보다 낮은 곳은 설 수 없다
  // (막지 않으면 몸이 차양 판을 뚫고 테라스 위로 올라와 보인다). 지형 높이로 구하므로 화질과 상관없이 같다.
  const under = fr.y + plan.podH - terrace.thick;
  const lowHeadroom = [];
  const S = 0.3;
  for (let u = terrace.railInner + S / 2; u < terrace.u1; u += S) {
    for (let v = terrace.v0 + S / 2; v < terrace.v1; v += S) {
      const [x, z] = W(u, v);
      if (under - terrainHeight(x, z) >= C.headroom) continue;
      addCollider(x, z, 0.25);
      lowHeadroom.push([u, v]);
    }
  }

  return { floor, outline, top, lowHeadroom };
}
