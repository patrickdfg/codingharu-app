// Prayer hill and the wood behind the blue-tiled hall. Distances run up the photographed stair,
// or across the hall's front elevation, rather than along the axes of the world.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { YASIM_FRONT } from '../aerial.js';
import { FLIGHTS, PRAYER_LENGTH, STAIR_HALF_WIDTH, stairFrame } from '../prayer-steps.js';
import {
  terrainHeight as H,
  hillFrame,
  rearHill,
  inTerrace,
  inBanquet,
  plazaEdge,
  pathDistance,
  stairDist,
  statueFrame, tabletWalkAt,
  HANOK,
  GODHALL,
  MEMORIAL,
  PRAYER,
  addCollider,
  rng,
} from '../map.js';
import { gardenGranite, splitGranite, batch } from './rockwork.js';
import { pineBough } from './needles.js';
import { lam, canvasTex } from './kit.js';

const grey = ['#77807b', '#959893', '#a8a699', '#666e70', '#989287'];
const pale = ['#c9c6b9', '#acaeab', '#aaa18e', '#78858c', '#c7ba9e', '#68696b'];
const pick = (arr, rand) => arr[Math.floor(rand() * arr.length)];
const clamp = THREE.MathUtils.clamp;
let shapes;
function fieldStones() {
  if (shapes) return shapes;
  const slab = splitGranite(616),
    slab2 = splitGranite(951),
    blade = splitGranite(308),
    rounded = new THREE.IcosahedronGeometry(0.5, 2);
  const bladePos = blade.attributes.position;
  for (let i = 0; i < bladePos.count; i++) {
    const h = bladePos.getY(i),
      x = bladePos.getX(i);
    const bevel = clamp((h - 0.49) * 1.7, 0, 0.92);
    bladePos.setXYZ(i, x * (1 - 0.66 * bevel) + 0.13 * h, h + 0.18 * x * h, bladePos.getZ(i) * (1 - 0.32 * bevel));
  }
  const pos = rounded.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    const f = 0.96 + 0.082 * Math.sin(x * 9 + y * 7) * Math.cos(z * 11 - y * 3) + 0.035 * Math.sin(z * 26 + x * 9);
    pos.setXYZ(i, x * f + 0.095 * y, Math.max(0.015, (y + 0.5) * f), z * f - 0.065 * x);
  }
  rounded.computeVertexNormals();
  blade.computeVertexNormals();
  shapes = { slab, block: slab2, blade, rounded };
  return shapes;
}
// All dimensions are full widths and heights; y is the actual footing.
export function stoneGroup(scene, name, material = gardenGranite()) {
  const entries = { slab: [], block: [], blade: [], rounded: [] };
  return {
    add(kind, x, y, z, w, h, d, yaw, color, lean = 0) {
      entries[kind].push([x, y, z, w, h, d, yaw, color, lean]);
    },
    finish() {
      const geo = fieldStones();
      for (const key of Object.keys(entries)) batch(scene, geo[key], material, entries[key], name + ' ' + key);
    },
  };
}
// On a cut slope the downhill toe can be well below its centre. Keep the crown in place
// and embed the supporting stone into the lowest of its four corners.
export function footing(x, z, width, depth, yaw) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  let bottom = H(x, z);
  for (const u of [-width * 0.46, width * 0.46])
    for (const v of [-depth * 0.46, depth * 0.46]) bottom = Math.min(bottom, H(x + c * u + s * v, z - s * u + c * v));
  return bottom - 0.13;
}
function lineInstances(scene, name, segments, mat, sides = 7) {
  if (!segments.length) return;
  const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.78, 1, 1, sides), mat, segments.length);
  const v = new THREE.Vector3(),
    a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    up = new THREE.Vector3(0, 1, 0);
  const obj = new THREE.Object3D(),
    color = new THREE.Color();
  segments.forEach(([p, q, r, tint], i) => {
    a.fromArray(p);
    b.fromArray(q);
    v.subVectors(b, a);
    obj.position.copy(a).lerp(b, 0.5);
    obj.quaternion.setFromUnitVectors(up, v.clone().normalize());
    obj.scale.set(r, v.length(), r);
    obj.updateMatrix();
    mesh.setMatrixAt(i, obj.matrix);
    mesh.setColorAt(i, color.set(tint));
  });
  mesh.name = name;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  scene.add(mesh);
}

function marbleFlights(scene) {
  const positions = [],
    colors = [],
    uv = [];
  const rail = [],
    c = new THREE.Color();
  function quad(a, b, d, e, tint) {
    c.set(tint);
    for (const p of [a, b, d, b, e, d]) {
      positions.push(...p);
      colors.push(c.r, c.g, c.b);
      uv.push(p[0] * 0.58, p[2] * 0.58 + p[1] * 0.27);
    }
  }
  const point = (s, off, y) => {
    const p = stairFrame(s, off);
    return [p.x, y, p.z];
  };
  function tread(s, end, y, last, green) {
    const w = STAIR_HALF_WIDTH;
    if (green) {
      for (const [a, b, col] of [
        [-w, -1.12, '#d9dbd4'],
        [-1.12, 1.12, '#507e5b'],
        [1.12, w, '#d9dbd4'],
      ])
        quad(point(s, a, y), point(s, b, y), point(end, a, y), point(end, b, y), col);
    } else quad(point(s, -w, y), point(s, w, y), point(end, -w, y), point(end, w, y), '#e3e3dc');
    quad(point(s, -w, last - 0.012), point(s, w, last - 0.012), point(s, -w, y), point(s, w, y), green ? '#7a8b78' : '#a8ada9');
    for (const side of [-w, w]) quad(point(s, side, last - 0.32), point(end, side, y - 0.34), point(s, side, y), point(end, side, y), '#a7aaa4');
  }
  for (const f of FLIGHTS) {
    const a = f.start,
      end = a + f.run;
    tread(a, a + f.landing, f.base, f.base - 0.1, false);
    for (let j = 0; j < f.count; j++) {
      const s = a + f.landing + j * f.tread;
      tread(s, s + f.tread, f.base + (j + 1) * f.rise, f.base + j * f.rise, f.green);
    }
    const top = f.base + f.count * f.rise;
    tread(end - f.landing, end, top, top - 0.012, false);
    // Both handrails continue through the landings. Slender posts leave the sculpture visible.
    for (const side of [-1, 1]) {
      const heights = [
        [a, f.base],
        [a + f.landing, f.base],
        [end - f.landing, top],
        [end, top],
      ];
      for (let k = 1; k < heights.length; k++) {
        const [s0, y0] = heights[k - 1],
          [s1, y1] = heights[k];
        for (const dy of [0.54, 0.93])
          rail.push([point(s0, side * 1.34, y0 + dy), point(s1, side * 1.34, y1 + dy), dy > 0.6 ? 0.037 : 0.018, '#abb2ad']);
      }
      const n = Math.ceil(f.run / 1.9);
      for (let j = 0; j < n; j++) {
        const run = (f.run * j) / n;
        const y = f.base + clamp((run - f.landing) / (f.run - 2 * f.landing), 0, 1) * (top - f.base);
        rail.push([point(a + run, side * 1.34, y - 0.05), point(a + run, side * 1.34, y + 0.94), 0.038, '#a6aea9']);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const marble = canvasTex(192, 192, (ctx, w, h) => {
    const image = ctx.createImageData(w, h);
    const rand = rng(601);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const u = (x * 2 * Math.PI) / w,
          v = (y * 2 * Math.PI) / h;
        const stripe = Math.cos(u + 2 * v + 0.8 * Math.sin(v) + 0.46 * Math.sin(3 * u - v));
        const grain = 244 + rand() * 8 - 11 * Math.exp(-85 * (stripe - 0.19) ** 2) - 4 * Math.cos(2 * u + v);
        const i = (y * w + x) * 4;
        image.data.set([grain, grain, grain - 2, 255], i);
      }
    ctx.putImageData(image, 0, 0);
  });
  const mat = new THREE.MeshStandardMaterial({ color: '#fff', vertexColors: true, map: marble, roughness: 0.72, side: THREE.DoubleSide });
  const steps = new THREE.Mesh(g, mat);
  steps.name = '하나님길 대리석 디딤판';
  steps.castShadow = steps.receiveShadow = true;
  scene.add(steps);
  lineInstances(scene, '하나님길 연결 난간', rail, lam('#ffffff'), 8);
}

// The field follows the edge of the hill as it turns northeast. The higher right wing
// returns behind the memorial. The shorter left wing opens onto the lawn.
function memorialOutcrops(scene, stones, shrubs, low) {
  const rand = rng(43812),
    M = MEMORIAL;
  const left = [
    [-34, 3.4],
    [-26, 5.1],
    [-19, 5.9],
    [-13, 5.3],
    [-8.5, 3.6],
  ];
  const right = [
    [10.7, 2.8],
    [15.1, 0.8],
    [18.5, -3.8],
    [21.4, -11.3],
    [26.1, -18.1],
    [31.8, -22.4],
    [36.3, -28],
  ];
  const free = (x, z, w, d) => stairDist(x, z) > STAIR_HALF_WIDTH + Math.hypot(w, d) * 0.52 + 0.45;
  function shelves(line, isRight) {
    const rows = isRight ? 5 : 3;
    for (let row = 0; row < rows; row++)
      for (let i = 1; i < line.length; i++) {
        const [a, b] = line[i - 1],
          dx = line[i][0] - a,
          dz = line[i][1] - b,
          len = Math.hypot(dx, dz);
        const nx = dz / len,
          nz = -dx / len,
          yaw = Math.atan2(-dz, dx);
        for (let s = 0.1; s < len; ) {
          const span = Math.min(1.8 + rand() * 2.1, len - s + 0.27),
            depth = 2.1 + rand() * 0.64;
          const inset = 0.7 + row * 1.62 + 0.33 * Math.sin((a + s) * 0.38);
          const x = M.x + a + (dx / len) * (s + span * 0.5) + nx * inset,
            z = M.z + b + (dz / len) * (s + span * 0.5) + nz * inset;
          s += span - 0.08;
          if (span < 0.62 || !free(x, z, span, depth) || (Math.abs(x - M.x) < 7.6 && z > M.z - 6.3)) continue;
          const foot = footing(x, z, span, depth, yaw),
            soil = H(x, z);
          const crown = soil + 0.68 + (isRight ? row * 0.72 : row * 0.29) + rand() * 0.45;
          stones.add(
            rand() < 0.53 ? 'block' : 'slab',
            x,
            foot,
            z,
            span + 0.13,
            crown - foot,
            depth,
            yaw + (rand() - 0.5) * 0.14,
            pick(grey, rand),
          );
          if (rand() < 0.2 + (isRight ? 0.12 : 0)) {
            const w = 0.6 + rand() * 1.1,
              h = (1.15 + rand() * 2.6) * (isRight ? 1 : 0.73);
            stones.add(
              rand() < 0.6 ? 'blade' : 'rounded',
              x,
              crown - 0.27,
              z,
              w,
              h,
              0.7 + rand() * 0.7,
              yaw + rand() * 0.7,
              pick(pale, rand),
              (rand() - 0.5) * 0.22,
            );
          } else if (rand() < 0.44) {
            const w = 0.37 + rand() * 0.54;
            shrubs.push([x, crown + 0.1, z, w, w * 0.66, w * 0.9, yaw, '#586746']);
          }
          if (!row && pathDistance(x, z) > 0.6) addCollider(x, z, Math.min(0.75, depth * 0.42));
        }
      }
  }
  shelves(left, false);
  shelves(right, true);
  // Distinct silhouettes visible at eye level. Dimensions are full widths, not radii.
  const portraits = [
    [-17.3, 4.6, 5.3, 2.0, 2.2, 'rounded', '#51595a', -0.08],
    [-12.5, 3.4, 1.18, 5.55, 1.08, 'blade', '#c9c6b1', -0.1],
    [-9.0, 0.1, 2.8, 3.3, 1.8, 'block', '#666368', 0.13],
    [-8.7, -3.8, 2.1, 3.9, 1.5, 'blade', '#a8a69b', -0.09],
    [10.5, -0.7, 2.7, 5.8, 1.75, 'blade', '#b8a17d', 0.12],
    [15.0, -2.5, 3.2, 6.6, 2.25, 'block', '#777876', -0.15],
    [17.5, -6.9, 2.3, 7.9, 1.6, 'blade', '#c7b78f', 0.08],
    [20.8, -12.2, 3.65, 7.9, 2.1, 'slab', '#60676a', -0.11],
    [23.4, -15.6, 1.7, 6.6, 1.4, 'blade', '#9d927f', 0.16],
    [24.2, -20.5, 2.75, 5.5, 1.9, 'block', '#898577', -0.17],
    [27.1, -22.6, 2.1, 5.05, 1.65, 'blade', '#bbb6a8', 0.14],
    [29, -24.6, 3.8, 3.5, 2.2, 'block', '#78807e', -0.14],
  ];
  for (const [u, v, w, h, d, kind, tint, lean] of portraits) {
    const x = M.x + u,
      z = M.z + v;
    if (!free(x, z, w, d)) continue;
    const base = footing(x, z, w * 1.15, d * 1.32, -0.16),
      ledge = H(x, z) + 0.58;
    stones.add('slab', x, base, z, w * 1.16, ledge - base, d * 1.33, -0.16, '#807f76');
    stones.add(kind, x, ledge - 0.23, z, w, h, d, -0.16, tint, lean);
    addCollider(x, z, Math.min(w, d) * 0.44);
  }
  // Three irregular uprights carry the same cap. Seat all their heads in its underside.
  const dx = M.x + 18.9,
    dz = M.z - 8.2,
    plinth = H(dx, dz) + 1.62,
    cap = plinth + 3.85;
  for (const [u, v, w] of [
    [-1.5, 0, 1.07],
    [1.38, 0.12, 0.99],
    [0.2, -1.1, 1.21],
  ]) {
    const y = footing(dx + u, dz + v, w, 1.25, 0.15);
    stones.add('block', dx + u, y, dz + v, w, cap - y + 0.2, 1.25, 0.15, '#989684', u * 0.021);
  }
  stones.add('slab', dx, cap - 0.13, dz - 0.12, 4.78, 1.04, 2.8, -0.11, '#aaa58c', 0.035);

  const vein = new THREE.TextureLoader().load('/wol/works/memorial-breccia.d68efdc2.webp');
  vein.colorSpace = THREE.SRGBColorSpace;
  vein.wrapS = vein.wrapT = THREE.RepeatWrapping;
  vein.anisotropy = 4;
  const breccia = new THREE.MeshStandardMaterial({ map: vein, roughness: 0.77 });
  // Preserve the long photographed face. Its angular seams wrap around the chipped corners.
  breccia.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
      vMapUv=vec2(clamp(.51+position.x*.85+position.z*.095,.02,.98),.08+.84*clamp(position.y,0.,1.));`,
    );
  };
  const golden = stoneGroup(scene, '기념관 앞 금빛 각력암', breccia);
  for (const [u, v, w, h, d, yaw, tint] of [
    [8.1, 7.4, 5.05, 1.85, 1.92, -0.055, '#fff0d5'],
    [-10.95, 7.1, 3.6, 1.26, 1.68, 0.14, '#d69870'],
    [-5.6, 4.6, 1.9, 2.26, 1.2, -0.25, '#ba9b79'],
    [-0.9, 4.6, 1.48, 2.65, 1.1, 0.28, '#e3c194'],
    [1.18, 4.75, 1.91, 2.28, 1.29, -0.14, '#e9c291'],
  ]) {
    const x = M.x + u,
      z = M.z + v,
      y = footing(x, z, w, d, yaw);
    golden.add('slab', x, y, z, w, h, d, yaw, tint);
    addCollider(x, z, Math.min(w, d) * 0.47);
  }
  golden.finish();

  // Clusters of exposed bedrock between the flights, and short retaining courses around
  // the prayer clearing. Leave breaks for the marble walk and the woodland paths.
  for (let i = 0; i < (low ? 62 : 104); i++) {
    const s = 7 + rand() * (PRAYER_LENGTH - 15),
      side = rand() < 0.52 ? -1 : 1;
    const p = stairFrame(s, side * (11.6 + rand() * 12.4));
    const distance = Math.hypot(p.x - PRAYER.x, p.z - PRAYER.z);
    if (distance < 10.2 || pathDistance(p.x, p.z) < 1.6 || plazaEdge(p.x, p.z) < 2 || Math.hypot(p.x - M.x, p.z - M.z) < 16) continue;
    const w = 1 + rand() * 2.3,
      d = 0.9 + rand() * 1.7,
      y = footing(p.x, p.z, w, d, p.yaw);
    const top = H(p.x, p.z) + 0.45 + rand() * 0.85;
    stones.add('block', p.x, y, p.z, w, top - y, d, p.yaw, pick(grey, rand));
    if (rand() < 0.69)
      stones.add(
        'blade',
        p.x,
        top - 0.24,
        p.z,
        w * 0.58,
        1.3 + rand() * 3.0,
        d * 0.64,
        p.yaw + 0.2,
        pick(pale, rand),
        (rand() - 0.5) * 0.24,
      );
    addCollider(p.x, p.z, Math.min(w, d) * 0.43);
  }
  for (let i = 0; i < 61; i++) {
    const a = i * 0.221,
      r = 10.8 + i * 0.085 + 0.67 * Math.sin(a * 3);
    const x = PRAYER.x + Math.cos(a) * r,
      z = PRAYER.z + Math.sin(a) * r;
    if (stairDist(x, z) < 4.7 || pathDistance(x, z) < 1.7) continue;
    const w = 2 + rand() * 1.3,
      y = footing(x, z, w, 1.7, -a),
      top = H(x, z) + 0.82 + rand() * 0.62;
    stones.add('slab', x, y, z, w, top - y, 1.7, -a, pick(grey, rand));
    if (i % 4 !== 1) stones.add('blade', x, top - 0.18, z, 1 + rand(), 1.7 + rand() * 2.5, 1, -a, pick(pale, rand), 0.15 * Math.sin(a));
    addCollider(x, z, 0.65);
  }
}

export function buildPrayerGarden(scene, quality, makePine) {
  marbleFlights(scene);
  const stones = stoneGroup(scene, '기도동산 수석'),
    rand = rng(10641),
    shrub = [];
  function clear(p, width) {
    if (stairDist(p.x, p.z) < STAIR_HALF_WIDTH + width * 0.51 + 0.17) return false;
    if (Math.abs(p.x - MEMORIAL.x) < 8.8 + width * 0.42 && Math.abs(p.z - MEMORIAL.z) < 5.7 + width * 0.42) return false;
    return Math.hypot(p.x - PRAYER.x, p.z - PRAYER.z) > 9.3 && plazaEdge(p.x, p.z) > 0;
  }
  // Foreground outcrops in the oblique photograph. The pale left blade, its dark companion,
  // the gold shoulder at the first bend and the long reclining stone are separate silhouettes.
  const principal = [
    [4.8, -5.5, 2.6, 5.9, 1.65, 'blade', '#c4c7bf', -0.12],
    [8.2, -7.8, 2.1, 4.2, 1.8, 'block', '#817c78', 0.13],
    [11.6, -5.1, 1.65, 4.9, 1.0, 'blade', '#d0cdc0', 0.16],
    [13.7, -8.4, 3.5, 2.6, 2.5, 'rounded', '#a78965', 0],
    [18.8, -6.8, 2.1, 4.3, 1.35, 'blade', '#777c78', -0.12],
    [22.6, -4.1, 2.0, 5.4, 1.15, 'block', '#bea58a', 0.07],
    [28, -8.6, 4.4, 1.8, 2.3, 'slab', '#867e76', -0.06],
    [2.8, 5.1, 3.3, 1.85, 2.3, 'rounded', '#8d7864', 0],
    [7.9, 4.7, 1.55, 4.95, 1.0, 'blade', '#bbbfbc', 0.13],
    [10.8, 7.2, 2.65, 3.65, 1.55, 'block', '#858882', -0.09],
    [14.0, 4.2, 2.05, 5.4, 1.1, 'blade', '#c4bebe', -0.17],
    [18.8, 7.6, 3.8, 2.0, 2.4, 'rounded', '#aca38c', 0],
    [23.6, 5.4, 1.9, 4.8, 1.5, 'blade', '#bca68b', 0.09],
    [39.4, -6.0, 2.3, 2.85, 1.4, 'block', '#a49886', 0.07],
    [49.5, 4.7, 3.5, 1.95, 2.35, 'rounded', '#83877c', 0],
  ];
  for (const [s, side, w, h, d, kind, col, lean] of principal) {
    const p = stairFrame(s, side);
    if (!clear(p, w)) continue;
    const y = H(p.x, p.z) - 0.14;
    const low = footing(p.x, p.z, w * 1.22, d * 1.42, p.yaw - 0.12);
    stones.add('slab', p.x, low, p.z, w * 1.22, y + 0.62 - low, d * 1.42, p.yaw - 0.12, '#757670');
    stones.add(kind, p.x, y + 0.38, p.z, w, h, d, p.yaw + 0.26, col, lean);
    addCollider(p.x, p.z, Math.max(0.42, Math.min(w, d) * 0.49));
  }
  // Short retaining courses span several adjoining stones. At the bends their ends return
  // into the slope. The outer banks at the foot have the widest and densest pockets of granite.
  for (const side of [-1, 1])
    for (let row = 0; row < 3; row++) {
      for (let s = 0.9 + row * 0.78; s < PRAYER_LENGTH - 5; ) {
        const span = 1.35 + rand() * 2.1,
          foot = 1 - clamp((s - 21) / 44, 0, 1);
        const offset = 2.25 + row * (1.65 + foot * 0.42) + 0.24 * Math.sin(s * 0.25 + row) + 0.16 * Math.sin(s * 0.56);
        const p = stairFrame(s + span * 0.5, side * offset);
        s += span * 0.95;
        if (!clear(p, 1.0) || (row === 2 && foot < 0.4 && rand() < 0.42)) continue;
        const y = H(p.x, p.z) - 0.18,
          h = (0.47 + rand() * 0.65) * (1 + 0.28 * foot);
        const width = 0.96 + rand() * 0.3,
          low = Math.min(y, footing(p.x, p.z, width, span * 1.09, p.yaw));
        stones.add(row % 2 ? 'block' : 'slab', p.x, low, p.z, width, y + h - low, span * 1.09, p.yaw, pick(grey, rand));
        if (rand() < 0.68)
          stones.add(
            'rounded',
            p.x + 0.13,
            y + h - 0.25,
            p.z,
            1.05 + rand() * 0.8,
            0.35 + rand() * 0.6,
            span * 0.89,
            p.yaw + 0.24,
            pick(pale, rand),
          );
        if (row === 0 && rand() < 0.5) addCollider(p.x, p.z, 0.42);
      }
    }
  const count = quality === 'low' ? 210 : 385;
  for (let i = 0; i < count; i++) {
    const s = PRAYER_LENGTH * Math.pow(rand(), 1.7),
      outer = clamp(1 - s / 64, 0, 1);
    const side = rand() < 0.5 ? -1 : 1,
      off = 4.2 + rand() * (5 + outer * 5.5);
    const p = stairFrame(s, off * side),
      w = 0.65 + rand() * 1.55;
    if (!clear(p, w) || pathDistance(p.x, p.z) < 0.65 || principal.some((d) => Math.abs(s - d[0]) < 2.1 && Math.abs(side * off - d[1]) < 2))
      continue;
    const y = H(p.x, p.z),
      upright = rand() < 0.12 + 0.16 * outer;
    stones.add(
      upright ? 'blade' : rand() < 0.53 ? 'rounded' : 'block',
      p.x,
      y - 0.14,
      p.z,
      w,
      upright ? 1.3 + rand() * 2.05 : 0.46 + rand() * 1.2,
      w * (0.51 + rand() * 0.43),
      p.yaw + rand() * 2.6,
      pick(pale, rand),
      (rand() - 0.5) * 0.23,
    );
    if (rand() < 0.23) shrub.push([p.x + 0.67, y + 0.64, p.z + 0.5, 0.66 + rand() * 0.48, 0.48 + 0.3 * rand(), 0.76, rand() * 3, '#527045']);
  }
  memorialOutcrops(scene,stones,shrub,quality==='low');
  stones.finish();
  batch(scene, new THREE.IcosahedronGeometry(1, 1), lam('#fff'), shrub, '기도동산 돌틈 회양목');
  for (const [s, off, scale] of [
    [3, -7.8, 0.84],
    [7, 8.5, 0.7],
    [13, -9.5, 0.82],
    [17, 6.6, 0.75],
    [24, -5.9, 0.95],
    [29, 9.5, 0.91],
    [43, -8.6, 0.86],
    [61, 8.9, 1.05],
    [80, -5.2, 0.83],
  ]) {
    const p = stairFrame(s, off);
    if (!clear(p, 2.2)) continue;
    const tree = makePine(9133 + Math.round(s), scale);
    tree.rotation.y = s * 0.64;
    tree.position.set(p.x, H(p.x, p.z) - 0.04, p.z);
    scene.add(tree);
    addCollider(p.x, p.z, 0.36);
  }
}

let deciduous;
export function deciduousBough() {
  if (deciduous) return deciduous;
  const rand = rng(21076);
  const texture = canvasTex(256, 192, (ctx, w, h) => {
    const colors = ['#a9b575', '#91a465', '#758858', '#889b60', '#adb478', '#647f54'];
    // Leaflets follow small twigs with clear gaps between their tips.
    for (let j = 0; j < 24; j++) {
      const a = ((j + 0.5) * Math.PI * 2) / 24,
        reach = 0.58 + 0.4 * rand();
      const x = w * 0.5 + Math.cos(a) * w * 0.45 * reach,
        y = h * 0.5 + Math.sin(a) * h * 0.43 * reach;
      ctx.strokeStyle = '#7a7359';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, h * 0.78);
      ctx.quadraticCurveTo((x + w * 0.5) * 0.5, y + 25, x, y);
      ctx.stroke();
      for (let k = 0; k < 58; k++) {
        const r = Math.sqrt(rand()),
          theta = rand() * Math.PI * 2;
        const xx = x + Math.cos(theta) * r * (11 + 14 * rand()),
          yy = y + Math.sin(theta) * r * 14;
        ctx.fillStyle = pick(colors, rand);
        ctx.beginPath();
        ctx.ellipse(xx, yy, 1.5 + rand() * 2.9, 1 + rand() * 1.5, a + 0.4 * rand(), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
  const g = new THREE.PlaneGeometry(2.45, 1.83, 4, 3);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, 0.47 * (1 - (pos.getX(i) / 1.23) ** 2));
  const canopy = mergeGeometries([g, g.clone().rotateY(1.16), g.clone().rotateY(2.3), g.clone().rotateX(-1.08).translate(0, 0.31, 0)]);
  canopy.computeVertexNormals();
  deciduous = { shape: canopy, mat: new THREE.MeshLambertMaterial({ map: texture, alphaTest: 0.33, side: THREE.DoubleSide }) };
  return deciduous;
}
export function buildHillWood(scene, quality) {
  const rand = rng(22413),
    limbs = [],
    needles = [],
    leaves = [];
  // Fissured reddish trunks stay visible through the air between the lower boughs.
  const bark = canvasTex(96, 192, (ctx, w, h) => {
    ctx.fillStyle = '#b4a397';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 940; i++) {
      const x = rand() * w,
        y = rand() * h,
        size = 0.55 + rand() * 2;
      ctx.lineWidth = size;
      ctx.strokeStyle = rand() < 0.37 ? '#c8bcb0' : '#85786d';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + rand() * 1.9 - 0.8, y + 4 + rand() * 16);
      ctx.stroke();
    }
  });
  const broadTones = ['#b1bc93', '#c0c79b', '#a3b38e', '#cad1a2', '#b6b297'];
  function plant(x, z, h, isPine, hallTree = false) {
    if (
      (!hallTree && Math.hypot(x - HANOK.x, z - HANOK.z) < 12) ||
      Math.hypot(x - GODHALL.x, z - GODHALL.z) < 15 ||
      pathDistance(x, z) < 1.3 ||
      stairDist(x, z) < 4.6 ||
      inBanquet(x, z) ||
      plazaEdge(x, z) < 1.8
    )
      return;
    const y = H(x, z) - 0.09,
      twist = rand() * 6.28,
      sway = h * (rand() - 0.5) * 0.27,
      side = h * (rand() - 0.5) * 0.18;
    const foot = [x, y, z],
      knee = [x + sway * 0.27, y + h * 0.41, z + side * 0.66],
      fork = [x + sway * 0.85, y + h * 0.71, z + side * 0.91],
      tip = [x + sway, y + h, z + side];
    const tint = isPine ? pick(['#6b5143', '#79614f', '#6d5c50', '#826850'], rand) : '#7b7163';
    limbs.push([foot, knee, h * 0.027, tint], [knee, fork, h * 0.019, tint], [fork, tip, h * 0.01, tint]);
    const n = isPine ? 8 : 6;
    for (let k = 0; k < n; k++) {
      const frac = k / n,
        a = twist + k * 2.4 + rand() * 0.34,
        r = h * (0.24 + 0.075 * rand()) * (1 - 0.43 * frac);
      const base = [knee[0] + (tip[0] - knee[0]) * frac, y + h * (0.42 + 0.54 * frac), knee[2] + (tip[2] - knee[2]) * frac];
      const elbow = [base[0] + Math.cos(a) * r * 0.67, base[1] + h * 0.072, base[2] + Math.sin(a) * r * 0.67];
      const end = [base[0] + Math.cos(a + 0.15) * r, base[1] + h * (isPine ? 0.14 : 0.21), base[2] + Math.sin(a + 0.15) * r];
      limbs.push([base, elbow, h * (0.009 + 0.003 * (1 - frac)), tint], [elbow, end, h * 0.0052, tint]);
      if (isPine) {
        const w = h * (0.16 + 0.04 * rand()) * (1 - 0.25 * frac);
        needles.push([end[0], end[1], end[2], w, w * 0.6, w * 0.9, a + 0.8, pick(['#b0b8a5', '#bdc2ad', '#a5b29b', '#a8b69c'], rand)]);
      } else {
        // Openly branching deciduous trees between the pines show the hillside through their crowns.
        const w = h * (0.14 + 0.045 * rand());
        leaves.push([end[0], end[1], end[2], w, w * 0.75, w * 0.94, a, pick(broadTones, rand)]);
      }
    }
    if (isPine) needles.push([tip[0], tip[1] + 0.12, tip[2], h * 0.18, h * 0.112, h * 0.16, twist, '#c0c5ae']);
    addCollider(x, z, h * 0.026);
  }
  // Sparse large pines above the eaves, a denser and more irregular silhouette along the crest.
  for (let v = -72; v < 0; v += 6.5)
    for (let u = -33; u < 120; u += 6.6) {
      const du = u + rand() * 5.4,
        dv = v + rand() * 5.4,
        [x, z] = hillFrame(du, dv);
      const mask = rearHill(x, z),
        summit = dv < -32;
      const density = (summit ? 0.97 : 0.76) * (quality === 'low' ? 0.78 : 1);
      if (rand() > mask * density || inTerrace(x, z)) continue;
      const pine = rand() < (summit ? 0.87 : 0.68);
      plant(x, z, (pine ? 8.5 : 6) + rand() * (summit ? 6.8 : 4.6), pine);
    }
  // Slim, well-spaced middle-storey trees reveal the incline between the rock crest
  // and the taller forest. Keep the eaves and the field-facing foreground open.
  for (const v of [3, -3.5, -10, -18])
    for (let u = -12; u <= 98; u += 5.6) {
      const du = u + rand() * 3.6,
        dv = v + (rand() - 0.5) * 4.5;
      if ((Math.abs(du) < 13 && dv > -11) || (rand() < 0.36 && v < 0)) continue;
      const [x, z] = hillFrame(du, dv);
      plant(x, z, (v > 0 ? 3.8 : 5.3) + rand() * 3.1, rand() < (v > 0 ? 0.48 : 0.63));
    }
  for (let i = 0; i < (quality === 'low' ? 175 : 315); i++) {
    const u = -18 + rand() * 126,
      v = 7 - rand() * 40;
    const [x, z] = hillFrame(u, v);
    if ((Math.abs(u) < 12 && Math.abs(v) < 10) || pathDistance(x, z) < 0.9 || inTerrace(x, z) || plazaEdge(x, z) < 2) continue;
    const w = 0.57 + rand() * 1.2;
    leaves.push([x, H(x, z) + w * 0.22, z, w, w * 0.54, w * 0.87, rand() * Math.PI * 2, pick(broadTones, rand)]);
  }
  for (let s = 5; s < PRAYER_LENGTH - 6; s += 5.3) {
    for (const side of [-1, 1]) {
      const p = stairFrame(s + rand() * 2, side * (8.5 + rand() * 8.2));
      if (rand() < 0.28 || Math.hypot(p.x - MEMORIAL.x, p.z - MEMORIAL.z) < 14 || Math.hypot(p.x - PRAYER.x, p.z - PRAYER.z) < 10) continue;
      plant(p.x, p.z, 8 + rand() * 4.5, rand() < 0.84);
    }
  }
  // Emergent red pines at the crest, with air between their lowest branches and the stone faces.
  for (let k=1;k<9;k++) {
    const [x,z]=YASIM_FRONT[k], [ax,az]=YASIM_FRONT[k-1], len=Math.hypot(x-ax,z-az);
    for (const inset of [17.5,29.5]) {
      const xx=x-(z-az)/len*inset+rand()*2, zz=z+(x-ax)/len*inset;
      plant(xx,zz,8.9+rand()*5,true);
    }
  }
  for (const [u,v] of [[-16,-11],[-21,-15],[-8,-22],[-6,-13],[-1,-18],[4,-19],[6,-27],[22,-28],[34,-32]]) {
    plant(MEMORIAL.x+u,MEMORIAL.z+v,9+rand()*4.6,true);
  }
  for (const [u, v, h] of [
    [13, 1, 5.3],
    [15.6, 5.5, 5.75],
    [-13.5, -2.5, 4.9],
  ]) {
    const [x, z] = hillFrame(u, v);
    plant(x, z, h, false, true);
  }
  for (let layer = 0; layer < 3; layer++)
    for (let u = -24; u <= 23; u += 5.2) {
      const [x, z] = statueFrame(u + rand() * 2, -15.8 - layer * 5.6 - rand() * 1.4);
      if (tabletWalkAt(x, z)?.distance < 4) continue;
      plant(x, z, 6.4 + rand() * 4.9, rand() < 0.76);
    }
  lineInstances(scene, '북쪽 산과 기도동산 수간', limbs, new THREE.MeshLambertMaterial({ map: bark }));
  const bough = pineBough();
  batch(scene, bough.shape, bough.mat, needles, '높낮이가 다른 소나무 수관');
  // The deciduous crowns also supply the low summer undergrowth between the pines.
  const broadleaf = deciduousBough();
  batch(scene, broadleaf.shape, broadleaf.mat, leaves, '산비탈 활엽수 가지');
}
