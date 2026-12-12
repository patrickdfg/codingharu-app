// 성령길·성자길에서 운영자 확인을 기다리는 선택 (docs/dev/notes/roads-survey.md 8절 질문 1~6). 바꿀 때는 이 파일만 고친다.
// 지금 값은 확인을 받기 전에 쓰는 기본값이다 (docs/dev/notes/roads-build.md 「운영자 선택」).
// three.js·map.js 에 기대지 않는 순수 모듈: map.js·trails-data.js·scripts/geo/build-trails.mjs·시험이 같이 읽는다.
//
// 값을 바꾼 뒤 할 일
//   1. node scripts/geo/build-trails.mjs   길 자료(trails-points.js)를 다시 만든다. 자료에 만든 때의 선택이 함께 적혀,
//                                          다시 만들지 않으면 test/trails.test.js 가 알려 준다.
//   2. node scripts/gen_world_shape.js     서버용 세계 판정(통로)을 다시 뽑는다.
//   3. public/js/map.js 의 MAP_VERSION 을 하나 올린다 (저장해 둔 위치를 다시 엄격하게 확인하게).
//   4. npm test

export const TRAIL_CHOICES = Object.freeze({
  /**
   * 1. 성령길, 하나님 전 북쪽 110 m.
   *    'curve'    네이버 일반지도·OSM·공식 안내도가 그린, 서쪽으로 도는 길 (기본, 105 m · 평균 16 %)
   *    'straight' 운영자가 위성지도에 그린 곧은 선 (71 m · 평균 24.5 % — 아스팔트 한도 20 % 를 넘어 노반을 깎고 돋운다).
   *               도는 길 자리의 오솔길(OSM footway #49)은 그대로 남는다.
   */
  godhallNorth: 'curve',
  /**
   * 2. 성자길 들머리: ★(자갈 마당 북쪽 곧은 길의 끝)에서 위쪽 넓은 터까지 13 m.
   *    'footpath' 사람이 다니는 좁은 흙길 (기본). 별봉정 쪽 콘크리트 곁길은 차가 다니는 길로 그대로 둔다.
   *    'concrete' 본 길과 같은 콘크리트로 넓게 잇는다 (독립 검수 P3 의 제안).
   */
  seongjaEntry: 'footpath',
  /**
   * 3. 성자길 아래 끝.
   *    'road-end'   콘크리트가 끝난 뒤 흙길을 따라 북쪽 공도 끝까지 걸어갈 수 있다 (기본. 사진에 없는 마지막 57 m 는 곧게 이은 추정)
   *    'paving-end' 콘크리트 끝에서 멈춘다 (흙길·통로를 만들지 않고, 그 자리의 옛 산길은 그대로 둔다)
   */
  seongjaLowerEnd: 'road-end',
  /**
   * 5. 별봉정 자리.
   *    false  지금 자리 그대로 (넓은 항공사진의 표식, 기본 — 운영자 확인 전에는 옮기지 않는다)
   *    true   네이버 위성의 팔각 지붕·드론 사진이 가리키는 자리 (44.7, −226.2), 10.6 m 서쪽 (조사 CORE-03).
   *           성자길 곁길이 정자 터 옆을 터와 같은 높이로 지난다.
   */
  starPeakMoved: false,
  /**
   * 7. 본 구역 안의 조림지 (독립 검토 2026-11-30, 운영자 확인 대기).
   *    성령길 북쪽 비탈의 조림지 두 곳(trails-layout.js TRAIL_CLEARINGS)은 위성사진의 줄 맞춘 수관을 따른 약도인데,
   *    plantation-east(0.92 ha) 전부와 plantation-west(1.75 ha 가운데 0.72 ha)가 길을 넣기 전에도 걸을 수 있던 곳(본 구역)에 든다.
   *    true   지금처럼 심는다 (기본). 본 구역 안에서 제멋대로 난 숲 나무 low 219·high 310그루 대신 줄 맞춘 나무 254그루(충돌체)
   *    false  본 구역 안은 예전 숲 그대로 두고(나무·충돌체가 길을 넣기 전과 같다), 조림지는 본 구역 밖에만 심는다
   *           (plantation-east 는 없어지고 plantation-west 는 바깥 부분만 남는다)
   *    이 값은 길 자료(trails-points.js)·서버용 세계 판정과 무관하다 — 바꾼 뒤에는 아래 3·4 만 하면 된다.
   */
  oldAreaPlantations: true,
});
// 4. 구상 미술관 자리: 정해졌다 — 숨김·건물 없음 (places.js PLACE_META.museum). 자갈 마당은 따로 칠하지 않고 땅 그대로 둔다. 고를 것이 없다.
// 6. 감나무 주차장 = 지금의 첫 시작 지점 (map.js SPAWN). 시작 지점은 옮기지 않는다.
//    주차 진입로를 네이버 지도의 고리길로 다듬는 일(조사 ENT-01)은 해도 되지만 아직 하지 않았다.

/** 네이버 위성의 별봉정 팔각 지붕 (드론 사진으로 옮긴 자리 (45.1, −223.8) 와 3 m 안). starPeakMoved 가 true 일 때의 자리 */
export const STAR_PEAK_SURVEYED = Object.freeze([44.7, -226.2]);
