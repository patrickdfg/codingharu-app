// 입구 안내소에서 성자 사랑의 집까지. 모든 배치는 오르막 진행 거리와 좌우 간격(m)으로 정한다.
import * as THREE from 'three';
import { approachAt, APPROACH_LENGTH, PHOTO_STATIONS as S, PARKING_END, parkingEdges, roadHalfWidth, blend } from '../approach.js';
import { terrainHeight as H, rng, addWall, addCollider } from '../map.js';
import { mesh, lam, canvasTex } from './kit.js';
import { getTreeParts, rockGeometry } from './nature.js';
import { pineBough } from './needles.js';
import { deciduousBough } from './hillside.js';
import { FONT } from './text.js';

const box = new THREE.BoxGeometry(1, 1, 1);
const pole = new THREE.CylinderGeometry(1, 1, 1, 8);
const limb = new THREE.CylinderGeometry(0.63, 1, 1, 6);
const pebble = rockGeometry(15, 0, 0.32);
const boulder = rockGeometry(38, 1, 0.38);
const lampCap = new THREE.CylinderGeometry(0.18, 1, 1, 8);
const roadReflector = new THREE.CylinderGeometry(1, 1, 1, 12).rotateZ(Math.PI / 2);
const up = new THREE.Vector3(0, 1, 0);

function piece(parent, geometry, tint, x, y, z, w, h, d) {
  const obj = new THREE.Object3D();
  obj.userData = { geometry, tint };
  obj.position.set(x, y, z);
  obj.scale.set(w, h, d);
  parent.add(obj);
  return obj;
}
function block(g, color, x, y, z, w, h, d) {
  return piece(g, box, color, x, y, z, w, h, d);
}
function rod(g, color, a, b, radius, geometry = pole) {
  const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const obj = piece(g, geometry, color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, radius, dir.length(), radius);
  obj.quaternion.setFromUnitVectors(up, dir.normalize());
  return obj;
}
// 로컬 +x는 올라갈 때 오른쪽, +z는 아래쪽(안내소 창구가 향하는 쪽).
function at(parent, s, side, yaw = 0) {
  const { x, z, nx, nz } = approachAt(s, side);
  const g = new THREE.Group();
  g.position.set(x, H(x, z), z);
  g.rotation.y = Math.atan2(-nz, nx) + yaw;
  parent.add(g);
  return g;
}
function solid(g, w, d) {
  g.updateWorldMatrix(true, false);
  const corners = [
    [-w, -d],
    [w, -d],
    [w, d],
    [-w, d],
  ].map(([x, z]) => new THREE.Vector3(x / 2, 0, z / 2).applyMatrix4(g.matrixWorld));
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % 4];
    addWall(a.x, a.z, b.x, b.z, 0.2);
  });
}

// 같은 도형의 창틀·배수구·나뭇가지·자연석을 색상별로 나누지 않고 한 번에 그린다.
function batchProps(root, scene) {
  root.updateMatrixWorld(true);
  const groups = new Map();
  const signs = [];
  root.traverse((o) => {
    const geometry = o.userData.geometry;
    if (o.isMesh) signs.push(o);
    if (!geometry) return;
    if (!groups.has(geometry)) groups.set(geometry, []);
    groups.get(geometry).push(o);
  });
  const color = new THREE.Color();
  for (const [geometry, items] of groups) {
    const mat = items[0].userData.surface || lam('#ffffff', { vertexColors: !!geometry.attributes.color });
    const batch = new THREE.InstancedMesh(geometry, mat, items.length);
    items.forEach((o, i) => {
      batch.setMatrixAt(i, o.matrixWorld);
      batch.setColorAt(i, color.set(o.userData.tint));
    });
    batch.castShadow = batch.receiveShadow = true;
    batch.computeBoundingSphere();
    scene.add(batch);
  }
  for (const sign of signs) scene.attach(sign);
}

function concrete() {
  const rand = rng(5386);
  return canvasTex(1024, 384, (ctx, w, h) => {
    ctx.fillStyle = '#c8c4b6';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 26000; i++) {
      ctx.fillStyle = i % 3 ? 'rgba(86,80,67,.10)' : 'rgba(255,252,236,.34)';
      ctx.fillRect(rand() * w, rand() * h, rand() * 1.7 + 0.6, rand() * 2.2 + 0.7);
    }
    // 쓸어 낸 결, 판 사이 줄눈, 간간이 갈라져 나간 실금.
    for (let i = 0; i < 600; i++) {
      ctx.fillStyle = 'rgba(116,111,93,.08)';
      ctx.fillRect(rand() * w, rand() * h, 0.8, 6 + rand() * 45);
    }
    for (const x of [3, 263, 504, 774]) {
      ctx.strokeStyle = 'rgba(73,73,63,.55)';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 1, h / 2);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let i = 0; i < 5; i++) {
      let x = rand() * w,
        y = rand() * h;
      ctx.strokeStyle = 'rgba(84,81,68,.48)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let k = 0; k < 10; k++) {
        x += 4 + rand() * 10;
        y += (rand() - 0.54) * 13;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  });
}
function surfaceTexture(hedge) {
  const rand = rng(hedge ? 215 : 583);
  return canvasTex(192, 96, (ctx, w, h) => {
    ctx.fillStyle = hedge ? '#466b36' : '#777461';
    ctx.fillRect(0, 0, w, h);
    const palette = hedge ? ['#537b41', '#688c49', '#3c6031', '#759652', '#344f2c'] : ['#696852', '#85806a', '#666753', '#73795b'];
    for (let i = 0; i < (hedge ? 2300 : 600); i++) {
      ctx.fillStyle = palette[i % palette.length];
      ctx.fillRect(rand() * w, rand() * h, 1 + rand() * 4, hedge ? 1 + rand() * 3 : 4 + rand() * 24);
    }
    if (!hedge) {
      ctx.fillStyle = 'rgba(48,53,40,.38)';
      for (let x = 0; x < w; x += 9) ctx.fillRect(x, 0, 1.2, h);
      ctx.fillRect(0, 0, 3, h);
    }
  });
}

// 가로 단면을 중심선에 수직으로 이어서 굽이에서도 옹벽·포장·화단 사이가 벌어지지 않는다.
// 각 단면 꼭짓점은 [중심선에서 오른쪽 거리, 그 자리의 지면 위 높이]다.
function strip(scene, name, start, end, section, material, { repeat = [4, 1], step = 1.3, capped = false } = {}) {
  const pos = [],
    uv = [],
    index = [];
  const n = Math.ceil((end - start) / step);
  for (let i = 0; i <= n; i++) {
    const s = start + ((end - start) * i) / n;
    const row = section(s);
    for (let k = 0; k < row.length; k++) {
      const [offset, lift] = row[k];
      const { x, z } = approachAt(s, offset);
      pos.push(x, H(x, z) + lift, z);
      uv.push(s / repeat[0], (offset + lift) / repeat[1]);
      if (i && k) {
        const d = i * row.length + k,
          b = d - row.length;
        index.push(b - 1, b, d - 1, b, d, d - 1);
      }
    }
  }
  if (capped) {
    for (const endIndex of [0, n]) {
      const row = section(endIndex ? end : start);
      const base = pos.length / 3;
      for (let k = 0; k < row.length; k++) {
        const v = (endIndex * row.length + k) * 3;
        pos.push(pos[v], pos[v + 1], pos[v + 2]);
        uv.push((row[k][0] - row[0][0]) / repeat[0], row[k][1] / repeat[1]);
      }
      for (let k = 1; k < row.length - 1; k++) {
        if (endIndex) index.push(base, base + k, base + k + 1);
        else index.push(base, base + k + 1, base + k);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const obj = mesh(geo, material, { cast: false });
  obj.name = name;
  scene.add(obj);
}
const wallHeight = (s) => 0.58 + 0.24 * blend(S[2], S[6], s) - 0.35 * blend(S[12] - 5, S[13], s);
function paving(scene) {
  const road = new THREE.MeshLambertMaterial({ map: concrete() });
  const wall = new THREE.MeshLambertMaterial({ map: surfaceTexture(false) });
  const leaves = new THREE.MeshLambertMaterial({ map: surfaceTexture(true) });
  const curb = lam('#a5a18d');
  strip(
    scene,
    '입구에서 성자 사랑의 집까지',
    0,
    APPROACH_LENGTH,
    (s) => [
      [-roadHalfWidth(s), 0.065],
      [0, 0.08],
      [roadHalfWidth(s), 0.065],
    ],
    road,
    { repeat: [19, 6] },
  );
  strip(scene, '안내소 왼쪽 주차 진입로', 0, PARKING_END, (s) => parkingEdges(s).map((x) => [x, 0.065]), road, { repeat: [19, 6] });
  strip(
    scene,
    '물받이',
    2,
    S[13],
    (s) => [
      [roadHalfWidth(s) - 0.46, 0.077],
      [roadHalfWidth(s), 0.077],
    ],
    lam('#b3af9d'),
  );
  strip(
    scene,
    '옹벽',
    2,
    S[13],
    (s) => {
      const w = roadHalfWidth(s),
        h = wallHeight(s);
      return [
        [w, -0.1],
        [w, h],
        [w + 0.43, h + 0.035],
        [w + 0.56, h - 0.04],
        [w + 0.56, -0.1],
      ];
    },
    wall,
    { capped: true },
  );
  strip(
    scene,
    '옹벽 뒤 비탈',
    2,
    S[13],
    (s) => [
      [roadHalfWidth(s) + 0.4, 0],
      [roadHalfWidth(s) + 0.4, wallHeight(s)],
      [roadHalfWidth(s) + 3.3, 0.035],
    ],
    lam('#668646'),
    { capped: true },
  );
  function hedge(start, end, side, raised) {
    strip(
      scene,
      '다듬은 생울타리',
      start,
      end,
      (s) => {
        const center = side * (roadHalfWidth(s) + 0.7);
        const base = raised ? wallHeight(s) - 0.07 : 0.06;
        const h = base + 0.67 + 0.09 * Math.sin(s * 0.58) + 0.035 * Math.sin(s * 2.9);
        return [
          [center - 0.56, base],
          [center - 0.56, h - 0.18],
          [center - 0.4, h],
          [center + 0.32, h + 0.035],
          [center + 0.55, h - 0.13],
          [center + 0.57, base],
        ];
      },
      leaves,
      { repeat: [2.2, 1.1], step: 0.85, capped: true },
    );
  }
  hedge(3, S[13] - 1, 1, true);
  hedge(S[9] + 3, S[13] - 13, -1, false);
  for (const side of [-1, 1]) hedge(S[13] + 12, S[15] - 18, side, false);
  for (const [start, end] of [
    [S[2] + 3, S[12] - 1],
    [S[13] + 13, S[15] + 5],
  ]) {
    strip(
      scene,
      '잔디밭 경계석',
      start,
      end,
      (s) => {
        const x = -roadHalfWidth(s);
        return [
          [x - 0.22, 0.02],
          [x - 0.21, 0.19],
          [x, 0.17],
          [x, 0.045],
        ];
      },
      curb,
      { capped: true },
    );
  }
}

// 표지판은 글자까지 그린 한 장의 작은 재질을 쓴다.
function workSign(g) {
  const tex = canvasTex(192, 256, (ctx, w, h) => {
    ctx.fillStyle = '#eccc5a';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#9e3327';
    ctx.fillRect(7, 8, w - 14, 46);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff4d8';
    ctx.font = 'bold 28px ' + FONT;
    ctx.fillText('통행 안내', w / 2, 42);
    ctx.fillStyle = '#282c27';
    ctx.font = 'bold 25px ' + FONT;
    ['공사차량 및', '근로자 통행로'].forEach((t, i) => ctx.fillText(t, w / 2, 99 + 35 * i));
    ctx.font = 'bold 21px ' + FONT;
    ctx.fillText('10km/h 준수', w / 2, 172);
    ctx.fillStyle = '#fff6d6';
    ctx.fillRect(6, 189, w - 12, 60);
    ctx.fillStyle = '#a93327';
    ctx.beginPath();
    ctx.moveTo(17, 219);
    ctx.lineTo(64, 199);
    ctx.lineTo(64, 211);
    ctx.lineTo(172, 211);
    ctx.lineTo(172, 227);
    ctx.lineTo(64, 227);
    ctx.lineTo(64, 239);
    ctx.fill();
  });
  block(g, '#5c625f', 0, 1, 0, 0.97, 1.38, 0.1);
  for (const x of [-0.44, 0.44]) block(g, '#8b9290', x, 0.4, 0, 0.055, 0.8, 0.055);
  const panel = mesh(new THREE.PlaneGeometry(0.91, 1.32), new THREE.MeshLambertMaterial({ map: tex }));
  panel.position.set(0, 1, 0.057);
  g.add(panel);
}
function windowFront(g, x, y, z, w, h) {
  block(g, '#496475', x, y, z, w, h, 0.065);
  for (const dx of [-w / 2, 0, w / 2]) block(g, '#e4e2d6', x + dx, y, z + 0.045, 0.055, h + 0.08, 0.065);
  for (const dy of [-h / 2, -h * 0.13, h / 2]) block(g, '#e4e2d6', x, y + dy, z + 0.045, w, 0.06, 0.065);
}
function booth(root) {
  const g = at(root, S[1] + 5, -4.3);
  const cream = '#e4dfcd',
    trim = '#5c625e';
  block(g, '#8a8980', 0, -0.18, 0.35, 4.0, 0.82, 5.2);
  for (let i = 0; i < 2; i++) block(g, '#a7a69b', 0, -0.06 + i * 0.16, 2.99 - i * 0.23, 3.72, 0.22, 0.55);
  block(g, trim, 0, 0.65, 0, 3.65, 1.1, 4.2);
  block(g, cream, 0, 2.17, 0, 3.65, 2.22, 4.2);
  windowFront(g, 0, 1.8, 2.12, 3.13, 1.22);
  for (const side of [-1, 1]) {
    const bay = new THREE.Group();
    bay.position.set(side * 1.84, 0, 0.96);
    bay.rotation.y = (side * Math.PI) / 2;
    g.add(bay);
    windowFront(bay, 0, 1.8, 0, 1.82, 1.2);
  }
  block(g, '#77776c', 1.84, 1.44, -0.97, 0.08, 2.37, 0.97);
  block(g, '#ceccbc', 1.895, 1.43, -0.97, 0.04, 2.19, 0.85);
  block(g, trim, 1.928, 1.42, -0.68, 0.045, 0.06, 0.14);
  block(g, '#e9e5d7', 0, 3.3, 0, 4.43, 0.14, 4.98);
  block(g, '#645448', 0, 3.49, 0, 4.44, 0.27, 5.0);
  solid(g, 3.65, 4.2);
}

function cabin(root, s, side, color, { stack = false, length = 6.2 } = {}) {
  const g = at(root, s, side);
  const w = 2.65,
    h = 2.42;
  for (let level = 0; level < (stack ? 2 : 1); level++) {
    const y = level * (h + 0.08);
    block(g, color, 0, y + h / 2, 0, w, h, length);
    block(g, '#748180', 0, y + h + 0.035, 0, w + 0.1, 0.11, length + 0.13);
    for (let z = -length / 2 + 0.13; z < length / 2; z += 0.32) block(g, color, -w / 2 - 0.014, y + h / 2, z, 0.075, h - 0.16, 0.053);
    for (const z of [-length * 0.27, length * 0.27]) {
      block(g, '#d7d8cc', -w / 2 - 0.06, y + 1.43, z, 0.1, 0.94, 1.22);
      block(g, '#45575c', -w / 2 - 0.125, y + 1.43, z, 0.04, 0.75, 1.02);
      block(g, '#b8bcb6', -w / 2 - 0.15, y + 1.43, z, 0.04, 0.78, 0.047);
    }
    windowFront(g, 0, y + 1.43, length / 2 + 0.014, 1.28, 0.8);
  }
  solid(g, w, length);
}

function treesAndGarden(root, low) {
  const rand = rng(1123);
  const { PINE_HI, MAPLE_HI, PINE, MAPLE } = getTreeParts();
  function tree(s, side, pine, scale, lean = 0, support = false) {
    const g = at(root, s, side);
    const foliage=pine ? pineBough() : deciduousBough();
    const parts = pine ? (low ? PINE : PINE_HI) : low ? MAPLE : MAPLE_HI;
    const stem = new THREE.Group();
    stem.scale.setScalar(scale);
    stem.rotation.y = rand() * Math.PI * 2;
    stem.rotation.z = lean;
    g.add(stem);
    piece(stem, parts.trunk, '#ffffff', 0, 0, 0, 1, 1, 1);
    const tint = ['#e0e8c9', '#d7dfc0', '#d4dfc2'][Math.floor(rand() * 3)];
    const whorls = pine
      ? [
          [0.4, 6.4, 0.1, 1.78],
          [1.7, 5.45, 0.85, 1.42],
          [-1.35, 5.2, -0.82, 1.42],
          [0.76, 7.15, -0.6, 1.2],
          [-0.6, 4.6, 1.22, 1.11],
        ]
      : [
          [0, 4.0, 0, 1.42],
          [0.95, 3.57, 0.4, 1.23],
          [-0.88, 3.47, -0.3, 1.16],
          [0.15, 4.75, -0.42, 1.14],
        ];
    for (const [x, y, z, r] of whorls) {
      const cluster = piece(stem, foliage.shape, tint, x, y, z, r, r * (pine ? 0.72 : 1.02), r * 0.97);
      cluster.rotation.y = x * 1.9 + z;
      cluster.userData.surface = foliage.mat;
    }
    if (pine) {
      rod(stem, '#855e43', [0.25, 3.2, 0.08], [1.75, 5.5, 0.85], 0.14, limb);
      rod(stem, '#76553e', [0.05, 3.6, 0.12], [-1.4, 5.25, -0.8], 0.13, limb);
    }
    if (support) {
      for (let i = 0; i < 3; i++) {
        const a = i * 2.094 + 0.3;
        rod(g, '#a09170', [1.15 * Math.cos(a), 0, 1.15 * Math.sin(a)], [0.12, 2.15, 0.1], 0.055);
      }
    }
    addCollider(g.position.x, g.position.z, 0.26 * scale);
  }
  // 화단 뒤 적송과 돌정원, 오른쪽 비탈의 굽은 소나무. 마지막 몇 그루 너머부터 집이 보인다.
  tree(S[2] + 5, -5.7, true, 1.55, -0.09);
  tree(S[3] + 2, -5.0, true, 1.4, 0.12, true);
  for (let s = S[3] + 9; s < S[13] - 10; s += 5.6 + rand() * 4.6) {
    const side = -4.2 - rand() * 3.3;
    tree(s, side, rand() < 0.42, 1.18 + rand() * 0.48, (rand() - 0.5) * 0.24, s < S[6] && rand() < 0.4);
  }
  for (let s = 6; s < S[15] - 22; s += 6.9 + rand() * 6) {
    tree(s, 5.8 + rand() * 4.2, rand() < 0.75, 1.1 + rand() * 0.65, (rand() - 0.5) * 0.3);
  }
  tree(S[12] - 2, 5.2, true, 1.63, -0.2);
  tree(S[13] + 3, 6.6, true, 1.5, 0.25);
  for (let s = S[14] + 5; s < S[15] - 18; s += 10 + rand() * 7) tree(s, -5.8 - rand() * 2.1, rand() < 0.8, 1.1 + rand() * 0.35);
  tree(S[15] + 3, -5.2, true, 1.5, -0.09);
  tree(S[16] + 2, -7.4, true, 1.65, 0.08);
  tree(S[14] + 33, -9.2, true, 1.52, 0.13, true);
  tree(S[14] + 51, -8.4, false, 1.43, -0.09);
  // 옹벽 위쪽은 풀과 관목이 뒤섞인 사면이고, 왼쪽 돌정원은 잔디가 더 넓게 드러난다.
  for (let s = S[2]; s < S[15] - 20; s += 2.8 + rand() * 3) {
    const patch = at(root, s, 5.3 + rand() * 4.8);
    for (let i = 0; i < (low ? 2 : 4); i++) {
      const size = 0.6 + rand() * 0.72;
      piece(patch, boulder, ['#526f3e', '#64854b', '#789052'][i % 3], rand() * 1.4, 0.22, rand() - 0.5, size, 0.32 * size, size * 0.76);
    }
  }

  for (const [s, side, height] of [[S[3] - 2, -8.1, 1.8], [S[3] + 5, -9.2, 1.4], [S[4] + 3, -8.6, 1.6]]) {
    const g = at(root, s, side, rand());
    piece(g, boulder, '#9f9f93', 0, 0.25, 0, 0.97, 0.35, 0.68);
    piece(g, boulder, '#bbbcb1', -0.30, height * 0.52, 0, 0.33, height * 0.61, 0.43).rotation.z = -0.16;
    piece(g, boulder, '#999d92', 0.30, height * 0.39, 0.07, 0.31, height * 0.46, 0.37).rotation.z = 0.22;
    piece(g, pebble, '#c4c4b6', 0.04, height * 0.84, 0, 0.45, 0.23, 0.33);
    addCollider(g.position.x, g.position.z, 0.74);
  }
  const stoneColors = ['#8b8b7d', '#aba99a', '#85877b', '#a5957b', '#c0b8a0'];
  function stone(s, side, w, h, d, standing = false) {
    const g = at(root, s, side, rand() * 6.28);
    const body = piece(g, standing ? boulder : pebble, stoneColors[Math.floor(rand() * 5)], 0, h * 0.54, 0, w, h, d);
    body.rotation.z = (rand() - 0.5) * 0.34;
    if (w > 0.5) addCollider(g.position.x, g.position.z, w * 0.83);
  }
  for (let s = S[3] - 3; s < S[12] - 5; s += 3.1 + rand() * 3) {
    const side = -5 - rand() * 3;
    const h = 0.34 + rand() * 0.85;
    stone(s, side, 0.44 + rand() * 0.59, h, 0.45 + rand() * 0.55, h > 0.85);
    if (rand() > 0.45) stone(s + 1.1, side + 0.45, 0.42, 0.29, 0.4);
  }
  for (let s = S[2] + 10; s < S[10] + 13; s += low ? 2.5 : 1.4)
    stone(s, -roadHalfWidth(s) - 0.5 - rand() * 0.44, 0.14 + rand() * 0.13, 0.18, 0.23);
  for (const [s, side, w, h, d] of [
    [S[12] + 8, 6, 1.1, 1.28, 0.85],
    [S[14] + 12, 5, 0.82, 1.77, 0.65],
    [S[15] + 6, -6, 1.2, 0.68, 0.9],
  ])
    stone(s, side, w, h, d, true);

  // 안내소 옆 연석에 둘러싸인 낮은 화단과 분홍 철쭉.
  const bed = at(root, S[2] + 1.5, -5.05);
  piece(bed, pole, '#9f9c8c', 0, 0.08, 0, 1.9, 0.26, 3.55);
  piece(bed, pole, '#786a50', 0, 0.23, 0, 1.74, 0.1, 3.36);
  for (let i = 0; i < (low ? 45 : 85); i++) {
    const a = rand() * 2 * Math.PI,
      r = Math.sqrt(rand());
    const x = Math.cos(a) * r * 1.57,
      z = Math.sin(a) * r * 3.12;
    piece(bed, pebble, '#526d39', x, 0.34, z, 0.26, 0.13, 0.29);
    piece(bed, pebble, ['#b64d77', '#d96893', '#f0b7c4', '#cd976c'][i % 4], x, 0.46, z, 0.16, 0.095, 0.17);
  }
}

function utilities(root) {
  const light = '#c2c3af',
    dark = '#48534e';
  const poles = [];
  const lampHeads = [];
  for (const s of [S[1], S[3] + 14, S[6] + 7, S[10] + 3, S[12], S[14] + 10]) {
    const g = at(root, s, 6.7);
    piece(g, limb, '#95988a', 0, 3.88, 0, 0.15, 7.8, 0.15);
    block(g, dark, 0, 7.36, 0, 1.1, 0.1, 0.1);
    const tops = [];
    g.updateWorldMatrix(true, false);
    for (const x of [-0.42, 0.42]) {
      piece(g, pole, light, x, 7.47, 0, 0.06, 0.18, 0.06);
      const v = new THREE.Vector3(x, 7.54, 0).applyMatrix4(g.matrixWorld);
      tops.push(v);
    }
    poles.push(tops);
    addCollider(g.position.x, g.position.z, 0.16);
  }
  for (let i = 1; i < poles.length; i++) {
    for (let wire = 0; wire < 2; wire++) {
      const a = poles[i - 1][wire],
        b = poles[i][wire];
      let prev = a.toArray();
      for (let j = 1; j <= 6; j++) {
        const t = j / 6;
        const next = [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - 2.7 * t * (1 - t), a.z + (b.z - a.z) * t];
        rod(root, '#565a53', prev, next, 0.018);
        prev = next;
      }
    }
  }
  for (const s of [S[2] + 3, S[6], S[10], S[12] + 6]) {
    const g = at(root, s, s > S[2] + 4 ? 4.9 : -7.7);
    piece(g, pole, dark, 0, 2.13, 0, 0.065, 4.26, 0.065);
    for (const x of [-0.28, 0.28]) {
      rod(g, dark, [0, 3.86, 0], [x, 4.13, 0], 0.045);
      block(g, '#d8d8ba', x, 4.26, 0, 0.23, 0.34, 0.23);
      lampHeads.push(g.localToWorld(new THREE.Vector3(x, 4.26, 0)));
      piece(g, lampCap, dark, x, 4.5, 0, 0.23, 0.17, 0.23);
    }
  }
  // 도로 가장자리의 쇠창살 배수구와 옹벽에 붙은 황색 반사경.
  for (let s = S[2] + 5; s < S[13] - 2; s += 12.6) {
    const w = roadHalfWidth(s),
      g = at(root, s, w - 0.245);
    // 오르막 경사와 나란히 눕혀 뒤쪽 창살까지 지면 위에 드러나게 한다.
    const a = approachAt(s - 0.5, w - 0.245),
      b = approachAt(s + 0.5, w - 0.245);
    g.rotateX(Math.atan(H(b.x, b.z) - H(a.x, a.z)));
    block(g, '#484c46', 0, 0.092, 0, 0.38, 0.026, 0.7);
    for (let i = 0; i < 9; i++) block(g, '#858981', 0, 0.11, -0.3 + i * 0.075, 0.36, 0.022, 0.03);
    const mark = at(root, s + 3, roadHalfWidth(s + 3) - 0.025);
    piece(mark, roadReflector, '#e5ac4c', 0, 0.43, 0, 0.05, 0.088, 0.088);
  }
  return lampHeads;
}

function workAreas(root, scene) {
  // 횡단 굽이 왼편의 작업 마당과 파란 덮개. 오른편에는 비탈에 기대 선 바위가 있다.
  strip(
    scene,
    '굽이의 자갈 마당',
    S[12] + 2,
    S[14] + 4,
    (s) => {
      const opening = blend(S[12] + 2, S[13] - 4, s) * (1 - blend(S[13] + 9, S[14] + 4, s));
      const edge = -roadHalfWidth(s);
      return [
        [edge - 0.04 - 9 * opening, 0.043],
        [edge - 0.04, 0.045],
      ];
    },
    lam('#a49e87'),
  );
  const tarp = at(root, S[13] + 2, -10.1, -0.17);
  for (let i = 0; i < 4; i++) block(tarp, '#8a755b', i * 0.6 - 1, 0.28, -0.1, 0.52, 0.48, 2.9);
  const cover = block(tarp, '#466d94', 0, 0.69, 0, 3.64, 0.16, 2.6);
  cover.rotation.z = -0.14;
  block(tarp, '#405f89', 0, 0.45, 1.21, 3.67, 0.52, 0.12).rotation.z = -0.14;
  solid(tarp, 3.5, 2.5);
  cabin(root, S[14] + 17, -13.8, '#929891', { length: 5.8 });
  const mirror = at(root, S[12] + 9, -5.0, -0.45);
  piece(mirror, pole, '#b4aaa0', 0, 1.42, 0, 0.047, 2.84, 0.047);
  piece(mirror, pole, '#b8794c', 0, 2.62, 0, 0.36, 0.09, 0.36).rotation.x = Math.PI / 2;
  piece(mirror, pole, '#c3cec4', 0, 2.62, 0.058, 0.31, 0.08, 0.31).rotation.x = Math.PI / 2;

  // 도로 오른쪽의 포장 마당과 컨테이너.
  strip(
    scene,
    '상부 공사 마당',
    S[15] - 12,
    S[17] + 15,
    (s) => [
      [roadHalfWidth(s) + 0.03, 0.054],
      [6.0, 0.054],
      [9.0, 0.054],
      [12, 0.054],
    ],
    lam('#a5a398'),
  );
  cabin(root, S[15] + 2, 8.3, '#57767a');
  cabin(root, S[16] + 2, 7.2, '#929a9c', { stack: true });
  cabin(root, S[17] + 6, 6.65, '#717774', { length: 8.0 });
  const board = at(root, S[17] + 4, 4.4, -0.34);
  workSign(board);
}

export function buildApproach(scene, { quality = 'high' } = {}) {
  paving(scene);
  const props = new THREE.Group();
  booth(props);
  treesAndGarden(props, quality === 'low');
  const lampHeads = utilities(props);
  workAreas(props, scene);
  // 옹벽의 충돌선은 길 바깥 면에만 둔다. 안내소 오른편과 두 마당 입구는 계속 열려 있다.
  let prev = approachAt(2, roadHalfWidth(2) + 0.19);
  for (let s = 4; s <= S[13]; s += 2) {
    const next = approachAt(s, roadHalfWidth(s) + 0.19);
    addWall(prev.x, prev.z, next.x, next.z, 0.16);
    prev = next;
  }
  batchProps(props, scene);
  return lampHeads;
}
