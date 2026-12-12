// 야심작과 북편 돌조경. 사진의 지표선 위에서 거리(s)와 비탈 안으로 들어간 거리(d)를 m로 쓴다.
import * as THREE from 'three';
import { YASIM_FRONT, NORTH_FRONT, SPIRIT_RIDGE } from '../aerial.js';
import { terrainHeight as H, rng, addCollider, LANDMARK_BY_ID } from '../map.js';
import { buildRelief } from './relief.js';
import { lam, mesh, box, cyl, glowMat } from './kit.js';

const granitePhoto = '/wol/works/nakta-bawi-1.0864b6af.webp';
const night = { value: 0 };
export function setGardenNight(value) {
  night.value = value;
}

function transect(points, sign) {
  const lengths = [0];
  const normals = [];
  for (let i = 1; i < points.length; i++) {
    const dx = points[i][0] - points[i - 1][0],
      dz = points[i][1] - points[i - 1][1];
    const len = Math.hypot(dx, dz);
    lengths.push(lengths[i - 1] + len);
    normals.push([(-sign * dz) / len, (sign * dx) / len]);
  }
  const corners = points.map((p, i) => {
    const a = normals[Math.max(0, i - 1)],
      b = normals[Math.min(i, normals.length - 1)];
    const divisor = Math.max(0.65, 1 + a[0] * b[0] + a[1] * b[1]);
    return [(a[0] + b[0]) / divisor, (a[1] + b[1]) / divisor];
  });
  function at(s, d = 0) {
    let i = 0;
    while (i < points.length - 2 && lengths[i + 1] < s) i++;
    const k = THREE.MathUtils.clamp((s - lengths[i]) / (lengths[i + 1] - lengths[i]), 0, 1);
    const [a, b] = [points[i], points[i + 1]],
      [na, nb] = [corners[i], corners[i + 1]];
    const nx = na[0] + (nb[0] - na[0]) * k,
      nz = na[1] + (nb[1] - na[1]) * k;
    return { x: a[0] + (b[0] - a[0]) * k + nx * d, z: a[1] + (b[1] - a[1]) * k + nz * d, yaw: Math.atan2(-nx, -nz) };
  }
  return { at, lengths, length: lengths.at(-1) };
}
const south = transect(YASIM_FRONT, 1);
const north = transect([...NORTH_FRONT, ...SPIRIT_RIDGE.slice(1)], -1);
const heroS = south.lengths[4];
const hero = south.at(heroS);
const eagle = LANDMARK_BY_ID['yasim-eagle'];
const eagleSection = 6;
const [eagleStart, eagleEnd] = YASIM_FRONT.slice(eagleSection, eagleSection + 2);
const sectionLength = south.lengths[eagleSection + 1] - south.lengths[eagleSection];
const eagleStation =
  south.lengths[eagleSection] +
  ((eagle.x - eagleStart[0]) * (eagleEnd[0] - eagleStart[0]) + (eagle.z - eagleStart[1]) * (eagleEnd[1] - eagleStart[1])) /
    sectionLength;

let stoneMaterial;
export function granite() {
  if (stoneMaterial) return stoneMaterial;
  // A patch of unpainted, fissured granite from the same stone guide used in the work viewer.
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#cecece';
  ctx.fillRect(0, 0, 256, 256);
  const texture = new THREE.CanvasTexture(cv);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const photo = new Image();
  photo.onload = () => {
    ctx.drawImage(photo, 537, 540, 180, 210, 0, 0, 128, 128);
    const pixels = ctx.getImageData(0, 0, 128, 128);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const v = Math.min(255, 160 + pixels.data[i] * 0.2 + pixels.data[i + 1] * 0.25 + pixels.data[i + 2] * 0.1);
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = v;
    }
    ctx.putImageData(pixels, 0, 0);
    ctx.save();
    ctx.translate(256, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(cv, 0, 0, 128, 128, 0, 0, 128, 128);
    ctx.restore();
    ctx.save();
    ctx.translate(0, 256);
    ctx.scale(1, -1);
    ctx.drawImage(cv, 0, 0, 256, 128, 0, 0, 256, 128);
    ctx.restore();
    texture.needsUpdate = true;
  };
  photo.src = granitePhoto;
  const mat = new THREE.MeshStandardMaterial({ map: texture, bumpMap: texture, bumpScale: 0.024, roughness: 0.92, side: THREE.DoubleSide });
  // Warm grazing light on the central wall at night, attenuated with real world distance.
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGardenNight = night;
    shader.uniforms.uHero = { value: new THREE.Vector2(hero.x, hero.z) };
    shader.vertexShader =
      'varying vec3 vStoneWorld;\n' +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
      vec4 stonePos=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      stonePos=instanceMatrix*stonePos;
      #endif
      vStoneWorld=(modelMatrix*stonePos).xyz;`,
      );
    shader.fragmentShader =
      'varying vec3 vStoneWorld; uniform float uGardenNight; uniform vec2 uHero;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
      float pool=exp(-0.006*dot(vStoneWorld.xz-uHero,vStoneWorld.xz-uHero));
      // Mineral bands cross several facets of the same standing slab in the field photograph.
      vec2 bandUv=vec2(vStoneWorld.x*.17+vStoneWorld.z*.28,vStoneWorld.y*.46);
      float shear=.43*sin(bandUv.y*2.1)+.26*sin(bandUv.x*3.8+bandUv.y);
      float band=abs(sin(7.1*bandUv.x-4.2*bandUv.y+shear));
      float pale=(1.-smoothstep(.035,.12+fwidth(band),band))*(.5+.4*sin(bandUv.y*1.3));
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.985+vec3(.13,.14,.14)*pale,
                           exp(-.0011*dot(vStoneWorld.xz-uHero,vStoneWorld.xz-uHero)));
      float pools=0.35+0.65*pow(0.5+0.5*cos(vStoneWorld.x*1.17+vStoneWorld.z*.23),3.);
      totalEmissiveRadiance+=(1.-uGardenNight)*diffuseColor.rgb*.32;
      totalEmissiveRadiance+=uGardenNight*pool*pools*diffuseColor.rgb*vec3(1.2,.74,.36);`,
      );
  };
  stoneMaterial = mat;
  return mat;
}

let weatheredStone;
export function gardenGranite() {
  if (weatheredStone) return weatheredStone;
  const grain = new THREE.TextureLoader().load('/wol/works/hillside-granite.6e85a40f.webp');
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.colorSpace = THREE.SRGBColorSpace;
  grain.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({ map: grain, bumpMap: grain, bumpScale: 0.035, roughness: 0.9, side: THREE.DoubleSide });
  // The size of a feldspar grain stays the same on a 5m monolith and a small footing.
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 vGranitePoint; varying float vGraniteToe;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      vec4 stone=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        stone=instanceMatrix*stone;
      #endif
      vGranitePoint=(modelMatrix*stone).xyz;
      vGraniteToe=clamp(position.y,0.,1.);`,
      );
    shader.fragmentShader =
      'varying vec3 vGranitePoint; varying float vGraniteToe;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      vec3 p=vGranitePoint;
      vec2 uv=vec2(p.x*.83+p.z*.51,p.y*.97+p.z*.38);
      vec3 fine=texture2D(map,uv*1.6).rgb;
      float seam=texture2D(map,vec2(p.x*.09+p.z*.19,p.y*.58+p.x*.045)).r;
      diffuseColor.rgb*=mix(vec3(.42),vec3(1.26),fine)*(.71+.49*seam);
      diffuseColor.rgb*=.83+.17*smoothstep(0.,.23,vGraniteToe);`,
      );
  };
  weatheredStone = mat;
  return mat;
}

let cascadeStone;
export function waterfallGranite() {
  if (cascadeStone) return cascadeStone;
  const source = gardenGranite();
  cascadeStone = source.clone();
  cascadeStone.onBeforeCompile = (shader) => {
    source.onBeforeCompile(shader);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `
      #include <roughnessmap_fragment>
      vec2 cut=vec2(vGranitePoint.x*.74+vGranitePoint.z*.59,vGranitePoint.y);
      float fold=.84*sin(cut.x*.74+sin(cut.y*.53))+.32*sin(cut.y*2.1+cut.x*.37);
      float joint=abs(sin(dot(cut,vec2(.93,-1.53))+fold));
      float quartz=(1.-smoothstep(.022,.085+fwidth(joint),joint))*smoothstep(-.15,.9,sin(cut.y*.9+cut.x*.52));
      float weather=texture2D(map,cut*.48).r;
      diffuseColor.rgb*=1.12+.30*weather;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.56,.54,.48),quartz*.34);
    `,
    );
  };
  return cascadeStone;
}

// Rectangular bedding planes, broken corners, an asymmetric shoulder and sloping crown.
// y spans [0,1]. Scaling by a measured height keeps the base of each upright on its own shelf.
export function splitGranite(seed) {
  const rand = rng(seed);
  const outline = [
    [-0.34, -0.49],
    [0.21, -0.5],
    [0.48, -0.33],
    [0.5, 0.24],
    [0.32, 0.46],
    [-0.21, 0.5],
    [-0.5, 0.29],
    [-0.49, -0.26],
  ];
  const shift = rand() * 0.16 - 0.08,
    lean = rand() * 0.16 - 0.08;
  const rings = [
    [-0.03, 0.81],
    [0.12, 1],
    [0.68, 0.96],
    [0.9, 0.79],
    [1, 0.55],
  ].map(([y, r], j) =>
    outline.map(([x, z], i) => [
      x * r + shift * y + (rand() - 0.5) * 0.08,
      y + (j > 0 ? (rand() - 0.5) * 0.065 + lean * x : 0),
      z * r + (rand() - 0.5) * 0.09,
    ]),
  );
  const positions = [],
    uv = [];
  function tri(a, b, c, top = false) {
    for (const p of [a, b, c]) {
      positions.push(...p);
      uv.push(top ? p[0] + 0.5 : p[0] + p[2] + 0.75, top ? p[2] + 0.5 : p[1]);
    }
  }
  for (let j = 1; j < rings.length; j++)
    for (let i = 0; i < outline.length; i++) {
      const k = (i + 1) % outline.length,
        a = rings[j - 1][i],
        b = rings[j - 1][k],
        c = rings[j][k],
        d = rings[j][i];
      tri(a, d, b);
      tri(b, d, c);
    }
  const cap = rings.at(-1);
  for (let i = 0; i < cap.length; i++) tri(cap[i], [-shift, 1.02, 0.01], cap[(i + 1) % cap.length], true);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}
let wetBlocks;
// Four unlettered wet rock faces from the 640 × 427 guide view, shared by both falls.
export function wetGraniteBlocks() {
  if (wetBlocks) return wetBlocks;
  wetBlocks = [
    [491, 172, 37, 36],
    [551, 299, 65, 50],
    [373, 211, 33, 46],
    [157, 311, 54, 48],
  ].map(([u, v, w, h], i) => {
    const geo = splitGranite(104 + i * 17),
      uv = geo.attributes.uv;
    for (let j = 0; j < uv.count; j++) {
      const a = THREE.MathUtils.clamp(uv.getX(j) * 0.63 + 0.12, 0.01, 0.99),
        b = THREE.MathUtils.clamp(uv.getY(j), 0.01, 0.99);
      uv.setXY(j, (u + w * a) / 640, 1 - (v + h * (1 - b)) / 427);
    }
    return geo;
  });
  return wetBlocks;
}
export function batch(scene, geo, mat, instances, name) {
  if (!instances.length) return;
  const group = new THREE.InstancedMesh(geo, mat, instances.length);
  const t = new THREE.Object3D(),
    color = new THREE.Color();
  instances.forEach(([x, y, z, w, h, d, r, tint, tilt = 0], i) => {
    t.position.set(x, y, z);
    t.rotation.set(0, r, tilt);
    t.scale.set(w, h, d);
    t.updateMatrix();
    group.setMatrixAt(i, t.matrix);
    group.setColorAt(i, color.set(tint));
  });
  group.name = name;
  group.castShadow = group.receiveShadow = true;
  group.computeBoundingSphere();
  scene.add(group);
}
// Dimensions follow the relative silhouettes in photo 10. Photo-right is west when facing this wall.
const portraits = [
  ['ys-blue', -10.0, 0, 7.0, 3.7],
  ['ys-ochre1', -5.35, 1, 3.0, 2.65],
  ['ys-pattern', 2.45, 0, 2.7, 4.0],
  ['ys-shadow', 14.2, 0, 7.15, 4.85],
  ['ys-ochre2', 1.55, 3, 2.25, 3.8],
  ['ys-white', 7.75, 4, 2.55, 1.85],
  ['ys-life', 0, 5, 2.85, 3.28],
  ['ys-twin', -0.1, 7, 3.95, 2.95],
];
// Normalized on the existing twin-stone photograph. The dark central patch is background.
const twinContours = [
  [[.077,.84],[.083,.58],[.12,.36],[.175,.18],[.255,.035],[.304,.013],[.344,.18],[.408,.29],[.461,.356],[.423,.49],[.405,.65],[.395,.89],[.354,.946],[.232,.96],[.139,.92]],
  [[.495,.355],[.559,.285],[.624,.14],[.658,.014],[.698,.035],[.785,.17],[.837,.38],[.859,.62],[.844,.87],[.792,.952],[.585,.96],[.528,.91],[.519,.72],[.529,.55]],
];
const bedding = ['#777a78', '#a0a19d', '#667076', '#959697', '#787877', '#89877c', '#a6a092', '#636869'];
const standing = ['#b8b7ac', '#838b91', '#777e86', '#9c9890', '#b39d81', '#bfbfb8', '#727980', '#93999b'];
function makeWall(scene, line, isSouth, quality) {
  const rand = rng(isSouth ? 5181 : 913);
  const tierCount = isSouth ? 7 : 5;
  const northLength = north.lengths[NORTH_FRONT.length - 1];
  // Sequence read across the field-facing winter photograph, from the hall to the far goal.
  // Terrace, width, height, patina, sideways lean and silhouette for each recognisable stone.
  const northUprights = [
    [0.15, 2, 1.24, 3.02, '#8f918b', 0.12, 'blade'],
    [0.22, 3, 1.85, 4.16, '#606c73', -0.1, 'shoulder'],
    [0.248, 3, 1.08, 4.85, '#737e83', -0.035, 'blade'],
    [0.281, 2, 0.93, 3.68, '#d1c5a6', 0.08, 'blade'],
    [0.34, 4, 1.83, 4.35, '#696d70', 0.035, 'shoulder'],
    [0.375, 1, 1.06, 2.61, '#719289', -0.015, 'pillar'],
    [0.425, 2, 0.94, 3.79, '#aca99c', -0.16, 'blade'],
    [0.49, 1, 1.36, 4.12, '#c0bdad', -0.09, 'pillar'],
    [0.538, 4, 2.02, 4.64, '#8a9193', -0.04, 'shoulder'],
    [0.585, 2, 1.21, 4.63, '#bcbdb8', 0.09, 'blade'],
    [0.688, 3, 1.28, 5.63, '#d0cfc5', 0.065, 'pillar'],
    [0.712, 3, 0.92, 5.15, '#acb3ad', 0.11, 'blade'],
    [0.768, 4, 1.43, 4.81, '#737878', -0.09, 'shoulder'],
    [0.82, 2, 1.12, 3.56, '#c2bfb0', -0.14, 'blade'],
    [0.9, 4, 1.55, 3.46, '#8b8984', 0.075, 'pillar'],
  ];
  const step = isSouth ? 1.62 : 2.05;
  const edge = (s, t) => {
    if (!t) return 0;
    if (isSouth) return (t - 0.48) * step;
    return (t - 0.48) * step * (0.97 + 0.14 * Math.sin(s * 0.077)) + 0.31 * Math.sin(s * 0.17 + t * 0.26);
  };
  const weight = (s) => (isSouth ? Math.min(1, 0.3 + Math.min(s, line.length - s) / 24) : 0.8);
  function top(s, t) {
    const front = line.at(s),
      p = line.at(s, edge(s, t));
    const emphasis = isSouth ? Math.exp(-((s - heroS) ** 2) / 540) : 0;
    const northCrest = isSouth ? 0 : Math.sin(Math.PI * THREE.MathUtils.clamp((s/northLength-.10)/.89,0,1));
    const rise = (isSouth ? 1.07 + .29 * emphasis : .81 + .63 * northCrest) * weight(s);
    return (
      Math.max(H(p.x, p.z) + 0.1, H(front.x, front.z) + t * rise + 0.53 * emphasis * Math.max(0, t - 4) ** 1.25) +
      (t ? 0.1 * Math.sin(s * 0.22 + t * 0.46) : 0)
    );
  }
  const blocks = [[], [], []],
    bushes = [];
  const add = (p, y, w, h, d, col) => blocks[Math.floor(rand() * blocks.length)].push([p.x, y, p.z, w, h, d, p.yaw + (rand() - 0.5) * 0.12, col]);
  // Closed continuous terraces pass through every surveyed bend and every junction, including on mobile.
  const marks = [...line.lengths];
  for (let s = 1.7; s < line.length; s += 1.7) marks.push(s);
  marks.sort((a, b) => a - b);
  const pos = [],
    uv = [],
    index = [];
  const vertex = (p, y, s, d) => {
    pos.push(p.x, y, p.z);
    uv.push(s * 0.36, d * 0.46);
  };
  for (let t = 1; t <= tierCount; t++) {
    const start = pos.length / 3;
    for (const s of marks) {
      const d = edge(s, t),
        face = line.at(s, d),
        next = line.at(s, edge(s,t+1) + 0.1);
      const y = top(s, t),
        low = top(s, t - 1);
      vertex(face, Math.min(low - 0.44, y - 0.22), s, 0);
      vertex(face, y - 0.05, s, Math.max(0.35, y - low));
      vertex(next, Math.max(y - 0.12, H(next.x, next.z) - 0.04), s, Math.max(0.35, y - low) + step);
    }
    for (let j = 0; j < marks.length - 1; j++)
      for (let k = 0; k < 2; k++) {
        const i = start + j * 3 + k;
        index.push(i, i + 3, i + 1, i + 1, i + 3, i + 4);
      }
    for (let s = 0; s < line.length; ) {
      const span = Math.min(isSouth ? 1.5 + rand()*2.25 : 2.2 + rand()*2.7, line.length - s),
        mid = s + span / 2,
        d = edge(mid, t);
      const p = line.at(mid, d - 0.1),
        hi = top(mid, t),
        lo = top(mid, t - 1) - 0.18;
      add(p, Math.min(lo, hi - 0.5), span * 1.04, Math.max(0.55, hi - lo + 0.13), 1.0 + rand() * 0.53, bedding[Math.floor(rand() * bedding.length)]);
      const inPortrait = isSouth
        ? (Math.abs(mid-eagleStation)<2.4 && t<=3) || portraits.some(([, u, level, , w]) => Math.abs(heroS - mid - u) < w * 0.6 + 1.25 && t <= level + 1)
        : northUprights.some(([f, level]) => Math.abs(northLength * f - mid) < 2.0 && Math.abs(level - t) <= 1);
      const spacing = quality === 'low' ? 0.48 : 0.64;
      if (!inPortrait && rand() < spacing && (t > 1 || rand() < 0.24)) {
        const b = line.at(mid, d + 0.39 + rand() * 0.28);
        const upright = t > 2 && rand() < (isSouth ? .58 : .19);
        const h = upright ? 1.3 + rand() * (t > 4 ? 2.7 : 1.45) : 0.5 + rand() * 1.05;
        add(
          b,
          hi - 0.13,
          upright ? 0.62 + rand() * 0.83 : 1.3 + rand() * 1.4,
          h,
          0.72 + rand() * 0.83,
          standing[Math.floor(rand() * standing.length)],
        );
      }
      if (!inPortrait && rand() < 0.31) {
        const b = line.at(mid - 0.64, d + 0.55),
          r = 0.36 + rand() * 0.37;
        bushes.push([b.x, hi + r * 0.45, b.z, r * 1.24, r * 0.74, r, rand() * 6, rand() < 0.5 ? '#435d3b' : '#516846']);
      }
      s += span;
    }
  }
  if (isSouth) {
    // The partly occluded upper-row uprights are individually placed from the daytime front elevation.
    // Horizontal offsets are relative to the inscription, base tier, width, height and lean follow.
    const upper = [
      [-16.7, 4, 1.2, 2.4, -0.12],
      [-14.8, 5, 0.84, 3.2, 0.09],
      [-12.7, 5, 0.98, 2.7, -0.05],
      [-10.4, 6, 0.8, 2.8, 0.12],
      [-8.5, 5, 1.0, 2.8, -0.08],
      [-7.4, 6, 0.57, 3.6, -0.06],
      [-6.1, 6, 0.91, 2.6, 0.11],
      [-4.6, 6, 0.75, 3.25, -0.14],
      [-3.75, 5, 1.17, 2.3, 0.15],
      [-2.6, 6, 0.78, 4.05, -0.08],
      [-1.75, 6, 0.55, 2.8, 0.08],
      [1.92, 6, 0.68, 3.8, -0.11],
      [3.15, 6, 0.85, 2.6, 0.14],
      [4.1, 6, 0.72, 3.3, -0.03],
      [5.05, 6, 0.51, 3.65, 0.07],
      [6.25, 6, 0.76, 3.4, 0.08],
      [7.8, 5, 0.91, 2.8, -0.1],
      [9.7, 5, 0.99, 3.35, 0.09],
      [11.3, 6, 0.61, 2.7, -0.1],
      [13.05, 4, 1.15, 2.85, 0.14],
      [15.5, 5, 0.82, 3.0, -0.04],
      [17.6, 4, 1.05, 3.3, -0.12],
      [20.7, 4, 1.17, 2.4, 0.11],
    ];
    upper.forEach(([u, t, w, h, tilt], i) => {
      const s = heroS - u,
        p = line.at(s, edge(s, t) + 0.24);
      blocks[i % 3].push([p.x, top(s, t) - 0.12, p.z, w, h, 0.64 + rand() * 0.35, p.yaw + rand() * 0.38, standing[i % standing.length], tilt]);
    });
  }
  if (!isSouth) {
    const silhouettes = { blade: [], pillar: [], shoulder: [] };
    for (const [f, level, w, h, tint, lean, shape] of northUprights) {
      const s = f * northLength,
        p = line.at(s, edge(s, level) + 0.54);
      silhouettes[shape].push([p.x, top(s, level) - 0.12, p.z, w, h, w * 0.68, p.yaw + 0.16, tint, lean]);
    }
    for (const [shape, placements] of Object.entries(silhouettes)) {
      const geo = splitGranite(shape === 'blade' ? 221 : shape === 'pillar' ? 613 : 880),
        pp = geo.attributes.position;
      for (let i = 0; i < pp.count; i++) {
        const x = pp.getX(i),
          y = pp.getY(i),
          z = pp.getZ(i),
          upper = THREE.MathUtils.smoothstep(y, 0.47, 1);
        const taper = shape === 'blade' ? 0.73 : shape === 'pillar' ? 0.19 : 0.08;
        pp.setXYZ(
          i,
          x * (1 - taper * upper) + (shape === 'pillar' ? 0.105 * Math.sin(y * 5.3) : 0.13 * upper),
          y + (shape === 'shoulder' ? -0.24 * Math.max(-x, 0) * upper : 0.08 * x * upper),
          z * (1 - 0.29 * upper),
        );
      }
      geo.computeVertexNormals();
      batch(scene, geo, gardenGranite(), placements, '북편 형상석 ' + shape);
    }
    // Broad weathered rocks break the bottom course between the upright stones.
    for (const [f, w, h, d, color] of [
      [0.23, 4.32, 1.04, 2.27, '#8a8073'],
      [0.454, 3.25, 1.37, 1.62, '#d0c7ae'],
      [0.605, 4.75, 2.1, 2.45, '#b9aa90'],
      [0.79, 3.19, 1.24, 1.76, '#868c86'],
    ]) {
      const s = f * northLength,
        p = line.at(s, -0.32);
      blocks[2].push([p.x, top(s, 0) - 0.16, p.z, w, h, d, p.yaw + 0.29, color, -0.035]);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const core = mesh(geo, isSouth ? granite().clone() : gardenGranite().clone());
  core.material.color.set('#797a72');
  core.name = isSouth ? '야심작 연속 석축' : '북편돌조경·성령폭포 연속 석축';
  scene.add(core);
  blocks.forEach((list, i) => batch(scene, splitGranite(303 + i * 37), isSouth ? granite() : gardenGranite(), list, '화강석 돌결'));
  batch(scene, new THREE.IcosahedronGeometry(1, 1), lam('#ffffff'), bushes, '석축 사이 회양목');
  for (let s = 1.0; s < line.length; s += 2.1) {
    const p = line.at(s, 0.9);
    addCollider(p.x, p.z, 1.16);
  }
  return { at: (s, t, extra = 0) => line.at(s, edge(s, t) + extra), top };
}

export function buildYasim(scene, quality, pine) {
  const wall = makeWall(scene, south, true, quality);
  // Guide marker 3 is the perched stone in the south wall. Festival 21 is the separate
  // dark, perforated specimen across the field by the memorial.
  const level = wall.top(eagleStation, 2),
    front = wall.at(eagleStation, 2);
  const outline = [
    [-1.12, 0.0],
    [-1.3, 0.28],
    [-0.98, 0.81],
    [-0.61, 1.63],
    [-0.51, 2.12],
    [-0.16, 2.7],
    [0.28, 2.85],
    [0.61, 2.72],
    [0.68, 2.51],
    [1.05, 2.37],
    [1.12, 2.12],
    [0.75, 2.23],
    [0.58, 2.13],
    [0.55, 1.65],
    [0.81, 1.22],
    [0.77, 0.69],
    [0.55, 0.19],
    [0.18, 0.01],
  ];
  const profile = new THREE.Shape(outline.map((v) => new THREE.Vector2(...v)));
  const eagleGeo = new THREE.ExtrudeGeometry(profile, {
    depth: 0.84,
    bevelEnabled: true,
    bevelThickness: 0.17,
    bevelSize: 0.12,
    bevelSegments: 2,
  });
  eagleGeo.translate(0, 0, -0.42);
  const eagleRock = mesh(eagleGeo, gardenGranite().clone());
  eagleRock.material.color.set('#8e9187');
  eagleRock.rotation.y = front.yaw;
  eagleRock.position.set(eagle.x, level - 0.2, eagle.z);
  eagleRock.name = eagle.name;
  scene.add(eagleRock);
  for (const [id, u, t, h, w] of portraits) {
    const s = heroS - u,
      p = wall.at(s, t, t ? 0.1 : -0.83);
    const y = wall.top(s, t) - 0.03;
    const proxy = mesh(splitGranite(382 + t), lam(id === 'ys-life' ? '#e0d4b6' : '#898a87'));
    proxy.scale.set(w, h, Math.min(w, h) * 0.46);
    proxy.rotation.y = p.yaw;
    proxy.position.set(p.x, y, p.z);
    proxy.userData.proxy = true;
    scene.add(proxy);
    buildRelief(scene, id, {
      ...p,
      y,
      height: h,
      width: w,
      sink: 0.03,
      depth: Math.min(w, h) * 0.29,
      back: 1.26,
      grid: id === 'ys-twin' || id === 'ys-life' ? 84 : 56,
      stoneSurface: true,
      contours: id === 'ys-twin' ? twinContours : null,
      light: id === 'ys-twin' ? 0.88 : id === 'ys-life' ? 0.65 : 0.43,
      nightWash: id === 'ys-life' ? 1.1 : 0.5,
      onReady: () => {
        proxy.visible = false;
      },
    });
    if (t === 0) addCollider(p.x, p.z, w * 0.32);
  }
  const shrubs = [
    [-15, 1, 1.16],
    [-6.2, 2, 0.94],
    [-7.8, 5, 0.73],
    [3.5, 6, 0.67],
    [9.4, 4, 0.7],
    [19.4, 3, 1.17],
    [-23.4, 4, 0.95],
  ];
  shrubs.forEach(([u, t, scale], i) => {
    const s = heroS - u,
      p = wall.at(s, t, 0.72),
      tree = pine(861 + i, scale, true);
    tree.position.set(p.x, wall.top(s, t) - 0.12, p.z);
    tree.rotation.y = p.yaw + i * 0.83;
    scene.add(tree);
  });
  // Mature pines rise behind the top stones. Leave the central slot between
  // the pale pair free, so the gap reads against the shaded forest.
  for (const [u, depth, size] of [[-19,9.5,1.54],[-11,14.7,1.82],[-4.3,12.4,1.61],[8,13,1.73],[16.7,9.7,1.61]]) {
    const p = wall.at(heroS-u, 7, depth), tree = pine(920 + Math.round(u*3), size, true);
    tree.position.set(p.x,H(p.x,p.z)-.10,p.z);
    tree.rotation.y = p.yaw + u*.33;
    scene.add(tree);
  }
  const elephant = new THREE.Group(),
    ivory = lam('#d6d7cf');
  function oval(x, y, z, sx, sy, sz) {
    const part = mesh(new THREE.SphereGeometry(1, 12, 8), ivory);
    part.position.set(x, y, z);
    part.scale.set(sx, sy, sz);
    elephant.add(part);
  }
  oval(0, 0.86, 0, 0.71, 0.51, 0.36);
  oval(-0.58, 1.08, 0, 0.37, 0.36, 0.3);
  for (const sign of [-1, 1]) {
    oval(-0.4, 1.1, 0.26 * sign, 0.22, 0.31, 0.12);
    for (const x of [-0.46, 0.46]) elephant.add(cyl(0.13, 0.14, 0.7, 8, ivory, x, 0.36, 0.22 * sign));
  }
  const trunk = new THREE.CatmullRomCurve3(
    [
      [-0.82, 1.08, 0],
      [-0.93, 0.69, 0.035],
      [-1.1, 0.41, 0.06],
      [-1.22, 0.51, 0.07],
    ].map((p) => new THREE.Vector3(...p)),
  );
  elephant.add(mesh(new THREE.TubeGeometry(trunk, 9, 0.086, 7, false), ivory));
  const ep = wall.at(heroS + 0.75, 0, -1.12);
  elephant.position.set(ep.x, H(ep.x, ep.z), ep.z);
  elephant.rotation.y = ep.yaw;
  scene.add(elephant);

  const pots = [],
    flowers = [],
    rand = rng(517);
  for (let i = 0; i < 43; i++) {
    const s = heroS - 20 + i * 0.96,
      t = i % 5 === 0 ? 2 : i % 3 === 0 ? 1 : 0,
      p = wall.at(s, t, t ? 0.31 : -0.95);
    const y = wall.top(s, t), tint = i % 3 ? '#90468e' : '#e5bf39';
    pots.push([p.x, y + 0.17, p.z, 1, 1, 1, p.yaw, '#e4e1d9']);
    for (let j = 0; j < 13; j++) {
      const a = rand() * 6.28,
        r = rand() * 0.235;
      flowers.push([p.x + Math.cos(a) * r, y + 0.37 + 0.17 * (1 - r / 0.235), p.z + Math.sin(a) * r, 1, 1, 1, 0, tint]);
    }
  }
  batch(scene, new THREE.CylinderGeometry(0.17, 0.115, 0.32, 8), lam('#fff'), pots, '국화 분');
  batch(scene, new THREE.IcosahedronGeometry(0.061, 0), lam('#fff'), flowers, '국화 꽃송이');
  // Small warm wire figures at the foot of the rock garden, visible in the night close-up.
  const wire = [];
  const hare = [
    [-0.64, 0.13],
    [-0.48, 0.41],
    [-0.34, 0.44],
    [-0.22, 0.3],
    [0.08, 0.31],
    [0.33, 0.56],
    [0.26, 0.93],
    [0.34, 0.95],
    [0.47, 0.64],
    [0.6, 0.67],
    [0.68, 0.6],
    [0.58, 0.48],
    [0.44, 0.41],
    [0.38, 0.13],
    [0.21, 0.13],
    [0.02, 0.24],
    [-0.2, 0.12],
    [-0.64, 0.13],
  ];
  const deer = [
    [-0.78, 0.66],
    [-0.57, 0.51],
    [-0.52, 0.15],
    [-0.43, 0.14],
    [-0.36, 0.5],
    [-0.11, 0.49],
    [0.2, 0.57],
    [0.34, 0.18],
    [0.43, 0.15],
    [0.39, 0.62],
    [0.55, 0.85],
    [0.79, 0.93],
    [0.81, 1.04],
    [0.57, 1.05],
    [0.48, 1.19],
    [0.44, 1.09],
    [0.36, 1.24],
    [0.4, 0.94],
    [0.2, 0.78],
    [-0.11, 0.79],
    [-0.47, 0.75],
    [-0.66, 0.77],
    [-0.78, 0.66],
  ];
  [
    [-9, 2, hare],
    [-4.3, 2, deer],
    [2.8, 2, deer],
    [7.4, 2, hare],
    [11.4, 1, deer],
  ].forEach(([u, t, shape], i) => {
    for (let k = 1; k < shape.length; k++)
      for (const [du, dy] of [shape[k - 1], shape[k]]) {
        const s = heroS - u - du * (i % 2 ? 1 : -1),
          p = wall.at(s, t, -0.57);
        wire.push(p.x, wall.top(heroS - u, t) + dy, p.z);
      }
  });
  const wires = new THREE.BufferGeometry();
  wires.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
  const lit = new THREE.ShaderMaterial({
    uniforms: { on: night },
    transparent: true,
    depthWrite: false,
    vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform float on;void main(){gl_FragColor=vec4(1.,.82,.58,smoothstep(.28,.88,on));}',
  });
  scene.add(new THREE.LineSegments(wires, lit));
  const mast = wall.at(heroS + 19, 7, 0.3),
    y = wall.top(heroS + 19, 7),
    pole = new THREE.Group();
  pole.add(cyl(0.1, 0.18, 7.4, 8, lam('#969b99'), 0, 3.7, 0));
  pole.add(cyl(0.86, 0.84, 0.16, 12, lam('#6c716d'), 0, 7.4, 0));
  const floodLamp = glowMat('#ffecd2', '#c4c7bb');
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5;
    pole.add(box(0.25, 0.27, 0.21, floodLamp, 0.81 * Math.cos(a), 7.63, 0.81 * Math.sin(a)));
  }
  pole.position.set(mast.x, y, mast.z);
  scene.add(pole);
}
export function buildNorthWall(scene, quality, makePine) {
  const wall = makeWall(scene, north, false, quality);
  const length = north.lengths[NORTH_FRONT.length - 1];
  for (const [f, t, scale] of [
    [0.26, 4, 0.82],
    [0.36, 2, 1.02],
    [0.47, 4, 1.31],
    [0.55, 2, 1.12],
    [0.745, 2, 1.47],
    [0.875, 1, 1.21], [0.94, 3, .84],
  ]) {
    const s = length * f,
      p = wall.at(s, t, 0.65),
      tree = makePine(Math.round(6210 + f * 980), scale);
    tree.position.set(p.x, wall.top(s, t) - 0.14, p.z);
    tree.rotation.y = p.yaw + f * 9;
    scene.add(tree);
  }
  return (fraction, offset) => {
    const p = north.at(fraction * length, offset);
    return [p.x, p.z];
  };
}
