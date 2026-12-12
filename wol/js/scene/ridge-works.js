import * as THREE from 'three';
import { NONGGOL, SHELTER, RHINO, NONGGOL_PATH, SHELTER_APPROACH } from '../ridge-walk.js';
import { addCollider, addFloor, rng } from '../map.js';
import { H, box, cyl, lam, mesh, canvasTex, WOOD, WOOD_DARK } from './kit.js';
import { hipRoof, rafters } from './hanok.js';

function trailShelter(scene, point, name, width, yaw) {
  const [x, z] = point,
    deck = H(x, z) + 0.51;
  const g = new THREE.Group();
  g.name = name;
  g.add(box(width + 0.32, 0.27, width - 0.15, lam('#998c78'), 0, 0.37, 0));
  for (const u of [-1, 1])
    for (const v of [-1, 1]) {
      const px = u * (width * 0.5 - 0.28),
        pz = v * (width * 0.5 - 0.45);
      g.add(box(0.46, 0.28, 0.46, lam('#b9b6aa'), px, 0.62, pz));
      g.add(cyl(0.15, 0.19, 2.33, 12, WOOD(), px, 1.91, pz));
      addCollider(x + Math.cos(yaw) * px + Math.sin(yaw) * pz, z - Math.sin(yaw) * px + Math.cos(yaw) * pz, 0.21);
    }
  for (const u of [-1, 1]) g.add(box(0.29, 0.18, width - 0.62, WOOD_DARK(), u * (width * 0.5 - 0.48), 0.94, 0));
  const hw = width / 2 - 0.25,
    hd = width / 2 - 0.4;
  for (const z of [-hd, hd]) g.add(box(width, 0.28, 0.22, WOOD_DARK(), 0, 3.08, z));
  for (const x of [-hw, hw]) g.add(box(0.22, 0.28, width - 0.4, WOOD_DARK(), x, 3.08, 0));
  g.add(
    rafters(
      [
        [-hw, -hd],
        [hw, -hd],
        [hw, hd],
        [-hw, hd],
      ],
      3.19,
      0.65,
      { color: '#805c40', spacing: 0.31 },
    ),
  );
  const roof = hipRoof((width + 1.6) * 2, (width + 1.1) * 2, 2.32, { color: '#53645e', ridgeColor: '#697069', lift: 0.56 });
  roof.scale.setScalar(0.5);
  roof.position.y = 3.22;
  g.add(roof);
  for (let i = 0; i < 3; i++)
    g.add(box(1.62, 0.16 * (i + 1), 0.39, lam('#b6b0a4'), 0, 0.08 * (i + 1), width / 2 + 0.69 - i * 0.37));
  g.position.set(x, deck - 0.51, z);
  g.rotation.y = yaw;
  scene.add(g);
  addFloor({ x, z, yaw, hw: width / 2 + 0.16, hd: width / 2 - 0.075, y: deck });
  for (let i = 0; i < 3; i++) {
    const d = width / 2 + 0.69 - i * 0.37;
    addFloor({ x: x + Math.sin(yaw) * d, z: z + Math.cos(yaw) * d, yaw, hw: 0.81, hd: 0.2, y: deck - 0.51 + 0.16 * (i + 1) });
  }
}

function forestFloor(scene) {
  const random = rng(124);
  const tex = canvasTex(256, 256, (ctx) => {
    ctx.fillStyle = '#927e65';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5500; i++) {
      const x = random() * 256,
        y = random() * 256,
        a = random() * Math.PI;
      ctx.strokeStyle = i % 4 === 0 ? '#ac906b' : i % 3 ? '#776655' : '#a3977e';
      ctx.lineWidth = 0.5 + random() * 0.8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * 6, y + Math.sin(a) * 6);
      ctx.stroke();
    }
  });
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    vertexColors: true,
    roughness: 0.98,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
  });
  // A patch to the left of the specimen contains only needles and forest soil.
  // Mirror the photographed litter so the small clearing has no tile seams.
  new THREE.ImageLoader().load('/wol/works/koppulso-bawi-1.6d76f7a8.webp', (photo) => {
    const ctx = tex.image.getContext('2d');
    ctx.drawImage(photo, photo.width * 0.024, photo.height * 0.689, photo.width * 0.2, photo.height * 0.3, 0, 0, 256, 256);
    tex.wrapS = tex.wrapT = THREE.MirroredRepeatWrapping;
    tex.needsUpdate = true;
  });
  const p = [],
    u = [],
    colors = [],
    indices = [];
  const vertex = (x, z, c, opacity = 1) => {
    p.push(x, H(x, z) + 0.071, z);
    u.push(x / 2.8, z / 2.8);
    colors.push(c, c, c, opacity);
    return p.length / 3 - 1;
  };
  for (const pts of [NONGGOL_PATH, SHELTER_APPROACH.slice(-2)]) {
    let prev = null;
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1],
        [bx, bz] = pts[i],
        len = Math.hypot(bx - ax, bz - az),
        n = Math.ceil(len / 0.72);
      for (let j = i === 1 ? 0 : 1; j <= n; j++) {
        const t = j / n,
          x = ax + (bx - ax) * t,
          z = az + (bz - az) * t,
          nx = (az - bz) / len,
          nz = (bx - ax) / len;
        const row = [-0.98, -0.68, 0, 0.68, 0.98].map((d) => vertex(x + nx * d, z + nz * d, 0.88, Math.abs(d) > 0.9 ? 0 : 1));
        if (prev) for (let k = 0; k < 4; k++) indices.push(prev[k], row[k], row[k + 1], prev[k], row[k + 1], prev[k + 1]);
        prev = row;
      }
    }
  }
  // Taper the needle-strewn clearing into the slope instead of setting the specimen on a plinth.
  const [cx, cz] = RHINO,
    center = vertex(cx, cz, 0.91);
  let last = null;
  for (let r = 1; r <= 5; r++) {
    const ring = [];
    for (let j = 0; j < 40; j++) {
      const a = (j * Math.PI) / 20,
        radius = (r / 5) * (1 + 0.08 * Math.sin(5 * a) + 0.045 * Math.sin(9 * a));
      ring.push(
        vertex(
          cx + Math.cos(a) * 3.8 * radius,
          cz + Math.sin(a) * 2.95 * radius,
          0.95 - (0.14 * r) / 5,
          r === 5 ? 0 : r === 4 ? 0.65 : 1,
        ),
      );
    }
    for (let j = 0; j < 40; j++) {
      const k = (j + 1) % 40;
      if (last) indices.push(last[j], ring[k], ring[j], last[j], last[k], ring[k]);
      else indices.push(center, ring[k], ring[j]);
    }
    last = ring;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const ground = mesh(geo, mat, { cast: false });
  ground.name = '논골 산길과 솔잎 바닥';
  scene.add(ground);
}

export function buildRidgeWalk(scene) {
  forestFloor(scene);
  trailShelter(scene, NONGGOL, '논골정자', 4.1, 0.57);
  trailShelter(scene, SHELTER, '쉼터누각', 3.4, -2.5);
}

// These exposed roots are structural. The official detail photo shows a trunk leaning on
// a white gravel bank; replacing the whole tree with that cropped photograph loses its crown.
export function rootKingPine(scene, l, pine) {
  const { x, z } = l,
    y = H(x, z);
  const crown = pine(421, 1.55);
  crown.scale.x *= 1.07;
  crown.rotation.z = 0.23;
  crown.position.set(x, y + 0.7, z);
  scene.add(crown);
  const grain = new THREE.TextureLoader().load('/wol/works/symbol-bark.0dba465d.webp');
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.colorSpace = THREE.SRGBColorSpace;
  const wood = new THREE.MeshStandardMaterial({ map: grain, bumpMap: grain, bumpScale: 0.026, roughness: 0.98 });
  for (const part of crown.children) if (part.geometry?.type === 'TubeGeometry') part.material = wood;
  const random = rng(822);
  const shingle = canvasTex(256, 256, (ctx) => {
    ctx.fillStyle = '#aaa99f';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 9300; i++) {
      const gray = 151 + Math.round(91 * random());
      ctx.fillStyle = 'rgb(' + [gray, gray - 2, gray - 7].join(',') + ')';
      ctx.beginPath();
      ctx.ellipse(random() * 256, random() * 256, 1.6 + random() * 3.2, 1 + random() * 1.65, random() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  const footprint = [],
    uv = [],
    ix = [];
  for (let j = 0; j <= 5; j++)
    for (let i = 0; i <= 36; i++) {
      const a = (i * Math.PI) / 18,
        t = j / 5,
        xx = x + Math.cos(a) * 3.7 * t,
        zz = z + Math.sin(a) * 2.8 * t;
      footprint.push(xx, H(xx, zz) + 0.057, zz);
      uv.push((xx - x) / 1.95, (zz - z) / 1.95);
      const q = j * 37 + i;
      if (j && i) ix.push(q - 38, q - 1, q, q - 38, q, q - 37);
    }
  const gravel = new THREE.BufferGeometry();
  gravel.setAttribute('position', new THREE.Float32BufferAttribute(footprint, 3));
  gravel.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  gravel.setIndex(ix);
  gravel.computeVertexNormals();
  scene.add(
    mesh(gravel, new THREE.MeshStandardMaterial({ map: shingle, roughness: 0.96, side: THREE.DoubleSide }), { cast: false }),
  );
  const offsets = [
    [-3.2, 1.0],
    [-2.3, 1.95],
    [-0.8, 2.55],
    [0.82, 2.25],
    [2.28, 1.71],
    [2.88, 0.36],
    [1.72, -1.65],
    [-2.11, -1.63],
  ];
  offsets.forEach(([u, v]) => {
    const tip = H(x + u, z + v) - y;
    const kink = (random() - 0.5) * 0.65;
    const guide = new THREE.CatmullRomCurve3(
      [
        [0, 1.12, 0],
        [u * 0.23, 0.74, v * 0.2],
        [u * 0.52 + kink, tip * 0.43 + 0.27, v * 0.43 + 0.16],
        [u * 0.77 - kink * 0.45, tip * 0.75 + 0.12, v * 0.72],
        [u, tip + 0.015, v],
      ].map((p) => new THREE.Vector3(...p)),
    );
    const shape = new THREE.TubeGeometry(guide, 15, 0.21, 8, false),
      pos = shape.attributes.position;
    for (let j = 0; j <= 15; j++) {
      const t = j / 15,
        c = guide.getPointAt(t),
        k = 1.06 - 0.91 * t;
      for (let n = 0; n <= 8; n++) {
        const idx = j * 9 + n;
        pos.setXYZ(idx, c.x + (pos.getX(idx) - c.x) * k, c.y + (pos.getY(idx) - c.y) * k, c.z + (pos.getZ(idx) - c.z) * k);
      }
    }
    shape.computeVertexNormals();
    const limb = mesh(shape, wood);
    limb.position.set(x, y, z);
    scene.add(limb);
  });
  addCollider(x, z, 0.71);
}
