// 구역(zone) 레지스트리: 본 구역과, 그 밖으로 뻗는 길(성령길·성자길)을 구역 단위로 적어 둔다.
// 장면 코드가 "지금 이 구역(또는 그 토막)이 플레이어 가까이에 있는가"를 물어 먼 풍경을 필요할 때만 짓고 보이게 하려는 것이다.
// three.js 에 기대지 않는 순수 모듈. 새 구역을 더하는 법은 docs/dev/ZONE_EXPANSION.md.
import { BOUNDARY, LANDMARKS } from './map.js';
import { TRAILS, TRAIL_CORRIDOR, trailAt, onTrail } from './trails-data.js';

/** 구역의 풍경(지형 띠·길 표면·숲)을 짓고 보이기 시작하는 거리 (구역까지의 거리, m) */
export const ZONE_SHOW_RANGE = 220;
/** 보이던 구역을 다시 숨기는 거리. 경계에서 깜빡이지 않게 SHOW 보다 넉넉히 둔다 */
export const ZONE_HIDE_RANGE = 300;
/** 길 구역의 경계 상자가 중심선 바깥으로 두는 여유: 걸을 수 있는 통로(TRAIL_CORRIDOR) + 길섶 풍경 */
export const ZONE_MARGIN = TRAIL_CORRIDOR + 15;
/** 긴 길은 이 길이의 토막으로 나눠 짓는다 (m) */
export const ZONE_SECTION_LENGTH = 160;

const boxOf = (points, pad) => ({
  x0: Math.min(...points.map((p) => p[0])) - pad,
  x1: Math.max(...points.map((p) => p[0])) + pad,
  z0: Math.min(...points.map((p) => p[1])) - pad,
  z1: Math.max(...points.map((p) => p[1])) + pad,
});
const boxDistance = (b, x, z) => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1));

/** 길 하나를 토막으로 나눈다: { id, zone, trail, from, to, bounds, line(12m 간격 표본) } */
function sectionsOf(trail, zoneId) {
  const count = Math.max(1, Math.round(trail.length / ZONE_SECTION_LENGTH));
  const out = [];
  for (let i = 0; i < count; i++) {
    const from = (trail.length * i) / count;
    const to = (trail.length * (i + 1)) / count;
    const line = [];
    const steps = Math.max(1, Math.ceil((to - from) / 12));
    for (let k = 0; k <= steps; k++) {
      const p = trailAt(trail, from + ((to - from) * k) / steps);
      line.push([p.x, p.z]);
    }
    out.push({ id: `${trail.id}/${i}`, zone: zoneId, trail: trail.id, from, to, line, bounds: boxOf(line, ZONE_MARGIN) });
  }
  return out;
}

function trailZone(id, name, note) {
  const trails = TRAILS.filter((t) => t.zone === id);
  const sections = trails.flatMap((t) => sectionsOf(t, id));
  const main = trails.find((t) => t.main);
  return {
    id,
    name,
    kind: 'trail',
    always: false,
    /** 이 구역에 든 길 (trails-data.js 의 id, PATHS 의 trail) */
    paths: trails.map((t) => t.id),
    /** 이 구역의 장소 (map.js LANDMARKS 의 id) */
    places: LANDMARKS.filter((l) => l.trail && trails.some((t) => t.id === l.trail)).map((l) => l.id),
    /** 본 구역과 만나는 들머리 */
    entry: [main.pts[0].x, main.pts[0].z],
    bounds: boxOf(sections.flatMap((s) => [[s.bounds.x0, s.bounds.z0], [s.bounds.x1, s.bounds.z1]]), 0),
    sections,
    note,
  };
}

const coreBounds = boxOf(BOUNDARY, 30);
/**
 * 구역 목록.
 *   id, name, kind('core' | 'trail'), always(늘 지어 두는 구역), bounds{ x0, x1, z0, z1 }, paths[], places[], entry[x, z], sections[], note
 */
export const ZONES = [
  {
    id: 'core',
    name: '본 구역',
    kind: 'core',
    always: true,
    paths: [],
    places: LANDMARKS.filter((l) => !l.trail).map((l) => l.id),
    entry: null,
    bounds: coreBounds,
    sections: [],
    note: '월명동 자연성전 경계 안쪽 (OSM 경계 + 30m). 처음부터 다 지어 둔다.',
  },
  trailZone('seongryeong', '성령길', '하나님 전에서 서북쪽으로 능선을 넘어 내려가는 아스팔트 길과 쉼터누각 갈림의 곁가지.'),
  trailZone('seongja', '성자길', '동북쪽 마당 북쪽에서 산비탈을 내려가는 콘크리트 길, 별봉정 쪽 곁길, 포장 끝에서 공도까지의 흙길.'),
];
export const ZONE_BY_ID = Object.fromEntries(ZONES.map((z) => [z.id, z]));
/** 모든 길 구역의 토막 */
export const ZONE_SECTIONS = ZONES.flatMap((z) => z.sections);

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
/** 토막까지의 거리: 길 중심선에서 ZONE_MARGIN 안이면 0 */
export function sectionDistance(section, x, z) {
  return Math.max(0, lineDistance(section.line, x, z) - ZONE_MARGIN);
}
/** 구역까지의 거리 (m). 구역 안이면 0. 본 구역은 경계 상자, 길 구역은 가장 가까운 토막 */
export function zoneDistance(zone, x, z) {
  const z0 = typeof zone === 'string' ? ZONE_BY_ID[zone] : zone;
  if (z0.kind === 'core') return boxDistance(z0.bounds, x, z);
  let best = Infinity;
  for (const s of z0.sections) best = Math.min(best, sectionDistance(s, x, z));
  return best;
}
/** 이 구역의 풍경을 지어 보여야 할 만큼 플레이어 (x, z) 가까이에 있는가 */
export function isZoneNear(zone, x, z, range = ZONE_SHOW_RANGE) {
  const z0 = typeof zone === 'string' ? ZONE_BY_ID[zone] : zone;
  return z0.always || zoneDistance(z0, x, z) <= range;
}
/** (x, z) 가까이의 구역들 */
export function zonesNear(x, z, range = ZONE_SHOW_RANGE) {
  return ZONES.filter((zone) => isZoneNear(zone, x, z, range));
}
/** (x, z) 가까이의 길 토막들 (긴 길을 조금씩 지을 때) */
export function sectionsNear(x, z, range = ZONE_SHOW_RANGE) {
  return ZONE_SECTIONS.filter((s) => boxDistance(s.bounds, x, z) <= range && sectionDistance(s, x, z) <= range);
}
/**
 * 본 구역 안을 지나는 길에서 "길 위"로 치는 여유: 포장(차도) 가장자리에서 이만큼 밖까지 (m).
 * 성자길은 폭 4.5 m, 굽이의 터는 10 m 라 중심선에서의 거리로는 정할 수 없다 — 그 자리의 길 폭을 쓴다.
 * 「지금 있는 곳」은 들어설 때(ENTER)와 벗어날 때(LEAVE)의 여유를 달리해 길 가장자리에서 이름이 깜빡이지 않게 한다 (createTrailLabel).
 */
export const ON_ROAD_ENTER = 1;
export const ON_ROAD_LEAVE = 3;
/**
 * (x, z) 가 속한 구역: 길 통로 위면 그 길 구역, 아니면 본 구역 상자 안일 때 'core', 어디에도 없으면 null.
 * 본 구역 안에서는 길 위(포장 가장자리에서 margin 안)일 때만 길 구역으로 친다.
 */
export function zoneAt(x, z, margin = ON_ROAD_ENTER) {
  let best = null;
  let bd = TRAIL_CORRIDOR;
  for (const zone of ZONES) {
    if (zone.kind !== 'trail' || boxDistance(zone.bounds, x, z) > 0) continue;
    for (const s of zone.sections) {
      const d = lineDistance(s.line, x, z);
      if (d <= bd) {
        bd = d;
        best = zone;
      }
    }
  }
  // 본 구역 안을 지나는 길 위에서는(예: 성자길 대부분) 포장 위(가장자리에서 margin 안)일 때만 길 구역으로 친다
  const inCore = boxDistance(coreBounds, x, z) === 0;
  // (굽이의 넓은 터처럼 가까운 중심선이 좁은 곁길이어도, 어느 길이든 그 자리의 폭 + margin 안이면 길 위)
  if (best && inCore && !onTrail(x, z, margin)) best = null;
  if (best) return best.id;
  return inCore ? 'core' : null;
}

/** (x, z) 가 성령길·성자길 위(통로)면 그 길 구역의 이름 ('성령길'·'성자길'), 아니면 null. 화면의 「지금 있는 곳」·이전 위치 설명에 쓴다 */
export function trailZoneName(x, z, margin = ON_ROAD_ENTER) {
  const id = zoneAt(x, z, margin);
  const zone = id && ZONE_BY_ID[id];
  return zone && zone.kind === 'trail' ? zone.name : null;
}
/**
 * 「지금 있는 곳」의 길 이름 (main.js): 길 위로 들어설 때는 포장 + ON_ROAD_ENTER, 한번 길 이름이 붙은 뒤에는
 * 포장 + ON_ROAD_LEAVE 를 벗어나야 뗀다 (가장자리를 따라 걸을 때 이름이 깜빡이지 않게).
 * → (x, z) => 길 이름 | null
 */
export function createTrailLabel() {
  let last = null;
  return (x, z) => (last = trailZoneName(x, z, last ? ON_ROAD_LEAVE : ON_ROAD_ENTER));
}

/**
 * 구역(또는 토막)을 필요할 때 짓고 멀어지면 숨기는 데 쓰는 감시기.
 *   const watch = createZoneWatcher();              // 토막 단위는 createZoneWatcher({ items: ZONE_SECTIONS })
 *   const { show, hide } = watch.update(x, z);      // show: 새로 가까워진 것, hide: 멀어진 것 (경계에서 깜빡이지 않게 거리 둘을 쓴다)
 */
export function createZoneWatcher({ items = ZONES.filter((z) => !z.always), showRange = ZONE_SHOW_RANGE, hideRange = ZONE_HIDE_RANGE } = {}) {
  const active = new Set();
  const distance = (item, x, z) => (item.sections ? zoneDistance(item, x, z) : sectionDistance(item, x, z));
  return {
    active,
    update(x, z) {
      const show = [];
      const hide = [];
      for (const item of items) {
        const d = distance(item, x, z);
        if (!active.has(item.id) && d <= showRange) {
          active.add(item.id);
          show.push(item);
        } else if (active.has(item.id) && d > hideRange) {
          active.delete(item.id);
          hide.push(item);
        }
      }
      return { show, hide };
    },
  };
}
