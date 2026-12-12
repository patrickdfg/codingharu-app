// 공식 사진과 돌보석 축제 자료를 따라 더한 곳들
//   하나님 전(앞면 양끝이 돌출된 하나의 전각), 생가터기념관(작은 2층 청기와),
//   연회장(성령정자·첨성대 모형·성령폭포·옥빛 연못), 예수님 동상과 자연성전 현판석, 오아시스 폭포(제1폭포),
//   돌보석 28점
import * as THREE from 'three';
import { LAWN_PAIR } from '../aerial.js';
import { FALL_CREST, BANQUET_Y, LAWN_POLY, lawnEdge, GODHALL, HANOK, LANDMARK_BY_ID, MEMORIAL, SPIRIT_PAV, STAR_TOWER, BANQUET_POOL, GODFALL_PAV, pathDistance, plazaEdge, STONES, addCollider, addWall, addFloor, rng, fbm } from '../map.js';
import { rockGeometry } from './nature.js';
import { makeSculptedPine } from './structures.js';
import { H, lam, STONE, STONE_DARK, GRANITE, WHITE, mesh, box, cyl, rock, place, strataRock, occlude, glowMat, canvasTex } from './kit.js';
import { hipRoof, polyRoof, stoneRailing } from './hanok.js';
import { rhinoStone, landscapePanel } from './specimen-stones.js';
import { buildRelief, hasCutout, cutoutAspect } from './relief.js';

import { eagle, recliningTiger, wrappedPine, gardenCart, poolSculptures } from './memorial-sculptures.js';
import { buildOasis } from './oasis.js';
import { buildHallForecourt } from './blue-forecourt.js';
import { buildTabletGarden } from './tablet-garden.js';
import { fieldHall } from './field-halls.js';
import { buildCheongsan } from './cheongsan.js';
import { buildSpiritCourt, horseShelf } from './spirit-court.js';
import { buildPrayerGarden, buildHillWood } from './hillside.js';
import { buildYasim, buildNorthWall, batch } from './rockwork.js';

const FONT = '"Apple SD Gothic Neo","Malgun Gothic","Noto Serif KR","Noto Sans KR",serif';

/** 틀(중심·방향) 기준 로컬 좌표 → 세계 좌표. 물체의 +z 가 앞 */
function local(fr, u, v) {
  const c = Math.cos(fr.yaw);
  const s = Math.sin(fr.yaw);
  return [fr.x + u * c + v * s, fr.z - u * s + v * c];
}
function buildGodHall(scene) {
  const fr = GODHALL;
  fieldHall(scene, fr, '하나님전');
  buildHallForecourt(scene, fr, makeSculptedPine);
  // 석등 한 쌍
  for (const side of [-1, 1]) {
    const [x, z] = local(fr, side * 5.5, 12.5);
    scene.add(stoneLantern(x, z));
    addCollider(x, z, 0.5);
  }
}

function stoneLantern(x, z) {
  const g = new THREE.Group();
  g.add(cyl(0.5, 0.6, 0.3, 8, GRANITE(), 0, 0.15, 0));
  g.add(cyl(0.16, 0.2, 1.2, 8, GRANITE(), 0, 0.9, 0));
  g.add(box(0.8, 0.12, 0.8, GRANITE(), 0, 1.55, 0));
  g.add(box(0.55, 0.55, 0.55, glowMat('#ffd27a', '#cfc9bc'), 0, 1.9, 0));
  g.add(mesh(new THREE.ConeGeometry(0.62, 0.45, 4).rotateY(Math.PI / 4), GRANITE()).translateY(2.4));
  place(g, x, z);
  return g;
}

// ───────────────────────── 생가터기념관 ─────────────────────────
function buildMemorial(scene) {
  const fr = MEMORIAL;
  fieldHall(scene, fr, '생가터기념관');
  // The retaining wall ends beside the first marble landing, leaving its full width open.
  const [bx, bz] = local(fr, -0.9, -7.2);
  const wall = box(12, 3.55, 0.72, lam('#9c9f96'));
  wall.position.set(bx, fr.y + 1.46, bz);
  wall.rotation.y = fr.yaw;
  scene.add(wall);
  addWall(bx - 6, bz, bx + 6, bz, 0.36);
}

// ───────────────────────── 폭포 위 정자 (돌기둥 탑 위의 정자) ─────────────────────────
// Both pavilions have open rooms. Exposed crossbeams, bracket arms and rafter
// tails are visible from the foot of the waterfalls.
function pavilionTimber(group, halfX, halfZ, y, wood, tail) {
  for (const side of [-1, 1]) {
    group.add(box(2 * halfX + 0.9, 0.21, 0.27, wood, 0, y, side * halfZ));
    group.add(box(0.26, 0.21, 2 * halfZ + 0.8, wood, side * halfX, y - 0.12, 0));
    for (const u of [-halfX, 0, halfX]) {
      group.add(box(0.33, 0.23, 0.86, wood, u, y - 0.27, side * halfZ));
      group.add(box(0.65, 0.15, 0.56, tail, u, y - 0.43, side * halfZ));
    }
    const count = Math.ceil((halfX * 2) / 0.26);
    for (let i = 0; i <= count; i++) {
      const u = halfX * ((2 * i) / count - 1);
      const rafter = cyl(0.063, 0.073, halfZ + 0.82, 8, tail, u, y + 0.36, side * (halfZ + 0.68) * 0.5);
      rafter.rotation.x = side * (Math.PI / 2 + 0.235);
      group.add(rafter);
    }
  }
  group.add(box(2 * halfX + 0.38, 0.22, 0.25, wood, 0, y + 0.64, 0));
}

function spiritPavilion(scene) {
  const { x, z } = SPIRIT_PAV,
    ground = H(x, z),
    tower = 6.55;
  const towerRadius = 2.45,
    g = new THREE.Group(),
    seed = rng(31);
  const stone = ['#827055', '#a79473', '#625a4c', '#9d8665', '#b29f7d'].map((c) => lam(c, { flatShading: true }));
  const timber = lam('#aa7446'),
    ends = lam('#ca975f'),
    white = lam('#e6e4d7');
  g.name = '성령폭포 오른쪽 돌기둥 위 정자';
  g.add(cyl(1.92, 2.28, tower, 8, stone[3], 0, tower / 2, 0));
  for (let i = 0; i < 25; i++) {
    const angle = (2 * Math.PI * i) / 25,
      radius = towerRadius + seed() * 0.33;
    const dx = Math.cos(angle) * radius,
      dz = Math.sin(angle) * radius;
    const bottom = Math.min(ground - 0.3, H(x + dx, z + dz) - 0.22) - ground;
    const top = tower - 0.14 - (seed() * 2.45 + 0.37 * Math.sin(angle * 4));
    const width = 0.4 + seed() * 0.18;
    const shaft = cyl(width * 0.89, width, top - bottom, 6, stone[i % stone.length], dx, (bottom + top) / 2, dz);
    shaft.rotation.y = angle + seed() * 0.27;
    g.add(shaft);
  }
  const corners = [
    [-2.16, -2.16],
    [2.16, -2.16],
    [2.16, 2.16],
    [-2.16, 2.16],
  ];
  for (const [u, v] of corners) {
    g.add(box(0.53, 1.85, 0.53, white, u * 0.82, tower - 0.22, v * 0.82));
    g.add(cyl(0.18, 0.21, 2.72, 14, timber, u * 0.82, tower + 2.31, v * 0.82));
  }
  g.add(box(4.68, 0.32, 4.68, white, 0, tower + 0.76, 0));
  g.add(stoneRailing(corners, tower + 0.92, { h: 0.7, color: white }));
  pavilionTimber(g, 1.79, 1.79, tower + 3.55, timber, ends);
  const roof = polyRoof(4.37, 1.9, 4, { color: '#76523b', ridgeColor: '#62513c', lift: 0.55 });
  roof.rotation.y = Math.PI / 4;
  roof.position.y = tower + 3.78;
  g.add(roof);
  g.rotation.y = -0.24;
  g.position.set(x, ground, z);
  scene.add(occlude(g));
  addCollider(x, z, 2.86);
}

// ───────────────────────── 연회장 · 성령폭포 ─────────────────────────
function buildBanquet(scene, fallMat, quality) {
  // 성령폭포 위 정자와 첨성대 모형
  spiritPavilion(scene);
  {
    const { x, z } = STAR_TOWER;
    const y = H(x, z);
    const g = new THREE.Group();
    g.add(box(8.5, 1.6, 8.5, WHITE(), 0, 0.5, 0));
    g.add(box(8.8, 0.15, 8.8, GRANITE(), 0, 1.35, 0));
    const pts = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      pts.push(new THREE.Vector2(2.1 - 0.75 * Math.pow(t, 1.4) + 0.12 * Math.sin(t * Math.PI), t * 8.2));
    }
    const tex = canvasTex(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#c9bfa8';
      ctx.fillRect(0, 0, w, h);
      const rows = 27;
      for (let r = 0; r < rows; r++) {
        const y0 = (r / rows) * h;
        const off = (r % 2) * 16;
        for (let c = -1; c < 17; c++) {
          const v = 180 + ((r * 31 + c * 17) % 40);
          ctx.fillStyle = `rgb(${v},${v - 8},${v - 24})`;
          ctx.fillRect(c * 32 + off + 1, y0 + 1, 30, h / rows - 2);
        }
      }
    });
    const tower = mesh(new THREE.LatheGeometry(pts, 24), lam('#ffffff', { map: tex }));
    tower.position.y = 1.4;
    g.add(tower);
    g.add(box(0.9, 0.9, 0.2, lam('#2a2622'), 0, 1.4 + 4.3, 1.62));
    for (const s of [-1, 1]) {
      g.add(box(3.0, 0.32, 0.32, GRANITE(), 0, 1.4 + 8.35, s * 1.25));
      g.add(box(0.32, 0.32, 3.0, GRANITE(), s * 1.25, 1.4 + 8.6, 0));
    }
    g.position.set(x, y, z);
    scene.add(occlude(g));
    addCollider(x, z, 4.6);
  }
  const P = BANQUET_POOL;
  buildSpiritCourt(scene, fallMat, quality, makeSculptedPine);
  // 사진처럼: 연못 앞 흰 백조 한 쌍과 사람 조각, 오른쪽 흰 말, 둘레의 버섯 모양 돌, 나무 탁자
  const figures = poolSculptures(horseShelf);
  figures.position.set(P.x, BANQUET_Y + .05, P.z);
  scene.add(figures);
  addCollider(P.x + .15, P.z + 8.15, .39);
  addCollider(P.x + 2, P.z + 7.69, .38);
  [[-7.4, -6, 4.35], [-11.6, -12.3, 4.6], [-15.7, -16.0, 4.9], [8.3, -7.8, 4.05], [13, -13.8, 4.45]].forEach(([dx, dz, hgt], i) => {
    const mx = P.x + dx;
    const mz = P.z + dz;
    scene.add(mushroomStone(mx, mz, hgt, i % 2 ? '#7a6f62' : '#9a8f80'));
    addCollider(mx, mz, 0.5);
  });
  const wood = lam('#7b3f2c');
  for (const [dx, dz, yaw] of [
    [-9.5, 12.1, -0.44],
    [-7.9, 14.8, -0.36],
  ]) {
    const tx = P.x + dx,
      tz = P.z + dz,
      table = new THREE.Group();
    for (let i = -2; i <= 2; i++) table.add(box(2.45, 0.09, 0.162, wood, 0, 0.79, i * 0.175));
    for (const side of [-1, 1]) {
      for (const n of [-1, 1]) table.add(box(2.45, 0.09, 0.14, wood, 0, 0.45, side * 0.75 + n * 0.078));
      for (const k of [-1, 1]) {
        const leg = box(0.13, 0.94, 0.12, wood, side * 0.85, 0.38, k * 0.35);
        leg.rotation.x = k * 0.42;
        table.add(leg);
      }
      table.add(box(0.14, 0.12, 1.64, wood, side * 0.85, 0.34, 0));
    }
    table.position.set(tx, BANQUET_Y + 0.05, tz);
    table.rotation.y = yaw;
    scene.add(table);
    addCollider(tx, tz, 0.91);
  }
  addCollider(P.x, P.z - 9.5, 1.58);
}

// ───────────────────────── 하나님 폭포 위 정자 ─────────────────────────
function buildGodFallPavilion(scene) {
  // 사진처럼: 폭포 꼭대기 바위 위에 흰 기둥으로 받친 흰 마루(흰 난간), 그 위 붉은 기둥·청기와 정자.
  // 밤에는 마루 아래가 하늘빛으로, 정자 안은 따뜻하게 빛남
  const { x, z } = GODFALL_PAV;
  const gy = FALL_CREST - .65;
  const g = new THREE.Group();
  g.name = '하나님폭포 위 정자';
  const white = glowMat('#3e9fbb', '#d7dbd8');
  const wood = glowMat('#ad6a2c', '#b77744');
  const floor = 2.4, eave = floor + 3.05;
  // 사진 7: 돌 위 흰 하부 기둥과 난간, 개방된 목조 마루 세 칸, 네 모서리가 들린 청기와.
  for (const u of [-2.7,0,2.7]) for(const v of [-1.68,1.68]) {
    g.add(box(.47,floor+1.8,.49,white,u,(floor-1.8)/2,v));
    g.add(cyl(.17,.21,eave-floor,12,wood,u,(floor+eave)/2,v));
  }
  g.add(box(6.25,.34,4.55,white,0,floor-.17,0));
  g.add(box(5.96,.11,4.25,lam('#84623e'),0,floor+.04,0));
  const corners=[[-2.95,-2.05],[2.95,-2.05],[2.95,2.05],[-2.95,2.05]];
  for(const v of [-2.04,2.04]) {
    for(const dy of [.34,.78]) g.add(box(5.98,.075,.09,white,0,floor+dy,v));
    for(let u=-2.8;u<=2.9;u+=.47) g.add(box(.07,.8,.08,white,u,floor+.4,v));
  }
  for(const u of [-2.94,2.94]) {
    for(const dy of [.34,.78])g.add(box(.09,.085,4.15,white,u,floor+dy,0));
    for(let v=-1.84;v<=1.87;v+=.46)g.add(box(.081,.8,.074,white,u,floor+.4,v));
  }
  for(const [u,v] of corners){
    g.add(box(.19,.95,.19,white,u,floor+.47,v));
    g.add(cyl(.075,.16,.13,8,white,u,floor+1.005,v));
  }
  for(const v of [-1.68,1.68]){
    g.add(box(5.75,.24,.28,white,0,floor-1.53,v));
    for(const u of [-2.7,0,2.7])g.add(box(.68,.24,.67,white,u,floor-.44,v));
  }
  pavilionTimber(g, 2.73, 1.71, eave, wood, glowMat('#e5a659', '#bf8b56'));
  g.add(box(5.48,.12,2.28,glowMat('#e0a05c','#af7a47'),0,eave+.57,0));
  const roof=hipRoof(7.95,5.95,1.48,{color:'#36626a',ridgeColor:'#9fada6',lift:.57});
  roof.position.y=eave+.3; g.add(roof);
  g.rotation.y=Math.PI/2; g.position.set(x,gy,z);
  scene.add(occlude(g));
  addFloor({x0:x-2.25,x1:x+2.25,z0:z-3.1,z1:z+3.1,y:gy+floor+.1});
  for(const u of [-2.7,2.7]) for(const v of [-1.68,1.68]) addCollider(x+v,z-u,.30);
}

/** 버섯 모양 돌 (돌기둥 위에 둥근 갓돌) — 연회장·폭포 둘레 */
function mushroomStone(x, z, h = 2.4, col = '#8f877a', capCol = '#cfcac0') {
  const g = new THREE.Group();
  g.add(box(0.55, h, 0.5, lam(col, { flatShading: true }), 0, h / 2, 0));
  const cap = mesh(new THREE.SphereGeometry(0.75, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), lam(capCol, { flatShading: true }));
  cap.scale.set(1, 0.45, 1);
  cap.position.y = h;
  g.add(cap);
  g.add(cyl(0.72, 0.72, 0.12, 10, lam(capCol, { flatShading: true }), 0, h, 0));
  place(g, x, z);
  return g;
}

/** 흰 조각상 (새·사람·말을 단순하게) */
function whiteStatue(x, z, kind, rot = 0) {
  const w = lam('#f1f0ec');
  const g = new THREE.Group();
  g.add(cyl(0.35, 0.4, 0.35, 10, w, 0, 0.17, 0));
  if (kind === 'swan') {
    g.add(mesh(new THREE.SphereGeometry(0.35, 10, 8), w).translateY(0.7));
    g.add(cyl(0.06, 0.09, 0.8, 6, w, 0.15, 1.15, 0));
    for (const s of [-1, 1]) {
      const wing = mesh(new THREE.ConeGeometry(0.25, 0.9, 6), w);
      wing.position.set(-0.05, 1.0, s * 0.3);
      wing.rotation.x = s * 0.5;
      g.add(wing);
    }
  } else if (kind === 'horse') {
    g.add(mesh(new THREE.SphereGeometry(0.45, 10, 8), w).translateY(1.0)).children[1].scale.set(1.5, 0.75, 0.7);
    g.add(cyl(0.12, 0.17, 0.7, 6, w, 0.65, 1.35, 0));
    for (const [lx, lz] of [[-0.45, -0.18], [-0.45, 0.18], [0.45, -0.18], [0.45, 0.18]]) g.add(cyl(0.06, 0.07, 0.75, 6, w, lx, 0.55, lz));
  } else {
    g.add(cyl(0.18, 0.3, 1.3, 10, w, 0, 1.0, 0));
    g.add(mesh(new THREE.SphereGeometry(0.17, 10, 8), w).translateY(1.8));
  }
  place(g, x, z, rot);
  return g;
}

// Sculptures in front of the memorial, between the two wings of prayer hill.
function buildMemorialSculptures(scene) {
  const M = MEMORIAL;
  const loc = (u, v) => local(M, u, v);
  {
    const [x, z] = loc(7.2, 4.0);
    const col = new THREE.Group();
    const w = lam('#efeee9');
    col.add(cyl(1.0, 1.1, 0.6, 16, w, 0, 0.3, 0));
    col.add(cyl(0.62, 0.66, 5.2, 16, w, 0, 3.2, 0));
    col.add(cyl(0.7, 0.62, 0.3, 16, w, 0, 2.6, 0));
    col.add(cyl(0.85, 0.7, 0.35, 16, w, 0, 5.95, 0));
    for (const [h, r] of [
      [0.67, 0.82],
      [2.49, 0.71],
      [2.64, 0.74],
      [5.8, 0.76],
      [6.07, 0.87],
    ])
      col.add(cyl(r, r + 0.025, 0.13, 24, w, 0, h, 0));
    const bird = eagle(1.04);
    bird.position.y = 6.14;
    col.add(bird);
    place(col, x, z, M.yaw);
    scene.add(col);
    addCollider(x, z, 1.0);
  }
  {
    const [x, z] = loc(4.6, 6.5);
    const st = new THREE.Group();
    const w = lam('#f1efe8');
    st.add(box(1.0, 1.0, 1.0, lam('#d9d6ce'), 0, 0.5, 0));
    st.add(cyl(0.2, 0.36, 1.6, 10, w, 0, 1.8, 0));
    st.add(mesh(new THREE.SphereGeometry(0.17, 10, 8), w).translateY(2.75));
    place(st, x, z, M.yaw);
    scene.add(st);
    addCollider(x, z, 0.6);
  }
  // 사진의 나머지: 왼쪽 앞 화강암 돌탑 위 독수리, 1층 앞 황토빛 큰 바위 무리, 오른쪽 고인돌(위에 호랑이),
  // 공룡 같은 회색 바위, 길게 누운 소나무, 흰 조각상들
  {
    const [x, z] = loc(-12.5, 9);
    const t = new THREE.Group();
    t.add(box(1.4, 6.5, 1.4, lam('#a9a7a0', { flatShading: true }), 0, 3.25, 0));
    for (let k = 0; k < 9; k++) t.add(box(1.48, 0.06, 1.48, lam('#8d8b85'), 0, 0.7 * k + 0.4, 0));
    const bird = eagle(0.9);
    bird.scale.y = 0.74;
    bird.position.y = 6.49;
    t.add(bird);
    place(t, x, z, M.yaw);
    scene.add(t);
    addCollider(x, z, 1.0);
  }
  {
    const [x, z] = loc(18.9, -8.2);
    const tiger = recliningTiger();
    tiger.position.set(x, H(x, z) + 1.62 + 3.85 + 0.96, z);
    scene.add(tiger);
  }
  {
    const [x, z] = loc(14, 6.5);
    const dino = new THREE.Group();
    const gc = lam('#8e9294', { flatShading: true });
    dino.add(rock(1.4, 1.0, 0.9, 0, 1.0, 0, 781, gc, 2));
    dino.add(rock(0.7, 0.6, 0.55, 1.5, 1.8, 0, 782, gc));
    dino.add(rock(0.5, 0.9, 0.5, 0.9, 1.4, 0, 783, gc));
    place(dino, x, z, M.yaw);
    scene.add(dino);
    addCollider(x, z, 1.4);
  }
  {
    const [x, z] = loc(10.5, 3);
    const p = wrappedPine(makeSculptedPine);
    p.position.set(x, H(x, z), z);
    p.rotation.y = M.yaw + 0.21;
    scene.add(p);
  }
  {
    const [x, z] = loc(25.2, 6.3),
      cart = gardenCart();
    place(cart, x, z, M.yaw + 1.42);
    scene.add(cart);
    addCollider(x, z, 0.83);
  }
  for (const [u, v, k] of [
    [19, 5, 'person'],
    [21.5, 3.5, 'person'],
    [3.2, 6.8, 'person'],
  ]) {
    const [x, z] = loc(u, v);
    scene.add(whiteStatue(x, z, k, M.yaw));
  }
}

/** 바위 여러 개를 한 번에 (x, y, z, sx, sy, sz, 회전, 색 0~1) */
function instRocks(scene, list, tones, seed = 1, rough = 0.15) {
  if (!list.length) return null;
  const m = new THREE.InstancedMesh(rockGeometry(seed, 1, rough), lam('#ffffff', { flatShading: true }), list.length);
  const m4 = new THREE.Matrix4();
  const c = new THREE.Color();
  list.forEach(([x, y, z, a, b, d, r, k], i) => {
    m4.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r, 0)), new THREE.Vector3(a, b, d));
    m.setMatrixAt(i, m4);
    m.setColorAt(i, c.set(tones[Math.floor(k * tones.length) % tones.length]));
  });
  m.castShadow = m.receiveShadow = true;
  m.computeBoundingSphere();
  scene.add(m);
  return m;
}

// ───────────────────────── 청기와집 뒤 대숲 ─────────────────────────
function buildBamboo(scene, quality) {
  const rand = rng(4545),
    stems = [],
    leaves = [];
  const hubs = [
    [-14, -9, 4],
    [-7, -16, 4.6],
    [2, -13, 3.8],
    [9, -19, 5],
    [-19, -10, 3],
    [-22, -16, 3.7],
    [-4, -7.5, 1.9],
    [4.4, -7.1, 1.4],
  ];
  const stemTex = canvasTex(
    24,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#bdc29a';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#727f5b';
      ctx.fillRect(0, 0, w, 6);
      ctx.fillStyle = '#d4cda7';
      ctx.fillRect(0, 6, w, 3);
    },
    { repeat: [1, 14] },
  );
  const blade = [];
  for (let n = 0; n < 26; n++) {
    const t = (n + 0.5) / 26,
      side = n % 2 ? -1 : 1;
    const x = t * 0.95,
      y = 0.34 * Math.sin(t * Math.PI) - 0.32 * t,
      reach = 0.18 + 0.25 * rand();
    const a = [x, y, 0],
      l = [x + 0.12, y + 0.025, side * reach * 0.55 - 0.048],
      r = [x + 0.15, y + 0.078, side * reach * 0.55 + 0.048],
      tip = [x + 0.25, y - 0.14, side * reach];
    blade.push(...a, ...l, ...r, ...l, ...tip, ...r);
  }
  const leaflet = new THREE.BufferGeometry();
  leaflet.setAttribute('position', new THREE.Float32BufferAttribute(blade, 3));
  leaflet.computeVertexNormals();
  for (let i = 0; i < (quality === 'low' ? 165 : 305); i++) {
    const [u, v, r] = hubs[i % hubs.length],
      ang = rand() * 2 * Math.PI,
      rad = Math.sqrt(rand()) * r;
    const [x, z] = local(HANOK, u + Math.cos(ang) * rad, v + Math.sin(ang) * rad);
    if (pathDistance(x, z) < 1.2) continue;
    const y = H(x, z) - 0.12,
      h = 4.3 + rand() * 3.8,
      lean = (rand() - 0.5) * 0.105,
      a = rand() * Math.PI * 2;
    stems.push([x, y, z, 1, h, 1, a, rand() < 0.62 ? '#81906a' : '#939b68', lean]);
    for (let j = 0; j < 10; j++) {
      const t = 0.37 + (0.64 * j) / 10,
        w = 1.04 + rand() * 0.65;
      leaves.push([
        x - Math.cos(a) * t * h * Math.sin(lean),
        y + h * t,
        z + Math.sin(a) * t * h * Math.sin(lean),
        w,
        w,
        w,
        a + j * 2.39,
        rand() < 0.55 ? '#566d43' : '#768652',
      ]);
    }
  }
  batch(
    scene,
    new THREE.CylinderGeometry(0.035, 0.056, 1, 6).translate(0, 0.5, 0),
    new THREE.MeshLambertMaterial({ map: stemTex }),
    stems,
    '청기와집 뒤 대나무 마디',
  );
  batch(scene, leaflet, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), leaves, '대숲 가지와 댓잎');
}

// ───────────────────────── 잔디밭 테두리 ─────────────────────────
function buildLawnEdge(scene, quality) {
  // 잔디밭 둘레의 낮은 돌 경계와 둥근 향나무, 가장자리를 따라 선 소나무 (사진·위성사진)
  const P = LAWN_POLY;
  const rand = rng(7070);
  const curb = [];
  const bushes = [];
  let walked = 0;
  const pines = [];
  for (let k = 0; k < P.length; k++) {
    const [ax, az] = P[k];
    const [bx, bz] = P[(k + 1) % P.length];
    const len = Math.hypot(bx - ax, bz - az);
    for (let d = 0; d < len; d += 0.9) {
      const x = ax + ((bx - ax) * d) / len;
      const z = az + ((bz - az) * d) / len;
      walked += 0.9;
      if (pathDistance(x, z) < 2 || plazaEdge(x, z) < 3) continue;
      if (rand() < .13) curb.push([x, H(x, z) + .04, z, .5 + rand() * .36, .18 + rand() * .21, .46, rand() * 6.28, rand()]);
      if (rand() < 0.12) bushes.push([x, H(x, z) + 0.45, z, 0.5 + rand() * 0.3, 0.4, 0.5, 0, 0]);
      if (walked > 14) {
        walked = 0;
        // 바깥쪽 3m
        const nx = -(bz - az) / len;
        const nz = (bx - ax) / len;
        for (const s2 of [-1, 1]) {
          const px = x + nx * s2 * 3.5;
          const pz = z + nz * s2 * 3.5;
          if (Math.hypot(px-LAWN_PAIR.mid[0],pz-LAWN_PAIR.mid[1]) > 13 && lawnEdge(px, pz) > 2 && pathDistance(px, pz) > 2 && plazaEdge(px, pz) > 4) {
            pines.push([px, pz]);
            break;
          }
        }
      }
    }
  }
  instRocks(scene, curb, ['#b9b5ab', '#a19d94', '#cfcbc2', '#8d8a83'], 7071, 0.12);
  if (bushes.length) {
    const m = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), lam('#3f6e35', { flatShading: true }), bushes.length);
    const m4 = new THREE.Matrix4();
    bushes.forEach(([x, y, z, r], i) => {
      m4.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(r, r * 0.8, r));
      m.setMatrixAt(i, m4);
    });
    m.computeBoundingSphere();
    scene.add(m);
  }
  pines.slice(0, quality === 'low' ? 10 : 22).forEach(([x, z], i) => {
    const t = makeSculptedPine(7100 + i, 1.0 + rand() * 0.45);
    t.position.set(x, H(x, z) - 0.1, z);
    t.rotation.y = rand() * 6.28;
    scene.add(t);
    addCollider(x, z, 0.5);
  });
}

// ───────────────────────── 북편돌조경 (청기와집 아래 ~ 운동장 북동쪽) ─────────────────────────
function buildNorthTerraces(scene, quality) {
  const at = buildNorthWall(scene, quality, makeSculptedPine);
  {
    const [x, z] = at(0.78, 17),
      pole = new THREE.Group(),
      metal = lam('#89918c'),
      frame = lam('#666e6a');
    pole.add(cyl(0.105, 0.21, 11.5, 10, metal, 0, 5.74, 0));
    pole.add(box(2.75, 0.11, 0.14, frame, 0, 11.64, 0), box(2.75, 0.11, 0.14, frame, 0, 13.41, 0));
    for (const u of [-1.3, 0, 1.3]) pole.add(box(0.09, 1.85, 0.15, frame, u, 12.52, 0));
    const lamp = glowMat('#ffeac2', '#c2c7b5');
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 4; c++) {
        const u = (c - 1.5) * 0.64,
          v = 11.95 + r * 0.56;
        pole.add(box(0.6, 0.51, 0.21, metal, u, v, 0.03), box(0.48, 0.39, 0.05, lamp, u, v, 0.16));
      }
    place(pole, x, z, HANOK.yaw);
    scene.add(pole);
    addCollider(x, z, 0.27);
  }
  {
    // The open goal at the right of the field sets the scale of the lowest rock course.
    const [x, z] = at(0.83, -5.6),
      goal = new THREE.Group(),
      paint = lam('#e1ded0');
    for (const u of [-2.5, 2.5]) goal.add(cyl(0.052, 0.052, 2.0, 8, paint, u, 1, 0));
    const bar = cyl(0.052, 0.052, 5.1, 8, paint, 0, 2, 0);
    bar.rotation.z = Math.PI / 2;
    goal.add(bar);
    const grid = [],
      line = (a, b) => grid.push(...a, ...b);
    for (let i = 0; i <= 25; i++) {
      const u = -2.5 + i * 0.2;
      line([u, 2, 0], [u, 1.6, -0.75]);
      line([u, 1.6, -0.75], [u, 0.04, -1.08]);
    }
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      line([-2.5, 1.6 * t, -1.08 + t * 0.33], [2.5, 1.6 * t, -1.08 + t * 0.33]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(grid, 3));
    goal.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#c9c8bb', transparent: true, opacity: 0.58 })));
    place(goal, x, z, HANOK.yaw);
    scene.add(goal);
    for (const u of [-2.5, 2.5]) addCollider(x + u * Math.cos(HANOK.yaw), z - u * Math.sin(HANOK.yaw), 0.1);
  }
  for (let i = 0; i < 6; i++) {
    const [x, z] = at((i + 0.5) / 6, 0.6);
    if (pathDistance(x, z) < 1.5) continue;
    scene.add(whiteStatue(x, z, i % 3 === 1 ? 'swan' : 'person', i));
  }
}

// ───────────────────────── 돌보석 28점 ─────────────────────────
const STONE_LOOK = {
  toad: ['#8b8476', '#7a7366', '#9a9284'],
  boulder: ['#c39a6b', '#b48a5c', '#d1ad80', '#a57b52'],
  crouch: ['#c29a5a', '#a87d44', '#d8b47a', '#5c4a36'],
  flat: ['#bdb8ad', '#aca79c', '#cbc6bb'],
  mountain: ['#4b4945', '#3d3b38', '#5a5853'],
  table: ['#a58d6b', '#947c5b', '#b59d7a'],
  carrier: ['#5d5b56', '#4c4a46', '#6b6963'],
  jet: ['#55534f', '#45433f'],
  suseok: ['#3a3836', '#2c2a28', '#4a4744'],
  torch: ['#8c6d4f', '#a5815c', '#6f553d'],
  round: ['#d7d1c6', '#c9c2b6', '#e1dbd0'],
  stele: ['#d9d8d3', '#c9c8c2', '#e6e5e0'],
  slab: ['#b7a487', '#9f8c70', '#cbb99b', '#7c6c58'],
  holey: ['#8f8c86', '#7d7a74', '#a19e98'],
  hut: ['#9b8c78', '#877967', '#b0a08a'],
  basin: ['#5b5852', '#4b4843', '#6b6862'],
};
/** 모양별로 자연석 하나 (크기 s 는 가장 긴 쪽 m) */
function stoneModel(shape, s, seed) {
  const g = new THREE.Group();
  const mat = lam('#ffffff', { vertexColors: true, flatShading: true });
  const piece = (sx, sy, sz, x, y, z, k = 0, rough = 0.2) => {
    const m = mesh(strataRock(seed * 7 + k, STONE_LOOK[shape] || STONE_LOOK.boulder, 2, rough), mat);
    m.scale.set(sx, sy, sz);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  const small = s < 1.7;
  let y0 = 0;
  if (small) {
    // 작은 수석은 화강암 좌대 위에
    g.add(box(s * 1.3 + 0.4, 0.7, s * 0.9 + 0.4, GRANITE(), 0, 0.35, 0));
    y0 = 0.7;
  }
  const h = s / 2;
  switch (shape) {
    case 'toad':
      piece(h * 1.1, h * 0.6, h * 0.95, 0, y0 + h * 0.5, 0, 0);
      piece(h * 0.55, h * 0.4, h * 0.5, 0, y0 + h * 0.75, h * 0.75, 1);
      break;
    case 'crouch':
      piece(h * 1.15, h * 0.62, h * 0.7, 0, y0 + h * 0.55, 0, 0);
      piece(h * 0.5, h * 0.45, h * 0.45, h * 1.0, y0 + h * 0.65, 0, 1);
      break;
    case 'flat':
    case 'table':
      piece(h * 1.2, h * 0.35, h * 0.95, 0, y0 + h * 0.3, 0, 0, 0.12);
      if (shape === 'table') piece(h * 0.5, h * 0.4, h * 0.45, -h * 0.9, y0 + h * 0.3, h * 0.2, 1);
      break;
    case 'mountain':
      piece(h * 1.2, h * 0.4, h * 0.6, 0, y0 + h * 0.35, 0, 0);
      piece(h * 0.45, h * 0.9, h * 0.45, -h * 0.45, y0 + h * 0.9, 0, 1);
      piece(h * 0.38, h * 0.65, h * 0.4, h * 0.45, y0 + h * 0.75, 0.05, 2);
      break;
    case 'carrier':
      piece(h * 1.4, h * 0.28, h * 0.45, 0, y0 + h * 0.28, 0, 0, 0.1);
      piece(h * 0.25, h * 0.25, h * 0.2, h * 0.3, y0 + h * 0.58, -h * 0.2, 1);
      break;
    case 'jet':
      piece(h * 1.1, h * 0.25, h * 0.35, 0, y0 + h * 0.35, 0, 0, 0.1);
      piece(h * 0.35, h * 0.1, h * 0.9, -h * 0.1, y0 + h * 0.35, 0, 1, 0.1);
      break;
    case 'torch':
      piece(h * 0.45, h * 1.0, h * 0.45, 0, y0 + h * 0.95, 0, 0);
      piece(h * 0.25, h * 0.5, h * 0.25, h * 0.1, y0 + h * 1.9, 0, 1);
      break;
    case 'round':
      piece(h * 0.9, h * 0.6, h * 0.75, 0, y0 + h * 0.55, 0, 0, 0.08);
      break;
    case 'stele': {
      // 오직 주 하나님 바위: 흰빛 큰 돌에 금빛 글씨 (공식 사진)
      piece(h * 0.68, h * 0.95, h * 0.28, 0, h * 0.92, 0, 0, 0.08);
      const tex = canvasTex(512, 256, (ctx, w, hh) => {
        ctx.clearRect(0, 0, w, hh);
        ctx.fillStyle = '#e8c56a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `700 92px ${FONT}`;
        ctx.fillText('오직 주', w / 2, 78);
        ctx.fillText('하나님', w / 2, 180);
      });
      tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      const plate = mesh(new THREE.PlaneGeometry(h * 0.95, h * 0.48), new THREE.MeshLambertMaterial({ map: tex, transparent: true }), { cast: false });
      plate.position.set(0, h * 1.05, h * 0.3);
      g.add(plate);
      break;
    }
    case 'holey':
      for (let i = 0; i < 5; i++) piece(h * (0.5 - i * 0.04), h * (0.45 + (i % 2) * 0.2), h * 0.4, (i - 2) * h * 0.32, y0 + h * (0.45 + (i % 3) * 0.25), (i % 2) * h * 0.2, i, 0.3);
      break;
    case 'hut':
      piece(h * 0.9, h * 0.45, h * 0.7, 0, y0 + h * 0.4, 0, 0);
      piece(h * 0.85, h * 0.4, h * 0.7, 0, y0 + h * 0.85, 0, 1, 0.12).scale.x *= 1.05;
      break;
    case 'basin': {
      piece(h * 1.15, h * 0.4, h * 0.85, 0, y0 + h * 0.35, 0, 0, 0.15);
      piece(h * 0.35, h * 0.5, h * 0.35, -h * 0.75, y0 + h * 0.7, 0, 1);
      const water = mesh(new THREE.CircleGeometry(h * 0.35, 16).rotateX(-Math.PI / 2), lam('#4e8d96'), { cast: false });
      water.position.set(h * 0.15, y0 + h * 0.74, 0);
      g.add(water);
      break;
    }
    case 'suseok':
      piece(h * 0.75, h * 0.7, h * 0.45, 0, y0 + h * 0.65, 0, 0, 0.22);
      break;
    default:
      piece(h * 1.1, h * 0.8, h * 0.85, 0, y0 + h * 0.7, 0, 0);
  }
  return g;
}

function buildStones(scene) {
  STONES.forEach((st, i) => {
    if (st.shape === 'rhino' || st.shape === 'slab') {
      const rhino = st.shape === 'rhino';
      scene.add(rhino ? rhinoStone(st) : landscapePanel(st));
      const width = st.size;
      for (const u of [-width*.32, 0, width*.32])
        addCollider(st.x + Math.cos(st.rot)*u, st.z - Math.sin(st.rot)*u, rhino ? .5 : .48);
      st.focus = [st.x,st.z];
      st.spot ??= [st.x + Math.sin(st.rot)*(width+2.2), st.z + Math.cos(st.rot)*(width+2.2)];
      return;
    }
    const g = stoneModel(st.shape, st.size, 40 + i * 3);
    place(g, st.x, st.z, st.rot, -0.15);
    scene.add(g);
    // 실제 사진으로 만든 부조 모델로 바꾸기 (사진을 다 받으면)
    if (hasCutout(st.work)) {
      g.userData.proxy = true;
      const a = cutoutAspect(st.work);
      const landscape = st.work === 'sansugyeongseok';
      const height = landscape ? 1.3 : a >= 1 ? st.size / a : st.size;
      const small = st.size < 1.7;
      let ped = null;
      if (small) {
        ped = box(st.size * 1.2 + 0.4, 0.7, Math.max(0.8, st.size * 0.6) + 0.3, GRANITE(), 0, 0.35, 0);
        place(ped, st.x, st.z, st.rot, -0.05);
        ped.visible = false;
        ped.userData.proxy = true;
        scene.add(ped);
      }
      buildRelief(scene, st.work, {
        x: st.x,
        z: st.z,
        yaw: st.rot,
        width: landscape ? st.size : null,
        conformToGround: !small,
        stoneSurface: true,
        grid: st.shape==='holey' || st.shape==='mountain' ? 60 : 48,
        height,
        y: H(st.x, st.z) + (small ? 0.65 : 0),
        sink: small ? 0 : landscape ? .23 : Math.min(.35, height * .06),
        depth: landscape ? .85 : Math.min(height, st.size) * ({flat:.54,table:.57,round:.51,crouch:.44,torch:.28,stele:.24,carrier:.42}[st.shape] ?? .38),
        back: 0.9,
        onReady: () => {
          g.visible = false;
          if (ped) ped.visible = true;
        },
      });
    }
    if (st.work === 'sansugyeongseok') {
      for(const u of [-1.45,0,1.45]) addCollider(st.x+Math.cos(st.rot)*u,st.z-Math.sin(st.rot)*u,.78);
    } else addCollider(st.x, st.z, Math.max(0.6, st.size * 0.48));
    st.focus = [st.x, st.z];
    // 순간이동할 때 설 자리: 돌 앞 (바라보는 방향 쪽)
    const d = st.size * 0.8 + 3.2;
    st.spot = [st.x + Math.sin(st.rot) * d, st.z + Math.cos(st.rot) * d];
  });
}

export function buildSacred(scene, { fallMat, quality = 'high' }) {
  buildGodHall(scene);
  buildMemorial(scene);
  buildBanquet(scene, fallMat, quality);
  buildGodFallPavilion(scene);
  buildYasim(scene, quality, makeSculptedPine);
  buildMemorialSculptures(scene);
  buildNorthTerraces(scene, quality);
  buildPrayerGarden(scene, quality, makeSculptedPine);
  buildHillWood(scene, quality);
  buildBamboo(scene, quality);
  buildLawnEdge(scene, quality);
  buildCheongsan(scene, makeSculptedPine);
  buildTabletGarden(scene, makeSculptedPine);
  buildOasis(scene, fallMat, makeSculptedPine);
  buildStones(scene);
  void fbm;
}
