// The rhino was photographed from above. Its crown, horn and two low forelegs occupy
// separate volumes on the ground. UVs refer to the original photographs in the work viewer.
import * as THREE from 'three';
import { H, mesh } from './kit.js';

function photoStone(file, positions, uv, indices) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ color: '#b6b1a6', roughness: 0.94, side: THREE.DoubleSide });
  new THREE.TextureLoader().load('/wol/works/' + file, (texture) => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    material.map = material.bumpMap = texture;
    material.bumpScale = 0.021;
    material.color.set('#ffffff');
    material.emissive.set('#ffffff');
    material.emissiveMap = texture;
    material.emissiveIntensity = 0.19;
    material.needsUpdate = true;
  });
  return mesh(geo, material);
}

export function rhinoStone(st) {
  const p = [],
    uv = [],
    indices = [];
  const scale = st.size / 540,
    cos = Math.cos(st.rot),
    sin = Math.sin(st.rot),
    base = H(st.x, st.z);
  function point(u, v, height) {
    const x = (u - 305) * scale,
      z = (v - 229) * scale * 1.02 + Math.max(0, height) * 0.55;
    const floor = H(st.x + x * cos + z * sin, st.z - x * sin + z * cos) - base;
    p.push(x, floor + height, z);
    uv.push(u / 660, 1 - v / 440);
    return p.length / 3 - 1;
  }
  // Each ring is traced just inside the stone silhouette to keep pine litter off its sides.
  function lobe(rim, crown, h) {
    // The middle and rear portions have broad, eroded crowns. Model their shoulders
    // nearly vertically, leaving a thin fissure between the two adjoining faces.
    let previous = rim.map(([u, v]) => point(u, v, -0.09));
    for (const [radius, level] of [
      [1, 0.13],
      [0.98, 0.37],
      [0.92, 0.62],
      [0.78, 0.83],
      [0.57, 0.95],
      [0.29, 0.995],
    ]) {
      const ring = rim.map(([u, v]) => point(crown[0] + (u - crown[0]) * radius, crown[1] + (v - crown[1]) * radius, h * level));
      for (let j = 0; j < rim.length; j++) {
        const k = (j + 1) % rim.length;
        indices.push(previous[j], ring[j], previous[k], previous[k], ring[j], ring[k]);
      }
      previous = ring;
    }
    const apex = point(...crown, h);
    previous.forEach((v, j) => indices.push(v, apex, previous[(j + 1) % rim.length]));
  }
  lobe(
    [
      [330, 119],
      [381, 98],
      [447, 77],
      [492, 86],
      [520, 116],
      [538, 164],
      [529, 213],
      [500, 258],
      [457, 288],
      [392, 285],
      [363, 253],
      [345, 203],
    ],
    [444, 144],
    0.6,
  );
  lobe(
    [
      [223, 154],
      [250, 116],
      [287, 103],
      [338, 105],
      [354, 143],
      [352, 186],
      [373, 244],
      [388, 283],
      [344, 270],
      [311, 241],
      [275, 236],
      [232, 235],
    ],
    [292, 148],
    0.5,
  );
  lobe(
    [
      [96, 220],
      [133, 197],
      [172, 162],
      [222, 146],
      [232, 188],
      [232, 238],
      [204, 250],
      [152, 254],
      [100, 258],
    ],
    [189, 193],
    0.32,
  );
  lobe(
    [
      [41, 250],
      [52, 241],
      [78, 260],
      [112, 251],
      [138, 227],
      [145, 241],
      [122, 263],
      [79, 276],
      [47, 266],
    ],
    [78, 259],
    0.19,
  );
  lobe(
    [
      [90, 202],
      [96, 197],
      [128, 205],
      [151, 197],
      [139, 215],
      [110, 226],
    ],
    [117, 211],
    0.24,
  );
  lobe(
    [
      [249, 253],
      [273, 242],
      [305, 261],
      [318, 286],
      [313, 327],
      [289, 389],
      [266, 361],
      [254, 322],
    ],
    [282, 291],
    0.27,
  );
  lobe(
    [
      [490, 264],
      [539, 235],
      [560, 250],
      [561, 280],
      [539, 311],
      [534, 367],
      [519, 389],
      [488, 382],
      [486, 352],
      [479, 304],
    ],
    [527, 277],
    0.32,
  );
  const object = photoStone('koppulso-bawi-1.6d76f7a8.webp', p, uv, indices);
  object.name = '논골정자 아래 코뿔소바위';
  object.position.set(st.x, base, st.z);
  object.rotation.y = st.rot;
  return object;
}

export function landscapePanel(st) {
  // The carved granite is seen almost square-on. Its streaked front has a long
  // sloping crown and a thick rounded right return, visible as one walks around it.
  const outline = [
    [177, 220],
    [179, 194],
    [192, 167],
    [213, 155],
    [280, 154],
    [409, 150],
    [555, 143],
    [571, 146],
    [589, 171],
    [597, 198],
    [599, 247],
    [593, 304],
    [421, 302],
    [245, 295],
    [184, 287],
  ];
  const p = [],
    uv = [],
    indices = [];
  const add = (u, v, z, tu = u, tv = v) => {
    p.push(((u - 388) * st.size) / 422, ((307 - v) * st.size) / 422, z);
    uv.push(tu / 680, 1 - tv / 383);
    return p.length / 3 - 1;
  };
  // The display statues obscure two small portions of the photographed foot.
  // Sample adjacent exposed grain on the lower courses.
  const rings = [0, 0.45, 0.76, 1].map((fraction, row) =>
    outline.map(([u, v]) => {
      const x = 387 + (u - 387) * fraction,
        y = 221 + (v - 221) * fraction;
      const sampleX = y > 229 && x > 340 && x < 381 ? x + 53 : y > 234 && x < 250 ? x + 83 : x;
      return add(x, y, [0.46, 0.43, 0.37, 0.17][row], sampleX, y);
    }),
  );
  for (let row = 1; row < rings.length; row++)
    for (let j = 0; j < outline.length; j++) {
      const k = (j + 1) % outline.length;
      indices.push(rings[row][j], rings[row - 1][j], rings[row][k]);
      if (row > 1) indices.push(rings[row][k], rings[row - 1][j], rings[row - 1][k]);
    }
  const back = outline.map(([u, v]) =>
    add(387 + (u - 387) * 0.95, 223 + (v - 223) * 0.94, -0.47, 375 + (u - 387) * 0.38, 190 + (v - 220) * 0.25),
  );
  const center = add(388, 221, -0.54, 449, 194);
  back.forEach((v, j) => {
    const k = (j + 1) % back.length,
      front = rings.at(-1);
    indices.push(front[j], v, front[k], front[k], v, back[k], v, center, back[k]);
  });
  const object = photoStone('100ton-sansuhwa-jogakdol-1.9fac9d25.webp', p, uv, indices);
  object.position.set(st.x, H(st.x, st.z) - 0.07, st.z);
  object.rotation.y = st.rot;
  object.name = '100톤 산수화 조각돌';
  return object;
}
