// 장소 정보 통합 관리 (레지스트리).
//
// 위치·기본 이름·설명의 원본은 public/js/map.js 의 LANDMARKS 다 (항공사진·지도에 맞춰 놓은 좌표).
// 이 파일은 그 위에 "관리 정보"를 얹는다: 장소 유형, 검색용 별칭, 이전 명칭, 관련 3D 모형, 지도 표시 여부, 이용 가능 여부, 검수 상태.
//  · 장소의 고유 id 는 바뀌지 않는다. 이름이 바뀌어도 코스·미션·사용자 기록은 id 로 이어진다.
//  · 운영자가 관리자 화면에서 바꾼 값(덮어쓰기)은 서버가 /api/config 로 내려 주고 applyPlaceOverrides() 가 적용한다.
//    바꿀 수 있는 항목과 검사 규칙은 place-rules.js (서버와 같이 쓴다).
//  · 근거 없이 이름을 바꾸지 않는다. 확인이 필요한 장소는 review.status = 'needs-review' 로 표시만 한다 (목록: docs/WMD_CONTENT_REVIEW.md).
import { LANDMARKS, LANDMARK_BY_ID, COURSES, landmarkPin, inWorld, inWater } from './map.js';
import { WORKS_THUMBS } from './works-manifest.js';
import { PLACE_TYPES, PLACE_TYPE_BY_ID, RECOMMENDED, PLACE_LIMITS, normalizeOverride, effectivePlace, searchIn, chosung } from './place-rules.js';

export { PLACE_TYPES, PLACE_TYPE_BY_ID, RECOMMENDED, PLACE_LIMITS, chosung };

/** 기존 분류(group) → 유형. 개별 장소는 META 에서 따로 정한다 */
const GROUP_TYPE = {
  입구: 'entry',
  건물: 'building',
  비경: 'nature',
  폭포: 'nature',
  형상돌: 'work',
  작품: 'work',
  작품나무: 'work',
  돌보석: 'work',
  야심작: 'work',
  별봉: 'view',
  산책길: 'trail',
  체험: 'trail',
};

/** 공식 안내도·운영자 항공사진과 이름·위치를 대조한 날 (docs/WMD_CONTENT_REVIEW.md) */
export const PLACE_REVIEWED_AT = '2026-11-24';
const OK = (note) => ({ status: 'ok', note });
const CHECK = (note) => ({ status: 'needs-review', note });
// 근거 자료: 공식 「산책길·작품 안내」 지도 / 운영자가 준 항공사진(붉은 글씨 표기) / 작품 해설 자료(public/works/works.*.json)
const MAP = '공식 안내도 표기와 같음.';
const AERIAL = '항공사진 표기와 같음.';
const BOTH = '공식 안내도·항공사진 표기와 같음.';
const WORKS = '작품 해설 자료의 이름과 같음 (항공사진 범위 밖).';
const SPACING = (printed) => `항공사진 표기는 「${printed}」 — 띄어쓰기만 다름.`;

/**
 * 장소별 관리 정보. 여기에 없는 항목은 기본값을 쓴다.
 *   type      유형 (PLACE_TYPES 의 id)
 *   aliases   검색용 별칭 — 공식 자료에 실제로 적힌 다른 표기만 (지어낸 별명은 넣지 않는다. 띄어쓰기만 다른 표기는 검색이 알아서 찾는다)
 *   formerNames 이전 명칭 — 근거가 있을 때만
 *   model     관련 3D 모형: 만드는 함수 (파일). 모형이 없으면 ''
 *   listed    지도·검색·이름표·표지판에 보일지 (기본 true)      available 이용할 수 있는 곳인지 (기본 true)
 *   review    { status: 'ok' | 'needs-review', note }   reviewedAt 마지막 검수 일자 (기본 PLACE_REVIEWED_AT)
 */
export const PLACE_META = {
  gate: {
    type: 'entry',
    model: 'buildApproach → booth (scene/approach.js)',
    review: CHECK('공식 안내도·항공사진에 이름이 없는 곳 (입구는 두 자료의 범위 밖). 「입구 안내소」는 화면에 쓰려고 붙인 설명형 이름이라 실제 명칭 확인 필요. (검수 목록 R-14)'),
  },
  parking: {
    type: 'entry',
    aliases: ['주차장'],
    model: '',
    review: OK('운영자 확인(2026-11-24): 입구 초소 옆 주차 진입로(네이버 지도 P 표시 자리)가 감나무 주차장이다. 지금의 첫 시작 지점(입구)이 이 주차장의 들머리이고, 첫 시작 위치는 바꾸지 않는다.'),
    reviewedAt: '2026-11-24',
  },
  lake: { type: 'nature', aliases: ['월명호&월명정'], model: 'buildLake · buildLakeside · buildWater (scene/structures.js, scene/lakeside.js, scene/nature.js)', review: OK('공식 안내도에는 「월명호&월명정」으로 함께 적혀 있고, 항공사진 표기는 「월명호」.') },
  jeong: { type: 'view', aliases: ['월명호&월명정'], model: 'buildLake → buildOctPavilion (scene/structures.js, scene/hanok.js)', review: OK('공식 안내도에는 「월명호&월명정」으로 함께 적혀 있고, 항공사진 표기는 「월명정」.') },
  house: {
    type: 'temple',
    aliases: ['성자사랑의집'],
    model: 'buildHouse → buildHouseOfLove (scene/structures.js, scene/house.js)',
    review: OK('운영자 확인(2026-11-24): 설문의 「상자 사랑의 집」은 「성자 사랑의 집」의 오기다. 이름은 그대로 쓴다. 공식 표기 「성자사랑의집」은 띄어쓰기만 다르다.'),
    reviewedAt: '2026-11-24',
  },
  field: { type: 'nature', model: 'buildTerrain (scene/terrain.js) — 바닥만', review: OK(MAP) },
  lawn: { type: 'nature', model: 'buildLawnWalk (scene/lawn.js)', review: OK(MAP) },
  godhall: {
    type: 'temple',
    model: 'buildGodHall → fieldHall (scene/sacred.js, scene/field-halls.js)',
    review: CHECK('공식 안내도·항공사진 표기는 「하나님전」(붙여 씀), 우리 표기는 「하나님 전」. 유형 「성전」은 임시 분류. (검수 목록 R-04)'),
  },
  hanok: { type: 'building', model: 'buildBlueHouse → fieldHall (scene/structures.js, scene/field-halls.js)', review: OK(BOTH) },
  memorial: { type: 'building', model: 'buildMemorial → fieldHall (scene/sacred.js, scene/field-halls.js)', review: OK(BOTH) },
  banquet: { type: 'nature', model: 'buildBanquet → buildSpiritCourt (scene/sacred.js, scene/spirit-court.js)', review: OK(MAP) },
  spiritfalls: { type: 'nature', model: 'buildBanquet → buildSpiritCourt (scene/sacred.js, scene/spirit-court.js)', review: OK(BOTH) },
  jesus: {
    type: 'work',
    aliases: ['예수님상'],
    model: 'buildTabletGarden (scene/tablet-garden.js)',
    review: CHECK('항공사진 표기는 「예수님상」, 우리 표기는 「예수님 동상」. 어느 쪽을 쓸지 확인 필요. (검수 목록 R-05)'),
  },
  saint: { type: 'work', model: 'buildSaintRock · buildRelief (scene/structures.js, scene/relief.js)', review: OK(BOTH) },
  face: { type: 'work', aliases: ['큰바위얼굴바위'], model: 'buildBigFace · buildRelief (scene/structures.js, scene/relief.js)', review: OK('공식 안내도 표기와 같음. 항공사진 표기는 「큰바위얼굴바위」(별칭으로 등록).') },
  elephant: { type: 'work', model: 'buildElephant · buildRelief (scene/structures.js, scene/relief.js)', review: OK(AERIAL) },
  camel: { type: 'work', model: 'buildLawnWalk → camelRock (scene/lawn.js)', review: OK(MAP) },
  rockgarden: {
    type: 'work',
    model: 'buildNorthTerraces → buildNorthWall (scene/sacred.js, scene/rockwork.js)',
    review: CHECK('공식 안내도·항공사진에 이 이름이 없음 (항공사진에는 「북편돌조경」 표시선이 성령폭포까지 이어짐). 「성령폭포 돌조경」은 우리가 붙인 이름이라 확인 필요. (검수 목록 R-09)'),
  },
  master: { type: 'work', model: 'buildYasim (scene/rockwork.js)', review: OK(BOTH) },
  falls: { type: 'nature', model: 'buildWaterfall · buildGodFallPavilion (scene/structures.js, scene/sacred.js)', review: OK('공식 안내도·항공사진 표기는 「하나님폭포」 — 띄어쓰기만 다름.') },
  oasis: {
    type: 'nature',
    aliases: ['제1폭포', '월명동 제1폭포'],
    model: 'buildOasis (scene/oasis.js)',
    review: CHECK('항공사진 표기는 「오아시스폭포(제1폭포)」, 작품 해설 제목은 「월명동 제1폭포」, 우리 장소 이름은 「오아시스 폭포」. 대표 이름 확인 필요. (검수 목록 R-08)'),
  },
  cheongsan: { type: 'building', model: 'buildCheongsan (scene/cheongsan.js)', review: OK(MAP) },
  museum: {
    type: 'building',
    listed: false,
    available: false,
    model: 'buildMuseum (scene/structures.js) — 이용할 수 없는 곳이라 짓지 않음',
    review: OK('운영자 확인(2026-11-24): 구상 미술관은 지금 없는 곳. 지도·검색·이름표·코스에서 숨기고 건물 모형도 짓지 않는다 (id 는 남김).'),
    reviewedAt: '2026-11-24',
  },
  stonegarden: { type: 'work', model: 'buildNorthTerraces → buildNorthWall (scene/sacred.js, scene/rockwork.js)', review: OK(AERIAL) },
  symbol: { type: 'work', model: 'buildFeatureTrees → symbolPine (scene/structures.js)', review: OK(BOTH) },
  spirit: {
    type: 'work',
    aliases: ['성령솔', '성령사연소나무'],
    model: 'buildFeatureTrees → makeSculptedPine · buildRelief (scene/structures.js, scene/relief.js)',
    review: CHECK('공식 안내도·항공사진 표기는 「성령솔」, 작품 해설 제목은 「성령사연소나무」, 우리 표기는 둘을 합친 「성령사연소나무(성령솔)」. 대표 이름 확인 필요. (검수 목록 R-07)'),
  },
  realize: { type: 'work', model: 'buildFeatureTrees → makeSculptedPine · buildRelief (scene/structures.js, scene/relief.js)', review: OK(BOTH) },
  prayer: { type: 'nature', aliases: ['하나님길'], model: 'buildPrayerHill · buildPrayerGarden (scene/structures.js, scene/hillside.js)', review: OK('공식 안내도에는 「기도동산」과 「하나님길」이 나란히 적혀 있음 (하나님길은 검색 별칭으로만 연결). 항공사진 표기와 같음.') },
  target: { type: 'work', model: 'buildFeatureTrees → makeSculptedPine (scene/structures.js)', review: OK(AERIAL) },
  deck: { type: 'view', model: 'buildDeck (scene/structures.js)', review: OK(MAP) },
  starpeak: { type: 'view', model: 'buildStarPeak → buildOctPavilion (scene/structures.js, scene/hanok.js)', review: OK(MAP) },
  kingchair: { type: 'work', model: 'buildFeatureTrees → makeSculptedPine (scene/structures.js)', review: OK(MAP) },
  rootpine: {
    type: 'work',
    aliases: ['신부솔(뿌리솔)', '뿌리솔', '뿌리왕솔'],
    model: 'buildFeatureTrees → rootKingPine (scene/structures.js, scene/ridge-works.js)',
    review: CHECK('공식 안내도 표기는 「신부솔(뿌리솔)」, 우리 표기는 「뿌리왕솔(신부솔)」, 작품 해설 제목은 「뿌리왕솔」. 「뿌리솔」과 「뿌리왕솔」 중 어느 것이 맞는지 확인 필요. (검수 목록 R-06)'),
  },
  nonggol: { type: 'trail', model: 'buildRidgeWalk → trailShelter (scene/ridge-works.js)', review: OK(MAP) },
  shelter: { type: 'trail', model: 'buildRidgeWalk → trailShelter (scene/ridge-works.js)', review: OK(MAP) },
  'yasim-eagle': { type: 'work', model: 'buildYasim (scene/rockwork.js)', review: OK(MAP) },
  pinetrail: {
    type: 'trail',
    model: '',
    review: CHECK('공식 안내도·항공사진에 이름이 없는 곳. 「소나무산책로」라는 이름과 위치의 근거를 확인하지 못함 — 운영자 확인 필요. (검수 목록 R-11)'),
  },
  // 성령길·성자길: 운영자가 준 네이버 위성지도의 선과 드론 사진으로 놓은 길 (docs/dev/notes/roads-survey.md). 좌표는 public/js/trails-points.js
  'seongryeong-gil': {
    type: 'trail',
    model: 'buildTrails (scene/trails.js) — 길 표면·통로 지형·길가 숲',
    review: CHECK('공식 안내도에는 「성령길 2.6 km 끝 다리골까지」라고 적혀 있다. 운영자가 위성지도에 그려 준 구간(약 1.26 km)까지만 만들었다. 하나님 전 북쪽은 지도대로 도는 길로 놓았다 (그려 준 선은 곧은 선 — 조사 8절 질문 1).'),
  },
  'seongja-gil': {
    type: 'trail',
    model: 'buildTrails (scene/trails.js) — 길 표면·통로 지형·길가 숲',
    review: CHECK('모양은 드론 사진의 흰 콘크리트 길을 따랐다 (약 670 m, 굽이 8곳, 90 m 내려감). 포장이 끝난 뒤의 흙길은 위성지도에 그려 준 선대로 공도 끝까지 이었다. 들머리 13 m 와 흙길의 굽이는 확인 필요 (조사 8절 질문 2·3).'),
  },
  // 돌보석: 항공사진의 붉은 글씨 표기와 대조
  'st-dukkeobi-dol': { review: OK(AERIAL) },
  'st-33ton-bawi': { review: OK(SPACING('33톤바위')) },
  'st-horangi-dol': { review: OK(SPACING('호랑이바위')) },
  'st-gido-bawi': { aliases: ['성령바위'], review: OK('항공사진 표기는 「기도바위(성령바위)」 — 「성령바위」를 별칭으로 등록.') },
  'st-daedunsan-sansugyeongseok': { review: OK(AERIAL) },
  'st-bapsang-bawi': { review: OK(AERIAL) },
  'st-hanggongmoham-suseok': { review: OK(SPACING('항공모함수석')) },
  'st-jeonpokgi-suseok': { review: OK(SPACING('전폭기수석')) },
  'st-sansugyeongseok': { review: OK(WORKS) },
  'st-wolmyeongseok': { review: OK(AERIAL) },
  'st-seonghwaseok': { review: OK(AERIAL) },
  'st-saengmyeong-changjoseok': { review: OK(AERIAL) },
  'st-gil-suseok': { review: OK(SPACING('길수석')) },
  'st-ojikju-hananim-bawi': { review: OK(SPACING('오직주하나님바위')) },
  'st-100ton-sansuhwa-jogakdol': { review: OK(AERIAL) },
  'st-163ton-bawi': { review: OK(SPACING('163톤바위')) },
  'st-doksuri-goeseok': { review: OK(SPACING('독수리형상괴석')) },
  'st-chogajip-dol': { review: OK(AERIAL) },
  'st-amnokgang-suseok': { review: OK(AERIAL) },
  'st-guyeon-gugok': { review: OK(AERIAL) },
  'st-cheonjiam': { review: OK(AERIAL) },
  'st-saengmyeongseok': { review: OK(AERIAL) },
  // 작품 해설(이글석): “‘이글석’, 즉 ‘독수리석’이라 부릅니다.” — 해설에 적힌 다른 이름이라 검색 별칭으로만
  'st-igeulseok': { aliases: ['독수리석'], review: OK(AERIAL) },
  'st-koppulso-bawi': { review: OK(WORKS) },
};

/** 돌보석의 3D 모형: 모양(shape)에 따라 만드는 함수가 다르다 */
function stoneModel(l) {
  if (l.shape === 'rhino') return 'buildStones → rhinoStone (scene/sacred.js, scene/specimen-stones.js)';
  if (l.shape === 'slab') return 'buildStones → landscapePanel (scene/sacred.js, scene/specimen-stones.js)';
  return 'buildStones → stoneModel · buildRelief (scene/sacred.js, scene/relief.js)';
}

// map.js 가 정해 둔 원래 값 (운영자가 바꿔도 여기로 되돌릴 수 있다). 장면을 짓는 코드는 좌표를 바꾸지 않으므로 처음에 한 번 적어 둔다
for (const l of LANDMARKS) l.base = { name: l.name, desc: l.desc, x: l.x, z: l.z };

/** 덮어쓰기와 무관한 기본 정보 (place-rules.js effectivePlace 의 base 모양) */
function baseRow(l) {
  const meta = PLACE_META[l.id] || {};
  const courses = COURSES.filter((c) => c.steps.includes(l.id)).map((c) => c.id);
  return {
    id: l.id,
    name: l.base.name,
    desc: l.base.desc,
    aliases: [...(meta.aliases || [])],
    formerNames: [...(meta.formerNames || [])],
    type: meta.type || GROUP_TYPE[l.group] || 'nature',
    group: l.group,
    x: l.base.x,
    z: l.base.z,
    work: l.work || null,
    photo: l.work && WORKS_THUMBS[l.work] ? WORKS_THUMBS[l.work] : null,
    stone: !!l.stone,
    model: meta.model ?? (l.stone ? stoneModel(l) : ''),
    listed: meta.listed !== false,
    available: meta.available !== false,
    courses,
    recommended: courses.length > 0,
    review: meta.review ? { ...meta.review } : { status: 'ok', note: '' },
    reviewedAt: meta.reviewedAt || PLACE_REVIEWED_AT,
  };
}

/** 운영자가 바꾼 값 (id → 정리된 덮어쓰기). 마지막으로 받은 것 */
let overrides = {};
/** 3D 장면을 짓는 동안에는 명소 좌표를 건드리지 않는다 (모형·충돌체·숲이 사람마다 달라지지 않게) */
let positionsHeld = false;

/** 좌표 덮어쓰기를 명소에 적용: 지도 핀·바로 가기 도착 자리가 새 좌표가 된다. 3D 모형과 바라볼 곳(focus)은 그대로 둔다 */
function moveLandmark(l, x, z) {
  if (!l.moved) l.moved = { pin: l.pin, spot: l.spot, portraitSpot: l.portraitSpot, photoView: l.photoView, pitch: l.pitch };
  l.x = x;
  l.z = z;
  l.pin = [x, z];
  l.spot = [x, z];
  // 원래 자리의 모형에 맞춰 둔 세로 화면 자리·사진 구도는 새 자리에서는 쓰지 않는다
  l.portraitSpot = undefined;
  l.photoView = undefined;
  l.pitch = undefined;
}
function restoreLandmark(l) {
  l.x = l.base.x;
  l.z = l.base.z;
  if (!l.moved) return;
  Object.assign(l, l.moved);
  delete l.moved;
}

/** 모든 장소 (숨긴 장소 포함). 덮어쓰기를 적용하면 다시 만들어진다 */
export let PLACES = [];
export let PLACE_BY_ID = {};
function rebuild() {
  PLACES = LANDMARKS.map((l) => {
    const p = effectivePlace(baseRow(l), overrides[l.id]);
    // 명소(map.js) 쪽에도 반영한다: 이름·설명·숨김은 바로, 좌표는 장면을 다 지은 뒤에
    l.name = p.name;
    l.desc = p.desc;
    l.hidden = !p.listed;
    if (!positionsHeld) {
      if (p.moved) moveLandmark(l, p.x, p.z);
      else restoreLandmark(l);
    }
    p.pin = p.moved ? [p.x, p.z] : landmarkPin(l);
    return p;
  });
  PLACE_BY_ID = Object.fromEntries(PLACES.map((p) => [p.id, p]));
}
rebuild();

/**
 * 운영자가 바꾼 값 적용. list: [{ id, name?, desc?, aliases?, formerNames?, type?, listed?, available?, reviewedAt?, reviewStatus?, note?, x?, z? }]
 *  · 여러 번 불러도 결과가 같다 (먼저 원래 값으로 되돌린 뒤 다시 적용한다). 빈 목록이면 모두 원래대로.
 *  · 이름을 바꾸면 원래 이름은 검색용 이전 명칭으로 남는다. 모르는 id·규칙에 맞지 않는 값은 버린다.
 *  · 좌표(x, z)는 세계 안이고 물속이 아닐 때만 받는다.
 */
export function applyPlaceOverrides(list) {
  overrides = {};
  for (const o of Array.isArray(list) ? list : []) {
    if (!o || typeof o.id !== 'string' || !LANDMARK_BY_ID[o.id]) continue;
    const clean = normalizeOverride(o);
    if ('x' in clean && !(inWorld(clean.x, clean.z) && !inWater(clean.x, clean.z))) {
      delete clean.x;
      delete clean.z;
    }
    if (Object.keys(clean).length) overrides[o.id] = clean;
  }
  rebuild();
  return PLACES;
}

/**
 * 3D 장면을 짓기 시작할 때 true, 다 지은 뒤 false 로 부른다 (main.js).
 * 잡아 둔 동안에는 운영자가 좌표를 바꾼 장소라도 명소(LANDMARKS)의 x·z 는 원래 값이라서, 건물·바위·나무가 원래 자리에 지어진다.
 * 장소 목록(PLACES)의 x·z 는 언제나 운영자가 정한 좌표다.
 */
export function holdPlacePositions(on) {
  positionsHeld = !!on;
  rebuild();
}

/** 지금 적용된 덮어쓰기 목록 (서버에서 받은 것과 같은 모양) */
export function currentPlaceOverrides() {
  return Object.entries(overrides).map(([id, o]) => ({ ...o, id }));
}

/** 지도·검색에 보이는 장소 */
export function listedPlaces() {
  return PLACES.filter((p) => p.listed);
}
/** 추천 탐방 장소: 추천 코스에 들어 있고 지금 갈 수 있는 곳 */
export function recommendedPlaces() {
  return PLACES.filter((p) => p.recommended && p.listed && p.available);
}

/**
 * 장소 검색: 이름·별칭·이전 명칭·분류, 초성("ㅇㅁㅎ")으로도 찾고 띄어쓰기는 무시한다. 숨긴 장소는 나오지 않는다.
 * opts.type: 유형 id 또는 'recommended' (추천 코스에 든 장소)
 * @returns {Array<{place, score, matched}>} 점수 높은 순
 */
export function searchPlaces(query, { type = null, limit = 20 } = {}) {
  return searchIn(PLACES, query, { type, limit });
}

/** 코스에서 숨긴 장소·이용할 수 없는 장소를 뺀 방문 순서 */
export function courseSteps(course) {
  return course.steps.filter((id) => PLACE_BY_ID[id] && PLACE_BY_ID[id].listed && PLACE_BY_ID[id].available);
}

/**
 * 서버가 아는 장소 목록 (기본값). 운영자가 바꾼 값은 들어 있지 않다 — 서버는 여기에 저장소의 덮어쓰기를 얹어 쓴다
 * (place-rules.js mergePlaces, server/features/places.js). 숨긴 장소도 들어 있다 (listed·available 로 구분).
 */
export function serverPlaces() {
  const r = (v) => Math.round(v * 10) / 10;
  return LANDMARKS.map((l) => {
    const b = baseRow(l);
    return { ...b, x: r(b.x), z: r(b.z), work: b.work || '', photo: b.photo || '' };
  });
}
