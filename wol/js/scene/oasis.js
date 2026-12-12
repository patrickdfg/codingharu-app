// The photographed first fall descends toward the sports field and spreads right on its lower ledges.
import * as THREE from 'three';
import { OASIS, OASIS_BOWL, OASIS_YAW, oasisFrame, rng, addCollider } from '../map.js';
import { H, mesh } from './kit.js';
import { gardenGranite, waterfallGranite, wetGraniteBlocks } from './rockwork.js';
import { stoneGroup, footing } from './hillside.js';

// Edge of each lip in local (across, towards field, height above pool, sheet width).
const lips = [
  [-0.64, -4.61, 7.15, 0.86],
  [-0.57, -3.74, 4.48, 1.03],
  [-0.33, -2.52, 3.25, 1.34],
  [0.09, -1.30, 2.48, 1.69],
  [0.72, -0.08, 1.62, 2.08],
  [1.07, 1.15, 0.83, 2.48],
];

// Front elevations traced in the 640 × 427 overview of the first fall. Extruding
// the inner contour keeps the hole open to the hillside when seen from the path.
function specimen(group, face, outline, hole, u, v, bottom, height, depth) {
  const xs = outline.map((p) => p[0]),
    ys = outline.map((p) => p[1]);
  const middle = (Math.min(...xs) + Math.max(...xs)) / 2,
    foot = Math.max(...ys);
  const scale = height / (foot - Math.min(...ys));
  const points = (loop) => loop.map(([x, y]) => new THREE.Vector2((x - middle) * scale, (foot - y) * scale));
  const shape = new THREE.Shape(points(outline));
  if (hole) shape.holes.push(new THREE.Path(points(hole)));
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.045,
    bevelThickness: 0.07,
  });
  const vertices = g.attributes.position,
    uv = g.attributes.uv;
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i),
      y = vertices.getY(i);
    uv.setXY(i, (middle + x / scale) / 640, 1 - (foot - y / scale) / 427);
    vertices.setZ(i, vertices.getZ(i) + 0.07 * Math.sin(1.8 * y + x));
  }
  g.computeVertexNormals();
  const m = mesh(g, [face, gardenGranite()]);
  m.position.set(u, bottom, v - depth / 2);
  group.add(m);
}
function stream(fallMat) {
  const positions = [],
    uv = [],
    idx = [],
    resolution = 22;
  const rows = [];
  for (let i = 0; i < lips.length; i++) {
    const [u, v, h, w] = lips[i],
      [nu, nv, nh, nw] = lips[i + 1] || [1.04, 2.19, 0, 2.94];
    if (!i) rows.push([u, v - 0.48, h + 0.06, w * 0.85]);
    rows.push(
      [u, v - 0.16, h + 0.047, w],
      [u, v, h, w],
      [u + 0.035, v + 0.115, h - 0.14, w * 0.99],
      [u + (nu - u) * 0.32, v + 0.22, nh + 0.11, w * 1.05],
      [u + (nu - u) * 0.42, v + 0.33, nh + 0.037, w + (nw - w) * 0.47],
    );
    if (i === lips.length - 1) rows.push([nu, nv, 0, nw]);
  }
  const span = rows[0][2];
  for (const [c, v, h, w] of rows) {
    const r = positions.length / (3 * (resolution + 1));
    for (let j = 0; j <= resolution; j++) {
      const f = j / resolution,
        lip = 0.049 * Math.sin(f * 17.2 + 0.34 * v) + 0.026 * Math.cos(f * 26.8 - v * 0.17);
      positions.push(c + (f - 0.5) * w, h + 0.015 * Math.cos(f * 27) * Math.sin(h), v + lip);
      uv.push(f, h / span);
      if (r && j) {
        const a = r * (resolution + 1) + j;
        idx.push(a - 1, a, a - resolution - 2, a - resolution - 2, a, a - resolution - 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const sheet = new THREE.Mesh(geo, fallMat);
  sheet.renderOrder = 2;
  sheet.name = '제1폭포 여섯 단 물길';
  return sheet;
}
export function buildOasis(scene, fallMat, pine) {
  const rand = rng(1042),
    water = OASIS_BOWL.water,
    rocks = stoneGroup(scene, '제1폭포 암반', waterfallGranite());
  function stone(kind, u, v, w, h, d, color, angle = 0.0, lean = 0, bottom = null) {
    const [x, z] = oasisFrame(u, v),
      rot = OASIS_YAW + angle,
      base = bottom ?? footing(x, z, w, d, rot);
    rocks.add(kind, x, base, z, w, h, d, rot, color, lean);
  }
  const group = new THREE.Group();
  group.position.set(OASIS.x, water, OASIS.z);
  group.rotation.y = OASIS_YAW;
  const flow = new THREE.ShaderMaterial({
    uniforms: fallMat.uniforms,
    defines: { OASIS_FLOW: 1 },
    vertexShader: fallMat.vertexShader,
    fragmentShader: fallMat.fragmentShader,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    fog: true,
  });
  group.add(stream(flow));
  scene.add(group);
  const surfaces = wetGraniteBlocks(),
    photo = fallMat.uniforms.uFlow.value;
  const damp = new THREE.MeshStandardMaterial({
    map: photo,
    roughness: 0.54,
    metalness: 0.045,
    emissiveMap: photo,
    emissive: '#ece7cd',
    emissiveIntensity: 0.14,
  });
  function wetStone(index, u, v, w, h, d, bottom, tilt) {
    const rock = mesh(surfaces[index % surfaces.length], damp);
    rock.position.set(u, bottom, v);
    rock.scale.set(w, h, d);
    rock.rotation.y = tilt;
    group.add(rock);
  }
  const wet = ['#4d5350', '#565447', '#636057', '#5c5a51', '#555e59', '#626659'];
  // Place each slab just beneath its matching flow edge and overlap the flank with the next shelf.
  for (let i = 0; i < lips.length; i++) {
    const [u, v, h, w] = lips[i],
      low = lips[i + 1]?.[2] ?? 0;
    wetStone(i, u, v - 0.78, w + 1.75, h - low + 0.5, 1.62, low - 0.49, 0.015 * (i % 2 ? -1 : 1));
    wetStone(i + 2, u, v - 0.63, w + 1.18, 0.43, 1.24, h - 0.5, -0.036);
    for (const s of [-1, 1]) {
      const off = w * 0.52 + 0.76 + rand() * 0.19;
      stone(
        i % 2 ? 'rounded' : 'slab',
        u + s * off,
        v - 0.47,
        1.85 + rand() * 0.69,
        h - low + 0.6 + rand() * 0.76,
        1.86,
        wet[(i + (s + 1)) % 6],
        s * (0.05 + rand() * 0.17),
        s * 0.045,
        water + low - 0.39,
      );
      stone(
        'block',
        u + s * (off + 1.44),
        v - 0.81,
        2.4,
        h - low + 1.01,
        2.15,
        i % 3 ? '#8b8979' : '#9d8b74',
        s * 0.19,
        0.02,
        water + low - 0.68,
      );
    }
  }
  // This shoulder spans the junction with the first continuous ledge of Yasim.
  for (let k = 0; k < 9; k++) {
    const u = -4.55 - k * 0.58,
      v = -1.1 - 0.55 * Math.cos(k * 0.79);
    stone(k % 3 ? 'slab' : 'blade', u, v, 1.7 + rand(), 1.02 + rand() * 1.43, 1.4 + rand(), '#8e9083', rand() * 0.33);
  }
  for (const [u, v, w, h, tint] of [
    [-2.8, -5.8, 1.62, 3.22, '#a3a196'],
    [-0.8, -5.8, 1.46, 3.92, '#968878'],
    [1.34, -5.3, 1.21, 3.15, '#6c756f'],
    [3.5, -4.35, 1.07, 2.6, '#939284'],
  ]) {
    stone('blade', u, v, w, h, 1.3, tint, 0.16, 0.065, Math.max(water + 5.65, H(...oasisFrame(u, v)) - 0.1));
  }
  const overview = new THREE.TextureLoader().load('/wol/works/oasis-falls-o2.d77e6a59.webp');
  overview.colorSpace = THREE.SRGBColorSpace;
  overview.anisotropy = 4;
  const faces = new THREE.MeshStandardMaterial({map: overview, roughness: .87, emissiveMap: overview, emissive: '#ffffff', emissiveIntensity: .29});
  const [cx, cz] = oasisFrame(-3.32, -.14);
  stone('slab', -3.32, -.14, 1.48, .73, 1.24, '#6f756c', -.08, 0, water - .25);
  // In front of the hole stands a separate blue-grey stone with a pitched cap and two knobs.
  specimen(group, faces,
    [[212,139],[216,133],[225,126],[231,126],[241,133],[247,139],[242,141],[233,140],[234,159],[241,173],[246,178],[245,185],[239,188],[235,184],[233,201],[235,224],[231,254],[225,260],[220,257],[219,238],[220,211],[218,188],[221,160],[223,142]],
    null, -3.32, -.14, .46, 4.74, .74);
  stone('slab', -5.47, -3.6, 2.43, 1.32, 1.88, '#929184', .08);
  specimen(group, faces,
    [[160,110],[162,94],[161,84],[166,71],[173,64],[179,57],[188,55],[185,67],[185,77],[192,85],[196,95],[191,108],[182,113],[167,114]],
    [[169,98],[170,94],[176,90],[182,92],[184,97],[180,102],[172,103]], -5.47, -3.6, H(...oasisFrame(-5.47,-3.6)) - water + 1.06, 2.95, .92);
  specimen(group, faces,
    [[119,136],[121,100],[120,67],[124,56],[132,53],[140,58],[147,74],[149,98],[153,131],[148,137]],
    null, -7.34, -3.93, H(...oasisFrame(-7.34,-3.93)) - water + .05, 3.54, .86);
  specimen(group, faces,
    [[459,154],[477,166],[491,169],[505,178],[511,187],[515,209],[507,218],[501,207],[487,194],[474,179],[465,168]],
    null, 5.15, -1.78, H(...oasisFrame(5.15,-1.78)) - water + .3, 2.38, .91);
  // The banks step back from the pool: a tall split stone, a thinner stone at
  // its foot, and the flatter layered rocks that catch the runoff on the right.
  for (const [u, v, height, depth, elevation, outline] of [
    [-6.25, -.54, 3.92, 1.12, .02, [[35,142],[45,131],[60,128],[74,132],[78,150],[75,172],[83,212],[81,241],[76,250],[58,246],[47,223],[40,199]]],
    [-4.86, 1.02, 2.19, .85, .02, [[147,218],[156,209],[177,209],[184,217],[177,238],[172,261],[165,276],[155,274],[150,254]]],
    [3.78, -1.30, 1.46, 1.30, .16, [[396,210],[405,199],[425,194],[448,192],[470,194],[474,201],[466,215],[439,221],[406,222],[394,220]]],
    [5.46, .30, 1.93, 1.17, .14, [[449,269],[464,258],[487,257],[504,262],[518,267],[522,282],[510,295],[468,298],[448,290]]],
  ]) {
    const base = Math.max(0, H(...oasisFrame(u,v)) - water);
    specimen(group, faces, outline, null, u, v, base + elevation, height, depth);
  }
  for (let i = 0; i < OASIS_BOWL.rim.length; i++) {
    const a = OASIS_BOWL.rim[i],
      b = OASIS_BOWL.rim[(i + 1) % OASIS_BOWL.rim.length];
    if (i < 3) continue;
    for (const t of [0.12, 0.59]) {
      const x = THREE.MathUtils.lerp(a[0], b[0], t),
        z = THREE.MathUtils.lerp(a[1], b[1], t);
      const base = H(x, z) - 0.15;
      rocks.add('rounded', x, base, z, 1.18 + rand() * 0.59, 0.30 + rand() * 0.23, .8 + rand() * 0.42, OASIS_YAW + i * 0.85, '#b0aca1');
    }
    if (i >= 6 && i <= 11) {
      for (let j = 0; j < 11; j++) {
        const t = (j + rand() * .6) / 11, x = THREE.MathUtils.lerp(a[0], b[0], t), z = THREE.MathUtils.lerp(a[1], b[1], t);
        const dx = x - OASIS.x, dz = z - OASIS.z, offset = (.41 + rand() * .29) / Math.hypot(dx,dz);
        rocks.add('rounded', x + dx * offset, H(x,z) -.04, z + dz * offset, .20 + rand()*.18, .10 + rand()*.10, .27 + rand()*.18, rand()*3, ['#c2b4a0','#afa395','#cebfad'][j%3]);
      }
    }
  }
  rocks.finish();
  addCollider(cx, cz, 0.64);
  for (const [u, v, s] of [
    [3.65, -3.68, 0.66],
    [-7.4, -6.6, 0.94],
    [7.7, -4.1, 0.69],
  ]) {
    const [x, z] = oasisFrame(u, v),
      tree = pine(1066 + Math.round(u * 4), s, true);
    tree.position.set(x, H(x, z) - 0.05, z);
    tree.rotation.y = OASIS_YAW + 0.71 * u;
    scene.add(tree);
  }
}
