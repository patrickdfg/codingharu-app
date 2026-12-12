// 월명동길 갈림길부터 월명호 동쪽 길까지. 단위 m, x는 동쪽, z는 남쪽.
// 사진 번호는 KakaoTalk_20261123_104259371의 접미사(00은 접미사 없음).
// 지도 핀의 상대 간격을 갈림길·월명호 남단에 맞춘 근사 위치다.
export const ROAD_FORK = [162.5, 274.5];
export const LAKE_TRACK_JOIN = [25.3, 16.4];
const controls = [
  ROAD_FORK,
  [160.8, 269, 0],
  [157.8, 259.5, 1],
  [154.3, 246, 2], // 안내소 앞 → 옆문과 화단
  [151.6, 233.5, 3],
  [147.5, 223, 4],
  [143.3, 214, 5], // 돌정원, 전신주, 배수구
  [139, 205.5, 6],
  [134.8, 197.8, 7],
  [131.1, 191.5, 8],
  [126.3, 184.5, 9],
  [120.8, 177.6, 10], // 왼쪽으로 휘는 숲길
  [108.2, 166.8],
  [95.4, 160.3, 11],
  [78.1, 158.8, 12],
  [61.4, 158.5, 13],
  [52.5, 157],
  [47.3, 153.7],
  [43.8, 146.4, 14], // 왼쪽 작업 마당을 지나 북쪽 직선으로
  [28.1, 99],
  [26.5, 90],
  [26.1, 73, 15],
  [25.9, 62.8, 16],
  [25.7, 51.8, 17],
  [25.5, 38],
  LAKE_TRACK_JOIN, // 마지막 촬영점에서 기존 호숫길로 연결
];
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export const blend = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// 촬영점을 통과하는 접선 연속 곡선을 보행·포장·지도에 공통으로 쓴다.
const direction = (a, b) => {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
};
const tangents = controls.map((p, i) => {
  if (i === 0) return direction(p, controls[1]);
  if (i === controls.length - 1) return direction(controls[i - 1], p);
  const a = direction(controls[i - 1], p);
  const b = direction(p, controls[i + 1]);
  return direction([0, 0], [a[0] + b[0], a[1] + b[1]]);
});
const line = [];
export const PHOTO_STATIONS = [];
let length = 0;
for (let i = 1; i < controls.length; i++) {
  const a = controls[i - 1],
    b = controls[i];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const count = Math.ceil(len / 2);
  for (let j = i === 1 ? 0 : 1; j <= count; j++) {
    const t = j / count,
      u = 1 - t;
    const coord = (k) => u * u * (1 + 2 * t) * a[k] + t * t * (3 - 2 * t) * b[k] + len * t * u * (u * tangents[i - 1][k] - t * tangents[i][k]);
    const x = coord(0),
      z = coord(1);
    const prev = line[line.length - 1];
    if (prev) length += Math.hypot(x - prev.x, z - prev.z);
    line.push({ x, z, s: length });
  }
  if (b.length === 3) PHOTO_STATIONS[b[2]] = length;
}
export const APPROACH_LENGTH = length;
export const APPROACH_POINTS = line.map(({ x, z }) => [x, z]);
for (let i = 0; i < line.length; i++) {
  const [tx, tz] = direction(APPROACH_POINTS[Math.max(0, i - 1)], APPROACH_POINTS[Math.min(line.length - 1, i + 1)]);
  line[i].nx = -tz;
  line[i].nz = tx;
}

/** s = 갈림길에서 올라온 거리, side = 오르는 사람의 오른쪽으로 떨어진 거리. */
export function approachAt(s, side = 0) {
  s = clamp(s, 0, length);
  let lo = 0,
    hi = line.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (s < line[m].s) hi = m;
    else lo = m;
  }
  const a = line[lo],
    b = line[hi],
    t = (s - a.s) / (b.s - a.s);
  const nx = a.nx + t * (b.nx - a.nx),
    nz = a.nz + t * (b.nz - a.nz);
  return { x: a.x + t * (b.x - a.x) + side * nx, z: a.z + t * (b.z - a.z) + side * nz, nx, nz };
}

// 지형 격자와 이동 루프는 주변 선분만 검사한다.
const CELL = 24,
  REACH = 40;
const cells = new Map();
for (let i = 1; i < line.length; i++) {
  const a = line[i - 1],
    b = line[i];
  for (let x = Math.floor((Math.min(a.x, b.x) - REACH) / CELL); x <= Math.floor((Math.max(a.x, b.x) + REACH) / CELL); x++) {
    for (let z = Math.floor((Math.min(a.z, b.z) - REACH) / CELL); z <= Math.floor((Math.max(a.z, b.z) + REACH) / CELL); z++) {
      const key = x * 8192 + z;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(i);
    }
  }
}
export function nearApproach(x, z) {
  const segs = cells.get(Math.floor(x / CELL) * 8192 + Math.floor(z / CELL));
  if (!segs) return null;
  let best = REACH ** 2,
    index = 0,
    frac = 0;
  for (const i of segs) {
    const a = line[i - 1],
      b = line[i];
    const dx = b.x - a.x,
      dz = b.z - a.z;
    const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
    const ex = x - (a.x + t * dx),
      ez = z - (a.z + t * dz);
    const d2 = ex * ex + ez * ez;
    if (d2 < best) {
      best = d2;
      index = i;
      frac = t;
    }
  }
  if (!index) return null;
  const a = line[index - 1],
    b = line[index];
  const side = ((x - a.x) * (a.z - b.z) + (z - a.z) * (b.x - a.x)) / (b.s - a.s);
  return { s: a.s + frac * (b.s - a.s), side, distance: Math.sqrt(best) };
}

/** 집 앞까지 남은 오르막. 도로를 벗어나거나 도착점에 가까워지면 명소로 직접 안내한다. */
export function uphillGuideEnd(from, target) {
  if (target?.id !== 'house' || !from || from.distance >= 12) return null;
  const end = nearApproach(target.x, target.z);
  return end && from.s < end.s - 10 ? end : null;
}

export const roadHalfWidth = (s) =>
  2.55 + 0.65 * (1 - blend(15, 40, s)) + 0.85 * blend(PHOTO_STATIONS[14], PHOTO_STATIONS[15], s) * (1 - blend(PHOTO_STATIONS[17], length, s));

// 입구 왼쪽의 주차 진입로. 안내소 뒤에서 돌정원을 사이에 두고 갈라졌다가 위 작업 마당에서 만난다.
export const PARKING_END = PHOTO_STATIONS[13] + 4;
export function parkingEdges(s) {
  const island = blend(PHOTO_STATIONS[1] + 6, PHOTO_STATIONS[3] + 1, s);
  const gap = (9 + 3 * blend(55, 110, s)) * island * (1 - blend(PHOTO_STATIONS[11], PARKING_END, s));
  const right = -roadHalfWidth(s) - gap;
  const width = (6 + 3 * (1 - island)) * (1 - blend(PHOTO_STATIONS[13], PARKING_END, s));
  return [right - width, right];
}
