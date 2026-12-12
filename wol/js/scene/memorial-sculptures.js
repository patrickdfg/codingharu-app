import * as THREE from 'three';
import { mesh, box, cyl, lam } from './kit.js';

function ellipsoid(g, mat, x, y, z, rx, ry, rz) {
  const part = mesh(new THREE.SphereGeometry(1, 14, 9), mat);
  part.position.set(x, y, z);
  part.scale.set(rx, ry, rz);
  g.add(part);
  return part;
}
function branch(g, points, r, material) {
  const line = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  g.add(mesh(new THREE.TubeGeometry(line, Math.max(5, points.length * 3), r, 8, false), material));
}
export function eagle(scale = 1) {
  const g = new THREE.Group(),
    ivory = lam('#ecebe0');
  ellipsoid(g, ivory, 0, 0.22, 0, 0.22, 0.37, 0.28);
  ellipsoid(g, ivory, -0.065, 0.49, 0.15, 0.15, 0.17, 0.16);
  const beak = mesh(new THREE.ConeGeometry(0.072, 0.2, 7), ivory);
  beak.position.set(-0.13, 0.48, 0.3);
  beak.rotation.x = 1.31;
  g.add(beak);
  for (const side of [-1, 1]) {
    const wing = new THREE.Shape();
    wing.moveTo(0.06, 0.22);
    wing.quadraticCurveTo(0.42, 0.73, 0.66, 0.87);
    wing.quadraticCurveTo(0.91, 1.14, 1.02, 1.53);
    wing.bezierCurveTo(1.04, 1.18, 0.92, 0.88, 0.75, 0.65);
    for (const [x, y] of [
      [0.88, 0.76],
      [0.69, 0.5],
      [0.76, 0.55],
      [0.52, 0.31],
      [0.58, 0.32],
      [0.32, 0.14],
      [0.1, 0.08],
    ])
      wing.lineTo(x, y);
    wing.closePath();
    const f = mesh(
      new THREE.ExtrudeGeometry(wing, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.021, bevelSegments: 2 }),
      ivory,
    );
    f.scale.x = side;
    f.rotation.y = -side * 0.25;
    g.add(f);
    for (let i = 0; i < 4; i++) {
      const r = 0.92 - i * 0.14;
      branch(
        g,
        [
          [0.13 * side, 0.18, -0.03],
          [side * r * 0.72, 0.47 + i * 0.015, 0.13],
          [side * r, 0.42 + r * 0.72, 0.185],
        ],
        0.026,
        ivory,
      );
    }
  }
  g.scale.setScalar(scale);
  return g;
}

// White stone figures along the pool as seen from the brick court. The horse
// stands on the right-hand shelf; the bird and the draped figure are at the water's edge.
export function poolSculptures(horseShelf) {
  const group = new THREE.Group(),
    marble = lam('#f2f0e5');
  const bird = eagle(0.96);
  bird.position.set(0.15, 0.65, 8.15);
  bird.rotation.y = -0.18;
  group.add(bird);
  ellipsoid(group, marble, 0.15, 0.34, 8.15, 0.44, 0.44, 0.34);

  const woman = new THREE.Group();
  const profile = [
    [0.28, 0.07],
    [0.35, 0.16],
    [0.37, 0.34],
    [0.22, 0.66],
    [0.19, 0.98],
    [0.17, 1.3],
    [0.27, 1.48],
    [0.19, 1.61],
  ];
  const robe = new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    32,
  );
  const pos = robe.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i),
      y = pos.getY(i);
    const fold = 1 + 0.13 * Math.sin(7 * Math.atan2(z, x) + y * 2.7);
    pos.setXYZ(i, x * fold + 0.065 * Math.sin(y * 3.1), y, z * fold);
  }
  robe.computeVertexNormals();
  woman.add(mesh(robe, marble));
  ellipsoid(woman, marble, -0.04, 1.76, 0.015, 0.14, 0.19, 0.14);
  ellipsoid(woman, marble, -0.1, 1.82, -0.07, 0.13, 0.15, 0.12);
  branch(
    woman,
    [
      [-0.17, 1.49, 0.01],
      [-0.37, 1.69, 0.03],
      [-0.24, 1.89, 0.06],
      [-0.09, 1.92, 0.065],
    ],
    0.074,
    marble,
  );
  branch(
    woman,
    [
      [0.16, 1.46, 0],
      [0.33, 1.28, 0.03],
      [0.27, 1.14, 0.16],
    ],
    0.072,
    marble,
  );
  woman.add(cyl(0.4, 0.43, 0.09, 16, marble, 0, 0.05, 0));
  woman.position.set(2.0, 0, 7.69);
  woman.scale.setScalar(1.16);
  group.add(woman);

  const horse = new THREE.Group();
  ellipsoid(horse, marble, 0, 1.04, 0, 0.69, 0.33, 0.245);
  ellipsoid(horse, marble, -0.42, 1.35, 0, 0.22, 0.4, 0.18).rotation.z = -0.43;
  ellipsoid(horse, marble, -0.69, 1.65, 0.015, 0.29, 0.14, 0.13).rotation.z = 0.23;
  for (const side of [-1, 1]) {
    ellipsoid(horse, marble, -0.53, 1.82, side * 0.09, 0.045, 0.12, 0.044);
    branch(
      horse,
      [
        [-0.37, 0.94, side * 0.15],
        [-0.46, 0.51, side * 0.17],
        [-0.55, 0.14, side * 0.22],
      ],
      0.069,
      marble,
    );
    branch(
      horse,
      [
        [0.38, 0.94, side * 0.14],
        [0.52, 0.62, side * 0.16],
        [0.39, 0.13, side * 0.2],
      ],
      0.075,
      marble,
    );
  }
  branch(
    horse,
    [
      [0.51, 1.21, 0],
      [0.76, 1.01, 0.01],
      [0.84, 0.62, 0.03],
    ],
    0.105,
    marble,
  );
  horse.add(box(1.65, 0.1, 0.6, marble, 0, 0.095, 0));
  horse.position.set(horseShelf.x, horseShelf.top - 0.08, horseShelf.z);
  group.add(horse);
  return group;
}
export function recliningTiger() {
  const g = new THREE.Group(),
    fur = lam('#b98647'),
    dark = lam('#51473a'),
    cream = lam('#dbb889');
  ellipsoid(g, fur, -0.12, 0.32, 0, 0.9, 0.33, 0.35);
  ellipsoid(g, fur, 0.6, 0.51, 0.02, 0.32, 0.35, 0.31);
  for (const s of [-1, 1]) {
    ellipsoid(g, fur, 0.54, 0.8, s * 0.18, 0.085, 0.105, 0.075);
    ellipsoid(g, cream, 0.82, 0.45, s * 0.095, 0.15, 0.1, 0.105);
    ellipsoid(g, dark, 0.82, 0.59, s * 0.18, 0.034, 0.026, 0.032);
    ellipsoid(g, fur, 0.52, 0.13, s * 0.3, 0.49, 0.12, 0.135);
    for (let k = 0; k < 6; k++) {
      const x = -0.81 + k * 0.229,
        top = 0.33 + 0.28 * Math.sqrt(Math.max(0, 1 - ((x + 0.12) / 0.92) ** 2));
      branch(
        g,
        [
          [x, top - 0.023, s * 0.1],
          [x + 0.055, top - 0.077, s * 0.244],
          [x + 0.085, top - 0.23, s * 0.32],
        ],
        0.023,
        dark,
      );
    }
  }
  branch(
    g,
    [
      [-0.77, 0.21, -0.1],
      [-1.06, 0.19, -0.24],
      [-1.1, 0.13, -0.55],
      [-0.77, 0.12, -0.6],
      [-0.59, 0.15, -0.51],
    ],
    0.087,
    fur,
  );
  return g;
}
export function wrappedPine(makePine) {
  const g = new THREE.Group(),
    points = [
      [0, 0, 0],
      [0.18, 1.85, 0.07],
      [1.38, 3.04, 0.05],
      [3.25, 3.91, -0.25],
      [5.04, 5.26, -0.58],
      [6.32, 5.95, -0.81],
    ];
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  g.add(mesh(new THREE.TubeGeometry(curve, 30, 0.22, 10, false), lam('#7c6553')));
  const wraps = [lam('#bd8c7b'), lam('#d7c5ab'), lam('#b27c6c')];
  for (let i = 0; i < 16; i++) {
    const start = 0.25 + i * 0.045,
      piece = new THREE.CatmullRomCurve3([curve.getPointAt(start), curve.getPointAt(start + 0.02), curve.getPointAt(start + 0.042)]);
    g.add(mesh(new THREE.TubeGeometry(piece, 4, 0.23, 10), wraps[i % 5 === 2 ? 1 : i % 2 ? 0 : 2]));
  }
  const crown = makePine(791, 0.86);
  crown.position.set(5.6, 4.75, -0.67);
  crown.rotation.z = -0.28;
  g.add(crown);
  return g;
}
export function gardenCart() {
  const g = new THREE.Group(),
    ivory = lam('#dcd3b2'),
    metal = lam('#8c9184'),
    black = lam('#424343');
  for (const x of [-0.67, 0.67])
    for (const z of [-0.72, 0.72]) {
      const wheel = cyl(0.29, 0.29, 0.18, 12, black, x, 0.31, z);
      wheel.rotation.z = Math.PI / 2;
      g.add(wheel);
    }
  g.add(box(1.42, 0.18, 2.2, ivory, 0, 0.55, 0), box(1.43, 0.42, 0.59, ivory, 0, 0.78, -0.79), box(1.41, 0.42, 0.47, ivory, 0, 0.82, 0.79));
  for (const z of [-0.5, 0.3]) {
    g.add(box(1.08, 0.13, 0.38, lam('#98947e'), 0, 0.93, z), box(1.1, 0.33, 0.092, lam('#a9a691'), 0, 1.11, z - 0.17));
  }
  for (const x of [-0.63, 0.63]) for (const z of [-0.79, 0.72]) g.add(cyl(0.035, 0.035, 1.18, 6, metal, x, 1.41, z));
  g.add(box(1.55, 0.13, 2.13, ivory, 0, 2.03, 0));
  const wheel = mesh(new THREE.TorusGeometry(0.16, 0.027, 7, 12), black);
  wheel.position.set(-0.28, 1.24, 0.53);
  wheel.rotation.x = -0.68;
  g.add(wheel);
  return g;
}
