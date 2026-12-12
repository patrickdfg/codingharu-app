// 시점(카메라) 계산 — 순수 함수만 모았다. DOM·three.js 를 쓰지 않아 `node --test test/camera.test.js` 로 그대로 시험한다.
// 쓰는 곳: public/js/player.js (카메라 부분), public/js/features/camera.js. 약속: docs/dev/CONTRACTS.md 2.6, 설명: docs/dev/notes/camera.md
//
// 각도는 모두 라디안이다.
//   yaw   = 카메라가 캐릭터의 어느 쪽에 있는가(방위). 바라보는 방향은 yaw + π (player.js 가 처음부터 쓰던 뜻 그대로)
//   pitch = 양수일수록 위에서 내려다본다 (1인칭에서는 양수 = 아래를 봄)
// 매 프레임 불리는 함수는 새 객체를 만들지 않는다 (결과는 받은 객체에 채워 넣는다).

const TAU = Math.PI * 2;
const rad = (deg) => (deg * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
/** 0~1 로 자른 뒤 부드럽게 (양 끝에서 기울기 0) */
export const smooth01 = (t) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};

// ───────────────────────── 시점 종류 ─────────────────────────
/** 시점 네 가지. 단축키 V 는 이 순서로 돈다 */
export const CAMERA_MODES = Object.freeze(['third', 'first', 'follow', 'free']);
/** 걸어 다니며 쓰는 시점. 'free'(자유 관람)는 서서 잠깐 둘러보는 시점이라 여기에 없다 */
export const MOVE_MODES = Object.freeze(['third', 'first', 'follow']);

export const isCameraMode = (m) => CAMERA_MODES.includes(m);
export const normalizeMode = (m, fallback = 'third') => (isCameraMode(m) ? m : fallback);
export const normalizeMoveMode = (m, fallback = 'third') => (MOVE_MODES.includes(m) ? m : fallback);

/**
 * 다음 시점 (dir = -1 이면 이전). 모르는 값이면 처음 것.
 * skipFree: 걷는 중에는 자유 관람(서서 둘러보는 시점)을 건너뛴다 — 고르자마자 풀려 버리므로
 */
export function nextMode(mode, dir = 1, skipFree = false) {
  const i = CAMERA_MODES.indexOf(mode);
  if (i < 0) return CAMERA_MODES[0];
  const n = CAMERA_MODES.length;
  const step = dir < 0 ? -1 : 1;
  let k = (((i + step) % n) + n) % n;
  if (skipFree && CAMERA_MODES[k] === 'free') k = (((k + step) % n) + n) % n;
  return CAMERA_MODES[k];
}

/** 다음에 들어왔을 때 되살릴 시점. 자유 관람은 걸으면 풀리는 시점이라, 풀렸을 때 돌아갈 시점을 기억한다 */
export function rememberMode(mode, returnMode) {
  return mode === 'free' ? normalizeMoveMode(returnMode) : normalizeMoveMode(mode);
}

// ───────────────────────── 각도·감쇠 ─────────────────────────
/** [-π, π) 로 접는다 */
export function wrapAngle(a) {
  let x = (a + Math.PI) % TAU;
  if (x < 0) x += TAU;
  return x - Math.PI;
}
/** from 에서 to 로 가는 가장 짧은 호 (부호 있음, 크기 ≤ π) */
export function angleDelta(from, to) {
  return wrapAngle(to - from);
}
export function damp(a, b, k, dt) {
  return a + (b - a) * (1 - Math.exp(-k * dt));
}
/** 가까운 쪽으로 도는 감쇠 */
export function dampAngle(a, b, k, dt) {
  return a + angleDelta(a, b) * (1 - Math.exp(-k * dt));
}

// ───────────────────────── 끌어서 둘러보기: 민감도·위아래 반대 ─────────────────────────
export const SENS = Object.freeze({
  min: 0.3,
  max: 2.5,
  def: 1,
  step: 0.1,
  mouse: 0.0055, // rad/px (예전 상수 그대로)
  touch: 0.0075,
  pitch: 0.8, // 위아래는 좌우보다 조금 둔하게
});
/** 설정 값(민감도 배율)을 쓸 수 있는 범위로. 숫자가 아니면 기본값 */
export function clampSens(v) {
  const n = typeof v === 'number' ? v : Number.parseFloat(v);
  return Number.isFinite(n) ? clamp(n, SENS.min, SENS.max) : SENS.def;
}
/** 가로로 dx 픽셀 끌었을 때 yaw 에 더할 값. lens = 1인칭 당겨 보기 배율(당겨 볼수록 천천히 돈다) */
export function lookYaw(dx, touch, sens = 1, lens = 1) {
  return (-dx * (touch ? SENS.touch : SENS.mouse) * sens) / lens;
}
/** 세로로 dy 픽셀 끌었을 때 pitch 에 더할 값. invertY 면 위아래가 반대 */
export function lookPitch(dy, touch, sens = 1, invertY = false, lens = 1) {
  return (dy * (touch ? SENS.touch : SENS.mouse) * SENS.pitch * sens * (invertY ? -1 : 1)) / lens;
}

// ───────────────────────── 3인칭 (궤도) ─────────────────────────
export const ORBIT = Object.freeze({
  pitchMin: -0.05,
  pitchMax: 1.35,
  viewPitchMin: -0.95, // 명소 관람 시점(frameLandmark)에서만
  pitchDefault: 0.32,
  distMin: 2.4,
  distMax: 30,
  distDefault: 9,
});
export function clampOrbitPitch(p) {
  return clamp(p, ORBIT.pitchMin, ORBIT.pitchMax);
}

// ───────────────────────── 진행 방향 자동 따라가기 ─────────────────────────
export const FOLLOW = Object.freeze({
  minSpeed: 0.4, // 이보다 느리면 서 있는 것 (m/s)
  delay: 0.3, // 이만큼 계속 걸어야 따라가기 시작 (초)
  pause: 2, // 손으로 돌린 뒤 쉬는 시간 (초)
  ramp: 0.6, // 시작·재개할 때 서서히 세지는 시간 (초) — 갑자기 돌지 않게
  gain: 2.4, // 각도 차이 1rad 에 대한 회전 속도 (1/s)
  maxRate: 1.6, // 가장 빠른 회전 (rad/s, 약 92°/s)
  maxInputAngle: 2.2, // 키·조이스틱으로 걸을 때: 진행 방향이 화면 앞쪽에서 이 각도(약 126°) 안일 때만. 뒷걸음에는 돌지 않는다
});

/**
 * 지금 카메라가 진행 방향을 따라 돌아야 하는가.
 *  · 'follow' 시점에서만, 서 있을 때는 절대 돌지 않는다
 *  · 0.3초 넘게 걸었을 때부터, 손으로 돌린 뒤에는 2초 쉬고 나서
 *  · 키·조이스틱 이동은 화면 방향 기준이라 뒷걸음까지 따라가면 카메라가 끝없이 돈다 → 앞쪽·옆쪽으로 걸을 때만
 *    (땅 누르기·길 안내로 걷는 것은 목적지가 정해져 있으므로 어느 방향이든 따라간다)
 * @param {string} mode 시점
 * @param {number} speed 걷는 속도 (m/s)
 * @param {number} movingTime 계속 걸은 시간 (초)
 * @param {number} sinceManual 손으로 돌린 뒤 지난 시간 (초)
 * @param {boolean} dragging 지금 끌어서 돌리는 중
 * @param {boolean} byTarget 땅 누르기·길 안내처럼 목적지를 향해 걷는 중
 * @param {number} relAngle 화면이 보는 방향을 기준으로 한 진행 방향 (0 = 앞으로, ±π = 뒷걸음)
 */
export function followActive(mode, speed, movingTime, sinceManual, dragging, byTarget, relAngle, P = FOLLOW) {
  if (mode !== 'follow') return false;
  if (dragging) return false;
  if (!(speed > P.minSpeed)) return false;
  if (!(movingTime > P.delay)) return false;
  if (!(sinceManual >= P.pause)) return false;
  if (!byTarget && Math.abs(relAngle) > P.maxInputAngle) return false;
  return true;
}
/** 따라가기 세기 0~1: 걷기 시작한 직후·손을 뗀 직후에는 약하게 시작한다 */
export function followStrength(movingTime, sinceManual, P = FOLLOW) {
  const a = (movingTime - P.delay) / P.ramp;
  const b = (sinceManual - P.pause) / P.ramp;
  return smooth01(a < b ? a : b);
}
/**
 * 카메라 방위(yaw)를 진행 방향(heading, 캐릭터가 향한 쪽)의 뒤쪽으로 한 걸음 맞춘다.
 * 가까운 쪽으로 돌고(±π 를 넘나들어도), 한 번에 maxRate·dt 넘게 돌지 않는다.
 */
export function followYaw(yaw, heading, dt, strength = 1, P = FOLLOW) {
  const d = angleDelta(yaw, heading + Math.PI);
  if (!(strength > 0) || !(dt > 0)) return yaw;
  let step = d * (1 - Math.exp(-P.gain * strength * dt));
  const max = P.maxRate * strength * dt;
  if (step > max) step = max;
  else if (step < -max) step = -max;
  return yaw + step;
}
/** 화면이 보는 방향을 기준으로 캐릭터가 향한 쪽 (0 = 화면 앞쪽) */
export function relHeading(yaw, rot) {
  return angleDelta(yaw + Math.PI, rot);
}

// ───────────────────────── 1인칭 ─────────────────────────
export const FIRST = Object.freeze({
  eye: 1.52, // 눈높이 (발에서, m) — 캐릭터 키 약 1.7m
  eyeSit: 1.05,
  eyePray: 1.12,
  ahead: 0.08, // 머리 가운데에서 조금 앞 (몸 반지름 0.35m 보다 훨씬 안쪽이라 벽에 닿지 않는다)
  pitchMin: -1.2, // 위로 약 69°
  pitchMax: 1.2, // 아래로 약 69°
  pitchDefault: 0.04, // 거의 정면
  near: 0.14, // 가까운 면(near): 벽에 바짝 붙어도 벽 속이 보이지 않게 줄인다 (평소 0.3)
  lens: 0.88, // camera.zoom — 1보다 작으면 넓게 보인다 (세로 58° → 약 64°)
  maxFov: 82, // 넓혀도 세로 시야각이 이 값을 넘지 않게 (세로 화면 휴대폰)
  zoomMax: 3, // 휠·두 손가락으로 당겨 보기
  hideNear: 0.85, // 카메라가 머리에 이만큼 가까워지면 내 캐릭터를 숨긴다
  hideFar: 1.0, // 이만큼 멀어지면 다시 보인다 (깜빡임 방지)
});
/** 자세에 따른 눈높이 */
export function eyeHeight(pose) {
  return pose === 'sit' ? FIRST.eyeSit : pose === 'pray' ? FIRST.eyePray : FIRST.eye;
}
/** 눈 위치: 발 위치(x,y,z)에서 눈높이만큼 위, 바라보는 쪽으로 ahead 만큼 앞. 높이는 위아래를 봐도 바뀌지 않는다 */
export function eyePoint(out, x, y, z, yaw, eye = FIRST.eye, ahead = FIRST.ahead) {
  out.x = x - Math.sin(yaw) * ahead;
  out.y = y + eye;
  out.z = z - Math.cos(yaw) * ahead;
  return out;
}
export function clampEyePitch(p) {
  return clamp(p, FIRST.pitchMin, FIRST.pitchMax);
}
/** 1인칭의 camera.zoom: 조금 넓게 보되 maxFov 는 넘지 않게, 거기에 당겨 보기 배율을 곱한다 */
export function firstLens(baseFovDeg, eyeZoom = 1) {
  const cap = Math.tan(rad(baseFovDeg) / 2) / Math.tan(rad(FIRST.maxFov) / 2);
  return Math.min(1, Math.max(FIRST.lens, cap)) * clamp(eyeZoom, 1, FIRST.zoomMax);
}
/** camera.zoom 을 적용한 실제 세로 시야각(도) */
export function effectiveFov(baseFovDeg, zoom = 1) {
  return deg(2 * Math.atan(Math.tan(rad(baseFovDeg) / 2) / zoom));
}
/** 가까운 면(near)의 네 귀퉁이까지 거리 — 눈이 벽에서 이보다 멀면 벽 속이 보이지 않는다 */
export function nearCorner(near, fovDeg, aspect, zoom = 1) {
  const t = Math.tan(rad(fovDeg) / 2) / zoom;
  return near * Math.sqrt(1 + t * t * (1 + aspect * aspect));
}

// ───────────────────────── 자유 관람 ─────────────────────────
export const FREE = Object.freeze({
  radius: 6, // 보는 자리(중심)를 캐릭터에서 옆으로 옮길 수 있는 거리 (m)
  up: 5, // 중심을 올릴 수 있는 높이 (캐릭터 가슴 높이 기준, m)
  down: -0.9, // 내릴 수 있는 높이
  pitchMin: -0.6, // 아래에서 올려다보기 (높은 작품·건물)
  pitchMax: 1.45,
  distMin: 1.5,
  distMax: 18,
  groundClear: 0.4, // 중심이 땅에서 떨어져 있어야 하는 높이
  cancelSpeed: 0.3, // 이보다 빨리 움직이면 직전 시점으로 돌아간다 (m/s)
  armSpeed: 0.2, // 고른 뒤 이 속도 아래로 한 번 멈춰야 '움직이면 돌아가기'가 켜진다
  armTime: 0.6, // 멈추지 않아도 이 시간이 지나면 켜진다 (걷는 채로 고른 경우)
});
/** 보는 자리 옮김(pan)을 허용 범위(반지름·높이 띠) 안으로. 받은 객체를 고친다 */
export function clampPan(pan, P = FREE) {
  const r = Math.hypot(pan.x, pan.z);
  if (r > P.radius) {
    const k = P.radius / r;
    pan.x *= k;
    pan.z *= k;
  }
  pan.y = clamp(pan.y, P.down, P.up);
  return pan;
}
/**
 * 화면을 (dxPx, dyPx) 끌었을 때 보는 자리를 옮긴다 — 끄는 대로 장면이 따라오게.
 * 화면 높이 viewH 픽셀, 세로 시야각 fovDeg 일 때 중심 거리(dist)에서 1픽셀이 차지하는 길이를 쓴다.
 */
export function panByDrag(pan, dxPx, dyPx, yaw, pitch, dist, fovDeg, viewH, P = FREE) {
  const s = (2 * dist * Math.tan(rad(fovDeg) / 2)) / Math.max(1, viewH);
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  const sp = Math.sin(pitch);
  const cp = Math.cos(pitch);
  // 카메라의 오른쪽 = (cy, 0, -sy), 위쪽 = (-sy·sp, cp, -cy·sp)
  pan.x += (-cy * dxPx - sy * sp * dyPx) * s;
  pan.y += cp * dyPx * s;
  pan.z += (sy * dxPx - cy * sp * dyPx) * s;
  return clampPan(pan, P);
}

// ───────────────────────── 시점 전환 (0.3~0.5초에 걸쳐 부드럽게) ─────────────────────────
export const BLEND = Object.freeze({ min: 0.3, max: 0.5, mode: 0.42, reset: 0.3 });
/** 처음과 끝에서 속도·가속도가 0 인 곡선. 0 이하는 0, 1 이상은 1 */
export function easeInOut(t) {
  if (!(t > 0)) return 0;
  if (t >= 1) return 1;
  return t * t * t * (t * (t * 6 - 15) + 10);
}
/** 전환에 쓸 시간(초): 많이 돌거나(turn, rad) 멀리 가야(travel, m) 하면 조금 더 길게, 항상 0.3~0.5초 */
export function blendTime(kind = 'mode', turn = 0, travel = 0) {
  const base = kind === 'reset' ? BLEND.reset : BLEND.mode;
  return clamp(base + 0.2 * Math.min(1, Math.abs(turn) / Math.PI) + 0.08 * Math.min(1, Math.abs(travel) / 12), BLEND.min, BLEND.max);
}
/** 카메라 틀(rig) 한 벌: 중심(px,py,pz)·방위·기울기·거리·렌즈 배율 */
export function makeRig() {
  return { px: 0, py: 0, pz: 0, yaw: 0, pitch: 0, dist: 0, lens: 1 };
}
export function copyRig(out, a) {
  out.px = a.px;
  out.py = a.py;
  out.pz = a.pz;
  out.yaw = a.yaw;
  out.pitch = a.pitch;
  out.dist = a.dist;
  out.lens = a.lens;
  return out;
}
/** a 에서 b 로 u(0~1)만큼 섞는다. 방위는 가까운 쪽으로 돈다. u 가 0·1 이면 정확히 a·b */
export function mixRig(out, a, b, u) {
  if (!(u > 0)) return copyRig(out, a);
  if (u >= 1) return copyRig(out, b);
  out.px = a.px + (b.px - a.px) * u;
  out.py = a.py + (b.py - a.py) * u;
  out.pz = a.pz + (b.pz - a.pz) * u;
  out.yaw = a.yaw + angleDelta(a.yaw, b.yaw) * u;
  out.pitch = a.pitch + (b.pitch - a.pitch) * u;
  out.dist = a.dist + (b.dist - a.dist) * u;
  out.lens = a.lens + (b.lens - a.lens) * u;
  return out;
}

// ───────────────────────── 가림 물체: 카메라 당기기 ─────────────────────────
export const PULL = Object.freeze({
  margin: 0.35, // 닿은 곳에서 이만큼 앞에 선다 (예전 값)
  clear: 0.3, // 벽면에서 수직으로 이만큼은 떨어진다 — 벽을 비스듬히 볼 때 가까운 면(near)이 벽을 뚫지 않게
  marginMax: 1.2, // 비스듬할수록 더 당기되 이만큼까지만
  min: 0.15, // 그래도 중심에서 이만큼은 떨어진다 (이때는 내 캐릭터를 숨겨 1인칭처럼 보인다)
  kIn: 24, // 당길 때 감쇠 (빠르게)
  vInMin: 6, // 당기는 가장 느린 속도 (m/s)
  vInMax: 36, // 당기는 빠르기 한계 (m/s) — 한 프레임에 훅 튀지 않게. 카메라 자체가 더 빨리 움직이거나 lead 초 안에 닿아야 하면 그 빠르기까지 (pullStep)
  hold: 0.9, // 가림이 사라진 뒤 이만큼 기다렸다가 (기둥 사이를 지날 때 들락날락하지 않게: 3m 간격을 걸어서 지나는 시간보다 길게)
  kOut: 2.5, // 천천히 풀어 준다
  vOutMin: 1.0,
  vOutMax: 8, // 풀 때도 이보다 빨리 멀어지지 않는다 (m/s)
  lead: 0.25, // 이만큼 뒤(초)의 카메라 자리를 미리 살핀다 → 가리기 전에 미리 다가가 있는다 (vInMax × lead = 9m: 기본 거리를 다 당길 수 있는 시간)
  leadTurnMax: 0.6, // 미리 살필 때 카메라가 옮겨 간다고 보는 한계: 거리 × 이 값(rad) + leadMove
  leadMove: 2.5, // 미리 살필 때 중심이 옮겨 간다고 보는 한계 (m)
  thinWidth: 0.9, // 폭이 이보다 좁은 것(기둥·난간)은 '가는 것' — 미리 다가가지 못했어도 훅 당기지 않고 빠르기 한계 안에서 다가간다
  thinDepth: 0.6, // 비켜 쏜 광선이 닿은 곳이 같은 면에서 이만큼 안이면 같은 벽으로 본다
  snap: 0.25, // 미리 살피지 못해, 부드러운 빠르기 한계보다 이만큼 넘게 한 프레임에 다가왔으면 '훅 당김'으로 센다 (점검용)
});
/**
 * 광선이 hit 거리에서 닿았고 바라는 거리가 want 일 때 카메라가 설 수 있는 거리.
 * cos = 광선과 닿은 면의 법선이 이루는 각의 코사인(절댓값). 비스듬히 닿을수록(cos 가 작을수록) 더 앞에 선다.
 */
export function hitLimit(hit, want, cos = 1, P = PULL) {
  if (!(hit < want)) return want;
  let m = P.clear / (cos > 0.05 ? cos : 0.05);
  if (m < P.margin) m = P.margin;
  else if (m > P.marginMax) m = P.marginMax;
  const lim = hit - m;
  const floor = want < P.min ? want : P.min;
  return lim < floor ? floor : lim;
}
/**
 * 당긴 길이(st.cut = 바라는 거리 − 실제 거리)를 목표(target)로 한 걸음.
 * 더 당겨야 하면 빠르게 (초속 vInMax 까지. 카메라 자체가 그보다 빨리 움직이는 중이면 그 빠르기까지, 남은 길이가 길면 lead 초 안에 닿는 빠르기까지),
 * 풀어도 되면 hold 초 기다린 뒤 천천히(vOutMax 보다 빠르지 않게).
 * st = { cut, hold } 를 고치고 새 cut 을 돌려준다.
 */
export function pullStep(st, target, dt, P = PULL, camSpeed = 0) {
  let c = st.cut;
  const want = target > 0 ? target : 0;
  if (want >= c) {
    // 가림이 이어지는 동안에는 기다림을 계속 새로 건다 (기둥을 여러 개 지나도 기다림이 닳지 않게)
    if (want > 0) st.hold = P.hold;
    const gap = want - c;
    if (gap > 0) {
      let step = gap * (1 - Math.exp(-P.kIn * dt));
      const lo = P.vInMin * dt;
      // 빠르기 한계: 초속 vInMax. 다만 카메라 자체가 그보다 빨리 움직이는 중이면 그 빠르기까지,
      // 그리고 미리 살핀 시간(lead) 안에 다 다가가야 하므로 '처음 남은 길이 ÷ lead' 까지는 허락한다 (멀리 둔 카메라가 벽 쪽으로 돌 때)
      if (!(st.rate >= gap / P.lead)) st.rate = gap / P.lead;
      let v = P.vInMax;
      if (camSpeed > v) v = camSpeed;
      if (st.rate > v) v = st.rate;
      const hi = v * dt;
      if (step < lo) step = lo;
      if (step > hi) step = hi;
      c = step >= gap ? want : c + step;
    } else st.rate = 0;
  } else {
    st.rate = 0;
    if (st.hold > 0) st.hold -= dt;
    else {
      const gap = c - want;
      let step = gap * (1 - Math.exp(-P.kOut * dt));
      const lo = P.vOutMin * dt;
      const hi = P.vOutMax * dt;
      if (step < lo) step = lo;
      if (step > hi) step = hi;
      c = step >= gap ? want : c - step;
    }
  }
  st.cut = c;
  return c;
}

// ───────────────────────── 땅: 캐릭터와 카메라 사이에 솟은 땅 ─────────────────────────
export const LIFT = Object.freeze({
  clearMid: 0.3, // 사이의 땅 위로 시선이 이만큼은 떠야 한다
  clearEnd: 0.6, // 카메라가 선 자리에서는 이만큼 (예전 값)
  hard: 0.35, // 어떤 순간에도 카메라는 땅에서 이만큼 위 (부드럽게 올리는 중에도)
  maxPitch: 1.25, // 올리더라도 이 각도보다 가파르게 내려다보지는 않는다
  spacing: 1.1, // 땅을 재는 간격 (m) — 폭 1~2m 의 축대·바위도 놓치지 않게
  minSamples: 3,
  maxSamples: 8,
  perFrame: 2, // 사이의 점은 한 프레임에 이만큼씩 돌아가며 잰다 (카메라가 선 자리는 매번). 서 있으면 한 바퀴 돈 뒤 쉰다
  kUp: 12,
  vUpMin: 1.5,
  vUpMax: 24, // 올릴 때도 이보다 빠르지 않게 (m/s) — 0.25초 앞을 미리 보므로 6m 높이까지는 제때 올라간다
  lead: 0.25, // 미리 살피는 시간 (PULL.lead 와 같은 값)
  holdDown: 0.25,
  kDown: 2.5,
  vDownMin: 0.4,
});
/** 수평 거리 R 의 시선을 몇 군데에서 잴지 */
export function sampleCount(R, P = LIFT) {
  return clamp(Math.round(R / P.spacing), P.minSamples, P.maxSamples);
}
/**
 * 중심 높이 py 에서 카메라 높이 cy 로 가는 시선을 n 등분한 점들의 땅 높이(ground[0..n-1], 마지막이 카메라 자리)를 받아
 * 카메라를 얼마나 올려야 사이의 땅 위로 캐릭터가 보이는지 돌려준다 (0 이면 그대로).
 * R 은 수평 거리 — 올린 뒤의 기울기가 maxPitch 를 넘지 않게 자른다.
 */
export function terrainNeed(py, cy, n, ground, R, P = LIFT) {
  let need = 0;
  for (let i = 0; i < n; i++) {
    const f = (i + 1) / n;
    const lineY = py + (cy - py) * f;
    const lack = ground[i] + (i === n - 1 ? P.clearEnd : P.clearMid) - lineY;
    if (lack > 0) {
      const q = lack / f; // 카메라 끝을 q 만큼 올리면 이 점의 시선이 lack 만큼 올라간다
      if (q > need) need = q;
    }
  }
  const maxUp = R * Math.tan(P.maxPitch) - (cy - py);
  if (need > maxUp) need = maxUp > 0 ? maxUp : 0;
  return need;
}
/** 올린 높이(st.lift)를 목표로 한 걸음: 올릴 때는 빠르게(vUpMax 까지), 내릴 때는 잠깐 기다렸다가 천천히. st = { lift, hold } */
export function liftStep(st, need, dt, P = LIFT) {
  let v = st.lift;
  if (need > v) {
    st.hold = P.holdDown;
    const gap = need - v;
    let step = gap * (1 - Math.exp(-P.kUp * dt));
    const lo = P.vUpMin * dt;
    // 아주 높이 올려야 하면 '처음 모자란 높이 ÷ lead' 의 빠르기까지 (미리 살핀 시간 안에 거의 닿게)
    if (!(st.rate >= gap / P.lead)) st.rate = gap / P.lead;
    const hi = (st.rate > P.vUpMax ? st.rate : P.vUpMax) * dt;
    if (step < lo) step = lo;
    if (step > hi) step = hi;
    v = step >= gap ? need : v + step;
  } else if (need < v) {
    st.rate = 0;
    if (st.hold > 0) st.hold -= dt;
    else {
      const gap = v - need;
      let step = gap * (1 - Math.exp(-P.kDown * dt));
      const lo = P.vDownMin * dt;
      if (step < lo) step = lo;
      v = step >= gap ? need : v - step;
    }
  } else st.rate = 0;
  st.lift = v;
  return v;
}

// ───────────────────────── 카메라 한 걸음: 모든 시점이 함께 쓰는 계산 ─────────────────────────
// player.js 는 매 프레임 cameraStep(상태, 플레이어, 환경, dt) 를 부르고, 돌려받은 자리·방향을 three.js 카메라에 옮기기만 한다.
//   플레이어(p): { x, y, z, rot, speed, air, moveTarget, yaw, pitch, dist, distTarget, cameraMode } — 읽고, 일부(yaw·pitch·dist·cameraMode)는 고친다
//   환경(env):  { ground(x,z) 땅 높이, ray(ox,oy,oz,dx,dy,dz,far) 가림 물체까지 거리(없으면 Infinity), cos(마지막 ray 가 닿은 면의 기울기), nx·ny·nz(그 면의 법선 — 없으면 0),
//                lead(미리 살피는 광선을 쓸지), fov(세로 시야각°), pose(0 서기·1 앉기·2 기도), dragging(끌어서 돌리는 중), turning(Q·E 로 돌리는 중) }
export const STEP = Object.freeze({
  focusStand: 1.35, // 3인칭 중심 높이 (예전 값)
  focusSit: 1.0,
  kFocus: 14, // 중심이 캐릭터를 따라가는 감쇠 (수평, 예전 값)
  kFocusY: 8, // (수직, 예전 값)
  kDist: 8, // 거리 감쇠 (예전 값)
  kEye: 12, // 1인칭 눈높이 감쇠 — 계단에서 화면이 덜컹거리지 않게
  eyeLagDown: 0.35, // 눈높이가 뒤처질 수 있는 한계 (아래로 / 위로)
  eyeLagUp: 0.6,
  cut: 3, // 한 프레임에 이보다 멀리 옮겨졌으면 순간이동 → 따라가지 않고 바로 옮긴다
  minRay: 0.05, // 틀의 거리가 이보다 짧으면(1인칭) 가림 검사를 하지 않는다
  same: 1e-3, // 이만큼(1mm)도 달라지지 않았으면 지난 검사 결과를 다시 쓴다 (서 있을 때는 광선·땅 검사를 하지 않는다)
  tight: 1.4, // 카메라가 머리에 이만큼 가까우면 가까운 면(near)을 줄인다
});

export function makeCamState() {
  return {
    init: false,
    lx: 0,
    lz: 0,
    // 캐릭터를 부드럽게 따라가는 중심(3인칭)과 눈높이(1인칭)
    fx: 0,
    fy: 0,
    fz: 0,
    ey: 0,
    // 틀: mode = 지금 시점이 바라는 것, rig = 화면에 쓴 것(전환 중에는 섞인 것), from = 전환이 시작된 틀(캐릭터 기준), abs = 임시
    mode: makeRig(),
    rig: makeRig(),
    from: makeRig(),
    abs: makeRig(),
    fut: makeRig(), // 전환 중 lead 초 뒤의 틀 (미리 살피는 데 쓴다)
    blendT: 0,
    blendDur: 0,
    // 자유 관람
    pan: { x: 0, y: 0, z: 0 },
    returnMode: 'third',
    freePitch: ORBIT.pitchDefault,
    freeDist: ORBIT.distDefault,
    freeArm: false,
    freeT: 0,
    // 1인칭에 있는 동안 기억해 두는 3인칭 기울기, 1인칭 당겨 보기 배율
    pitchOrbit: ORBIT.pitchDefault,
    eyeZoom: 1,
    // 진행 방향 따라가기
    moveT: 0,
    manualT: 99,
    // 가림·땅
    prevYaw: 0,
    yawRate: 0,
    pull: { cut: 0, hold: 0, rate: 0 },
    lift: { lift: 0, hold: 0, rate: 0 },
    leadCut: 0, // 미리 살핀 광선이 알려 준 '곧 설 수 있는 거리'(leadLim)와 그것을 기억해 둘 남은 시간, 그에 따라 지금 당기는 길이
    leadLim: Infinity,
    leadT: 0,
    leadLift: 0, // 미리 살핀 자리의 땅이 알려 준 '곧 올려야 할 높이'
    leadLiftT: 0,
    hasPrev: false, // 지난 프레임의 중심·카메라 자리 (움직임을 이어 미리 보려고)
    pox: 0,
    poz: 0,
    pcx: 0,
    pcy: 0,
    pcz: 0,
    nx: 0, // 광선이 닿은 면의 법선, 가는 것인지(-1 아직 모름 · 0 벽 · 1 가는 것)
    ny: 0,
    nz: 0,
    thin: -1,
    hit2: Infinity, // 가는 것 뒤에 있는 다음 가림 물체까지 거리
    cos2: 1,
    cutPrev: 0, // 달라진 것이 없으면 지난 프레임의 카메라 자리를 그대로 쓴다
    s0: NaN,
    s1: NaN,
    s2: NaN,
    s3: NaN,
    s4: NaN,
    s5: NaN,
    finalOk: false,
    lastL: 0, // 지난 프레임에 카메라가 중심에서 떨어져 있던 거리
    ccx: 0,
    ccy: 0,
    ccz: 0,
    ground: new Float64Array(LIFT.maxSamples),
    gN: 0,
    gI: 0, // 다음에 잴 사이 점
    gLeft: 0, // 선이 바뀐 뒤 아직 다시 재지 않은 사이 점의 수
    g0: NaN, // 땅을 잰 선 (ox, oz, cx, cz)
    g1: NaN,
    g2: NaN,
    g3: NaN,
    r0: NaN, // 광선을 쏜 선 (ox, oy, oz, cx, cy, cz) 와 결과
    r1: NaN,
    r2: NaN,
    r3: NaN,
    r4: NaN,
    r5: NaN,
    hit: Infinity,
    cos: 1,
    f0: NaN, // 카메라가 선 자리의 땅
    f1: NaN,
    fg: 0,
    p0: NaN, // 자유 관람 중심 자리의 땅
    p1: NaN,
    pg: 0,
    hide: false,
    /** 결과: 카메라 자리(cx,cy,cz)·보는 방향(dx,dy,dz)·렌즈 배율·가까운 면 줄이기·내 캐릭터 숨기기, 지붕 검사에 쓸 선(ox… ex… far) */
    out: { cx: 0, cy: 0, cz: 0, dx: 0, dy: 0, dz: -1, lens: 1, tight: false, hide: false, fade: false, fresh: false, ox: 0, oy: 0, oz: 0, ex: 0, ey: 0, ez: 1, far: 0, rays: 0, grounds: 0, snap: 0 },
  };
}

const family = (m) => (m === 'first' ? 'eye' : 'orbit');
const same = (a, b) => Math.abs(a - b) < STEP.same;

/** 지금 화면에 쓰인 틀에서 새 틀로 dur 초에 걸쳐 넘어가게 한다 (dur 0 이면 바로) */
export function beginBlend(st, p, dur) {
  if (!st.init || !(dur > 0)) {
    st.blendDur = 0;
    return;
  }
  copyRig(st.from, st.rig);
  st.from.px -= p.x;
  st.from.py -= p.y;
  st.from.pz -= p.z;
  st.blendT = 0;
  st.blendDur = dur;
}

/**
 * 시점을 바꾼다. 바뀌었으면 true.
 *  · 3인칭·따라가기 → 1인칭: 3인칭의 기울기(카메라 높이)를 적어 두고 정면을 본다. 돌아오면 적어 둔 기울기로
 *    (1인칭에서 올려다본 각도가 3인칭으로 넘어오지 않고, 1인칭은 들어갈 때마다 정면에서 시작한다)
 *  · 자유 관람에 들어갈 때 직전 시점과 그때의 기울기·거리를 적어 두고, 나올 때 그대로 되돌린다
 */
export function switchMode(st, p, mode, instant = false) {
  const to = normalizeMode(mode);
  let prev = normalizeMode(p.cameraMode);
  if (to === prev) return false;
  const panLen = Math.hypot(st.pan.x, st.pan.y, st.pan.z);
  if (prev === 'free') {
    p.pitch = st.freePitch;
    p.distTarget = st.freeDist;
    st.pan.x = st.pan.y = st.pan.z = 0;
    prev = st.returnMode;
  }
  if (to === 'free') {
    st.returnMode = normalizeMoveMode(prev);
    st.freePitch = p.pitch;
    st.freeDist = p.distTarget;
    if (prev === 'first') p.pitch = st.pitchOrbit;
    p.pitch = clamp(p.pitch, FREE.pitchMin, FREE.pitchMax);
    p.distTarget = clamp(p.distTarget, FREE.distMin, FREE.distMax);
    p.dist = clamp(p.dist, FREE.distMin, FREE.distMax);
    st.pan.x = st.pan.y = st.pan.z = 0;
    st.freeArm = false;
    st.freeT = 0;
  } else if (family(prev) !== family(to)) {
    if (to === 'first') {
      st.pitchOrbit = p.pitch;
      p.pitch = FIRST.pitchDefault;
      st.eyeZoom = 1;
    } else p.pitch = st.pitchOrbit;
  }
  p.cameraMode = to;
  // 지금 화면의 틀에서 새 시점으로: 멀리 옮겨 가야 하면 조금 더 길게 (그래도 0.5초 안)
  beginBlend(st, p, instant ? 0 : blendTime('mode', 0, Math.abs(st.rig.dist - (to === 'first' ? 0 : p.distTarget)) + panLen));
  return true;
}

/** 기본 방향·거리로: 캐릭터 뒤, 기본 높이·거리 (0.3~0.5초에 걸쳐) */
export function resetView(st, p) {
  const back = p.yaw + angleDelta(p.yaw, p.rot + Math.PI);
  const far = p.cameraMode === 'first' ? 0 : Math.abs(st.rig.dist - ORBIT.distDefault);
  beginBlend(st, p, blendTime('reset', back - p.yaw, far + Math.hypot(st.pan.x, st.pan.y, st.pan.z)));
  p.yaw = back;
  if (p.cameraMode === 'first') {
    p.pitch = FIRST.pitchDefault;
    st.eyeZoom = 1;
  } else {
    p.pitch = ORBIT.pitchDefault;
    p.distTarget = ORBIT.distDefault;
    p.dist = ORBIT.distDefault;
  }
  st.pan.x = st.pan.y = st.pan.z = 0;
}

/**
 * 다른 카메라(명소 관람 시점)가 쓰던 틀에서 지금 시점으로 부드럽게 넘어오게 한다.
 * 그동안 cameraStep 이 돌지 않았으므로 따라가던 값들도 지금 자리로 맞춘다.
 */
export function blendFromRig(st, p, px, py, pz, yaw, pitch, dist, lens, pose = 0) {
  st.init = true;
  st.lx = p.x;
  st.lz = p.z;
  st.fx = p.x;
  st.fy = p.y + (pose ? STEP.focusSit : STEP.focusStand);
  st.fz = p.z;
  st.ey = p.y + (pose === 1 ? FIRST.eyeSit : pose === 2 ? FIRST.eyePray : FIRST.eye);
  st.pull.cut = st.pull.hold = st.lift.lift = st.lift.hold = 0;
  st.prevYaw = yaw;
  st.gN = 0;
  st.hasPrev = false;
  st.finalOk = false;
  st.leadCut = st.leadT = st.leadLift = st.leadLiftT = 0;
  const r = st.rig;
  r.px = px;
  r.py = py;
  r.pz = pz;
  r.yaw = yaw;
  r.pitch = pitch;
  r.dist = dist;
  r.lens = lens;
  beginBlend(st, p, blendTime('mode'));
}

/**
 * 지금 광선이 닿은 것이 가는 것(기둥·난간·모서리)인가.
 * 광선을 대각선으로 thinWidth 만큼 양쪽으로 비켜 나란히 쏘아, 둘 다 같은 면(닿은 면의 평면이 이어진 곳)에 닿지 않으면 가는 것이다.
 * 한쪽이라도 같은 면에 닿으면 벽이다. 닿은 면을 너무 비스듬히 스치고 있으면 알 수 없으므로 벽으로 본다.
 */
function isThin(env, ox, oy, oz, ex, ey, ez, len, st, o) {
  const en = ex * st.nx + ey * st.ny + ez * st.nz;
  if (!(en > 0.1 || en < -0.1)) return false;
  const hl = Math.hypot(ex, ez);
  if (!(hl > 1e-3)) return false;
  const w = PULL.thinWidth;
  const sx = (ez / hl) * w;
  const sz = (-ex / hl) * w;
  // 비켜 쏜 광선이 같은 평면을 만나는 거리 = hit − (s·n)/(e·n)
  const shift = (sx * st.nx + w * st.ny + sz * st.nz) / en;
  const a = env.ray(ox + sx, oy + w, oz + sz, ex, ey, ez, len + PULL.thinDepth);
  const b = env.ray(ox - sx, oy - w, oz - sz, ex, ey, ez, len + PULL.thinDepth);
  o.rays += 2;
  return Math.abs(a - (st.hit - shift)) > PULL.thinDepth && Math.abs(b - (st.hit + shift)) > PULL.thinDepth;
}

/**
 * 카메라 한 걸음. st.out 을 채워 돌려준다.
 *  1 순간이동이면 바로 옮김 → 2 걷는 시간·손댄 시간 → 3 자유 관람 풀기 → 4 진행 방향 따라가기 → 5 거리 감쇠
 *  → 6 중심·눈높이 따라가기 → 7 시점별 틀 → 8 전환 중이면 섞기 → 9 땅·가림 물체를 피해 카메라 자리 정하기 → 10 내 캐릭터 숨김·렌즈
 */
export function cameraStep(st, p, env, dt) {
  const o = st.out;
  o.rays = 0;
  o.grounds = 0;
  o.snap = 0;
  o.fresh = false;
  // 위치가 숫자가 아닌 프레임(안전 복구가 고치기 전)은 건너뛰고, 따라가던 값이 망가졌으면 다시 잡는다 — 화면이 까맣게 남지 않게
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) return o;
  if (!Number.isFinite(st.fx) || !Number.isFinite(st.fy) || !Number.isFinite(st.fz) || !Number.isFinite(st.lx) || !Number.isFinite(st.lz)) st.init = false;
  const pose = env.pose | 0;
  const fyT = p.y + (pose ? STEP.focusSit : STEP.focusStand);
  const eyT = p.y + (pose === 1 ? FIRST.eyeSit : pose === 2 ? FIRST.eyePray : FIRST.eye);

  // 1. 처음이거나 순간이동했으면 따라가던 값을 바로 옮긴다 (자유 관람은 끝낸다)
  if (!st.init || Math.hypot(p.x - st.lx, p.z - st.lz) > STEP.cut) {
    if (st.init && p.cameraMode === 'free') switchMode(st, p, st.returnMode, true);
    st.init = true;
    st.blendDur = 0;
    st.fx = p.x;
    st.fy = fyT;
    st.fz = p.z;
    st.ey = eyT;
    st.pull.cut = st.pull.hold = st.lift.lift = st.lift.hold = 0;
    st.moveT = 0;
    st.prevYaw = p.yaw;
    st.gN = 0;
    st.hasPrev = false;
    st.finalOk = false;
    st.leadCut = st.leadT = st.leadLift = st.leadLiftT = 0;
  }
  st.lx = p.x;
  st.lz = p.z;

  // 2. 걷는 중인가, 손으로 돌리는 중인가
  st.moveT = p.speed > FOLLOW.minSpeed ? st.moveT + dt : 0;
  st.manualT = env.dragging || env.turning ? 0 : st.manualT + dt;

  // 3. 자유 관람: 캐릭터가 움직이면 직전 시점으로 돌아간다
  if (p.cameraMode === 'free') {
    if (!st.freeArm) {
      st.freeT += dt;
      if ((p.speed < FREE.armSpeed && !p.air) || st.freeT > FREE.armTime) st.freeArm = true;
    }
    if (st.freeArm && (p.speed > FREE.cancelSpeed || p.air)) switchMode(st, p, st.returnMode);
  }
  const mode = p.cameraMode;

  // 4. 진행 방향 따라가기
  if (mode === 'follow' && followActive(mode, p.speed, st.moveT, st.manualT, !!env.dragging, !!p.moveTarget, relHeading(p.yaw, p.rot))) {
    p.yaw = followYaw(p.yaw, p.rot, dt, followStrength(st.moveT, st.manualT));
  }

  // 5. 거리 (휠·두 손가락으로 바꾼 값으로 부드럽게)
  p.dist = damp(p.dist, p.distTarget, STEP.kDist, dt);

  // 6. 캐릭터를 따라가는 중심과 눈높이
  st.fx = damp(st.fx, p.x, STEP.kFocus, dt);
  st.fy = damp(st.fy, fyT, STEP.kFocusY, dt);
  st.fz = damp(st.fz, p.z, STEP.kFocus, dt);
  let eye = damp(st.ey, eyT, STEP.kEye, dt);
  if (eye < eyT - STEP.eyeLagDown) eye = eyT - STEP.eyeLagDown;
  else if (eye > eyT + STEP.eyeLagUp) eye = eyT + STEP.eyeLagUp;
  st.ey = eye;

  // 7. 지금 시점이 바라는 틀
  const M = st.mode;
  if (mode === 'first') {
    p.pitch = clampEyePitch(p.pitch);
    M.px = p.x - Math.sin(p.yaw) * FIRST.ahead;
    M.py = eye;
    M.pz = p.z - Math.cos(p.yaw) * FIRST.ahead;
    M.dist = 0;
    M.lens = firstLens(env.fov, st.eyeZoom);
  } else {
    M.px = st.fx;
    M.py = st.fy;
    M.pz = st.fz;
    if (mode === 'free') {
      p.pitch = clamp(p.pitch, FREE.pitchMin, FREE.pitchMax);
      const pan = st.pan;
      M.px += pan.x;
      M.py += pan.y;
      M.pz += pan.z;
      if (pan.x !== 0 || pan.z !== 0 || pan.y < 0) {
        // 보는 자리가 땅속으로 들어가지 않게
        if (!(same(M.px, st.p0) && same(M.pz, st.p1))) {
          st.p0 = M.px;
          st.p1 = M.pz;
          st.pg = env.ground(M.px, M.pz);
          o.grounds++;
        }
        if (M.py < st.pg + FREE.groundClear) M.py = st.pg + FREE.groundClear;
      }
    }
    M.dist = p.dist;
    M.lens = 1;
  }
  M.yaw = p.yaw;
  M.pitch = p.pitch;

  // 8. 전환 중이면 시작 틀에서 지금 틀로 섞는다
  const R = st.rig;
  if (st.blendDur > 0) {
    st.blendT += dt;
    if (st.blendT >= st.blendDur) {
      st.blendDur = 0;
      copyRig(R, M);
    } else {
      const A = copyRig(st.abs, st.from);
      A.px += p.x;
      A.py += p.y;
      A.pz += p.z;
      mixRig(R, A, M, easeInOut(st.blendT / st.blendDur));
    }
  } else copyRig(R, M);
  st.yawRate = dt > 0 ? angleDelta(st.prevYaw, R.yaw) / dt : 0;
  st.prevYaw = R.yaw;

  // 9. 카메라 자리
  const sy = Math.sin(R.yaw);
  const cyw = Math.cos(R.yaw);
  const sp = Math.sin(R.pitch);
  const cp = Math.cos(R.pitch);
  let cx = R.px + sy * cp * R.dist;
  let cy = R.py + sp * R.dist;
  let cz = R.pz + cyw * cp * R.dist;
  // 검사는 늘 캐릭터 가슴(따라가는 중심)에서 카메라 쪽으로 한다 → 자유 관람에서 보는 자리를 옮겨도 카메라는 캐릭터가 보이는 곳에만 선다
  const ox = st.fx;
  const oy = st.fy;
  const oz = st.fz;
  const vx = cx - ox;
  let vy = cy - oy;
  const vz = cz - oz;
  if (R.dist > STEP.minRay && Math.hypot(vx, vy, vz) > 1e-6) {
    // 9a. 땅: 캐릭터와 카메라 사이, 그리고 카메라가 선 자리
    const Rh = Math.hypot(vx, vz);
    const n = sampleCount(Rh);
    const G = st.ground;
    const lineMoved = !(same(ox, st.g0) && same(oz, st.g1) && same(cx, st.g2) && same(cz, st.g3));
    if (lineMoved) {
      st.g0 = ox;
      st.g1 = oz;
      st.g2 = cx;
      st.g3 = cz;
    }
    if (n !== st.gN) {
      // 재는 점의 수가 바뀌었다 (처음·순간이동·거리 바뀜): 모두 다시 잰다
      st.gN = n;
      st.gI = 0;
      st.gLeft = 0;
      for (let i = 0; i < n; i++) {
        const f = (i + 1) / n;
        G[i] = env.ground(ox + vx * f, oz + vz * f);
      }
      o.grounds += n;
    } else {
      if (lineMoved) {
        G[n - 1] = env.ground(cx, cz); // 카메라가 선 자리는 매번
        o.grounds++;
        st.gLeft = n - 1;
      }
      for (let k = 0; k < LIFT.perFrame && st.gLeft > 0; k++) {
        const i = st.gI;
        st.gI = (i + 1) % (n - 1);
        const f = (i + 1) / n;
        G[i] = env.ground(ox + vx * f, oz + vz * f);
        o.grounds++;
        st.gLeft--;
      }
    }
    // 조금 뒤(lead 초)의 중심과 카메라 자리: 지난 프레임부터의 움직임(걷기·돌리기·기울이기·보는 자리 옮기기·당기기)이 이어진다고 보고 미리 본다.
    // 그 자리의 땅·가림 물체를 미리 알면, 닥쳐서 훅 움직이지 않고 그 전에 천천히 올리고 다가갈 수 있다
    let ahead = false;
    let lox = ox;
    let loz = oz;
    let lcx = cx;
    let lcy = cy;
    let lcz = cz;
    let camSpeed = 0;
    if (st.hasPrev && dt > 0) {
      const wx = cx - st.pcx;
      const wy = cy - st.pcy;
      const wz = cz - st.pcz;
      camSpeed = Math.hypot(wx, wy, wz) / dt;
      if (lineMoved) {
        let k = PULL.lead / dt;
        let ux = (ox - st.pox) * k;
        let uz = (oz - st.poz) * k;
        const um = Math.hypot(ux, uz);
        if (um > PULL.leadMove) {
          ux *= PULL.leadMove / um;
          uz *= PULL.leadMove / um;
        }
        if (st.blendDur > 0) {
          // 시점을 바꾸는 중: 어디로 갈지 이미 정해져 있다 (전환 곡선의 lead 초 뒤 틀)
          const A = st.abs; // 위 8번에서 채워 둔 전환 시작 틀
          const F = mixRig(st.fut, A, st.mode, easeInOut((st.blendT + PULL.lead) / st.blendDur));
          const fc = Math.cos(F.pitch);
          ahead = true;
          lox += ux;
          loz += uz;
          lcx = F.px + ux + Math.sin(F.yaw) * fc * F.dist;
          lcy = F.py + Math.sin(F.pitch) * F.dist;
          lcz = F.pz + uz + Math.cos(F.yaw) * fc * F.dist;
        } else {
          const wm = camSpeed * PULL.lead;
          const cap = PULL.leadTurnMax * R.dist + PULL.leadMove;
          if (wm > cap) k *= cap / wm;
          if (um > 0.03 || wm > 0.03) {
            ahead = true;
            lox += ux;
            loz += uz;
            lcx += wx * k;
            lcy += clamp(wy * k, -PULL.leadMove, PULL.leadMove);
            lcz += wz * k;
          }
        }
      }
    }
    st.hasPrev = true;
    st.pox = ox;
    st.poz = oz;
    st.pcx = cx;
    st.pcy = cy;
    st.pcz = cz;
    let need = terrainNeed(oy, cy, n, G, Rh);
    if (ahead) {
      let nl = env.ground(lcx, lcz) + LIFT.clearEnd - cy; // 지금 높이 그대로 그 자리에 갔을 때 모자라는 높이
      o.grounds++;
      const maxUp = Rh * Math.tan(LIFT.maxPitch) - (cy - oy);
      if (nl > maxUp) nl = maxUp;
      if (nl > 0) {
        st.leadLift = nl;
        st.leadLiftT = PULL.lead + 0.05;
      }
    }
    if (st.leadLiftT > 0) {
      st.leadLiftT -= dt;
      if (st.leadLiftT <= 0) st.leadLift = 0;
      else if (st.leadLift > need) need = st.leadLift;
    }
    const lift = liftStep(st.lift, need, dt);
    cy += lift;
    vy += lift;
    const len = Math.hypot(vx, vy, vz) || 1e-6;
    const ex = vx / len;
    const ey = vy / len;
    const ez = vz / len;
    // 9b. 가림 물체: 지금 선(벽 너머에 머물지 않게 바로 지킨다)과 조금 뒤의 선(그 전에 미리 다가간다)
    if (!(same(ox, st.r0) && same(oy, st.r1) && same(oz, st.r2) && same(cx, st.r3) && same(cy, st.r4) && same(cz, st.r5))) {
      st.r0 = ox;
      st.r1 = oy;
      st.r2 = oz;
      st.r3 = cx;
      st.r4 = cy;
      st.r5 = cz;
      env.cos = 1;
      env.nx = env.ny = env.nz = 0;
      st.hit = env.ray(ox, oy, oz, ex, ey, ez, len);
      st.cos = env.cos;
      st.nx = env.nx;
      st.ny = env.ny;
      st.nz = env.nz;
      st.thin = -1; // 가는 것인지는 필요할 때 본다
      o.rays++;
      o.fresh = true;
      if (env.lead && ahead) {
        // 걸어갈 자리까지 가는 길이 가림 물체에 막혀 있으면(곧 벽에 닿아 멈춘다) 그 자리는 벽 속·벽 너머다.
        // 거기서 살피면 벽 안쪽 면에 닿아 카메라를 까닭 없이 바짝 당기게 되므로, 그때는 중심은 지금 자리에 두고 카메라 쪽 움직임만 미리 본다
        const ax = lox - ox;
        const az = loz - oz;
        const adv = Math.hypot(ax, az);
        if (adv > 0.03) {
          if (env.ray(ox, oy, oz, ax / adv, 0, az / adv, adv + PULL.margin) < Infinity) {
            lox = ox;
            loz = oz;
          }
          o.rays++;
        }
        const qx = lcx - lox;
        const qy = lcy + lift - oy;
        const qz = lcz - loz;
        const ql = Math.hypot(qx, qy, qz);
        if (ql > 0.3) {
          env.cos = 1;
          const h2 = env.ray(lox, oy, loz, qx / ql, qy / ql, qz / ql, ql);
          o.rays++;
          let stand = ql - st.pull.cut; // 그때 카메라가 실제로 서게 될 거리 (지금 당겨져 있는 만큼은 그대로라고 본다)
          if (h2 < ql) {
            // 조금 뒤에 가릴 것이 보인다: 실제로 가릴 때까지(lead 초) '그때 설 수 있는 거리'를 기억해 두고 그리로 미리 다가간다
            // (기둥처럼 좁은 것은 미리 살핀 광선이 먼저 지나가 버리므로, 기억하지 않으면 다가가다 만다)
            st.leadLim = hitLimit(h2, ql, env.cos);
            st.leadT = PULL.lead + 0.05;
            if (st.leadLim < stand) stand = st.leadLim;
          }
          const f = stand / ql;
          if (f > 0.05 && f < 0.98) {
            // 당겨져 서게 될 자리의 땅이 높으면 그것도 미리 올려 둔다
            // (계단 옆·축대 앞처럼, 가림 물체 앞에 선 자리의 바닥이 갑자기 높아지는 곳에서 한 번에 솟지 않게)
            const lack = env.ground(lox + qx * f, loz + qz * f) + LIFT.clearEnd - (oy + qy * f);
            o.grounds++;
            if (lack > 0) {
              let nl = lift + lack / f;
              const maxUp = Rh * Math.tan(LIFT.maxPitch) - (cy - lift - oy);
              if (nl > maxUp) nl = maxUp;
              if (nl > st.leadLift || st.leadLiftT <= 0) st.leadLift = nl;
              st.leadLiftT = PULL.lead + 0.05;
            }
          }
        }
      }
    }
    let leadCut = 0;
    if (st.leadT > 0) {
      st.leadT -= dt;
      if (st.leadT > 0 && st.leadLim < len) leadCut = len - st.leadLim; // (지금 거리가 그보다 짧으면 당길 것이 없다 — 멀어지는 중일 때)
    }
    st.leadCut = leadCut;
    const cutNow = len - hitLimit(st.hit, len, st.cos);
    // 카메라를 빠르게 휘두르는 중이면 그 빠르기만큼은 당기는 것도 허락한다 (그래야 휘두르는 동안 제때 다가간다)
    pullStep(st.pull, cutNow > leadCut ? cutNow : leadCut, dt, PULL, camSpeed);
    if (st.pull.cut < cutNow - 1e-9) {
      // 미리 다가가지 못한 가림. 벽·건물이면 그 너머(속)에 한 프레임도 머물지 않게 바로 당긴다.
      // 기둥·난간처럼 가는 것이면 그 뒤는 빈 곳이므로, 훅 당기지 않고 위의 빠르기 한계 안에서 다가간다 (그동안 가는 것이 캐릭터 앞을 스쳐 지나간다)
      if (st.thin < 0) {
        st.thin = env.lead && isThin(env, ox, oy, oz, ex, ey, ez, len, st, o) ? 1 : 0;
        st.hit2 = Infinity;
        const skip = st.hit + PULL.thinWidth;
        if (st.thin === 1 && len > skip + 0.1) {
          // 가는 것 뒤에 벽이 또 있으면 그 벽은 바로 지킨다
          env.cos = 1;
          const h = env.ray(ox + ex * skip, oy + ey * skip, oz + ez * skip, ex, ey, ez, len - skip);
          o.rays++;
          if (h < Infinity) {
            st.hit2 = skip + h;
            st.cos2 = env.cos;
          }
        }
      }
      const must = st.thin === 0 ? cutNow : len - hitLimit(st.hit2, len, st.cos2);
      if (st.pull.cut < must - 1e-9) {
        st.pull.cut = must;
        // 그래서 카메라가 실제로 한 프레임에 얼마나 훅 다가왔는가 (부드러운 빠르기 한계를 넘은 만큼 — 점검에서 센다)
        const pop = st.lastL - (len - must) - (camSpeed > PULL.vInMax ? camSpeed : PULL.vInMax) * dt;
        if (st.finalOk && pop > 0) o.snap = pop;
      }
    }
    // 지난 프레임과 선·당김·올림이 숫자까지 똑같으면 카메라 자리도 같다
    const settled = st.finalOk && ox === st.s0 && oy === st.s1 && oz === st.s2 && cx === st.s3 && cy === st.s4 && cz === st.s5 && st.pull.cut === st.cutPrev;
    st.s0 = ox;
    st.s1 = oy;
    st.s2 = oz;
    st.s3 = cx;
    st.s4 = cy;
    st.s5 = cz;
    st.cutPrev = st.pull.cut;
    if (settled) {
      // 아무것도 달라지지 않았다: 지난 프레임의 자리 그대로
      cx = st.ccx;
      cy = st.ccy;
      cz = st.ccz;
    } else {
      let L = len - st.pull.cut;
      const floor = len < PULL.min ? len : PULL.min;
      if (L < floor) L = floor;
      st.lastL = L;
      cx = ox + ex * L;
      cy = oy + ey * L;
      cz = oz + ez * L;
      // 9c. 어떤 순간에도 땅(물) 위
      let g;
      if (L === len) g = G[n - 1];
      else {
        g = env.ground(cx, cz);
        o.grounds++;
      }
      if (cy < g + LIFT.hard) {
        cy = g + LIFT.hard;
        // 땅 위로 올리면서 캐릭터와의 사이에 다른 것이 끼었을 수 있다 (계단 옆에서 계단 위로, 축대 아래에서 축대 위로 올라선 경우) → 그 선으로 한 번 더 본다
        const qx = cx - ox;
        const qy = cy - oy;
        const qz = cz - oz;
        const ql = Math.hypot(qx, qy, qz);
        if (ql > 0.3) {
          env.cos = 1;
          const h3 = env.ray(ox, oy, oz, qx / ql, qy / ql, qz / ql, ql);
          o.rays++;
          if (h3 < ql) {
            const L3 = hitLimit(h3, ql, env.cos);
            cx = ox + (qx / ql) * L3;
            cy = oy + (qy / ql) * L3;
            cz = oz + (qz / ql) * L3;
            const g3 = env.ground(cx, cz);
            o.grounds++;
            if (cy < g3 + LIFT.hard) cy = g3 + LIFT.hard;
          }
        }
      }
      st.ccx = cx;
      st.ccy = cy;
      st.ccz = cz;
      st.finalOk = true;
    }
    // 보는 방향: 틀의 중심 쪽 (당기거나 올려도 중심을 본다)
    const tx = R.px - cx;
    const ty = R.py - cy;
    const tz = R.pz - cz;
    const tl = Math.hypot(tx, ty, tz);
    if (tl > 0.05) {
      o.dx = tx / tl;
      o.dy = ty / tl;
      o.dz = tz / tl;
    } else {
      o.dx = -sy * cp;
      o.dy = -sp;
      o.dz = -cyw * cp;
    }
    o.fade = mode !== 'first' && len > 0.5;
    o.ox = ox;
    o.oy = oy;
    o.oz = oz;
    o.ex = ex;
    o.ey = ey;
    o.ez = ez;
    o.far = len;
  } else {
    // 1인칭: 눈 자리 그대로. 가림 검사는 필요 없다 (몸 안쪽이라 벽에 닿지 않는다)
    st.pull.cut = st.pull.hold = st.lift.lift = st.lift.hold = 0;
    st.leadCut = st.leadT = st.leadLift = st.leadLiftT = 0;
    st.r0 = NaN;
    st.hasPrev = false;
    st.finalOk = false;
    if (!(same(cx, st.f0) && same(cz, st.f1))) {
      st.f0 = cx;
      st.f1 = cz;
      st.fg = env.ground(cx, cz);
      o.grounds++;
    }
    if (cy < st.fg + LIFT.hard) cy = st.fg + LIFT.hard;
    o.dx = -sy * cp;
    o.dy = -sp;
    o.dz = -cyw * cp;
    o.fade = false;
    o.far = 0;
  }
  o.cx = cx;
  o.cy = cy;
  o.cz = cz;

  // 10. 카메라가 머리 가까이 오면 내 캐릭터를 숨긴다 (1인칭, 그리고 벽에 밀려 바짝 당겨졌을 때)
  const hd = Math.hypot(cx - p.x, cy - eye, cz - p.z);
  st.hide = st.hide ? hd < FIRST.hideFar : hd < FIRST.hideNear;
  o.hide = st.hide;
  o.tight = hd < STEP.tight;
  o.lens = R.lens;
  return o;
}

// ───────────────────────── 삼각형 격자: 가림 검사를 빠르게 ─────────────────────────
// 가림 물체(건물·큰 바위)의 삼각형 10만 개를 매 프레임 모두 훑던 것을, XZ 평면 격자에 나눠 담아
// 광선이 지나는 칸의 삼각형만 본다. 판정 규칙(앞면·뒷면·양면)은 three.js Raycaster 와 같다.

/**
 * @param {Float32Array} tri 삼각형마다 9개 (a, b, c 의 세계 좌표). 이 배열은 (a, b−a, c−a) 로 바뀐 채 격자가 갖는다
 * @param {Uint8Array} side 삼각형마다 0 앞면만 · 1 뒷면만 · 2 양면
 * @param {Uint16Array} tag 삼각형마다 붙이는 번호 (어느 물체의 것인지)
 * @param {number} count 삼각형 수
 * @param {number} cell 칸 크기 (m)
 */
export function buildTriGrid(tri, side, tag, count, cell = 4) {
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < count * 9; i += 3) {
    const x = tri[i];
    const z = tri[i + 2];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  if (!(count > 0) || !Number.isFinite(minX + maxX + minZ + maxZ)) {
    return { count: 0, cell, minX: 0, minZ: 0, nx: 0, nz: 0, start: new Uint32Array(1), refs: new Uint32Array(0), tri, side, tag, stamp: new Uint32Array(0), qid: 0, hit: -1, bytes: 0 };
  }
  const PAD = 1e-3;
  minX -= PAD;
  minZ -= PAD;
  // 칸이 너무 많아지지 않게 (넓게 흩어진 경우 칸을 키운다)
  let cs = cell;
  while (((maxX - minX) / cs + 1) * ((maxZ - minZ) / cs + 1) > 1048576) cs *= 2;
  const nx = Math.floor((maxX + PAD - minX) / cs) + 1;
  const nz = Math.floor((maxZ + PAD - minZ) / cs) + 1;
  const start = new Uint32Array(nx * nz + 1);
  const range = new Int32Array(count * 4); // 삼각형이 걸친 칸 범위 (x0, x1, z0, z1)
  for (let i = 0; i < count; i++) {
    const o = i * 9;
    const ax = tri[o];
    const bx = tri[o + 3];
    const cx = tri[o + 6];
    const az = tri[o + 2];
    const bz = tri[o + 5];
    const cz = tri[o + 8];
    const x0 = Math.floor((Math.min(ax, bx, cx) - PAD - minX) / cs);
    const x1 = Math.floor((Math.max(ax, bx, cx) + PAD - minX) / cs);
    const z0 = Math.floor((Math.min(az, bz, cz) - PAD - minZ) / cs);
    const z1 = Math.floor((Math.max(az, bz, cz) + PAD - minZ) / cs);
    const r = i * 4;
    range[r] = x0 < 0 ? 0 : x0;
    range[r + 1] = x1 >= nx ? nx - 1 : x1;
    range[r + 2] = z0 < 0 ? 0 : z0;
    range[r + 3] = z1 >= nz ? nz - 1 : z1;
    for (let z = range[r + 2]; z <= range[r + 3]; z++) for (let x = range[r]; x <= range[r + 1]; x++) start[z * nx + x + 1]++;
  }
  for (let c = 0; c < nx * nz; c++) start[c + 1] += start[c];
  const refs = new Uint32Array(start[nx * nz]);
  const fill = start.slice(0, nx * nz);
  for (let i = 0; i < count; i++) {
    const r = i * 4;
    for (let z = range[r + 2]; z <= range[r + 3]; z++) for (let x = range[r]; x <= range[r + 1]; x++) refs[fill[z * nx + x]++] = i;
    // (a, b, c) → (a, b−a, c−a)
    const o = i * 9;
    tri[o + 3] -= tri[o];
    tri[o + 4] -= tri[o + 1];
    tri[o + 5] -= tri[o + 2];
    tri[o + 6] -= tri[o];
    tri[o + 7] -= tri[o + 1];
    tri[o + 8] -= tri[o + 2];
  }
  const stamp = new Uint32Array(count);
  return { count, cell: cs, minX, minZ, nx, nz, start, refs, tri, side, tag, stamp, qid: 0, hit: -1, bytes: tri.byteLength + side.byteLength + tag.byteLength + start.byteLength + refs.byteLength + stamp.byteLength };
}

/** 삼각형 가장자리에서 이만큼은 너그럽게 닿은 것으로 본다 — 이웃한 두 삼각형의 경계로 광선이 새지 않게 */
const EDGE = 1e-6;

/**
 * 격자를 따라 광선을 보낸다. marks 가 없으면 가장 가까이 닿는 거리(없으면 Infinity)를 돌려주고 g.hit 에 삼각형 번호를 남긴다.
 * marks(Uint8Array)가 있으면 far 안에서 닿는 모든 삼각형의 tag 자리에 1 을 쓰고, 닿은 삼각형 수를 돌려준다.
 * (dx,dy,dz) 는 길이 1 인 방향.
 */
function gridQuery(g, ox, oy, oz, dx, dy, dz, far, tMin, marks) {
  g.hit = -1;
  const none = marks ? 0 : Infinity;
  if (!g.count || !(far > tMin)) return none;
  const cs = g.cell;
  const nx = g.nx;
  const nz = g.nz;
  const gx1 = g.minX + nx * cs;
  const gz1 = g.minZ + nz * cs;
  // 광선을 격자 범위(XZ)로 자른다
  let t0 = tMin;
  let t1 = far;
  if (dx !== 0) {
    let a = (g.minX - ox) / dx;
    let b = (gx1 - ox) / dx;
    if (a > b) {
      const s = a;
      a = b;
      b = s;
    }
    if (a > t0) t0 = a;
    if (b < t1) t1 = b;
  } else if (ox < g.minX || ox > gx1) return none;
  if (dz !== 0) {
    let a = (g.minZ - oz) / dz;
    let b = (gz1 - oz) / dz;
    if (a > b) {
      const s = a;
      a = b;
      b = s;
    }
    if (a > t0) t0 = a;
    if (b < t1) t1 = b;
  } else if (oz < g.minZ || oz > gz1) return none;
  if (t0 > t1) return none;

  let ix = Math.floor((ox + dx * t0 - g.minX) / cs);
  let iz = Math.floor((oz + dz * t0 - g.minZ) / cs);
  if (ix < 0) ix = 0;
  else if (ix >= nx) ix = nx - 1;
  if (iz < 0) iz = 0;
  else if (iz >= nz) iz = nz - 1;
  const stepX = dx > 0 ? 1 : dx < 0 ? -1 : 0;
  const stepZ = dz > 0 ? 1 : dz < 0 ? -1 : 0;
  const tDeltaX = stepX ? cs / Math.abs(dx) : Infinity;
  const tDeltaZ = stepZ ? cs / Math.abs(dz) : Infinity;
  let tMaxX = stepX ? (g.minX + (ix + (stepX > 0 ? 1 : 0)) * cs - ox) / dx : Infinity;
  let tMaxZ = stepZ ? (g.minZ + (iz + (stepZ > 0 ? 1 : 0)) * cs - oz) / dz : Infinity;

  if (++g.qid > 4294967000) {
    g.stamp.fill(0);
    g.qid = 1;
  }
  const qid = g.qid;
  const { start, refs, tri, side, tag, stamp } = g;
  let best = far;
  let hit = -1;
  let found = 0;
  for (;;) {
    const c = iz * nx + ix;
    for (let k = start[c], end = start[c + 1]; k < end; k++) {
      const ti = refs[k];
      if (stamp[ti] === qid) continue;
      stamp[ti] = qid;
      const o = ti * 9;
      const e1x = tri[o + 3];
      const e1y = tri[o + 4];
      const e1z = tri[o + 5];
      const e2x = tri[o + 6];
      const e2y = tri[o + 7];
      const e2z = tri[o + 8];
      // p = d × e2,  det = e1 · p  (det > 0 이면 앞면에 닿는 것)
      const px = dy * e2z - dz * e2y;
      const py = dz * e2x - dx * e2z;
      const pz = dx * e2y - dy * e2x;
      const det = e1x * px + e1y * py + e1z * pz;
      const sd = side[ti];
      if (sd === 0 ? !(det > 0) : sd === 1 ? !(det < 0) : det === 0) continue;
      const inv = 1 / det;
      const sx = ox - tri[o];
      const sy = oy - tri[o + 1];
      const sz = oz - tri[o + 2];
      const u = (sx * px + sy * py + sz * pz) * inv;
      if (u < -EDGE || u > 1 + EDGE) continue;
      const qx = sy * e1z - sz * e1y;
      const qy = sz * e1x - sx * e1z;
      const qz = sx * e1y - sy * e1x;
      const v = (dx * qx + dy * qy + dz * qz) * inv;
      if (v < -EDGE || u + v > 1 + EDGE) continue;
      const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
      if (!(t > tMin)) continue;
      if (marks) {
        if (t < far) {
          marks[tag[ti]] = 1;
          found++;
        }
      } else if (t < best) {
        best = t;
        hit = ti;
      }
    }
    // 다음 칸이 이미 찾은 거리보다 멀면 끝
    const tNext = tMaxX < tMaxZ ? tMaxX : tMaxZ;
    if (tNext > t1 || (!marks && tNext > best)) break;
    if (tMaxX < tMaxZ) {
      ix += stepX;
      tMaxX += tDeltaX;
      if (ix < 0 || ix >= nx) break;
    } else {
      iz += stepZ;
      tMaxZ += tDeltaZ;
      if (iz < 0 || iz >= nz) break;
    }
  }
  if (marks) return found;
  g.hit = hit;
  return hit >= 0 ? best : Infinity;
}

/** 가장 가까이 닿는 거리 (tMin 초과 far 미만). 없으면 Infinity */
export function gridRaycast(g, ox, oy, oz, dx, dy, dz, far, tMin = 0) {
  return gridQuery(g, ox, oy, oz, dx, dy, dz, far, tMin, null);
}
/** far 안에서 닿는 모든 삼각형의 tag 를 marks 에 표시한다. 닿은 삼각형 수를 돌려준다 */
export function gridRayMarks(g, ox, oy, oz, dx, dy, dz, far, marks) {
  return gridQuery(g, ox, oy, oz, dx, dy, dz, far, 0, marks);
}
/**
 * 바로 앞의 gridRaycast 가 닿은 면의 법선(길이 1)을 out.nx·ny·nz 에 적고, 광선과 이루는 각의 코사인(절댓값)을 돌려준다.
 * 닿은 것이 없으면 법선은 0, 코사인은 1
 */
export function gridHitNormal(g, dx, dy, dz, out) {
  const t = g.hit;
  if (t >= 0) {
    const o = t * 9;
    const T = g.tri;
    const nx = T[o + 4] * T[o + 8] - T[o + 5] * T[o + 7];
    const ny = T[o + 5] * T[o + 6] - T[o + 3] * T[o + 8];
    const nz = T[o + 3] * T[o + 7] - T[o + 4] * T[o + 6];
    const l = Math.hypot(nx, ny, nz);
    if (l > 0) {
      out.nx = nx / l;
      out.ny = ny / l;
      out.nz = nz / l;
      return Math.abs(dx * out.nx + dy * out.ny + dz * out.nz);
    }
  }
  out.nx = out.ny = out.nz = 0;
  return 1;
}
