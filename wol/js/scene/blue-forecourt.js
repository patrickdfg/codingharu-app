// Gravel courtyard on the low hanok terrace. The outer boulders meet the first courses of the north garden.
import * as THREE from 'three';
import { HANOK, hillFrame, rng, addCollider } from '../map.js';
import { H, mesh, box, lam, canvasTex } from './kit.js';
import { stoneGroup, footing, deciduousBough } from './hillside.js';
import { batch, gardenGranite } from './rockwork.js';

export function piercedStone() {
  const silhouette = new THREE.Shape();
  silhouette.moveTo(-0.99, 0.08);
  silhouette.bezierCurveTo(-1.33, 0.6, -1.29, 1.72, -1.22, 2.31);
  silhouette.bezierCurveTo(-1.42, 2.87, -1.03, 3.78, -0.78, 4.14);
  silhouette.bezierCurveTo(-0.48, 4.42, 0.04, 4.4, 0.29, 4.26);
  silhouette.bezierCurveTo(0.62, 4.12, 0.85, 3.85, 0.94, 3.5);
  silhouette.bezierCurveTo(1.36, 2.99, 1.13, 2.3, 1.17, 1.92);
  silhouette.bezierCurveTo(1.25, 0.83, 0.99, 0.32, 0.87, 0.09);
  silhouette.quadraticCurveTo(0.06, -0.08, -0.99, 0.08);
  for (const [x, y, rx, ry, twist] of [
    [-0.56, 3.34, 0.24, 0.29, -0.44],
    [0.5, 2.68, 0.32, 0.61, 0.27],
    [-0.47, 1.36, 0.31, 0.48, -0.22],
  ]) {
    const p = new THREE.Path();
    for (let j = 0; j <= 36; j++) {
      const a = (Math.PI * 2 * j) / 36,
        r = 1 + 0.12 * Math.sin(3 * a + 0.6) + 0.09 * Math.cos(2 * a + 1.2);
      const u = rx * r * Math.cos(a),
        v = ry * r * Math.sin(a),
        xx = x + u * Math.cos(twist) - v * Math.sin(twist),
        yy = y + u * Math.sin(twist) + v * Math.cos(twist);
      if (j) p.lineTo(xx, yy);
      else p.moveTo(xx, yy);
    }
    p.closePath();
    silhouette.holes.push(p);
  }
  const geo = new THREE.ExtrudeGeometry(silhouette, {
    depth: 0.73,
    bevelEnabled: true,
    bevelThickness: 0.17,
    bevelSize: 0.1,
    bevelSegments: 3,
    curveSegments: 12,
  }).translate(0, 0, -0.36);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    p.setZ(i, z * (1 + 0.1 * Math.sin(2.3 * y + x)) + 0.085 * Math.sin(y * 2.1 + x * 2.2) + 0.054 * y);
  }
  geo.computeVertexNormals();
  return geo;
}
function gravel(scene) {
  const rand = rng(132494);
  const texture = canvasTex(192, 192, (g, w, h) => {
    g.fillStyle = '#b3ac9a';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 6500; i++) {
      const l = 48 + rand() * 34,
        r = 0.45 + rand() * 1.35;
      g.fillStyle = 'hsl(39,12%,' + l + '%)';
      g.beginPath();
      g.ellipse(rand() * w, rand() * h, r, r * 0.68, rand() * 3, 0, Math.PI * 2);
      g.fill();
    }
  });
  const geo = new THREE.PlaneGeometry(25.6, 8.9, 23, 12).rotateX(-Math.PI / 2),
    p = geo.attributes.position,
    uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i),
      v = p.getZ(i) + 7.95,
      [x, z] = hillFrame(u, v);
    p.setXYZ(i, x, H(x, z) + 0.056, z);
    uv.setXY(i, u * 0.7, v * 0.7);
  }
  geo.computeVertexNormals();
  scene.add(mesh(geo, new THREE.MeshLambertMaterial({ map: texture }), { cast: false }));
}
export function buildBlueForecourt(scene, makePine) {
  gravel(scene);
  const rand = rng(1126),
    stones = stoneGroup(scene, '청기와집 마당 수석');
  function rock(kind, u, v, w, h, d, color, yaw = 0, tilt = 0, raise = 0) {
    const [x, z] = hillFrame(u, v),
      a = HANOK.yaw + yaw;
    const base = footing(x, z, w, d, a),
      crown = H(x, z) + h;
    stones.add(kind, x, base + raise, z, w, crown - base, d, a, color, tilt);
    return [x, crown + raise, z];
  }
  const [x, y, z] = rock('slab', -4.65, 10.35, 3.55, 0.64, 2.55, '#737b76', 0.24);
  batch(scene, piercedStone(), gardenGranite(), [[x, y - 0.11, z, 1, 1, 1, HANOK.yaw - 0.16, '#727879']], '청기와집 구멍 셋 형상석');
  addCollider(x, z, 1.03);
  const ledge = rock('block', -11.95, 11.9, 1.4, 1.05, 1.26, '#a8a896');
  stones.add('blade', ledge[0], ledge[1] - 0.13, ledge[2], 3.8, 1.5, 0.91, HANOK.yaw - 0.21, '#b5b6a9', -0.14);
  rock('rounded', 9.25, 10.9, 5.1, 0.51, 2.8, '#4c5455', -0.32, 0.016);
  for (let i = 0; i < 23; i++) {
    const u = -14 + i * 1.39,
      v = 14.1 - 0.07 * u + Math.cos(u * 0.19) * 0.8;
    const w = 1.95 + rand() * 1.43,
      d = 1.65 + rand(),
      h = 0.69 + rand() * 0.74;
    rock(i % 4 ? 'block' : 'rounded', u, v, w, h, d, ['#8c8e80', '#a3a397', '#8e8d82', '#b7afa1'][i % 4], rand() * 0.48);
    if (i % 3 !== 0) rock('slab', u - 0.22, v + 0.94, w * 1.12, h * 0.58, d, '#8b8b80', rand() * 0.48);
  }
  stones.finish();
  for (const [u, v, s] of [
    [-8.7, 12.4, 0.83],
    [-0.7, 13, 0.81],
    [4.7, 13.1, 0.63],
  ]) {
    const [x, z] = hillFrame(u, v),
      p = makePine(8531 + Math.round(u * 7), s);
    p.position.set(x, H(x, z) + 0.41, z);
    p.rotation.y = HANOK.yaw + 0.65 * u;
    scene.add(p);
  }
  // Autumn maples at either side frame the timber facade, with an open view through the courtyard.
  const leaf = deciduousBough(),
    crowns = [];
  for (const [u, v, h, tint] of [
    [12.1, 1.8, 6.7, '#c57961'],
    [-12.6, 1.8, 5.9, '#ced492'],
  ]) {
    const [x, z] = hillFrame(u, v),
      y = H(x, z),
      bark = lam('#786751');
    const trunk = new THREE.CatmullRomCurve3(
      [
        [x, y, z],
        [x + 0.14, y + h * 0.27, z],
        [x - 0.28, y + h * 0.65, z + 0.27],
        [x + 0.14, y + h * 0.86, z + 0.2],
      ].map((p) => new THREE.Vector3(...p)),
    );
    scene.add(mesh(new THREE.TubeGeometry(trunk, 9, 0.15, 7, false), bark));
    for (let j = 0; j < 18; j++) {
      const a = j * 2.399,
        k = j / 18,
        r = (1 - k * 0.51) * (1.8 + rand() * 0.85),
        cx = x + Math.cos(a) * r,
        cz = z + Math.sin(a) * r,
        cy = y + h * (0.64 + 0.36 * k);
      const b = new THREE.CatmullRomCurve3(
        [
          [x - 0.13, y + h * (0.42 + 0.28 * k), z + 0.12],
          [x + (cx - x) * 0.56, cy - 0.67, z + (cz - z) * 0.61],
          [cx, cy, cz],
        ].map((p) => new THREE.Vector3(...p)),
      );
      scene.add(mesh(new THREE.TubeGeometry(b, 3, 0.063, 6, false), bark));
      crowns.push([cx, cy, cz, 1.25 + rand() * 0.4, 1.09, 1.44, a, tint]);
    }
  }
  batch(scene, leaf.shape, leaf.mat, crowns, '청기와집 단풍나무와 낙엽수');
  for (let i = 0; i < 7; i++) {
    const u = -16 + i * 5.1,
      v = 19.3 - 0.08 * u + 0.18 * Math.cos(u * 0.25),
      [xx, zz] = hillFrame(u, v),
      yy = H(xx, zz);
    const grate = new THREE.Group();
    grate.add(box(0.57, 0.05, 0.42, lam('#616967')));
    for (let j = 0; j < 9; j++) grate.add(box(0.023, 0.02, 0.36, lam('#9a9c92'), -0.234 + 0.058 * j, 0.031, 0));
    grate.position.set(xx, yy + 0.044, zz);
    grate.rotation.y = HANOK.yaw;
    scene.add(grate);
  }
}

// The forecourt of the upper hall descends to the field beside the lower house.
// Sample the same grade as the walker at every paving joint and at every rock footing.
export function buildHallForecourt(scene, frame, pine) {
  const positions = [],
    colors = [],
    sand = new THREE.Color(),
    rand = rng(11842),
    stones = stoneGroup(scene, '하나님전 앞 단과 정원석');
  function point(u, v, h = 0) {
    const x = frame.x + u,
      z = frame.z + v;
    return [x, H(x, z) + 0.058 + h, z];
  }
  function quad(a, b, c, d, tone) {
    sand.set(tone);
    for (const p of [a, c, b, b, c, d]) {
      positions.push(...p);
      colors.push(sand.r, sand.g, sand.b);
    }
  }
  for (let j = 0; j < 8; j++)
    for (let i = 0; i < 23; i++) {
      const u = -16.1 + 1.4 * i,
        v = 9.25 + j * 1.05;
      quad(point(u, v), point(u + 1.4, v), point(u, v + 1.05), point(u + 1.4, v + 1.05), i % 4 === j % 4 ? '#d3cfc1' : '#d8d3c7');
    }
  const lane = (v) => -6.8 + 2.55 * Math.sin((v - 17.1) * 0.16 + 0.54);
  for (let j = 0; j < 27; j++) {
    const v = 17.4 + j * 0.98,
      nv = v + 0.98,
      u = lane(v),
      nu = lane(nv);
    quad(
      point(u - 1.6, v, 0.018),
      point(u + 1.6, v, 0.018),
      point(nu - 1.6, nv, 0.018),
      point(nu + 1.6, nv, 0.018),
      j % 3 ? '#d0cdbd' : '#c8c6b7',
    );
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  scene.add(mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { cast: false }));
  for (let row = 0; row < 4; row++) {
    const v = 22.9 + row * 6.24;
    for (let u = -14.5; u < 19; ) {
      const w = 1.47 + rand() * 1.96,
        vv = v + 0.97 * Math.sin(u * 0.31 + row * 0.6);
      if (Math.abs(u - lane(vv)) > 2.25 + w * 0.56 && !(row === 0 && u > -2 && u < 6.7)) {
        const [x, , z] = point(u, vv),
          yaw = (rand() - 0.5) * 0.5,
          b = footing(x, z, w, 1.75, yaw);
        stones.add(
          row % 2 ? 'block' : 'rounded',
          x,
          b,
          z,
          w + 0.21,
          H(x, z) - b + 0.51 + rand() * 0.76,
          1.5 + rand() * 0.9,
          yaw,
          ['#b4ae9b', '#8b8f84', '#a09d8e', '#7c8380'][Math.floor(rand() * 4)],
        );
      }
      u += w + 0.14;
    }
  }
  for (const [u, v, w, h, d, kind, tint] of [
    [14.6, 25.3, 2.75, 3.2, 1.38, 'block', '#8b918d'],
    [10.7, 30.7, 1.51, 2.86, 1.2, 'blade', '#beb4a1'],
    [-1.1, 39.3, 1.89, 3.08, 1.43, 'blade', '#858c89'],
    [10.3, 40.4, 1.34, 3.32, 1.02, 'blade', '#c2b5a2'],
    [5.14, 35.9, 2.67, 2.03, 1.55, 'rounded', '#999a91'],
    [-13.8, 31.37, 1.22, 2.61, 1.25, 'blade', '#9fa296'],
    [17.91, 34.8, 1.31, 3.24, 1.68, 'slab', '#898782'],
  ]) {
    const [x, , z] = point(u, v),
      b = footing(x, z, w, d, 0.16);
    stones.add(kind, x, b, z, w, H(x, z) - b + h, d, 0.16, tint, -0.063);
  }
  stones.finish();
  for (const [u, v, s] of [
    [-13.0, 23.7, 0.84],
    [9.7, 25.5, 0.98],
    [15.1, 30.4, 0.89],
    [-1.8, 26.8, 0.72],
    [-13.8, 36.0, 0.86],
    [4.0, 33.1, 0.76],
  ]) {
    const [x, y, z] = point(u, v),
      p = pine(8149 + Math.round(v * 9), s);
    p.position.set(x, y - 0.08, z);
    p.rotation.y = u * 0.6;
    scene.add(p);
    addCollider(x, z, 0.25);
  }
}
