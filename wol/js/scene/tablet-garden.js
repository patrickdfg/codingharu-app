// Jesus statue and the inscribed entrance stone, seen together from the sports field.
import * as THREE from 'three';
import { JESUS, PLAQUE, TABLET_WALK, statueFrame, tabletWalkAt, lawnEdge, pathDistance, addCollider, rng } from '../map.js';
import { H, lam, mesh, box, cyl, occlude, glowMat } from './kit.js';
import { buildRelief, cutoutMaterial } from './relief.js';
import { stoneGroup, footing } from './hillside.js';

function rail(group, a, b, r, mat) {
  const p = new THREE.Vector3(...a),
    q = new THREE.Vector3(...b),
    axis = q.clone().sub(p);
  const part = cyl(r, r, axis.length(), 8, mat);
  part.position.copy(p).lerp(q, 0.5);
  part.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize());
  group.add(part);
}
function marbleWalk(scene) {
  const { start, end, halfWidth: w, bottom, top } = TABLET_WALK,
    dx = end[0] - start[0],
    dz = end[1] - start[1],
    len = Math.hypot(dx, dz);
  const point = (t, off, h = 0) => [start[0] + dx * t - (off * dz) / len, bottom + (top - bottom) * t + h, start[1] + dz * t + (off * dx) / len];
  const group = new THREE.Group(),
    mat = lam('#b2b8b4'),
    positions = [],
    uv = [],
    colors = [],
    tint = new THREE.Color();
  function face(a, b, c, d, color) {
    tint.set(color);
    for (const p of [a, b, c, b, d, c]) {
      positions.push(...p);
      uv.push(p[0] * 0.47, p[2] * 0.47 + p[1] * 0.12);
      colors.push(tint.r, tint.g, tint.b);
    }
  }
  for (let i = 0; i < 24; i++) {
    const a = i / 24,
      b = (i + 1) / 24;
    face(point(a, -w), point(b, -w), point(a, w), point(b, w), i % 4 ? '#dfded7' : '#d3d4cb');
    for (const side of [-1, 1]) {
      const e = w * side;
      face(point(a, e, -0.24), point(a, e), point(b, e, -0.24), point(b, e), '#acafa7');
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  group.add(mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  for (const s of [-1, 1]) {
    const side = s * (w - 0.08);
    for (let j = 0; j <= 9; j++) {
      const t = j / 9;
      rail(group, point(t, side), point(t, side, 0.87), 0.027, mat);
    }
    for (const h of [0.47, 0.87]) rail(group, point(0, side, h), point(1, side, h), h > 0.8 ? 0.042 : 0.025, mat);
  }
  group.name = '현판석 대리석길';
  scene.add(group);
}
function sculptFigure(group) {
  const statue = group.children[0],
    geo = statue.geometry,
    p = geo.attributes.position,
    triangles = geo.index.array,
    frontCount = p.count / 2;
  // The front and back of the photo relief share one silhouette. Join its perimeter
  // so that the side of the robe is a continuous round surface in the view from the field.
  const uses = new Uint8Array(frontCount),
    rows = new Map();
  for (const vertex of triangles) if (vertex < frontCount) uses[vertex]++;
  for (let i = 0; i < frontCount; i++) {
    const x = p.getX(i),
      y = p.getY(i);
    const span = rows.get(y);
    if (span) {
      span[0] = Math.min(span[0], x);
      span[1] = Math.max(span[1], x);
    } else rows.set(y, [x, x]);
  }
  const smooth = THREE.MathUtils.smoothstep;
  for (let i = 0; i < frontCount; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      shoulder = smooth(y, 2.35, 3.13) * (1 - smooth(y, 4.0, 4.49)),
      reach = smooth(Math.abs(x), 0.42, 1.28) * shoulder;
    const [left, right] = rows.get(y);
    const width = (right - left) * 0.5;
    const section = Math.sqrt(Math.max(0, width * width - (x - left - width) ** 2));
    // Below the sleeves the mantle hangs in shallow folds. The head has a fuller profile.
    const round = smooth(y, 0.15, 0.34) * (1 - smooth(y, 2.38, 2.72)) + smooth(y, 3.94, 4.18);
    const roundDepth = section * (0.77 + 0.15 * smooth(y, 4, 4.3) + 0.035 * Math.cos(x * 23 + y));
    const depth = uses[i] < 6 ? 0 : Math.max(0.095, THREE.MathUtils.lerp(p.getZ(i), roundDepth, round));
    const u = x * (1 - 0.24 * reach);
    const forward = reach * 1.19 + 0.12 * smooth(y, 3.98, 4.55);
    const nose = 0.105 * Math.exp(-((x - 0.105) ** 2) / 0.009 - (y - 4.39) ** 2 / 0.008);
    p.setXYZ(i, u, y, forward + depth + (uses[i] < 6 ? 0 : nose));
    p.setXYZ(i + frontCount, u, y, forward - depth * 0.89);
  }
  for (let k = 0; k < triangles.length; k++) {
    const i = triangles[k] - frontCount;
    if (i >= 0 && uses[i] < 6) triangles[k] = i;
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  // The mesh already has the cut-out silhouette. At a side view the folded robe
  // exposes its rim, where the photograph fades to transparent beyond the marble.
  const photo = statue.material.map.image;
  const canvas = document.createElement('canvas');
  canvas.width = photo.width;
  canvas.height = photo.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(photo, 0, 0);
  // Dark foliage in the antialiased border of the original photograph belongs
  // behind the figure. Oblique views spread these few pixels across its flank.
  const surface = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const pixels = surface.data;
  const sideStep = 5 * 4,
    rowStep = sideStep * canvas.width;
  for (let k = 0; k < pixels.length; k += 4) {
    const alpha = k + 3,
      column = (k / 4) % canvas.width;
    const interior =
      column >= 5 &&
      column < canvas.width - 5 &&
      pixels[alpha] > 249 &&
      pixels[alpha - sideStep] > 249 &&
      pixels[alpha + sideStep] > 249 &&
      pixels[alpha - rowStep] > 249 &&
      pixels[alpha + rowStep] > 249;
    if (!pixels[alpha] || interior) continue;
    const tone = 0.3 * pixels[k] + 0.59 * pixels[k + 1] + 0.11 * pixels[k + 2];
    const lift = Math.max(0, (180 - tone) * 0.93);
    for (let channel = 0; channel < 3; channel++) pixels[k + channel] += lift;
  }
  ctx.putImageData(surface, 0, 0);
  ctx.globalCompositeOperation = 'destination-over';
  ctx.fillStyle = '#d3d6d5';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const marble = new THREE.CanvasTexture(canvas);
  marble.colorSpace = THREE.SRGBColorSpace;
  marble.anisotropy = statue.material.map.anisotropy;
  statue.material.map.dispose();
  statue.material.map = statue.material.emissiveMap = marble;
  statue.material.alphaTest = 0;
  statue.material.flatShading = false;
  statue.customDepthMaterial.dispose();
  statue.customDepthMaterial = undefined;
}
function figure(scene) {
  const { x, z, yaw, faceYaw } = JESUS,
    y = H(x, z),
    foot = 0.21,
    height = 2.64,
    radius = 3.89,
    granite = lam('#b4b7b5');
  const g = new THREE.Group();
  g.add(
    cyl(radius + 0.2, radius + 0.24, 0.18, 64, lam('#a4a79e'), 0, 0.09, 0),
    cyl(radius - 0.11, radius - 0.09, 0.045, 64, lam('#969f81'), 0, 0.18, 0),
  );
  const side = cutoutMaterial('pedestal') || granite,
    top = lam('#babcb5');
  const pedestal = mesh(new THREE.BoxGeometry(3.28, height, 2.43), [side, side, top, top, side, side]);
  pedestal.position.y = foot + height / 2;
  pedestal.rotation.y = faceYaw - yaw;
  g.add(pedestal);
  const railRadius = radius - 0.095,
    angles = Array.from({ length: 27 }, (_, i) => 0.25 + ((Math.PI * 2 - 0.5) * i) / 26);
  let last;
  for (const a of angles) {
    const x = Math.sin(a) * railRadius,
      z = Math.cos(a) * railRadius;
    g.add(box(0.22, 0.79, 0.22, granite, x, 0.55, z));
    g.add(
      mesh(new THREE.ConeGeometry(0.187, 0.14, 4).rotateY(Math.PI / 4), granite)
        .translateX(x)
        .translateY(1.01)
        .translateZ(z),
    );
    if (last) {
      const a = new THREE.Vector3(last[0], 0.77, last[1]),
        b = new THREE.Vector3(x, 0.77, z);
      const bar = box(0.12, 0.135, a.distanceTo(b) + 0.048, granite, (a.x + b.x) / 2, 0.77, (a.z + b.z) / 2);
      bar.rotation.y = Math.atan2(x - last[0], z - last[1]);
      g.add(bar);
    }
    const [cx, cz] = statueFrame(x, z);
    addCollider(cx, cz, 0.145);
    last = [x, z];
  }
  const proxy = new THREE.Group(),
    white = lam('#e7e7dd');
  proxy.add(
    mesh(
      new THREE.LatheGeometry(
        [
          [0.52, 0],
          [0.65, 0.21],
          [0.53, 1.4],
          [0.57, 2.91],
          [0.38, 3.71],
          [0.26, 4.05],
        ].map(([r, h]) => new THREE.Vector2(r, h)),
        18,
      ),
      white,
    ),
  );
  proxy.add(mesh(new THREE.SphereGeometry(0.365, 14, 10), white).translateY(4.36));
  for (const sign of [-1, 1]) {
    rail(proxy, [sign * 0.31, 3.65, 0.03], [sign * 0.88, 3.29, 0.28], 0.19, white);
    rail(proxy, [sign * 0.88, 3.29, 0.28], [sign * 1.32, 3.44, 0.88], 0.14, white);
  }
  proxy.userData.proxy = true;
  proxy.position.y = foot + height;
  proxy.rotation.y = faceYaw - yaw;
  g.add(proxy);
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  scene.add(occlude(g));
  buildRelief(scene, 'jesus', {
    x,
    z,
    y: y + foot + height,
    yaw: faceYaw,
    height: 4.72,
    depth: 0.58,
    back: 0.88,
    sink: 0.018,
    light: 0.34,
    grid: 112,
    onReady(group) {
      sculptFigure(group);
      proxy.visible = false;
    },
  });
  addCollider(x, z, 1.87);
}
export function buildTabletGarden(scene, makePine) {
  figure(scene);
  marbleWalk(scene);
  const { x, z } = PLAQUE,
    rockY = H(x, z) + 0.31,
    yaw = JESUS.yaw + 0.13;
  const rocks = stoneGroup(scene, '자연성전 현판석 돌계단'),
    rand = rng(1717);
  const base = footing(x, z, 3.45, 2.38, yaw);
  rocks.add('slab', x, base, z, 3.45, rockY - base, 2.38, yaw, '#8b8980');
  const stand = buildRelief(scene, 'plaque', {
    x,
    z,
    y: rockY,
    yaw,
    height: 4.48,
    depth: 0.78,
    back: 0.79,
    sink: 0.09,
    light: 0.37,
    nightWash: 1.45,
    grid: 74,
    onReady(group) {
      // Warm raking light rises from the two fixtures at the foot. Keep the real black ink dark.
      group.children[0].material.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          vec2 q=vEmissiveMapUv;
          float footLight=exp(-4.*q.y)*(.83+.17*cos(q.x*9.));
          totalEmissiveRadiance*=vec3(1.22,.91,.53)*(.70+.91*footLight);`,
        );
      };
    },
  });
  if (stand) stand.name = '자연성전 현판석';
  addCollider(x, z, 1.12);
  for (const u of [-0.69, 0.68]) {
    const lx = x + Math.cos(yaw) * u + Math.sin(yaw) * 0.95,
      lz = z - Math.sin(yaw) * u + Math.cos(yaw) * 0.95;
    const lamp = box(0.29, 0.13, 0.22, lam('#65615a'), lx, rockY + 0.048, lz);
    lamp.rotation.y = yaw;
    scene.add(lamp);
    const bulb = mesh(new THREE.SphereGeometry(0.084, 10, 6), glowMat('#ffc36b', '#c7a274'));
    bulb.position.set(lx, rockY + 0.14, lz);
    scene.add(bulb);
  }
  // Front and rear walls carry the marble slab down to the rocky foot of the slope.
  const { start, end, halfWidth, bottom, top } = TABLET_WALK,
    dx = end[0] - start[0],
    dz = end[1] - start[1],
    len = Math.hypot(dx, dz);
  const courseYaw = Math.atan2(-dz, dx);
  for (let k = 0; k < 12; k++)
    for (const side of [-1, 1]) {
      const t = (k + 0.5) / 12,
        sideAt = halfWidth + 0.24,
        xx = start[0] + dx * t - ((side * dz) / len) * sideAt,
        zz = start[1] + dz * t + ((side * dx) / len) * sideAt;
      const cap = bottom + (top - bottom) * t - 0.09;
      const outer = H(xx - ((side * dz) / len) * 0.85, zz + ((side * dx) / len) * 0.85);
      const toe = Math.min(cap - 0.45, outer - 0.4);
      rocks.add('block', xx, toe, zz, len / 12 + 0.13, cap - toe, 0.66, courseYaw, k % 3 ? '#8a8f89' : '#a4a59b');
      if (side === -1) {
        const d = 1.48,
          sx = xx - ((side * dz) / len) * d,
          sz = zz + ((side * dx) / len) * d,
          b = footing(sx, sz, 2.01, 1.7, courseYaw);
        if (Math.hypot(sx - JESUS.x, sz - JESUS.z) > 4.83)
          rocks.add('rounded', sx, b, sz, 1.74 + rand() * 0.52, Math.max(0.63, outer - b + 0.25), 1.58, courseYaw + 0.22, '#818781');
      }
    }
  const tones = ['#687071', '#8b908b', '#ada99b', '#656c6d', '#a49c8b', '#bab6a5'];
  function placeRock(kind, u, v, w, h, d, tint, angle = 0.0, lean = 0) {
    const [xx, zz] = statueFrame(u, v);
    if (Math.hypot(xx - x, zz - z) < 1.52 + w * 0.54 || Math.hypot(u, v) < 4.37 + w * 0.4) return;
    if (lawnEdge(xx, zz) < 0 && pathDistance(xx, zz) < Math.hypot(w, d) * 0.51) return;
    const path = tabletWalkAt(xx, zz);
    if (path && path.distance < TABLET_WALK.halfWidth + Math.hypot(w, d) * 0.51) return;
    const a = JESUS.yaw + angle,
      base = footing(xx, zz, w, d, a),
      crown = H(xx, zz) + h;
    rocks.add(kind, xx, base, zz, w, crown - base, d, a, tint, lean);
    if (h > 1.45) addCollider(xx, zz, Math.min(w, d) * 0.38);
  }
  // Staggered dark bedding and individual pale uprights continue on both sides of the walk.
  for (let tier = 0; tier < 6; tier++) {
    for (let i = 0, u = -16.6 + rand(); u < 19; i++) {
      const w = 1.58 + rand() * 2.08,
        v = -3.1 - tier * 2.02 + 0.88 * Math.sin(0.36 * u + tier * 0.58);
      placeRock(
        i % 4 ? 'slab' : 'block',
        u,
        v,
        w + 0.3,
        0.56 + rand() * 0.63,
        1.69 + rand() * 0.54,
        tones[(i + tier) % tones.length],
        rand() * 0.36 - 0.18,
      );
      u += w * 0.87;
    }
  }
  for (const [u, v, w, h, d, kind, tint, tilt] of [
    [-14, -6, 2.05, 2.91, 1.8, 'block', '#656869', -0.11],
    [-11.2, -7.2, 2.13, 2.13, 1.49, 'rounded', '#9d9789', 0.06],
    [-12.9, -11.4, 1.12, 3.35, 1.21, 'blade', '#bdb9ab', -0.16],
    [-4.7, -13.1, 1.09, 2.8, 1.14, 'blade', '#acaba1', -0.14],
    [-1.4, -12.4, 1.67, 3.0, 1.16, 'block', '#777f81', -0.09],
    [2.85, -12.8, 1.9, 3.89, 1.53, 'slab', '#707675', 0.11],
    [8.3, -12.7, 1.41, 2.64, 1.22, 'blade', '#b4b1a0', -0.12],
    [11.5, -8.65, 1.82, 1.82, 1.37, 'block', '#7c8787', 0.05],
    [13.1, -6.75, 2.73, 1.28, 1.49, 'slab', '#b8a08d', -0.08],
    [-7.9, -1.1, 2.76, 1.61, 1.94, 'block', '#838886', 0.08],
  ])
    placeRock(kind, u, v, w, h, d, tint, 0.14, tilt);
  rocks.finish();
  for (const [u, v, s] of [
    [-14.7, -8.8, 1.09],
    [-10.8, -15.9, 1.14],
    [-0.6, -14.2, 0.81],
    [11.8, -11.6, 1.12],
    [15.6, -5.3, 0.69],
    [6.7, -17.8, 1.35],
    [-17.7, -3.9, 0.7],
  ]) {
    const [px, pz] = statueFrame(u, v);
    if (lawnEdge(px, pz) < 0 && pathDistance(px, pz) < 0.65 * s) continue;
    const pine = makePine(1170 + Math.round((u + 19) * 3), s);
    pine.position.set(px, H(px, pz) - 0.05, pz);
    pine.rotation.y = yaw + u * 0.45;
    scene.add(pine);
  }
}
