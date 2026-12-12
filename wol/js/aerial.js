// 사진 1 (2000×1239), 사진 6 (2000×1135). 화면 원점은 왼쪽 위, 세계 단위는 m.
// 같은 OSM 건물 중심과 물가 꼭짓점을 두 사진에서 각각 짚는다. 거리와 각을 보존하는 닮음 변환.
const controls = [
  // 작품/지형, 현지 지도 [동, 남], 사진 1 [u,v], 사진 6 [u,v]
  ['월명정', [0.078, -9.3], [996, 956], [949, 616]],
  ['청기와집', [-51.681, -157.573], [729, 219], [849, 352]],
  ['호수 북서 모서리', [-30.9, -35.2], [851, 834], [896, 570]],
  ['호수 북동 모서리', [22.1, -30], [1099, 851], [985, 578]],
  ['호수 남동 모서리', [17.1, 31.9], [1082, 1158], [980, 688]],
];
function register(column) {
  const mean = (cells) => cells.reduce(([x, z], [u, v]) => [x + u / cells.length, z + v / cells.length], [0, 0]);
  const [x0, z0] = mean(controls.map((row) => row[1]));
  const [u0, v0] = mean(controls.map((row) => row[column]));
  let dot = 0,
    cross = 0,
    norm = 0;
  for (const row of controls) {
    const [u, v] = [row[column][0] - u0, row[column][1] - v0];
    const [x, z] = [row[1][0] - x0, row[1][1] - z0];
    dot += u * x + v * z;
    cross += u * z - v * x;
    norm += u * u + v * v;
  }
  const a = dot / norm,
    b = cross / norm;
  const point = (u, v) => [x0 + a * (u - u0) - b * (v - v0), z0 + b * (u - u0) + a * (v - v0)];
  const errors = controls.map((row) => {
    const [x, z] = point(...row[column]);
    return Math.hypot(x - row[1][0], z - row[1][1]);
  });
  return { point, metresPerPixel: Math.hypot(a, b), rms: Math.sqrt(errors.reduce((s, e) => s + e * e, 0) / errors.length) };
}
export const DETAIL = register(2);
export const WIDE = register(3);
export const detail = DETAIL.point;
export const wide = WIDE.point;
export const located = ([x, z]) => ({ x, z });
const trace = (pixels) => pixels.map(([u, v]) => detail(u, v));
export const YASIM_FRONT = trace([
  [124, 791],
  [167, 800],
  [221, 809],
  [322, 830],
  [465, 854],
  [548, 872],
  [614, 889],
  [674, 936],
  [736, 988],
  [779, 1024],
  [779, 1040],
  [772, 1052],
]);
export const NORTH_FRONT = trace([
  [641, 260],
  [720, 312],
  [819, 384],
  [867, 437],
  [925, 509],
  [978, 572],
  [1018, 617],
]);
export const SPIRIT_RIDGE = [NORTH_FRONT.at(-1), detail(1242, 371), detail(1454, 582)];
export const OASIS_APRON = trace([
  [48, 703],
  [83, 705],
  [141, 718],
  [282, 750],
  [341, 824],
  [211, 808],
  [162, 799],
  [124, 791],
  [96, 778],
  [80, 762],
  [64, 746],
]);
export const BANQUET_OUTLINE = trace([
  [1018, 617],
  [1082, 636],
  [1150, 609],
  [1194, 566],
  [1216, 548],
  [1219, 514],
  [1227, 497],
  [1249, 494],
  [1263, 507],
  [1272, 549],
  [1304, 565],
  [1359, 630],
  [1455, 596],
  [1545, 537],
  [1591, 578],
  [1621, 650],
  [1515, 767],
  [1370, 856],
  [1250, 906],
  [1171, 899],
  [1139, 842],
  [1083, 765],
  [1037, 714],
  [988, 704],
]);
export const EAST_APRON = trace([
  [1190, 850],
  [1372, 853],
  [1326, 965],
  [1230, 1054],
  [1154, 1201],
  [1105, 1172],
  [1122, 1001],
]);
export const PRAYER_WALK = trace([
  [403, 515],
  [429, 484],
  [445, 448],
  [453, 409],
  [425, 392],
  [373, 355],
  [310, 302],
  [261, 264],
  [207, 219],
  [160, 185],
]);
// 흰 길 중앙선. 넓은 사진에서 읽은 대리석 길의 굽이를 그대로 쓴다.
export const LAWN_WALK = [
  // 운동장 쪽에서는 현판석 석축의 잔디 쪽 가장자리를 돌아간다.
  [638, 528],
  [613, 514],
  [582, 510],
  [551, 500],
  [519, 493],
  [488, 486],
  [463, 480],
  [456, 483],
  [439, 498],
].map((p) => wide(...p));
export const MARBLE_WIDTH = 2.2;
// 길 북쪽의 낙타바위와 반대편 산수경석. 앞면과 길 가장자리의 여유는 각각 20cm.
const [a, b] = LAWN_WALK.slice(-2);
const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
const normal = [(a[1] - b[1]) / len, (b[0] - a[0]) / len];
const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const beside = (d) => [mid[0] + normal[0] * d, mid[1] + normal[1] * d];
export const LAWN_PAIR = {
  mid,
  normal,
  yaw: Math.atan2(-normal[0], -normal[1]),
  camel: beside(MARBLE_WIDTH / 2 + 3.7 + 0.2),
  landscape: beside(-MARBLE_WIDTH / 2 - 0.85 - 0.2),
};
// 첫 사진의 지시선 끝 또는 식별되는 돌의 중심. 표식이 겹치는 소품은 설치대 안의 근사 위치.
export const STONE_PIXELS = {
  'dukkeobi-dol': [1101, 643],
  '33ton-bawi': [1019, 665],
  'horangi-dol': [942, 708],
  'gido-bawi': [801, 730],
  'daedunsan-sansugyeongseok': [730, 852],
  'bapsang-bawi': [320, 838],
  'doksuri-goeseok': [482, 503],
  'chogajip-dol': [325, 580],
  '163ton-bawi': [280, 588],
  '100ton-sansuhwa-jogakdol': [231, 603],
  'ojikju-hananim-bawi': [244, 582],
  'amnokgang-suseok': [550, 178],
  'guyeon-gugok': [562, 180],
  cheonjiam: [569, 186],
  saengmyeongseok: [575, 192],
  igeulseok: [546, 145],
  'saengmyeong-changjoseok': [307, 671],
  seonghwaseok: [261, 685],
  wolmyeongseok: [245, 702],
  'gil-suseok': [329, 698],
  'jeonpokgi-suseok': [286, 715],
  'hanggongmoham-suseok': [304, 735],
};
