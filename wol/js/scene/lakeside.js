// 월명호의 회색 석재 포장, 돌로 쌓은 물가, 작은 여울섬과 수영 사다리.
import * as THREE from 'three';
import {
  LAKE,
  LAKE_WALK,
  lakeWalkWidth,
  ISLAND,
  POOL,
  BRIDGE,
  SPILLWAY,
  FALL_BRIDGE,
  pathDistance,
  pondEdge,
  houseEdge,
  inWater,
  rng,
  addCollider,
} from '../map.js';
import { detail } from '../aerial.js';
import { H, lam, mesh, canvasTex } from './kit.js';
import { stoneGroup, footing } from './hillside.js';
import { batch } from './rockwork.js';

function paverMaterial() {
  const random = rng(612);
  // Eight staggered courses with joints, mica specks and slight differences in the slabs.
  const texture = canvasTex(768, 512, (ctx, w, h) => {
    const row = h / 8,
      tile = w / 4;
    ctx.fillStyle = '#646d6f';
    ctx.fillRect(0, 0, w, h);
    for (let j = 0; j < 8; j++)
      for (let i = -1; i < 4; i++) {
        const x = (i + (j % 2) * 0.5) * tile,
          y = j * row,
          c = 145 + Math.floor(random() * 23);
        ctx.fillStyle = 'rgb(' + [c - 6, c - 2, c + 1].join(',') + ')';
        ctx.fillRect(x + 1, y + 1, tile - 2, row - 2);
        ctx.fillStyle = 'rgba(240,243,235,.36)';
        ctx.fillRect(x + 1, y + 1, tile - 2, 1);
      }
    for (let i = 0; i < 34000; i++) {
      ctx.fillStyle = i % 3 ? 'rgba(248,246,230,.10)' : 'rgba(39,45,48,.15)';
      ctx.fillRect(random() * w, random() * h, random() * 2 + 0.5, random() + 0.5);
    }
  });
  return new THREE.MeshStandardMaterial({
    map: texture,
    bumpMap: texture,
    bumpScale: 0.008,
    roughness: 0.78,
    side: THREE.DoubleSide,
  });
}

function promenade(scene) {
  const p = [],
    uv = [],
    idx = [],
    drain = [],
    slots = [],
    colored = new THREE.Color();
  const points = LAKE_WALK.slice(0, -1);
  const side = [-1, -0.86, -0.72, 0.72, 0.86, 1];
  let length = 0;
  for (let i = 0; i <= points.length; i++) {
    const [x, z] = points[i % points.length],
      prev = points[(i + points.length - 1) % points.length],
      next = points[(i + 1) % points.length];
    const dx = next[0] - prev[0],
      dz = next[1] - prev[1],
      d = Math.hypot(dx, dz),
      nx = -dz / d,
      nz = dx / d;
    if (i) length += Math.hypot(x - prev[0], z - prev[1]);
    const half = lakeWalkWidth(x, z) / 2;
    const crossing = x < -34 && Math.abs(z - FALL_BRIDGE.z) < FALL_BRIDGE.halfLength;
    for (const factor of side) {
      const off = factor * half,
        px = x + nx * off,
        pz = z + nz * off;
      p.push(px, H(px, pz) + 0.075, pz);
      uv.push(length / 3.08, off / 1.68);
    }
    if (!i) continue;
    // Leave the bridge deck exposed and connect the pavers to its abutments.
    const previousCrossing = prev[0] < -34 && Math.abs(prev[1] - FALL_BRIDGE.z) < FALL_BRIDGE.halfLength;
    if (crossing && previousCrossing) continue;
    for (let j = 0; j < side.length - 1; j++) {
      const a = (i - 1) * side.length + j,
        b = a + side.length;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
    const off = half - 0.32,
      px = x + nx * off,
      pz = z + nz * off;
    const gx = prev[0] + nx * off,
      gz = prev[1] + nz * off,
      span = Math.hypot(px - gx, pz - gz);
    const gy = H(gx, gz) + 0.088,
      py = H(px, pz) + 0.088;
    drain.push([gx, gy, gz, px, py, pz, 0.09]);
    for (let k = 0; k < span; k += 0.21) {
      const t = (k + 0.06) / span;
      if (t >= 1) break;
      const xx = gx + (px - gx) * t,
        zz = gz + (pz - gz) * t,
        yy = gy + (py - gy) * t + 0.008;
      slots.push([xx - nx * 0.025, yy, zz - nz * 0.025, xx + nx * 0.025, yy, zz + nz * 0.025, 0.019]);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const road = mesh(geo, paverMaterial(), { cast: false });
  road.name = '월명호 회색 화강석 산책로';
  scene.add(road);
  const metal = (lines, tint, name) => {
    const data = [],
      colors = [];
    colored.set(tint);
    for (const [x, y, z, bx, by, bz, width] of lines) {
      const d = Math.hypot(bx - x, bz - z),
        nx = ((z - bz) * width) / (2 * d),
        nz = ((bx - x) * width) / (2 * d);
      const a = [x + nx, y, z + nz],
        b = [x - nx, y, z - nz],
        c = [bx + nx, by, bz + nz],
        e = [bx - nx, by, bz - nz];
      data.push(...a, ...c, ...b, ...c, ...e, ...b);
      for (let i = 0; i < 6; i++) colors.push(colored.r, colored.g, colored.b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(data, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    const o = mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { cast: false });
    o.name = name;
    scene.add(o);
  };
  metal(drain, '#858e8c', '둘레길 배수로');
  metal(slots, '#424744', '배수구 틈');
}

function lakeLadder(scene) {
  // Ladder hangs on the water side of the pale coping, west of the house colonnade.
  const z = -1.4;
  let eastBank = -Infinity;
  for (let i = 1; i < LAKE.poly.length; i++) {
    const [ax, az] = LAKE.poly[i - 1],
      [bx, bz] = LAKE.poly[i];
    if (az > z !== bz > z) eastBank = Math.max(eastBank, ax + ((z - az) * (bx - ax)) / (bz - az));
  }
  const base = new THREE.Vector3(eastBank - 0.08, LAKE.rim, z),
    steel = new THREE.MeshStandardMaterial({ color: '#bbcac8', roughness: 0.31, metalness: 0.48 });
  const curve = (points) => new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z).add(base)));
  for (const side of [-0.32, 0.32]) {
    const arch = curve([
      [1.1, -0.16, side],
      [1.09, 0.64, side],
      [0.88, 0.91, side],
      [0.55, 0.92, side],
      [0.29, 0.57, side],
      [-0.45, -1.0, side],
      [-0.65, -1.46, side],
    ]);
    scene.add(mesh(new THREE.TubeGeometry(arch, 22, 0.037, 8, false), steel));
  }
  for (let j = 0; j < 6; j++) {
    const y = 0.44 - j * 0.27,
      x = 0.24 - j * 0.12;
    const bar = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.65, 8).rotateX(Math.PI / 2), steel);
    bar.position.copy(base).add(new THREE.Vector3(x, y, 0));
    scene.add(bar);
  }
}

export function buildLakeside(scene, makePine) {
  promenade(scene);
  lakeLadder(scene);
  const stone = stoneGroup(scene, '월명호 호안 수석'),
    random = rng(784);
  const gray = ['#777973', '#999891', '#6e716d', '#c2bdac', '#aaa79a', '#838889'];
  const green = ['#536233', '#48592e', '#63703e'];
  const bushes = [];
  // Inward-facing edge is continuous at water level; bridges and the outlet remain open.
  for (let i = 1; i < LAKE.poly.length; i++) {
    const [ax, az] = LAKE.poly[i - 1],
      [bx, bz] = LAKE.poly[i],
      dx = bx - ax,
      dz = bz - az,
      len = Math.hypot(dx, dz);
    const yaw = -Math.atan2(dz, dx),
      div = Math.ceil(len / 1.65);
    for (let j = 0; j < div; j++) {
      const t = (j + 0.5) / div,
        x = ax + t * dx,
        z = az + t * dz;
      if ((x < 0 && Math.abs(z - POOL.z) < SPILLWAY.halfWidth + 0.35) || (x > 10 && Math.abs(z - ISLAND.z) < 1.6)) continue;
      stone.add('slab', x, LAKE.water - 0.19, z, len / div + 0.08, 0.52, 0.48, yaw, '#c5c5b8');
    }
  }
  // Between the curb and footpath the stones vary from low broken beds to solitary blades.
  let last = 0;
  for (let i = 1; i < LAKE_WALK.length - 1; i++) {
    const [x, z] = LAKE_WALK[i],
      [bx, bz] = LAKE_WALK[i + 1],
      dx = bx - x,
      dz = bz - z,
      len = Math.hypot(dx, dz);
    last += len;
    if (last < 1.65) continue;
    last = 0;
    for (const side of [-1, 1]) {
      const off = side * (lakeWalkWidth(x, z) * 0.5 + 0.56 + random() * 0.58);
      const px = x - (dz / len) * off,
        pz = z + (dx / len) * off;
      if (
        pondEdge(px, pz) < 0.6 ||
        inWater(px, pz) ||
        pathDistance(px, pz) < 0.4 ||
        houseEdge(px, pz) < 3.6 ||
        (px > 16 && Math.abs(pz - ISLAND.z) < 2.2) ||
        (px < -22 && Math.abs(pz - POOL.z) < 7.7)
      )
        continue;
      const tall = random() < 0.21,
        w = tall ? 0.78 + random() * 0.63 : 1.2 + random() * 0.64,
        d = 0.65 + random() * 0.42,
        h = tall ? 1.35 + random() * 1.93 : 0.42 + random() * 0.68;
      const yaw = -Math.atan2(dz, dx) + (random() - 0.5) * 0.7,
        y = footing(px, pz, w, d, yaw);
      stone.add(
        tall ? 'blade' : random() < 0.57 ? 'block' : 'rounded',
        px,
        y,
        pz,
        w,
        H(px, pz) - y + h,
        d,
        yaw,
        gray[Math.floor(random() * gray.length)],
        (random() - 0.5) * 0.08,
      );
      if (tall) addCollider(px, pz, 0.46);
      if (random() < 0.38) {
        const xx = px - (dz / len) * side * 0.63,
          zz = pz + (dx / len) * side * 0.63,
          rad = 0.48 + random() * 0.55;
        if (pathDistance(xx, zz) > 0.4 && !inWater(xx, zz))
          bushes.push([xx, H(xx, zz) + rad * 0.44, zz, rad, rad * 0.83, rad * 0.91, yaw, green[Math.floor(random() * 3)]]);
      }
    }
  }
  // A second, low rock outcrop is visible southwest of the pavilion in the overhead photograph.
  const [ix, iz] = detail(905, 1002);
  for (let i = 0; i < 10; i++) {
    const x = ix + (i - 4.5) * 0.62,
      z = iz + 0.3 * Math.sin(i * 0.9),
      sz = Math.sin((Math.PI * (i + 0.6)) / 10.3);
    stone.add('rounded', x, LAKE.water - 0.38, z, 0.95 + sz, 0.45 + sz * 0.57, 0.75 + sz * 0.94, i * 0.83, gray[i % 6]);
  }
  const sapling = makePine(729, 0.39);
  sapling.position.set(ix + 0.26, LAKE.water + 0.37, iz);
  scene.add(sapling);
  stone.finish();
  batch(scene, new THREE.IcosahedronGeometry(1, 2), lam('#ffffff'), bushes, '물가의 다듬은 회양목');
}
