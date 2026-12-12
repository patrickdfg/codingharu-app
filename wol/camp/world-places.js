// 미션/셸 공통 계약. day는 원안 순서, 실제 공개 순서는 미션 정의의 placeId를 사용한다.
// 미션에서 guideWorld(ctx, placeId)를 호출하면 목적지만 고른다. 도착 판정은 서버가 한다.
import { LANDMARK_BY_ID as marks, PRAYER, inWorld, inWater } from '../js/map.js';
import { destinations } from '../js/scene/camp-destinations.js';

const at = id => marks[id].spot ?? [marks[id].x, marks[id].z];
function place(id, name, point, day = 0, provisional = false) {
  return Object.freeze({ id, name, x: point[0], z: point[1], radius: 8, day, provisional });
}

const arrivals = {
  prayer:[PRAYER.x, PRAYER.z], saint:[marks.saint.x - 6, marks.saint.z + 4],
  field:[marks.field.x, marks.field.z], face:[marks.face.x + 5, marks.face.z + 4],
};
const missionPlaces = destinations.map(({id,name,day,provisional}) =>
  place(id,name,arrivals[id] ?? at(id),day,provisional));
export const WORLD_PLACES = Object.freeze([...missionPlaces, ...Object.values(marks)
  .filter(p => p.id !== 'museum' && !missionPlaces.some(q => q.id === p.id))
  .map(p => place(p.id, p.name, at(p.id))) ]);

export function validGround(x, z) {
  return Number.isFinite(x) && Number.isFinite(z) && Math.abs(x) < 5000 && Math.abs(z) < 5000 &&
    inWorld(x, z) && !inWater(x, z);
}

export function isStagingRoom(session) {
  return session?.mode === 'test' && ['r6-shared','r6-lab-a','r6-lab-b'].includes(session.id);
}

export function isShowcase(session) {
  if (session?.mode === 'demo' && session.settings?.publicTrial === true && session.id?.startsWith('demo-')) return true;
  return (session?.mode === 'test' && session.id === 'r5-showcase') || isStagingRoom(session);
}

export function sessionPlaces(session) {
  const configured = session.settings?.world?.places;
  return WORLD_PLACES.flatMap(p => {
    const location = configured?.[p.id];
    if (location && validGround(location.x, location.z)) {
      return [{ ...p, x: location.x, z: location.z, provisional: false }];
    }
    return session.mode === 'live' && p.provisional ? [] : [p];
  });
}

const aliases = new Map([
  ['prayer-hill', 'prayer'], ['yasim', 'master'], ['spirit-falls', 'spiritfalls'],
  ['spirit-seat', 'banquet'], ['holy-spirit-seat', 'banquet'], ['ss-pine', 'symbol'], ['prayer-pine', 'target'], ['saint-rock', 'saint'],
  ['stadium', 'field'], ['observatory', 'deck'], ['god-hall', 'godhall'], ['threshold-rock', 'face'], ['threshold', 'face'],
]);
export function worldPlace(id) {
  return WORLD_PLACES.find(p => p.id === (aliases.get(id) ?? id) || p.name === id);
}
