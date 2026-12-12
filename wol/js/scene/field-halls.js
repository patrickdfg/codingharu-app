// 운동장에서 보이는 세 청기와 건물. 하나님전의 돌출부는 같은 외벽과 지붕 골을 공유한다.
import * as THREE from 'three';
import { addWall, addFloor } from '../map.js';
import { mesh, box, cyl, lam, canvasTex, faders, occlude } from './kit.js';

const rectangle = (w, d) => [
  [-w / 2, -d / 2],
  [w / 2, -d / 2],
  [w / 2, d / 2],
  [-w / 2, d / 2],
];
export function godHallPlan(pad = 0) {
  const x = 15.3 + pad,
    end = 7.95 + pad,
    inner = 6.05 - pad,
    middle = 4.35 + pad,
    back = -5.65 - pad;
  return [
    [-x, back],
    [x, back],
    [x, end],
    [inner, end],
    [inner, middle],
    [-inner, middle],
    [-inner, end],
    [-x, end],
  ];
}

function slab(points, bottom, height, material) {
  const s = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ExtrudeGeometry(s, { depth: height, bevelEnabled: false }).rotateX(-Math.PI / 2);
  return mesh(g, material).translateY(bottom);
}
function mould(group, coords, radius, material) {
  const curve = new THREE.CatmullRomCurve3(coords.map((p) => new THREE.Vector3(...p)));
  group.add(mesh(new THREE.TubeGeometry(curve, Math.max(6, coords.length * 2), radius, 7, false), material));
}
let tiles, curtains, wood;
function surfaces() {
  if (tiles) return;
  tiles = canvasTex(256, 256, (ctx, w, h) => {
    for (let i = 0; i < 8; i++) {
      const x = 32 * i,
        g = ctx.createLinearGradient(x, 0, x + 32, 0);
      for (const [t, c] of [
        [0, '#194452'],
        [0.14, '#29606f'],
        [0.52, '#36778a'],
        [0.72, '#448b99'],
        [0.78, '#204e60'],
        [0.87, '#367889'],
        [0.94, '#5894a1'],
        [1, '#255e70'],
      ])
        g.addColorStop(t, c);
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 32, h);
      for (let j = -1; j < 5; j++) {
        const y = 64 * j + (i % 2) * 9;
        ctx.fillStyle = 'rgba(12,47,61,.34)';
        ctx.fillRect(x, y, 32, 2);
        ctx.fillStyle = 'rgba(164,201,191,.22)';
        ctx.fillRect(x, y + 2, 30, 1);
      }
    }
  });
  curtains = canvasTex(200, 144, (ctx, w, h) => {
    for (let x = 0; x < w; x++) {
      const t = x / w,
        fold = Math.sin(t * Math.PI * 32 + 0.32 * Math.sin(t * 12)) * 0.5 + 0.5;
      const l = 39 + fold * 11 + 2 * Math.sin(t * 16);
      ctx.fillStyle = 'hsl(184,28%,' + l + '%)';
      ctx.fillRect(x, 0, 1, h);
    }
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(26,47,51,.4)');
    g.addColorStop(0.3, 'rgba(222,240,233,.12)');
    g.addColorStop(1, 'rgba(61,83,85,.16)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  wood = canvasTex(128, 128, (c, w, h) => {
    c.fillStyle = '#c3824e';
    c.fillRect(0, 0, w, h);
    for (let j = 0; j < 50; j++) {
      const x = (j * 41) % w;
      c.strokeStyle = j % 4 ? 'rgba(112,69,37,.17)' : 'rgba(248,194,121,.29)';
      c.beginPath();
      c.moveTo(x, 0);
      c.bezierCurveTo(x - 2, 39, x + 4, 88, x + 1, h);
      c.stroke();
    }
  });
}
function gableFace(group, xys, depth, acrossZ = false) {
  const geo = new THREE.ShapeGeometry(new THREE.Shape(xys.map(([x, y]) => new THREE.Vector2(x, y))));
  const face = mesh(geo, new THREE.MeshLambertMaterial({ map: wood, side: THREE.DoubleSide }));
  if (acrossZ) {
    face.rotation.y = Math.PI / 2;
    face.position.x = depth;
  } else face.position.z = depth;
  group.add(face);
}
// The main roof stops at each valley. Both roof sheets use the same valley vertices.
export function paljakRoof(w, d, rise, wings = [], gold = false) {
  surfaces();
  const roof = new THREE.Group(),
    pos = [],
    uv = [],
    idx = [];
  const hw = w / 2,
    hd = d / 2,
    gx = hw - (wings.length ? 2.15 : d * 0.25),
    power = 1.4;
  const lift = (x) => 0.36 * Math.pow(Math.min(1, Math.abs(x) / gx), 5);
  const main = (x, z) => lift(x) + rise * Math.pow(Math.max(0, 1 - Math.abs(z) / hd), power);
  const tilt = lam('#40838a'),
    ridge = lam('#65969a'),
    dark = lam('#38494a'),
    fascia = lam('#68452d');
  function patch(nx, ny, fn) {
    const base = pos.length / 3;
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const [x, y, z, a, b] = fn(i / nx, j / ny);
        pos.push(x, y, z);
        uv.push(a * 0.66, b * 0.53);
      }
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const a = base + j * (nx + 1) + i,
          b = a + 1,
          c = a + nx + 1,
          e = c + 1;
        const up =
          (pos[c * 3 + 2] - pos[a * 3 + 2]) * (pos[b * 3] - pos[a * 3]) - (pos[c * 3] - pos[a * 3]) * (pos[b * 3 + 2] - pos[a * 3 + 2]);
        if (up >= 0) idx.push(a, c, b, b, c, e);
        else idx.push(a, b, c, b, e, c);
      }
  }
  const cx = 10.6,
    radius = 4.44,
    crossRise = rise * 0.77,
    front = hd + 1.85,
    lip = hd + 4.0;
  const cross = (x, center) => crossRise * Math.pow(Math.max(0, 1 - Math.abs(x - center) / radius), 1.22);
  const valley = (h) => hd * (1 - Math.pow(h / rise, 1 / power));
  const xs = [-gx, ...wings.flatMap((side) => [cx * side - radius, cx * side, cx * side + radius]), gx].sort((a, b) => a - b);
  for (let k = 1; k < xs.length; k++) {
    const lo = xs[k - 1],
      hi = xs[k],
      subdivisions = Math.ceil((hi - lo) * 2.5),
      wing = wings.find((s) => Math.abs((lo + hi) * 0.5 - cx * s) < radius);
    for (const side of [-1, 1])
      patch(subdivisions, 8, (u, v) => {
        const x = THREE.MathUtils.lerp(lo, hi, u);
        const limit = side > 0 && wing ? valley(cross(x, cx * wing)) : hd;
        const z = side * limit * v;
        return [x, main(x, z), z, x, Math.abs(z)];
      });
    if (!wing) {
      mould(
        roof,
        Array.from({ length: 7 }, (_, i) => {
          const x = lo + ((hi - lo) * i) / 6;
          return [x, main(x, hd) - 0.065, hd];
        }),
        0.095,
        tilt,
      );
      continue;
    }
    const center = cx * wing,
      cap = rise * 0.25;
    // Over the projections the tile rows drain sideways toward the valley, then forward off the hip skirt.
    patch(subdivisions, 6, (u, v) => {
      const x = lo + (hi - lo) * u,
        h = cross(x, center),
        z = THREE.MathUtils.lerp(valley(h), front, v);
      return [x, lift(x) + h, z, z, Math.abs(x - center)];
    });
    patch(subdivisions, 7, (u, v) => {
      const x = lo + (hi - lo) * u,
        h = Math.min(cap, cross(x, center)),
        z = front + (lip - front) * v;
      const corner = 0.31 * Math.pow(Math.abs((x - center) / radius), 4);
      return [x, lift(x) + h * Math.pow(1 - v, 1.3) + corner * v, z, x, z];
    });
    mould(
      roof,
      Array.from({ length: 8 }, (_, i) => {
        const x = lo + ((hi - lo) * i) / 7;
        return [x, main(x, valley(cross(x, center))) + 0.025, valley(cross(x, center))];
      }),
      0.085,
      tilt,
    );
    if (lo === center || hi === center) {
      const edge = center + (lo === center ? 1 : -1) * radius * (1 - Math.pow(cap / crossRise, 1 / 1.22));
      const xs = Array.from({ length: 9 }, (_, i) => center + ((edge - center) * i) / 8);
      gableFace(roof, [...xs.map((x) => [x, lift(x) + cross(x, center)]), [center, lift(center) + cap]], front - 0.018);
      mould(
        roof,
        xs.map((x) => [x, lift(x) + cross(x, center) - 0.085, front + 0.016]),
        0.095,
        fascia,
      );
    }
    if (hi === center) {
      mould(
        roof,
        [
          [center, lift(center) + crossRise + 0.06, valley(crossRise)],
          [center, lift(center) + crossRise + 0.065, front - 0.45],
          [center, lift(center) + crossRise + 0.18, front + 0.12],
        ],
        0.12,
        ridge,
      );
      const emblem = mesh(new THREE.TorusGeometry(0.19, 0.038, 6, 18), lam('#dedac5'));
      emblem.position.set(center, lift(center) + cap + 0.56, front + 0.01);
      roof.add(emblem);
      for (let n = 0; n < 5; n++) {
        const a = n * Math.PI * 0.4;
        roof.add(
          cyl(
            0.035,
            0.035,
            0.15,
            6,
            lam('#d8ccb7'),
            center + 0.09 * Math.sin(a),
            lift(center) + cap + 0.56 + 0.09 * Math.cos(a),
            front + 0.025,
          ),
        );
      }
      const edgeLine = Array.from({ length: 13 }, (_, i) => {
        const x = center - radius + (radius * i) / 6;
        return [x, lift(x) + 0.31 * Math.pow(Math.abs((x - center) / radius), 4) - 0.045, lip];
      });
      mould(roof, edgeLine, 0.11, tilt);
    }
  }
  // Vertical wood in the upper part of the end gable, a swept tile skirt below it.
  for (const sign of [-1, 1]) {
    const ceiling = 0.41 * rise,
      end = sign * gx,
      zo = hd * (1 - Math.pow(ceiling / rise, 1 / power));
    const zz = Array.from({ length: 17 }, (_, i) => -zo + (2 * zo * i) / 16);
    gableFace(roof, [...zz.map((z) => [-z, main(end, z)]), [-zo, lift(end) + ceiling]], end, true);
    patch(12, 12, (u, v) => {
      const x = sign * (gx + (hw - gx) * u),
        z = (v * 2 - 1) * hd;
      const h0 = Math.min(ceiling, main(end, z) - lift(end)) + lift(end),
        edge = 0.28 + 0.48 * Math.pow(Math.abs(z) / hd, 3);
      return [x, edge * u + h0 * Math.pow(1 - u, 1.35), z, z, x];
    });
    for (const facing of [-1, 1]) {
      mould(
        roof,
        [
          [end, main(end, hd * facing) - 0.03, hd * facing],
          [sign * (gx + (hw - gx) * 0.55), 0.4, hd * facing],
          [sign * hw, 0.73, hd * facing],
        ],
        0.105,
        tilt,
      );
      mould(
        roof,
        [
          [end, lift(end) + ceiling, zo * facing],
          [sign * (gx + (hw - gx) * 0.52), 0.66, hd * facing * 0.68],
          [sign * hw, 0.76, hd * facing],
        ],
        0.095,
        ridge,
      );
    }
    const fin = lam(gold ? '#d4b87d' : '#b6c6ae');
    mould(
      roof,
      [
        [end - sign * 0.25, rise + 0.39, 0],
        [end + sign * 0.15, rise + 0.52, 0],
        [end + sign * 0.18, rise + 0.79, 0.03],
        [end + sign * 0.32, rise + 0.71, 0.05],
      ],
      0.1,
      fin,
    );
  }
  const rline = Array.from({ length: 21 }, (_, i) => {
    const x = gx * (i / 10 - 1);
    return [x, main(x, 0) + 0.1, 0];
  });
  mould(roof, rline, 0.16, ridge);
  const frontBack = Array.from({ length: 15 }, (_, i) => {
    const x = gx * (i / 7 - 1);
    return [x, lift(x) - 0.06, -hd];
  });
  mould(roof, frontBack, 0.095, tilt);
  // Exposed rafter ends below the eaves. One merged material for the entire building.
  for (let x = -gx + 0.11; x < gx; x += 0.33)
    for (const side of [-1, 1]) {
      const wing = wings.find((s) => Math.abs(x - cx * s) < radius);
      const edge = side > 0 && wing ? lip : hd,
        h = lift(x) + (side > 0 && wing ? 0.31 * Math.pow(Math.abs((x - cx * wing) / radius), 4) : 0);
      const cap = cyl(0.095, 0.095, 0.41, 8, dark, x, h - 0.12, side * (edge - 0.16));
      cap.rotation.x = Math.PI / 2;
      roof.add(cap);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const skin = mesh(
    geo,
    new THREE.MeshLambertMaterial({ map: tiles, side: THREE.DoubleSide, emissiveMap: tiles, emissive: '#e1f3ff', emissiveIntensity: 0.13 }),
  );
  skin.userData.fadeGroup = skin;
  faders.push(skin);
  roof.add(skin);
  return roof;
}

const beam = () => lam('#84502f'),
  trim = () => lam('#aa6a3b'),
  stone = () => lam('#a6a8a0');
function walls(group, points, bottom, height, style) {
  const m =
    style === 'timber'
      ? new THREE.MeshLambertMaterial({ map: wood, emissive: '#fff4cf', emissiveMap: wood, emissiveIntensity: 0.22 })
      : lam(style === 'plaster' ? '#e0dbca' : '#a5aaa6');
  const curtain = style === 'curtain' ? new THREE.MeshLambertMaterial({ map: curtains }) : null;
  for (let i = 0; i < points.length; i++) {
    const [ax, az] = points[i],
      [bx, bz] = points[(i + 1) % points.length];
    const len = Math.hypot(bx - ax, bz - az),
      side = new THREE.Group();
    side.position.set((ax + bx) / 2, bottom, (az + bz) / 2);
    // Local +Z is always the outside face.
    side.rotation.y = Math.atan2(bz - az, ax - bx);
    side.add(box(len, height, 0.22, m, 0, height / 2, 0));
    const isWood = style === 'timber' || style === 'plaster',
      n = Math.max(1, Math.round(len / (style === 'curtain' ? 3.7 : style === 'plaster' ? 4.3 : 3.15))),
      bay = len / n;
    for (let k = 0; k < n; k++) {
      const x = -len / 2 + (k + 0.5) * bay,
        door = style === 'plaster' ? bay * (k % 3 === 1 ? 0.43 : 0.67) : style === 'timber' ? bay * 0.62 : bay * 0.85;
      const wh = height * (isWood ? 0.67 : 0.83),
        base = height * (isWood ? 0.14 : 0.045),
        z = 0.147;
      const pane = curtain || lam(style === 'plaster' ? '#8c6b4b' : isWood ? '#676052' : '#667f80');
      side.add(
        box(door + 0.15, wh + 0.19, 0.08, isWood ? trim() : stone(), x, base + wh / 2, z),
        box(door, wh, 0.065, pane, x, base + wh / 2, z + 0.06),
      );
      const sash = style === 'curtain' ? lam('#cdcfbf') : isWood ? beam() : lam('#818f89');
      for (let j = 1; j < (isWood ? 4 : 2); j++)
        side.add(box(isWood ? 0.055 : 0.065, wh, 0.05, sash, x - door / 2 + (door * j) / (isWood ? 4 : 2), base + wh / 2, z + 0.12));
      if (style === 'plaster') {
        side.add(box(door, 0.52, 0.04, trim(), x, base + 0.3, z + 0.114));
        for (let j = 1; j < 5; j++) side.add(box(0.027, wh * 0.46, 0.04, trim(), x + door * (j / 5 - 0.5), base + wh * 0.65, z + 0.128));
      }
      if (isWood) {
        side.add(box(door, 0.09, 0.06, sash, x, base + wh * 0.65, z + 0.12));
        side.add(box(door * 0.89, 0.23, 0.035, lam('#563c28'), x, height - 0.34, 0.14));
      }
      side.add(box(isWood ? 0.16 : 0.23, height, 0.34, isWood ? beam() : stone(), -len / 2 + k * bay, height / 2, 0.03));
    }
    if (isWood) for (const y of [0.11, height - 0.13]) side.add(box(len + 0.15, 0.21, 0.32, beam(), 0, y, 0.03));
    group.add(side);
  }
}
function balustrade(group, w, d, y) {
  const gray = lam('#b3b7b3');
  for (const [x, z, len, rot] of [
    [0, d / 2, w, 0],
    [-w / 2, 0, d, Math.PI / 2],
    [w / 2, 0, d, Math.PI / 2],
  ]) {
    const face = new THREE.Group();
    face.position.set(x, y, z);
    face.rotation.y = rot;
    const n = Math.ceil(len / 0.94),
      bay = len / n;
    const plate = new THREE.Shape();
    plate.moveTo(-bay / 2, 0.1);
    plate.lineTo(bay / 2, 0.1);
    plate.lineTo(bay / 2, 0.77);
    plate.lineTo(-bay / 2, 0.77);
    plate.closePath();
    const ring = new THREE.Path();
    for (let j = 0; j < 32; j++) {
      const a = (j * Math.PI) / 16,
        r = 0.174 + 0.029 * Math.cos(4 * a);
      if (!j) ring.moveTo(r, 0.43);
      else ring.lineTo(r * Math.cos(a), 0.43 + r * Math.sin(a));
    }
    ring.closePath();
    plate.holes.push(ring);
    const geo = new THREE.ExtrudeGeometry(plate, { depth: 0.105, bevelEnabled: false });
    for (let k = 0; k < n; k++) face.add(mesh(geo, gray).translateX(-len / 2 + (k + 0.5) * bay));
    for (let k = 0; k <= n; k += 2) face.add(box(0.17, 0.93, 0.24, gray, -len / 2 + k * bay, 0.465, 0));
    face.add(box(len + 0.14, 0.12, 0.26, lam('#c4c5bd'), 0, 0.83, 0.045));
    group.add(face);
  }
}
// Narrow exterior stair between the side of the memorial and the first prayer-hill landing.
function memorialStair(group, frame, upperFloor) {
  const u = 6.98,
    front = 2.21,
    back = -4.15,
    count = 24,
    tread = (front - back) / count,
    width = 1.12;
  const base = -0.12,
    stoneSide = lam('#959e99'),
    stainless = lam('#aeb7b6');
  for (let i = 0; i < count; i++) {
    const v = front - (i + 0.5) * tread,
      y = base + ((upperFloor - base) * (i + 1)) / count;
    group.add(box(width, y + 0.22, tread + 0.008, stone(), u, (y - 0.22) / 2, v));
    addFloor({ x: frame.x + u, z: frame.z + v, yaw: 0, hw: width / 2, hd: tread / 2 + 0.003, y: frame.y + y });
    for (const sign of [-1, 1]) {
      const x = u + sign * (width / 2 + 0.04);
      group.add(box(0.16, y + 0.37, tread + 0.01, stoneSide, x, (y - 0.07) / 2, v));
      if (i % 4 === 1) group.add(cyl(0.025, 0.025, 0.79, 8, stainless, x, y + 0.55, v));
    }
  }
  group.add(box(width + 0.07, upperFloor + 0.24, 0.88, stoneSide, u, (upperFloor - 0.24) / 2, back - 0.43));
  addFloor({ x: frame.x + u, z: frame.z + back - 0.43, yaw: 0, hw: width / 2, hd: 0.44, y: frame.y + upperFloor });
  for (const sign of [-1, 1])
    mould(
      group,
      [
        [u + sign * (width / 2 + 0.04), base + 1.06, front - 0.24],
        [u + sign * (width / 2 + 0.04), upperFloor + 0.91, back + 0.15],
        [u + sign * (width / 2 + 0.04), upperFloor + 0.94, back - 0.8],
      ],
      0.032,
      stainless,
    );
}
function install(scene, frame, group, outline) {
  group.position.set(frame.x, frame.y, frame.z);
  group.rotation.y = frame.yaw;
  scene.add(occlude(group));
  const c = Math.cos(frame.yaw),
    s = Math.sin(frame.yaw),
    world = ([u, v]) => [frame.x + c * u + s * v, frame.z - s * u + c * v];
  for (let i = 0; i < outline.length; i++) addWall(...world(outline[i]), ...world(outline[(i + 1) % outline.length]), 0.23);
}
export function fieldHall(scene, fr, kind) {
  surfaces();
  const g = new THREE.Group();
  g.name = kind;
  const blue = kind === '청기와집',
    god = kind === '하나님전',
    base = blue ? 0.66 : god ? 1.25 : 0.56,
    lower = god ? 3.22 : 3.18,
    upp = blue ? 3.12 : god ? 3.55 : 3.06;
  const w = blue ? fr.len - 3 : 10.65,
    d = blue ? fr.depth - 2.4 : 7.36;
  const plan = god ? godHallPlan() : rectangle(w, d);
  const footing = god ? godHallPlan(0.44) : blue ? rectangle(w + 1.25, d + 1.3) : rectangle(13, 10.8);
  g.add(slab(footing, -0.38, base + 0.38, stone()));
  if (!blue) {
    walls(g, plan, base, lower, god ? 'glass' : 'curtain');
    const balcony = god ? godHallPlan(0.6) : rectangle(12.85, 10.45);
    g.add(slab(balcony, base + lower - 0.04, 0.28, lam('#858e89')));
    if (!god) {
      balustrade(g, 12.65, 10.3, base + lower + 0.24);
      memorialStair(g, fr, base + lower + 0.24);
    }
  }
  const y = base + (blue ? 0 : lower + 0.25);
  walls(g, plan, y, upp, blue ? 'plaster' : 'timber');
  g.add(slab(god ? godHallPlan(0.52) : rectangle(w + 0.95, d + 0.95), y + upp - 0.125, 0.18, beam()));
  const roof = paljakRoof(
    god ? 35.3 : w + (blue ? 3.4 : 4.7),
    god ? 12.55 : d + (blue ? 3.6 : 3.5),
    god ? 4.12 : blue ? 2.88 : 3.04,
    god ? [-1, 1] : [],
    !blue,
  );
  roof.position.y = y + upp + 0.04;
  g.add(roof);
  if (blue) {
    for (let i = 0; i < 4; i++)
      g.add(box(2.45, base * (1 - i / 4), 0.38, stone(), w / 2 - 1.28, (base * (1 - i / 4)) / 2, d / 2 + 0.8 + i * 0.36));
    const appliance = lam('#cfd5c7');
    g.add(box(0.76, 1.06, 0.48, appliance, w / 2 - 0.4, base + 0.53, d / 2 + 0.32));
    for (let j = 0; j < 9; j++) g.add(box(0.55, 0.029, 0.035, lam('#76807b'), w / 2 - 0.4, base + 0.35 + j * 0.058, d / 2 + 0.575));
  }
  if (god)
    for (let i = 0; i < 6; i++) {
      const h = base * (1 - i / 6);
      g.add(box(4.9, h, 0.41, stone(), 0, h / 2, 4.95 + i * 0.4));
    }
  install(scene, fr, g, footing);
}
