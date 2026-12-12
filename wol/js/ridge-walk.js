import { TRAIL_BY_ID, nearTrail } from './trails-data.js';

// 산책길·작품 안내도(1374 × 862)는 약도다. 이 변환은 논골의 연속된 두 갈림길 사이에만 쓴다.
// 회색 길이 서쪽으로 갈라지는 곳과 남동쪽 굽이에서 OSM 보행로가 정확히 만난다.
const upperFork = [-196.1, -329.2],
  lowerFork = [-174, -290.7];
const du = 512 - 470,
  dv = 278 - 212;
const dx = lowerFork[0] - upperFork[0],
  dz = lowerFork[1] - upperFork[1];
const a = (du * dx + dv * dz) / (du * du + dv * dv);
const b = (du * dz - dv * dx) / (du * du + dv * dv);
function nonggolPoint(u, v) {
  return [upperFork[0] + a * (u - 470) - b * (v - 212), upperFork[1] + b * (u - 470) + a * (v - 212)];
}
export const NONGGOL = nonggolPoint(473, 194);
// 성령길에서 논골정자로 들어서는 갈림 (네이버 지도의 갈림, 정자에서 4m). 정자 터와 길이 여기서 같은 높이로 만난다.
export const NONGGOL_FORK = [-193.1, -335];
export const RHINO = nonggolPoint(536, 226);
export const RHINO_VIEW = nonggolPoint(524, 230);
// 밝은색 산길. 아래쪽은 전망대 갈림길의 동쪽, 위쪽은 논골정자 너머 기존 산길과 접한다.
export const NONGGOL_PATH = [
  [-172.3, -353.6],
  nonggolPoint(507, 179),
  nonggolPoint(508, 197),
  nonggolPoint(516, 216),
  RHINO_VIEW,
  nonggolPoint(535, 253),
  [-152.4, -292],
];
// 서북쪽 쉼터누각은 논골정자와 다른 갈림길에 있다. OSM 경계 밖으로 나가는 산책로 구간.
export const SHELTER = [-350.3, -360.5];
// 능선 구간은 성령길(아스팔트)이다: 길을 따라오다가 쉼터누각 갈림의 곁가지로 들어서 오솔길로 내려간다.
// (성령길을 넣기 전에는 같은 자리의 OSM 오솔길 꼭짓점 (−310.2, −347.2)…(−374.7, −350.2) 을 썼다.)
const ridgeRoad = TRAIL_BY_ID.seongryeong,
  shelterFork = TRAIL_BY_ID['seongryeong-shelter'];
const ridgeStart = nearTrail(-310.2, -347.2, 12, ridgeRoad).s;
/** 곁가지(아스팔트)가 끝난 뒤 쉼터누각까지의 오솔길 (지도에 흙빛으로 긋는 부분) */
export const SHELTER_FOOTPATH = [
  shelterFork.line.at(-1), // 오솔길 들머리 (−374.7, −350.2)
  [-374, -354.8],
  [-370.6, -360.3],
  [-352.8, -364.9],
  SHELTER,
];
export const SHELTER_APPROACH = [
  ...ridgeRoad.pts.filter((p) => p.s >= ridgeStart && p.s <= shelterFork.joins.s).map((p) => [p.x, p.z]),
  ...shelterFork.line.slice(0, -1), // 굽이 꼭짓점 → 갈림
  ...SHELTER_FOOTPATH,
];
export function onShelterTrail(x, z) {
  if (x < -382 || x > -302 || z < -374 || z > -338) return false;
  return SHELTER_APPROACH.slice(1).some(([bx, bz], i) => {
    const [ax, az] = SHELTER_APPROACH[i],
      dx = bx - ax,
      dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    return (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2 < 7 ** 2;
  });
}
