// 지도 보기 계산 (순수 로직): 세계 좌표 ↔ 화면 좌표, 확대·이동 범위, 누르기 판정, 핀 고르기, 이름표 솎기, 지도에 담을 범위.
// DOM·three.js 를 쓰지 않는다 → `node --test test/mapview.test.js` 로 시험한다. 그리는 일은 minimap.js, 화면은 features/bigmap.js 가 맡는다.
//
// 보기(view) = { cx, cz, scale, w, h }
//   cx, cz : 화면 한가운데에 오는 세계 좌표 (m)          scale : 1 m 가 화면에서 몇 px 인지
//   w, h   : 지도 화면 크기 (px)                        북쪽(−z)이 위, 동쪽(+x)이 오른쪽
// 범위(bounds) = { x0, z0, x1, z1 } (m)

/** 누르기 규칙 (docs/dev/CONTRACTS.md 2.5): 이보다 적게 움직이고(px), 이보다 짧게 누르고(ms), 끌기·확대가 끝난 지 이만큼(ms) 지나야 "깨끗한 누르기" */
export const TAP_MOVE_PX = 6;
export const TAP_TIME_MS = 400;
export const TAP_GUARD_MS = 300;

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

// ───────────────────────── 좌표 변환 ─────────────────────────
export function worldToScreen(view, x, z, out = [0, 0]) {
  out[0] = view.w / 2 + (x - view.cx) * view.scale;
  out[1] = view.h / 2 + (z - view.cz) * view.scale;
  return out;
}
export function screenToWorld(view, sx, sy, out = [0, 0]) {
  out[0] = view.cx + (sx - view.w / 2) / view.scale;
  out[1] = view.cz + (sy - view.h / 2) / view.scale;
  return out;
}

/** 점들([x, z])을 모두 담는 범위 */
export function boundsOf(points, pad = 0) {
  let x0 = Infinity;
  let z0 = Infinity;
  let x1 = -Infinity;
  let z1 = -Infinity;
  for (const p of points) {
    if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
    if (p[0] < x0) x0 = p[0];
    if (p[0] > x1) x1 = p[0];
    if (p[1] < z0) z0 = p[1];
    if (p[1] > z1) z1 = p[1];
  }
  if (x0 > x1) return null;
  return { x0: x0 - pad, z0: z0 - pad, x1: x1 + pad, z1: z1 + pad };
}
/** 범위 b 를 범위 limit 안으로 자른다 */
export function intersectBounds(b, limit) {
  const out = { x0: Math.max(b.x0, limit.x0), z0: Math.max(b.z0, limit.z0), x1: Math.min(b.x1, limit.x1), z1: Math.min(b.z1, limit.z1) };
  return out.x0 < out.x1 && out.z0 < out.z1 ? out : { ...limit };
}

/** 범위 전체가 화면에 들어오는 배율 (px/m). pad: 화면 가장자리에 남길 여백 { l, t, r, b } (px) */
export function fitScale(bounds, w, h, pad = null) {
  const pw = Math.max(1, w - (pad ? pad.l + pad.r : 0));
  const ph = Math.max(1, h - (pad ? pad.t + pad.b : 0));
  return Math.min(pw / Math.max(1e-6, bounds.x1 - bounds.x0), ph / Math.max(1e-6, bounds.z1 - bounds.z0));
}
/** 범위 전체가 보이는 보기 (가운데 정렬) */
export function fitView(bounds, w, h, pad = null) {
  const scale = fitScale(bounds, w, h, pad);
  const view = { cx: (bounds.x0 + bounds.x1) / 2, cz: (bounds.z0 + bounds.z1) / 2, scale, w, h };
  if (pad) {
    // 여백이 한쪽으로 치우쳐 있으면 그만큼 가운데를 옮긴다
    view.cx -= (pad.l - pad.r) / 2 / scale;
    view.cz -= (pad.t - pad.b) / 2 / scale;
  }
  return view;
}
/**
 * 확대·축소 한계. 가장 작게 = 세계 전체가 화면에 들어올 때, 가장 크게 = maxScale (세계가 커져도 같은 정밀도로 확대된다).
 * 화면이 아주 커서 "전체 보기"가 이미 maxScale 보다 크면 그 배율 하나로 고정된다.
 */
export function scaleRange(bounds, w, h, { maxScale = 8 } = {}) {
  const min = fitScale(bounds, w, h);
  return { min, max: Math.max(min, maxScale) };
}

/**
 * 보기를 세계 범위 안에 붙든다. 화면이 세계보다 넓은 방향은 가운데에 둔다.
 * pad { l, t, r, b } (px): 그 방향으로는 세계 바깥이 그만큼 더 보여도 된다 (장소 카드 같은 덮개 밑에 가려진 곳을 끌어낼 수 있게).
 */
export function clampView(view, bounds, pad = null) {
  const s = view.scale;
  const halfW = view.w / 2 / s;
  const halfH = view.h / 2 / s;
  const loX = bounds.x0 - (pad ? pad.l / s : 0) + halfW;
  const hiX = bounds.x1 + (pad ? pad.r / s : 0) - halfW;
  const loZ = bounds.z0 - (pad ? pad.t / s : 0) + halfH;
  const hiZ = bounds.z1 + (pad ? pad.b / s : 0) - halfH;
  view.cx = loX <= hiX ? clamp(view.cx, loX, hiX) : (loX + hiX) / 2;
  view.cz = loZ <= hiZ ? clamp(view.cz, loZ, hiZ) : (loZ + hiZ) / 2;
  return view;
}

/** 화면의 (sx, sy) 에 있는 세계 점이 제자리에 있도록 factor 배 확대 (배율 한계·세계 범위를 지킨다) */
export function zoomAt(view, factor, sx, sy, range, bounds, pad = null) {
  const wx = view.cx + (sx - view.w / 2) / view.scale;
  const wz = view.cz + (sy - view.h / 2) / view.scale;
  const scale = clamp(view.scale * factor, range.min, range.max);
  view.scale = scale;
  view.cx = wx - (sx - view.w / 2) / scale;
  view.cz = wz - (sy - view.h / 2) / scale;
  return bounds ? clampView(view, bounds, pad) : view;
}
/** 화면을 (dx, dy) px 만큼 끌었을 때: 지도가 손가락을 따라온다 */
export function panBy(view, dx, dy, bounds, pad = null) {
  view.cx -= dx / view.scale;
  view.cz -= dy / view.scale;
  return bounds ? clampView(view, bounds, pad) : view;
}
/** 세계 점 (x, z) 가 화면의 (sx, sy) 에 오도록 (기본: 한가운데). scale 을 주면 배율도 바꾼다 */
export function centerOn(view, x, z, { scale = null, sx = view.w / 2, sy = view.h / 2, range = null, bounds = null, pad = null } = {}) {
  if (scale !== null) view.scale = range ? clamp(scale, range.min, range.max) : scale;
  view.cx = x - (sx - view.w / 2) / view.scale;
  view.cz = z - (sy - view.h / 2) / view.scale;
  return bounds ? clampView(view, bounds, pad) : view;
}

// ───────────────────────── 누르기 판정 ─────────────────────────
/**
 * 손가락·마우스 움직임을 "깨끗한 누르기 / 끌기 / 두 손가락 확대"로 가린다. 시간은 이벤트 시각(event.timeStamp, ms)을 넣는다
 * (화면이 느려 처리가 늦어져도 실제 누른 시간으로 판정하려고).
 *
 *   down(id, x, y, t, primary)        손가락이 닿음 (primary=false: 마우스 오른쪽 단추 등 → 누르기로 치지 않는다)
 *   move(id, x, y, t) → null | { type:'pan', dx, dy } | { type:'pinch', factor, x, y, dx, dy }
 *   up(id, x, y, t)   → null | { type:'tap', x, y }
 *   cancel(id, t)                     브라우저가 가로챈 손가락 (누르기 아님)
 *   busy(t)                           휠·단추로 확대했을 때 (그 뒤 guard 동안은 누르기로 치지 않는다)
 *
 * 깨끗한 누르기 = 한 손가락만 · tapMove px 미만 움직임 · tapTime ms 미만 · 끌기/확대가 끝난 지 guard ms 뒤에 누른 것.
 */
export function createGesture({ tapMove = TAP_MOVE_PX, tapTime = TAP_TIME_MS, guard = TAP_GUARD_MS } = {}) {
  // id → { x, y, sx, sy, t0, far, clean(누를 때 조건을 채움), drag(끌었음), dirty(두 손가락·확대에 걸렸음) }
  const pts = new Map();
  let lastBusy = -Infinity; // 끌기·확대가 마지막으로 있었던 때
  let pinchD = 0;
  let pinchX = 0;
  let pinchY = 0;
  const firstTwo = () => {
    const it = pts.values();
    return [it.next().value, it.next().value];
  };
  const rebase = () => {
    if (pts.size < 2) {
      pinchD = 0;
      return;
    }
    const [a, b] = firstTwo();
    pinchD = Math.hypot(a.x - b.x, a.y - b.y);
    pinchX = (a.x + b.x) / 2;
    pinchY = (a.y + b.y) / 2;
  };
  return {
    get count() {
      return pts.size;
    },
    /** 끌기·확대가 마지막으로 있었던 때 (없었으면 -Infinity) */
    get lastBusy() {
      return lastBusy;
    },
    down(id, x, y, t, primary = true) {
      const alone = pts.size === 0;
      if (!alone) for (const p of pts.values()) p.dirty = true; // 두 번째 손가락이 닿으면 모두 누르기가 아니다
      pts.set(id, { x, y, sx: x, sy: y, t0: t, far: 0, clean: primary && alone && t - lastBusy >= guard, drag: false, dirty: !alone });
      rebase();
      if (!alone) lastBusy = t;
    },
    move(id, x, y, t) {
      const p = pts.get(id);
      if (!p) return null;
      const dx = x - p.x;
      const dy = y - p.y;
      p.x = x;
      p.y = y;
      if (pts.size >= 2) {
        const [a, b] = firstTwo();
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const act = pinchD > 0 && d > 0 ? { type: 'pinch', factor: d / pinchD, x: mx, y: my, dx: mx - pinchX, dy: my - pinchY } : null;
        pinchD = d;
        pinchX = mx;
        pinchY = my;
        lastBusy = t;
        return act;
      }
      const far = Math.hypot(x - p.sx, y - p.sy);
      if (far > p.far) p.far = far;
      if (!p.drag) {
        if (far < tapMove) return null;
        p.drag = true;
      }
      lastBusy = t;
      return { type: 'pan', dx, dy };
    },
    up(id, x, y, t) {
      const p = pts.get(id);
      if (!p) return null;
      pts.delete(id);
      if (pts.size > 0) {
        // 두 손가락 가운데 하나만 뗌: 남은 손가락은 끌기로 이어진다
        rebase();
        lastBusy = t;
        return null;
      }
      const far = Math.max(p.far, Math.hypot(x - p.sx, y - p.sy));
      if (p.drag || p.dirty || far >= tapMove) {
        // 끌기·확대의 끝: 여기서부터 guard 동안은 누르기로 치지 않는다
        lastBusy = t;
        return null;
      }
      if (p.clean && t - p.t0 < tapTime) return { type: 'tap', x, y };
      return null;
    },
    cancel(id, t) {
      const p = pts.get(id);
      if (!p) return;
      pts.delete(id);
      if (p.drag || p.dirty || pts.size > 0) lastBusy = t;
      rebase();
    },
    busy(t) {
      lastBusy = t;
      for (const p of pts.values()) p.dirty = true;
    },
    reset() {
      pts.clear();
      pinchD = 0;
    },
  };
}

// ───────────────────────── 핀·이름표 ─────────────────────────
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * 지금 배율에서 어떤 장소를 아이콘으로, 어떤 장소를 작은 점으로 보일지, 이름표는 어디에 둘지 정한다 (이름이 지도를 덮지 않게).
 *
 * pins: [{ id, x, y(화면 px), rank(작을수록 먼저), text(이름), minor(돌보석처럼 확대해야 드러나는 것), forced(고른 장소: 늘 아이콘·이름표) }]
 * o: { w, h, scale, measure(text) → 글자 너비 px, iconR, sep(아이콘 사이 최소 거리), labelH, minorIconScale, minorLabelScale }
 * → { icons: [pin…], dots: [pin…], labels: [{ pin, x, y, w, h, tx, ty, align }] }  (모두 중요한 것부터. 그릴 때는 뒤에서부터 그리면 중요한 것이 위에 온다)
 *
 *  · 중요한 순서(rank, 같으면 넣은 순서)대로 자리를 준다. 이미 놓인 아이콘과 sep 보다 가까우면 작은 점이 된다 → 확대하면 벌어져 아이콘이 된다.
 *  · minor 는 scale 이 minorIconScale 이상일 때만 아이콘, minorLabelScale 이상일 때만 이름표를 얻는다.
 *  · 이름표는 아이콘 아래 → 위 → 오른쪽 → 왼쪽 순서로 놓아 보고, 다른 이름표·다른 아이콘·화면 밖과 겹치면 그리지 않는다.
 */
export function layoutPins(pins, { w, h, scale, measure, iconR = 11, sep = 17, labelH = 15, labelPad = 4, minorIconScale = 1.1, minorLabelScale = 2.2, labelScale = 0 }) {
  const edge = iconR + 2;
  const order = [];
  for (let i = 0; i < pins.length; i++) {
    const p = pins[i];
    if (p.x < -edge || p.y < -edge || p.x > w + edge || p.y > h + edge) continue;
    order.push([p, i]);
  }
  order.sort((a, b) => (a[0].forced ? -1 : a[0].rank) - (b[0].forced ? -1 : b[0].rank) || a[1] - b[1]);
  const icons = [];
  const dots = [];
  const sep2 = sep * sep;
  for (const [p] of order) {
    let icon = p.forced || !(p.minor && scale < minorIconScale);
    if (icon && !p.forced) {
      for (const q of icons) {
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        if (dx * dx + dy * dy < sep2) {
          icon = false;
          break;
        }
      }
    }
    (icon ? icons : dots).push(p);
  }
  const iconBoxes = icons.map((p) => ({ x: p.x - iconR, y: p.y - iconR, w: iconR * 2, h: iconR * 2, pin: p }));
  const labels = [];
  for (const p of icons) {
    if (!p.text) continue;
    if (!p.forced && scale < (p.minor ? minorLabelScale : labelScale)) continue;
    const tw = measure(p.text) + labelPad * 2;
    // 놓아 볼 자리: 아래, 위, 오른쪽, 왼쪽
    const tries = [
      { x: p.x - tw / 2, y: p.y + iconR + 1, align: 'center' },
      { x: p.x - tw / 2, y: p.y - iconR - 1 - labelH, align: 'center' },
      { x: p.x + iconR + 2, y: p.y - labelH / 2, align: 'left' },
      { x: p.x - iconR - 2 - tw, y: p.y - labelH / 2, align: 'right' },
    ];
    let placed = null;
    for (const c of tries) {
      const box = { x: c.x, y: c.y, w: tw, h: labelH };
      if (p.forced) {
        // 고른 장소의 이름표는 꼭 보인다: 화면 안으로 밀어 넣고 첫 자리에 둔다 (위쪽이 모자라면 다음 자리)
        box.x = clamp(box.x, 1, Math.max(1, w - tw - 1));
        if (box.y < 1 || box.y + labelH > h - 1) continue;
        placed = { box, align: c.align };
        break;
      }
      if (box.x < 0 || box.y < 0 || box.x + tw > w || box.y + labelH > h) continue;
      let hit = false;
      for (const l of labels) {
        if (overlap(box, l)) {
          hit = true;
          break;
        }
      }
      if (!hit) {
        for (const b of iconBoxes) {
          if (b.pin !== p && overlap(box, b)) {
            hit = true;
            break;
          }
        }
      }
      if (hit) continue;
      placed = { box, align: c.align };
      break;
    }
    if (!placed) continue;
    const { box } = placed;
    labels.push({ pin: p, x: box.x, y: box.y, w: box.w, h: box.h, tx: box.x + box.w / 2, ty: box.y + box.h / 2, align: placed.align });
  }
  return { icons, dots, labels };
}

/**
 * 화면의 (x, y) 를 눌렀을 때 고를 핀. 없으면 null (빈 곳).
 *  1) 아이콘 그림 안: 가장 위에 그려진(중요한) 것   2) 이름표 글자 위   3) 아이콘·점 가까이(slop): 가장 가까운 것
 */
export function pickPin(layout, x, y, { iconR = 11, slop = 20, dotSlop = 14 } = {}) {
  if (!layout) return null;
  const r2 = (iconR + 1) * (iconR + 1);
  for (const p of layout.icons) {
    const dx = p.x - x;
    const dy = p.y - y;
    if (dx * dx + dy * dy <= r2) return p;
  }
  for (const l of layout.labels) {
    if (x >= l.x - 2 && x <= l.x + l.w + 2 && y >= l.y - 2 && y <= l.y + l.h + 2) return l.pin;
  }
  let best = null;
  let bd = Infinity;
  for (const p of layout.icons) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d <= slop && d < bd) {
      bd = d;
      best = p;
    }
  }
  for (const p of layout.dots) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d <= dotSlop && d < bd) {
      bd = d;
      best = p;
    }
  }
  return best;
}

// ───────────────────────── 장소 고르기 (유형·추천) ─────────────────────────
/** 필터: 'all' | 'recommended'(추천 = 코스에 든 장소) | 유형 id. 숨긴 장소(listed=false)는 어느 필터에도 나오지 않는다 */
export function placeMatches(place, filter) {
  if (!place || place.listed === false) return false;
  if (!filter || filter === 'all') return true;
  if (filter === 'recommended') return Array.isArray(place.courses) && place.courses.length > 0 && place.available !== false;
  return place.type === filter;
}
/**
 * 지금 자료에 실제로 있는 분류만 고른다 (장소가 하나도 없는 분류는 단추를 만들지 않는다 — 없는 장소를 지어내지 않는다).
 * → [{ id, name, icon, count }]  맨 앞은 '전체', 그다음 '추천'(코스에 든 장소가 있을 때), 그 뒤로 유형.
 */
export function filterChoices(places, types, recommended = { id: 'recommended', name: '추천 탐방 장소', icon: '⭐' }) {
  const count = (f) => places.reduce((n, p) => n + (placeMatches(p, f) ? 1 : 0), 0);
  const out = [{ id: 'all', name: '전체', icon: '', count: count('all') }];
  const rec = count('recommended');
  if (rec > 0) out.push({ id: 'recommended', name: recommended.name, icon: recommended.icon, count: rec, short: '추천' });
  for (const t of types) {
    const n = count(t.id);
    if (n > 0) out.push({ id: t.id, name: t.name, icon: t.icon, count: n });
  }
  return out;
}

// ───────────────────────── 지도에 담을 범위 ─────────────────────────
/**
 * 지도(미니맵·큰 지도)에 담을 정사각형 범위를 자료에서 구한다. 세계가 넓어지면(새 길·새 구역) 저절로 따라 넓어진다.
 *
 *  1) 경계 다각형(boundary)의 상자에 pad 만큼 여유.
 *  2) 경계 밖 band(숲 가장자리 띠: 어디나 걸을 수 있는 폭)보다 더 바깥까지 이어진 걸을 수 있는 곳 — 쉼터 가는 길, 새로 이어지는 길 —
 *     은 inset 여유를 두고 모두 들어와야 한다: 세계 안에 있는 길 점, 장소 핀, 그리고 네모 둘레를 훑어 찾은 점.
 *  3) 가운데는 1 m 단위, 반폭은 round 단위로 올린 정사각형.
 *
 * inWorld(x, z): 걸을 수 있는 곳인지,  polyDist(polygon, x, z): 다각형 가장자리까지 거리(안쪽 음수)
 * → { cx, cz, half, x0, z0, x1, z1 }
 */
export function computeExtent({ boundary, paths = [], pins = [], inWorld, polyDist, pad = 10, round = 25, band = 30, inset = 4, step = 4 }) {
  const b = boundsOf(boundary);
  let x0 = b.x0 - pad;
  let x1 = b.x1 + pad;
  let z0 = b.z0 - pad;
  let z1 = b.z1 + pad;
  const beyond = (x, z) => inWorld(x, z) && polyDist(boundary, x, z) > band + 2;
  const include = (x, z) => {
    if (x - inset < x0) x0 = x - inset;
    if (x + inset > x1) x1 = x + inset;
    if (z - inset < z0) z0 = z - inset;
    if (z + inset > z1) z1 = z + inset;
  };
  // 이미 네모 안(여유 포함)에 있는 점은 네모를 넓히지 않으므로 걸을 수 있는지 물어볼 필요가 없다 (대부분의 점이 그렇다)
  const inside = (x, z) => x - inset >= x0 && x + inset <= x1 && z - inset >= z0 && z + inset <= z1;
  for (const p of paths) for (const [x, z] of p.pts || p) if (!inside(x, z) && beyond(x, z)) include(x, z);
  for (const p of pins) if (p && Number.isFinite(p[0]) && Number.isFinite(p[1]) && !inside(p[0], p[1]) && inWorld(p[0], p[1])) include(p[0], p[1]);
  const square = () => {
    const cx = Math.round((x0 + x1) / 2);
    const cz = Math.round((z0 + z1) / 2);
    const half = Math.ceil(Math.max(x1 - cx, cx - x0, z1 - cz, cz - z0) / round) * round;
    return { cx, cz, half, x0: cx - half, z0: cz - half, x1: cx + half, z1: cz + half };
  };
  let sq = square();
  // 걸을 수 있는 곳이 네모 밖으로 더 이어지는지 둘레를 훑어 본다 (자료에 길이 없어도 inWorld 만으로 찾는다).
  //  · 바깥 둘레(경계 상자에서 band 보다 먼 곳): 여기서 걸을 수 있으면 띠가 아니라 밖으로 이어진 길·구역이다.
  //  · 네모 둘레: 띠보다 먼(beyond) 곳이 걸려 있으면 그것도 넓힌다.
  for (let iter = 0; iter < 400; iter++) {
    const ox0 = Math.min(sq.x0, b.x0 - band - 2);
    const ox1 = Math.max(sq.x1, b.x1 + band + 2);
    const oz0 = Math.min(sq.z0, b.z0 - band - 2);
    const oz1 = Math.max(sq.z1, b.z1 + band + 2);
    let grew = false;
    for (let t = ox0; t <= ox1 && !grew; t += step) {
      if (inWorld(t, oz0)) {
        z0 = oz0 - round;
        grew = true;
      } else if (inWorld(t, oz1)) {
        z1 = oz1 + round;
        grew = true;
      } else if (t >= sq.x0 && t <= sq.x1) {
        if (beyond(t, sq.z0)) {
          z0 = sq.z0 - round;
          grew = true;
        } else if (beyond(t, sq.z1)) {
          z1 = sq.z1 + round;
          grew = true;
        }
      }
    }
    for (let t = oz0; t <= oz1 && !grew; t += step) {
      if (inWorld(ox0, t)) {
        x0 = ox0 - round;
        grew = true;
      } else if (inWorld(ox1, t)) {
        x1 = ox1 + round;
        grew = true;
      } else if (t >= sq.z0 && t <= sq.z1) {
        if (beyond(sq.x0, t)) {
          x0 = sq.x0 - round;
          grew = true;
        } else if (beyond(sq.x1, t)) {
          x1 = sq.x1 + round;
          grew = true;
        }
      }
    }
    if (!grew) break;
    sq = square();
  }
  return sq;
}

// ───────────────────────── 그 밖 ─────────────────────────
/** 축척 막대: 화면에서 minPx~maxPx 길이가 되는 보기 좋은 거리 (1·2·5 × 10ⁿ m) */
export function scaleBar(scale, minPx = 48, maxPx = 120) {
  const target = maxPx / scale;
  const pow = 10 ** Math.floor(Math.log10(target));
  let meters = pow;
  for (const k of [5, 2, 1]) {
    if (k * pow <= target) {
      meters = k * pow;
      break;
    }
  }
  const px = meters * scale;
  return { meters, px, ok: px >= minPx * 0.6 };
}
/** 거리 글자: "바로 옆" / "약 320 m" / "약 1.2 km" */
export function formatDistance(m) {
  if (!Number.isFinite(m) || m < 0) return '';
  if (m < 10) return '바로 옆';
  if (m < 100) return `약 ${Math.round(m / 5) * 5} m`;
  if (m < 1000) return `약 ${Math.round(m / 10) * 10} m`;
  return `약 ${(Math.round(m / 100) / 10).toFixed(1)} km`;
}
