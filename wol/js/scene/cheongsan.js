import * as THREE from 'three';
import { CHEONGSAN, cafePoint, addCollider, addWall, terrainHeight as H, rng } from '../map.js';
import { box, cyl, mesh, lam, canvasTex, occlude, nightMaterials } from './kit.js';
import { stoneGroup, footing } from './hillside.js';

function rod(parent, a, b, radius, material, endRadius = radius) {
  const start = new THREE.Vector3(...a),
    end = new THREE.Vector3(...b),
    delta = end.clone().sub(start);
  const stick = cyl(endRadius, radius, delta.length(), 6, material);
  stick.position.copy(start).lerp(end, 0.5);
  stick.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
  parent.add(stick);
}

function frontage(g) {
  const stone = new THREE.MeshLambertMaterial({ color: '#f1eee4', emissive: '#e6dece', emissiveIntensity: 0.17 });
  stone.userData.dayIntensity = 0.17;
  stone.userData.nightWash = -0.14;
  nightMaterials.push(stone);
  const trim = lam('#537e73'),
    silver = lam('#d4d9d3');
  // The right corner turns around the glass. Shape coordinates are (u,-v).
  function floorPlate(height, thickness, overhang, mat) {
    const s = new THREE.Shape(),
      l = -11.3 - overhang,
      r = 10.9 + overhang,
      f = 4.65 + overhang,
      back = -6.2 - overhang;
    s.moveTo(l, -back);
    s.lineTo(r, -back);
    s.lineTo(r, -0.7);
    s.quadraticCurveTo(r, -f, 5.35, -f);
    s.lineTo(l, -f);
    s.closePath();
    const plate = mesh(
      new THREE.ExtrudeGeometry(s, { depth: thickness, bevelEnabled: false, curveSegments: 16 }).rotateX(-Math.PI / 2),
      mat,
    );
    plate.position.y = height;
    g.add(plate);
  }
  floorPlate(-0.23, 3.05, 0, stone);
  floorPlate(2.69, 0.11, 0.26, trim);
  floorPlate(2.8, 0.72, 0.38, stone);
  floorPlate(3.52, 0.1, 0.42, silver);
  const panel = lam('#bcb8ad');
  for (let u = -10.6; u < 6; u += 2.38) g.add(box(0.018, 0.66, 0.034, panel, u, 3.16, 5.047));
  const glassSurface = canvasTex(768, 128, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#688385');
    grad.addColorStop(0.32, '#566d69');
    grad.addColorStop(0.62, '#344b45');
    grad.addColorStop(1, '#536158');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    const rand = rng(229);
    // Soft silhouettes on the glazing read as a reflected bank opposite the café.
    for (let i = 0; i < 310; i++) {
      const x = rand() * w,
        y = h * (0.42 + 0.09 * Math.sin(x * 0.013) + 0.06 * rand());
      ctx.fillStyle = i % 2 ? 'rgba(40,57,49,.28)' : 'rgba(93,109,94,.19)';
      ctx.beginPath();
      ctx.ellipse(x, y, 5 + rand() * 16, 4 + rand() * 8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(209,221,209,.12)';
    ctx.fillRect(0, h * 0.83, w, h * 0.03);
  });
  const glass = new THREE.MeshLambertMaterial({ map: glassSurface, emissive: '#adc7b7', emissiveIntensity: 0.06, side: THREE.DoubleSide });
  nightMaterials.push(glass);
  const glassPanel = mesh(new THREE.PlaneGeometry(15.1, 2.48), glass);
  glassPanel.position.set(-1.97, 1.4, 4.684);
  g.add(glassPanel);
  const metal = lam('#a7b9b5'),
    dark = lam('#384b47');
  for (let k = 0; k <= 7; k++) g.add(box(0.074, 2.55, 0.12, metal, -9.52 + k * 2.15, 1.42, 4.73));
  for (const y of [0.18, 2.35, 2.66]) g.add(box(15.15, 0.065, 0.1, silver, -1.99, y, 4.75));
  // Tied curtains are a pinched, pleated fabric surface in front of the darker room.
  function curtain(u, sign) {
    const geo = new THREE.PlaneGeometry(1, 1, 10, 9),
      pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const t = pos.getY(i) + 0.5,
        across = pos.getX(i) + 0.5;
      const width = 0.19 + 0.72 * Math.pow(Math.abs(t - 0.37) * 1.56, 1.1);
      pos.setXYZ(
        i,
        sign * across * width,
        0.23 + t * 2.13 + 0.055 * (1 - t) * Math.sin(across * 16),
        0.034 * Math.cos(across * 25) + 0.018 * Math.sin(t * 6 + across * 4),
      );
    }
    geo.computeVertexNormals();
    const cloth = mesh(geo, lam('#96c3bd', { side: THREE.DoubleSide }));
    cloth.position.set(u, 0, 4.81);
    g.add(cloth);
  }
  for (const start of [-9.43, -7.28, -5.13]) {
    curtain(start, 1);
    curtain(start + 1.96, -1);
  }
  g.add(box(0.065, 2.39, 0.09, dark, 0.19, 1.38, 4.79));
  for (const u of [-0.02, 0.39]) g.add(box(0.043, 0.5, 0.085, silver, u, 1.12, 4.85));
  const sideGlass = mesh(new THREE.CylinderGeometry(1, 1, 2.44, 16, 1, true, 0, Math.PI / 2), glass);
  sideGlass.scale.set(5.4, 1, 3.89);
  sideGlass.position.set(5.49, 1.39, 0.8);
  g.add(sideGlass);
  for (let i = 0; i <= 4; i++) {
    const a = (i * Math.PI) / 8;
    g.add(cyl(0.047, 0.047, 2.46, 8, metal, 5.49 + 5.41 * Math.sin(a), 1.4, 0.8 + 3.92 * Math.cos(a)));
  }
  const hvac = lam('#c1cacc'),
    fins = lam('#e1e5e1'),
    darkLouvre = lam('#879596');
  g.add(box(8.1, 1.43, 3.83, hvac, -4.3, 4.3, -1.48));
  for (const side of [-1, 1]) {
    for (let n = 0; n < 11; n++) {
      g.add(box(8.12, 0.04, 0.075, darkLouvre, -4.3, 3.68 + n * 0.12, -1.48 + side * 1.95));
      g.add(box(0.075, 0.04, 3.89, darkLouvre, -4.3 + side * 4.08, 3.68 + n * 0.12, -1.48));
    }
    for (let k = 0; k < 6; k++) g.add(box(0.081, 1.47, 0.104, fins, -8.34 + k * 1.62, 4.29, -1.48 + side * 1.97));
  }
  g.add(box(8.25, 0.082, 4.04, fins, -4.3, 5.03, -1.48));
}
function patioFurniture(g) {
  const iron = lam('#4c514b'),
    cane = lam('#927859'),
    cushion = lam('#b2aa8d'),
    wood = lam('#876c4f');
  function chair(table, u, v, yaw) {
    const c = new THREE.Group();
    c.position.set(u, 0, v);
    c.rotation.y = yaw;
    c.add(cyl(0.245, 0.21, 0.065, 12, cane, 0, 0.43, 0));
    for (const s of [-1, 1]) {
      for (const k of [-1, 1]) rod(c, [s * 0.24, 0.03, k * 0.22], [s * 0.17, 0.45, k * 0.15], 0.018, iron);
      rod(c, [s * 0.2, 0.43, -0.15], [s * 0.22, 0.87, -0.26], 0.02, iron);
      rod(c, [s * 0.21, 0.61, -0.18], [s * 0.22, 0.59, 0.16], 0.023, cane);
    }
    for (let j = 0; j < 6; j++)
      rod(c, [-0.215, 0.51 + j * 0.058, -0.17 - j * 0.017], [0.215, 0.51 + j * 0.058, -0.17 - j * 0.017], 0.015, cane);
    table.add(c);
  }
  for (const [u, v, yaw] of [
    [-8, 8, 0.12],
    [-5.4, 9.1, -0.5],
    [-2.9, 8.4, 0.42],
    [-8.4, 11.2, 0.71],
    [-4.8, 12.2, 0.2],
    [-1.7, 11.25, -0.23],
  ]) {
    const t = new THREE.Group();
    t.position.set(u, 0.045, v);
    t.rotation.y = yaw;
    t.add(cyl(0.46, 0.45, 0.055, 18, wood, 0, 0.74, 0), cyl(0.044, 0.069, 0.69, 8, iron, 0, 0.36, 0));
    for (const a of [0, 2.1, 4.2]) rod(t, [0, 0.12, 0], [0.29 * Math.cos(a), 0.04, 0.29 * Math.sin(a)], 0.029, iron);
    chair(t, 0, 0.79, Math.PI);
    chair(t, 0.02, -0.8, 0);
    g.add(t);
  }
  for (const u of [-7, -2.6]) {
    const v = 7.15,
      ivory = lam('#e5dcbe');
    g.add(cyl(0.27, 0.3, 0.09, 16, iron, u, 0.075, v), cyl(0.035, 0.04, 2.4, 8, iron, u, 1.26, v));
    const folded = mesh(
      new THREE.LatheGeometry(
        [
          [0.06, 0],
          [0.17, 0.33],
          [0.21, 0.62],
          [0.12, 1.03],
          [0.025, 1.25],
        ].map(([x, y]) => new THREE.Vector2(x, y)),
        10,
      ),
      ivory,
    );
    folded.position.set(u, 1.15, v);
    g.add(folded);
  }
  // Two suspended egg chairs at the glazing, with basket ribs and an open front.
  for (const u of [1.3, 3.78]) {
    const v = 6.13;
    g.add(cyl(0.5, 0.56, 0.075, 16, iron, u, 0.075, v));
    rod(g, [u, 0.09, v - 0.35], [u, 1.99, v - 0.46], 0.032, iron);
    rod(g, [u, 1.99, v - 0.46], [u, 2.19, v + 0.06], 0.033, iron);
    rod(g, [u, 2.19, v + 0.06], [u, 1.83, v + 0.06], 0.014, iron);
    g.add(cyl(0.37, 0.32, 0.13, 16, cushion, u, 0.62, v));
    for (let i = 0; i < 13; i++) {
      const a = 0.85 + (i * (Math.PI * 2 - 1.7)) / 12;
      let prev = [u, 0.5, v];
      for (let j = 1; j <= 7; j++) {
        const t = (j * Math.PI) / 7,
          r = Math.sin(t) * 0.43;
        const next = [u + r * Math.sin(a), 0.5 + 0.66 * (1 - Math.cos(t)), v + r * Math.cos(a)];
        rod(g, prev, next, 0.014, cane);
        prev = next;
      }
    }
  }
  for (const u of [9.3, 12.1]) {
    for (let i = 0; i < 4; i++) g.add(box(1.85, 0.06, 0.07, wood, u, 0.49, 7.2 + i * 0.1));
    for (const s of [-1, 1]) g.add(box(0.095, 0.46, 0.42, iron, u + s * 0.68, 0.24, 7.35));
  }
}
function pavement() {
  const tex = canvasTex(
    256,
    256,
    (ctx, w, h) => {
      const rank = rng(887);
      ctx.fillStyle = '#b4b1aa';
      ctx.fillRect(0, 0, w, h);
      for (let j = 0; j < 8; j++)
        for (let i = -1; i < 6; i++) {
          const x = i * 64 + (j % 2) * 32,
            y = j * 32,
            base = 188 + Math.floor(rank() * 20);
          ctx.fillStyle = 'rgb(' + base + ',' + (base - 2) + ',' + (base - 4) + ')';
          ctx.fillRect(x + 1, y + 1, 63, 31);
        }
      for (let i = 0; i < 8000; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(95,91,83,.13)' : 'rgba(241,240,230,.19)';
        ctx.fillRect(rank() * w, rank() * h, 1.5, 1);
      }
    },
    { repeat: [8, 4] },
  );
  return new THREE.MeshLambertMaterial({ map: tex });
}
export function buildCheongsan(scene, makePine) {
  const g = new THREE.Group();
  g.position.set(CHEONGSAN.x, CHEONGSAN.floor, CHEONGSAN.z);
  g.rotation.y = CHEONGSAN.yaw;
  const pale = lam('#d5d4c9'),
    base = lam('#bac0b9'),
    dark = lam('#65716e'),
    metal = lam('#babcb5');
  g.add(box(22.65, 3.1, 10.85, base, -0.05, -1.55, -0.77));
  // The lower entrance faces along the downhill side. Its threshold meets the lower walk.
  g.add(box(0.13, 2.29, 3.2, dark, -11.43, -1.89, -1.6));
  for (const v of [-2.34, -0.85]) {
    g.add(box(0.13, 2.16, 1.31, lam('#849891'), -11.52, -1.95, v));
    g.add(box(0.15, 0.4, 0.045, metal, -11.62, -1.97, v + 0.4));
  }
  const sign = canvasTex(192, 64, (ctx, w, h) => {
    ctx.fillStyle = '#4b6567';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.font = 'bold 33px sans-serif';
    ctx.fillText('화장실', w / 2, 44);
  });
  const panel = mesh(new THREE.PlaneGeometry(1.5, 0.47), new THREE.MeshLambertMaterial({ map: sign }));
  panel.rotation.y = -Math.PI / 2;
  panel.position.set(-11.54, -0.46, -1.62);
  g.add(panel);
  g.add(box(2.8, 0.12, 6.2, pale, -12.83, -3.09, -1.6));
  frontage(g);
  const deck = mesh(new THREE.PlaneGeometry(27, 14.6).rotateX(-Math.PI / 2), pavement(), { cast: false });
  deck.position.set(0.7, 0.028, 11.4);
  g.add(deck);
  // The east end holds the terrace above the lower approach; the front edge meets the upper gravel yard.
  g.add(box(0.32, 3.07, 14.64, pale, -12.65, -1.53, 11.4));
  g.add(box(1.24, 0.12, 11.55, metal, 13.78, -0.039, 10));
  const island = new THREE.Group();
  island.position.set(3.1, 0.04, 12.6);
  island.add(cyl(2.04, 2.11, 0.22, 44, lam('#b9b8ad'), 0, 0.1, 0), cyl(1.92, 1.92, 0.06, 44, lam('#93944c'), 0, 0.24, 0));
  const pine = makePine(4242, 0.55);
  pine.rotation.y = -1.12;
  pine.position.y = 0.24;
  island.add(pine);
  g.add(island);
  patioFurniture(g);
  const plant = lam('#71845a'),
    terra = lam('#986d52');
  for (let k = 0; k < 6; k++) {
    const u = 12.65 + (k % 2) * 0.25,
      v = 8.7 + k * 1.65,
      r = 0.19 + k * 0.012;
    g.add(cyl(r, r * 0.67, 0.37, 12, terra, u, 0.23, v), cyl(r * 1.06, r, 0.065, 12, terra, u, 0.42, v));
    for (let j = 0; j < 5; j++) {
      const a = j * 2.4;
      const leaf = mesh(new THREE.IcosahedronGeometry(0.19, 1), plant);
      leaf.scale.set(0.72, 1.5, 0.77);
      leaf.position.set(u + Math.cos(a) * 0.13, 0.54 + 0.06 * Math.sin(a), v + Math.sin(a) * 0.13);
      leaf.rotation.z = Math.sin(a) * 0.48;
      g.add(leaf);
    }
  }
  scene.add(occlude(g));
  const garden = stoneGroup(scene, '청산관 테라스 앞 돌화단'),
    rand = rng(626);
  for (let row = 0; row < 2; row++)
    for (let i = 0; i < 22; i++) {
      const u = -12.8 + i * 0.77 + 0.19 * Math.sin(i * 1.4) + row * 0.12,
        v = 17.65 + 0.85 * Math.cos(i * 0.14) + row * 0.63;
      const [x, z] = cafePoint(u, v),
        w = 0.76 + rand() * 0.53,
        h = row ? 0.42 + rand() * 0.44 : 0.66 + rand() * 0.98,
        d = 0.64 + rand() * 0.46,
        yaw = rand() * 2.8;
      garden.add(
        i % 4 === 1 ? 'blade' : 'rounded',
        x,
        Math.min(footing(x, z, w, d, yaw), CHEONGSAN.floor - 0.14),
        z,
        w,
        h,
        d,
        yaw,
        ['#c5beaf', '#908b80', '#717a78', '#b5a28d'][i % 4],
        (rand() - 0.5) * 0.2,
      );
      if (!row) addCollider(x, z, w * 0.39);
    }
  // Granite rises on the photo-right side of the café, in the return of the wooded slope.
  for (let i = 0; i < 42; i++) {
    const v = -8.4 + (i % 14) * 1.51 + rand() * 0.48,
      u = 15.1 + Math.floor(i / 14) * 1.65 + 0.69 * Math.sin(v * 0.22);
    const [x, z] = cafePoint(u, v),
      w = 1.18 + rand() * 1.5,
      d = 1.1 + rand(),
      a = -0.35 + rand() * 0.64;
    const foot = footing(x, z, w, d, a),
      cap = H(x, z) + 0.48 + rand() * 0.96;
    garden.add('slab', x, foot, z, w, cap - foot, d, a, ['#999184', '#827e72', '#b5aa8d'][i % 3]);
    if (i % 3 !== 1)
      garden.add(i % 3 ? 'blade' : 'block', x, cap - 0.23, z, w * 0.79, 1.04 + rand() * 2.9, d * 0.77, a, '#a69e8d', (rand() - 0.5) * 0.26);
  }
  garden.finish();
  // Only the building and planting bed require collision; the entire patio is at terrain grade.
  const perimeter = [
    [-11.3, -6.2],
    [10.9, -6.2],
    [10.9, 0.7],
    [10, 3.1],
    [7, 4.55],
    [5.35, 4.65],
    [-11.3, 4.65],
  ];
  for (let i = 0; i < perimeter.length; i++)
    addWall(...cafePoint(...perimeter[i]), ...cafePoint(...perimeter[(i + 1) % perimeter.length]), 0.22);
  addCollider(...cafePoint(3.1, 12.6), 2.02);
}
