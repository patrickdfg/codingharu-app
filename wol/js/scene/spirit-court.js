// The view from the courtyard: a narrow upper cascade spreads into several white veils,
// between dark projecting shelves. The separate pavilion stands on the right-hand ridge.
import * as THREE from 'three';
import {
  BANQUET_POOL as pool,
  BANQUET_Y,
  SPIRIT_FLOW as flow,
  SPIRIT_ROCKS,
  SPIRIT_PAV,
  onSpiritBank,
  terrainHeight as H,
  rng,
  addCollider,
  inBanquet,
  pathDistance,
} from '../map.js';
import { stoneGroup, footing } from './hillside.js';
import { granite, waterfallGranite, batch } from './rockwork.js';
import { lam } from './kit.js';

export const horseShelf = { x: 8.15, z: .45, top: 1.68 };

function apron(scene) {
  const p = pool,
    y = BANQUET_Y + 0.038;
  // Trapezoidal approach opening into a rounded fan, as seen from across the tables.
  const outline = [
    [-6, -0.5],
    [-7.4, 2.2],
    [-10.3, 4.8],
    [-12.3, 7.2],
    [-11.4, 10],
    [-9.6, 12.4],
    [-6.6, 14.4],
    [-3.3, 15.6],
    [0, 15.95],
    [3.5, 15.6],
    [6.9, 14.3],
    [9.8, 12.2],
    [11.6, 9.9],
    [12.4, 7.2],
    [10, 4.8],
    [7.2, 2.2],
    [6, -0.5],
  ];
  const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.92, side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 vCourt;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCourt=position.xz;');
    shader.fragmentShader =
      'varying vec2 vCourt;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      vec2 p=vCourt; float r=length(vec2(p.x,p.y+3.2)); float row=floor(r/.34);
      float arc=atan(p.x,p.y+3.2)*(row+.5)*.34/.55+.5*mod(row,2.);
      vec2 brick=vec2(arc,r/.34);
      vec2 joint=min(fract(brick),1.-fract(brick))*vec2(.55,.34);
      float mortar=smoothstep(.010,.016+fwidth(r)*.50,min(joint.x,joint.y));
      float tint=fract(sin(dot(floor(brick),vec2(12.1,91.7)))*4374.674);
      float grain=fract(sin(dot(floor(p*64.),vec2(1.73,18.29)))*1286.91);
      vec3 fired=mix(vec3(.47,.245,.117),vec3(.72,.413,.208),tint)*(.92+.15*grain);
      diffuseColor.rgb*=mix(vec3(.37,.32,.25),fired,mortar);`,
      );
  };
  const paving = new THREE.Mesh(g, mat);
  paving.name = '연회장 부채꼴 벽돌 포장';
  paving.receiveShadow = true;
  paving.position.set(p.x, y, p.z);
  scene.add(paving);
  const coords = [],
    colors = [];
  const color = new THREE.Color();
  function quad(a, b, c, d, tone) {
    color.set(tone);
    for (const v of [a, b, c, b, d, c]) {
      coords.push(...v);
      colors.push(color.r, color.g, color.b);
    }
  }
  const outline3 = p.outline,
    rand = rng(2652);
  for (let i = 0; i < outline3.length; i++) {
    const a = outline3[i],
      b = outline3[(i + 1) % outline3.length],
      dx = b[0] - a[0],
      dz = b[1] - a[1];
    const n = Math.ceil(Math.hypot(dx, dz) / 0.72);
    const outer = (pt, w) => {
      const vx = pt[0] - p.x,
        vz = pt[1] - p.z,
        d = Math.hypot(vx, vz);
      return [pt[0] + (vx * w) / d, pt[1] + (vz * w) / d];
    };
    for (let k = 0; k < n; k++) {
      const at = (t) => [a[0] + dx * t, a[1] + dz * t],
        q0 = at(k / n),
        q1 = at((k + 1) / n);
      const o0 = outer(q0, 0.59),
        o1 = outer(q1, 0.59);
      const v = (q, h) => [q[0], BANQUET_Y + h, q[1]];
      // The pale coping blocks have joints on their top, a blue inner lining and a darker base.
      quad(v(o0, 0.0), v(o1, 0.0), v(o0, 0.41), v(o1, 0.41), '#918d80');
      quad(v(q0, 0.035), v(q1, 0.035), v(q0, 0.36), v(q1, 0.36), '#568d91');
      quad(v(q0, 0.36), v(q1, 0.36), v(q0, 0.48), v(q1, 0.48), '#cacbc2');
      quad(v(q0, 0.47), v(q1, 0.47), v(o0, 0.42), v(o1, 0.42), '#817e72');
      const c0 = at((k + 0.013) / n),
        c1 = at((k + 0.987) / n);
      quad(v(c0, 0.485), v(c1, 0.485), v(outer(c0, 0.59), 0.436), v(outer(c1, 0.59), 0.436), rand() < 0.6 ? '#dbd8c8' : '#c8c7bb');
    }
  }
  const rim = new THREE.BufferGeometry();
  rim.setAttribute('position', new THREE.Float32BufferAttribute(coords, 3));
  rim.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  rim.computeVertexNormals();
  const edge = new THREE.Mesh(rim, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }));
  edge.name = '옥빛 못 돌 두겁과 안쪽 타일';
  edge.castShadow = edge.receiveShadow = true;
  scene.add(edge);
}

export function buildSpiritCourt(scene, fallMat, quality, makePine) {
  apron(scene);
  const dry = stoneGroup(scene, '성령폭포 양옆 자연석', waterfallGranite()),
    wetMat = new THREE.MeshStandardMaterial({
      map: granite().map,
      bumpMap: granite().map,
      bumpScale: 0.065,
      roughness: 0.38,
      metalness: 0.1,
      side: THREE.DoubleSide,
    });
  const wet = stoneGroup(scene, '물길의 젖은 돌턱', wetMat),
    rand = rng(28231);
  const positions = [],
    uv = [],
    indices = [],
    foam = [],
    greens = [];
  const greys = ['#6e746e', '#9b998c', '#82817b', '#808784', '#aaa399', '#676e6b', '#ab9784'];
  const wetTones = ['#434744', '#343635', '#51483b', '#514b43', '#3a4244'];
  const pick = (list) => list[Math.floor(rand() * list.length)];
  // Rows are shared between each rock shelf, its curved falling lip and its landing. Channels
  // widen independently as they descend; gaps between the tongues expose the face of the stone.
  for (let i = 1; i < flow.length; i++) {
    const lo = flow[i - 1],
      hi = flow[i],
      run = lo.z - hi.z,
      rise = hi.y - lo.y;
    const lip = lo.z - run * 0.29,
      x = hi.x * 0.59 + lo.x * 0.41,
      width = lo.width * 0.63 + hi.width * 0.37;
    const rows = [
      [hi.x, hi.y + 0.045, hi.z, hi.width],
      [x, hi.y + 0.055, lip - 0.22, width],
      [x + 0.03, hi.y - 0.09, lip + 0.07, width * 1.03],
      [x + 0.05, (hi.y + lo.y) * 0.5, lip + 0.34, width * 1.02],
      [lo.x, lo.y + 0.033, lo.z + 0.065, lo.width],
    ];
    const lanes =
      i < 5
        ? [
            [0, 0.3],
            [0.305, 0.69],
            [0.702, 1],
          ]
        : i < 8
          ? [
              [0, 0.49],
              [0.519, 1],
            ]
          : [[0, 1]];
    lanes.forEach(([left, right], j) => {
      const start = positions.length / 3,
        N = 6;
      rows.forEach(([cx, y, z, w], k) => {
        for (let col = 0; col <= N; col++) {
          const u = col / N,
            f = left + (right - left) * u;
          const wave = 0.105 * Math.sin(f * 8.6 + i * 1.4) + 0.075 * Math.sin(f * 15 + i * 0.7);
          const bulge = k === 2 || k === 3 ? 1 : 0;
          positions.push(
            cx + (f - 0.5) * w + 0.055 * Math.sin(k * 2 + i + j) * bulge,
            y + 0.025 * Math.sin(f * 12 + i) * (k === 0 || k === 4 ? 0 : 1),
            z + wave * bulge,
          );
          uv.push(f, (y - pool.water) / 6.18);
        }
      });
      for (let k = 0; k < rows.length - 1; k++)
        for (let n = 0; n < N; n++) {
          const a = start + k * (N + 1) + n;
          indices.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1);
        }
    });
    for (let k = -2; k <= 2; k++) {
      const w = (width + 0.8) / 4.1,
        fraction = k / 4;
      wet.add(
        k % 2 ? 'slab' : 'block',
        x + fraction * (width + 0.8),
        lo.y - 0.34,
        lip - run * 0.54,
        w * 1.2,
        rise + 0.18 - rand() * 0.11,
        run * 0.82,
        (rand() - 0.5) * 0.14,
        pick(wetTones),
        (rand() - 0.5) * 0.05,
      );
    }
    for (const side of [-1, 1]) {
      const bx = x + side * (width * 0.5 + 1.3);
      dry.add('block', bx, lo.y - 0.52, lip - 0.21, 2.5 + rand(), rise + 0.79, run * 1.03, (rand() - 0.5) * 0.24, pick(greys));
      dry.add(
        i % 3 === 0 ? 'blade' : 'rounded',
        bx + side * 0.67,
        hi.y - 0.27,
        lip - 0.9,
        1.4 + rand(),
        1 + rand() * 2.0,
        1.25 + rand(),
        rand() * 0.64,
        pick(greys),
        side * 0.07,
      );
    }
    if (i <= 3)
      for (let j = 0; j < 14; j++) {
        const f = rand() - 0.5,
          r = 0.14 + rand() * 0.27;
        foam.push([lo.x + f * lo.width, lo.y + 0.06 + rand() * 0.026, lo.z + rand() * 0.21, r, 0.033, r * 0.48, rand() * 3, '#bdd5cc']);
      }
  }
  const sheet = new THREE.BufferGeometry();
  sheet.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  sheet.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  sheet.setIndex(indices);
  sheet.computeVertexNormals();
  const whiteWater = fallMat.clone();
  whiteWater.defines = { SPIRIT_CASCADE: 1 };
  whiteWater.uniforms = { ...fallMat.uniforms, uFroth: { value: 0.11 } };
  const falls = new THREE.Mesh(sheet, whiteWater);
  falls.renderOrder = 2;
  falls.name = '성령폭포 윗물길과 못 앞 수직 낙수';
  scene.add(falls);
  batch(scene, new THREE.IcosahedronGeometry(1, 0), lam('#fff'), foam, '물턱 아래 부서지는 포말');
  // Across the flanks: low slaty bedding, stacks of larger upright granite, then scattered pines.
  const [left, tip, right] = SPIRIT_ROCKS;
  for (const side of [-1, 1]) {
    const end = side < 0 ? left : right;
    for (let row = 0; row < 9; row++) {
      const t = (row + 0.5) / 9;
      const channel = flow[Math.min(flow.length - 1, row)],
        outerX = end[0] + (tip[0] - end[0]) * t * 0.89;
      const span = Math.abs(channel.x - outerX),
        count = Math.max(2, Math.floor(span / 2.75));
      for (let j = 0; j < count; j++) {
        const f = (j + 0.68) / count,
          x = channel.x + (outerX - channel.x) * f;
        const z = channel.z + (end[1] + (tip[1] - end[1]) * t - channel.z) * f + 0.56 * Math.sin(j * 0.8 + row);
        if (Math.abs(x - channel.x) < channel.width * 0.5 + 2.1 || inBanquet(x, z) || Math.hypot(x - SPIRIT_PAV.x, z - SPIRIT_PAV.z) < 4.2)
          continue;
        const foot = H(x, z) - 0.22,
          h = 0.68 + rand() * 1.05,
          a = (rand() - 0.5) * 0.49;
        dry.add(row % 3 === 0 ? 'block' : 'slab', x, foot, z, 2.6 + rand() * 1.4, h, 1.7 + rand() * 1.4, a, pick(greys));
        if (rand() < 0.68)
          dry.add(
            rand() < 0.58 ? 'rounded' : 'blade',
            x + 0.09,
            foot + h - 0.31,
            z - 0.14,
            1.2 + rand() * 1.5,
            0.8 + rand() * 2.4,
            1.1 + rand(),
            a + 0.16,
            pick(greys),
            side * (rand() - 0.5) * 0.22,
          );
        if (quality !== 'low' && rand() < 0.66)
          dry.add('rounded', x + 0.81, foot + 0.12, z + 0.91, 0.65 + rand() * 0.55, 0.36 + rand() * 0.43, 0.79, a, pick(greys));
        if (rand() < 0.35) greens.push([x + 0.94, foot + h - 0.01, z + 0.32, 0.67, 0.42, 0.61, a, '#4e6745']);
      }
    }
  }
  // Trace the sides of the level court outwards. The downhill edges of each shelf are
  // embedded in the next row, closing the apron of rock around both sides of the inlet.
  for (const side of [-1, 1]) {
    const limit = side < 0 ? 35 : 36;
    for (let dx = 3.6; dx < limit; dx += 2.55) {
      const x = pool.x + side * dx;
      let front = null;
      for (let dz = 18; dz >= -29; dz -= 0.45) {
        if (onSpiritBank(x, pool.z + dz)) {
          front = pool.z + dz;
          break;
        }
      }
      if (front === null) continue;
      for (let row = 0; row < 7; row++) {
        const xx = x + 0.52 * Math.sin(row * 2.1 + dx * 0.65),
          z = front - 0.56 - row * 1.91 + (rand() - 0.5) * 0.55;
        if (!onSpiritBank(xx, z) || Math.hypot(xx - SPIRIT_PAV.x, z - SPIRIT_PAV.z) < 3.5) continue;
        const a = (rand() - 0.5) * 0.56,
          w = 2.6 + rand() * 1.1,
          d = 2.2 + rand() * 0.85,
          ground = H(xx, z),
          low = footing(xx, z, w, d, a);
        const top = ground + 0.48 + rand() * 0.69;
        dry.add(row % 3 === 1 ? 'block' : 'slab', xx, low, z, w, top - low, d, a, pick(greys), (rand() - 0.5) * 0.06);
        if ((row + Math.floor(dx)) % 3 === 0) {
          const w2 = 1.16 + rand() * 1.18;
          dry.add(
            rand() < 0.68 ? 'rounded' : 'blade',
            xx + 0.18,
            top - 0.32,
            z - 0.14,
            w2,
            0.81 + rand() * 1.59,
            w2 * 0.81,
            a + 0.22,
            pick(greys),
            (rand() - 0.5) * 0.14,
          );
        }
      }
    }
  }
  // A dark cleft frames the main drop. The vertical rock continues down
  // behind the pool weir, even where the exposed water divides.
  for (const [dx, dz, w, h, tone, lean] of [
    [-2.0, -6.95, 1.24, 5.84, '#46453e', -.13],
    [1.42, -7.02, 1.51, 5.43, '#5b5143', .08],
    [.19, -6.42, .84, 3.55, '#6b5743', -.075],
    [-.95, -5.84, 1.26, 1.96, '#494840', .13],
  ]) {
    wet.add('block', pool.x + dx, pool.water - .30, pool.z + dz, w, h, .87, -.07, tone, lean);
  }
  const shelfX = pool.x + horseShelf.x, shelfZ = pool.z + horseShelf.z;
  const displayBase = footing(shelfX, shelfZ, 3.45, 2.1, -.04);
  dry.add('slab', shelfX, displayBase, shelfZ, 3.45, BANQUET_Y+horseShelf.top-displayBase, 2.1, -.04, '#9e9a88');
  // Prominent cleft stone at the left shoulder, pale blade near the skyline and right-hand colonnade.
  for (const [dx, dz, w, h, d, kind, col, lean] of [
    [-5.3, -11.5, 2.8, 5.5, 2.2, 'block', '#777a77', -0.11],
    [-8.8, -14.4, 2.15, 4.4, 1.65, 'blade', '#a3a297', 0.14],
    [-4.6, -23.4, 2.4, 4.9, 1.5, 'blade', '#898a80', -0.09],
    [5.2, -21, 1.62, 5.9, 1.15, 'blade', '#c1c0ac', 0.065],
    [7.4, -16, 3, 3.8, 2.1, 'block', '#878b7f', -0.15],
    [8.6, -9.8, 2.7, 3.55, 2.15, 'rounded', '#a49c89', 0],
    [-8.3, -3.6, 2.0, 2.8, 1.65, 'block', '#a2a098', -0.09],
    [4.7, -6, 2.25, 2.86, 1.68, 'block', '#939887', 0.12],
  ]) {
    const x = pool.x + dx,
      z = pool.z + dz,
      y = H(x, z);
    dry.add(kind, x, y - 0.18, z, w, h, d, rand() * 1.4, col, lean);
  }
  for (let i = 0; i < 17; i++) {
    const f = (i + 0.5) / 17,
      x = pool.x + 7 + (SPIRIT_PAV.x - pool.x - 7) * f,
      z = pool.z - 8 + (SPIRIT_PAV.z - pool.z + 8) * f;
    if (inBanquet(x, z)) continue;
    const y = H(x, z);
    dry.add(
      'blade',
      x,
      y - 0.18,
      z,
      0.66 + rand() * 0.61,
      1.6 + rand() * (2.0 + f * 1.9),
      0.72 + rand() * 0.65,
      0.28 + rand() * 0.6,
      pick(greys),
      0.06,
    );
  }
  dry.finish();
  wet.finish();
  batch(scene, new THREE.IcosahedronGeometry(1, 1), lam('#fff'), greens, '성령폭포 단 사이 관목');
  for (const [dx, dz, s] of [
    [-15, -11, 1.6],
    [-8, -17, 1.22],
    [-10, -24, 1.48],
    [-5, -29, 1.2],
    [-4.2, -8.5, 1.12],
    [4.8, -6.8, 1.21],
    [-8.5, -10, .90],
    [9, -21, 1.34],
    [20, -16.2, 1.14],
    [13, -5, 1.23],
    [24.8, -4.4, 1.12],
  ]) {
    const x = pool.x + dx,
      z = pool.z + dz;
    if (inBanquet(x, z) || pathDistance(x, z) < 1.4) continue;
    const tree = makePine(7283 + Math.round(dx * 12), s * 0.70, true);
    tree.position.set(x, H(x, z) - 0.04, z);
    tree.rotation.y = dx * 0.61;
    scene.add(tree);
    addCollider(x, z, 0.43);
  }
  // Low timber guard rails descend beside the colonnade, visible between trees at the right of the falls.
  const railMat = lam('#81654b'),
    railPos = [];
  for (let i = 0; i < 12; i++) {
    const f = i / 11,
      x = pool.x + 7 + (SPIRIT_PAV.x - pool.x - 9) * f,
      z = pool.z - 6 + (SPIRIT_PAV.z - pool.z + 9) * f;
    const y = H(x, z) + 0.82;
    railPos.push([x, y, z]);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.082, 1.02, 7), railMat);
    post.position.set(x, y - 0.37, z);
    scene.add(post);
  }
  for (let i = 1; i < railPos.length; i++) {
    const a = new THREE.Vector3(...railPos[i - 1]),
      b = new THREE.Vector3(...railPos[i]);
    for (const dy of [0, -0.41]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.043, a.distanceTo(b), 6), railMat);
      rail.position.copy(a).lerp(b, 0.5);
      rail.position.y += dy;
      rail.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      scene.add(rail);
    }
  }
}
