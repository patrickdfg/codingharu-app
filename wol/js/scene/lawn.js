// 잔디 골짜기 중앙의 흰 대리석 보도와 그 양옆의 수석. 텍스처 UV는 사진 원본에 대응한다.
import * as THREE from 'three';
import { LAWN_PAIR, LAWN_WALK, MARBLE_WIDTH } from '../aerial.js';
import { terrainHeight as H, addCollider, rng, lawnEdge, pathDistance } from '../map.js';

function marbleWalk(scene) {
  const points = LAWN_WALK,
    left = [],
    right = [],
    distance = [0];
  for (let i = 0; i < points.length; i++) {
    const [x, z] = points[i],
      a = points[Math.max(0, i - 1)],
      b = points[Math.min(points.length - 1, i + 1)];
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      scale = (MARBLE_WIDTH * 0.5) / Math.hypot(dx, dz);
    left.push([x - dz * scale, z + dx * scale]);
    right.push([x + dz * scale, z - dx * scale]);
    if (i) distance.push(distance[i - 1] + Math.hypot(x - a[0], z - a[1]));
  }
  const pos = [],
    uv = [],
    idx = [];
  for (let i = 0; i < points.length - 1; i++) {
    const span = distance[i + 1] - distance[i],
      steps = Math.ceil(span / 0.7);
    for (let j = 0; j <= steps; j++) {
      if (i && j === 0) continue;
      const f = j / steps,
        base = pos.length / 3;
      for (const [k, side] of [left, right].entries()) {
        const x = THREE.MathUtils.lerp(side[i][0], side[i + 1][0], f),
          z = THREE.MathUtils.lerp(side[i][1], side[i + 1][1], f);
        pos.push(x, H(x, z) + 0.08, z);
        uv.push(k, distance[i] + span * f);
      }
      if (base) idx.push(base - 2, base, base - 1, base - 1, base, base + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    color: '#dadbd4',
    side: THREE.DoubleSide,
    roughness: 0.84,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec2 vStoneWalk;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vStoneWalk=uv;');
    sh.fragmentShader =
      'varying vec2 vStoneWalk;\n' +
      sh.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      vec2 p=vStoneWalk;
      float vein=sin(p.x*11.+p.y*2.+sin(p.y*4.+p.x*17.));
      float grout=min(abs(fract(p.y/1.42)-.5)*1.42,min(p.x,1.-p.x)*2.2);
      float grain=fract(sin(dot(floor(p*vec2(137.,73.)),vec2(.217,6.19)))*4375.);
      diffuseColor.rgb*=mix(.59,.96+.04*grain-.048*pow(abs(vein),13.),smoothstep(.009,.024+fwidth(grout),grout));`,
      );
  };
  const walk = new THREE.Mesh(g, mat);
  walk.name = '잔디밭 대리석 길';
  walk.receiveShadow = true;
  walk.userData.noMerge = true;
  scene.add(walk);
}

// The source is oblique aerial photography. Map its stone pixels onto a raised, walk-around solid.
// Outline and fracture ridges are traced on a 640×480 reference of the 1600×1200 source.
const outline = [
  [181, 229],
  [204, 208],
  [234, 191],
  [260, 180],
  [278, 173],
  [301, 179],
  [317, 174],
  [339, 180],
  [357, 164],
  [368, 140],
  [356, 132],
  [356, 98],
  [349, 71],
  [350, 46],
  [374, 45],
  [397, 51],
  [419, 68],
  [405, 77],
  [393, 80],
  [389, 96],
  [393, 130],
  [389, 146],
  [397, 182],
  [405, 219],
  [401, 235],
  [417, 230],
  [426, 207],
  [446, 197],
  [457, 192],
  [474, 212],
  [486, 218],
  [489, 240],
  [512, 259],
  [515, 276],
  [536, 301],
  [549, 330],
  [550, 346],
  [568, 373],
  [575, 400],
  [582, 422],
  [565, 434],
  [551, 446],
  [530, 453],
  [514, 462],
  [477, 463],
  [450, 448],
  [439, 449],
  [426, 461],
  [405, 458],
  [391, 444],
  [381, 423],
  [357, 417],
  [337, 405],
  [321, 387],
  [307, 369],
  [301, 349],
  [287, 333],
  [272, 338],
  [261, 335],
  [242, 342],
  [211, 346],
  [186, 339],
  [170, 328],
  [174, 312],
  [179, 295],
  [176, 285],
  [173, 269],
  [180, 256],
];
const peaks = [
  [237, 250, 74, 66, 1.75],
  [309, 225, 55, 56, 1.5],
  [379, 156, 13, 79, 2.0],
  [375, 67, 31, 24, 2.6],
  [395, 331, 76, 90, 1.35],
  [464, 252, 35, 60, 1.1],
  [507, 373, 64, 75, 1.35],
];
function camelRock(scene) {
  const width = 11.0,
    depth = 7.4,
    rand = rng(954);
  const local = (u, v) => [((u - 375) / 412) * width, ((v - 254) / 418) * depth];
  const {
      camel: [cx, cz],
      yaw,
    } = LAWN_PAIR,
    cs = Math.cos(yaw),
    sn = Math.sin(yaw);
  function base(u, v) {
    const [x, z] = local(u, v);
    return H(cx + x * cs + z * sn, cz - x * sn + z * cs) - 0.16;
  }
  function height(u, v) {
    let crest = 0;
    for (const [x, z, rx, rz, h] of peaks) crest = Math.max(crest, h * Math.exp(-0.55 * (((u - x) / rx) ** 2 + ((v - z) / rz) ** 2)));
    // Roll the shoulder into the turf; the raised neck keeps its steeper fracture faces.
    let edge = Infinity;
    for (let k = 0; k < outline.length; k++) {
      const a = outline[k],
        b = outline[(k + 1) % outline.length],
        dx = b[0] - a[0],
        dz = b[1] - a[1];
      const f = THREE.MathUtils.clamp(((u - a[0]) * dx + (v - a[1]) * dz) / (dx * dx + dz * dz), 0, 1);
      edge = Math.min(edge, Math.hypot(u - a[0] - dx * f, v - a[1] - dz * f));
    }
    const exposed = 0.21 + 0.79 * THREE.MathUtils.smoothstep(edge, 0, 20);
    return base(u, v) + 0.15 + crest * exposed + 0.09 * Math.sin(u * 0.069 + v * 0.022) + 0.05 * Math.sin(v * 0.11);
  }
  const positions = [],
    uv = [],
    groups = [];
  function vertex(p, y) {
    const [x, z] = local(...p);
    positions.push(x, y, z);
    uv.push(p[0] / 640, 1 - p[1] / 480);
  }
  const rim = outline.map(([x, y]) => new THREE.Vector2(x, y));
  for (const [ia, ib, ic] of THREE.ShapeUtils.triangulateShape(rim, [])) {
    const [a, b, c] = [outline[ia], outline[ib], outline[ic]];
    const n = 7,
      point = (i, j) => [0, 1].map((k) => a[k] + ((b[k] - a[k]) * i) / n + ((c[k] - a[k]) * j) / n);
    // Every edge has the same subdivisions on both adjoining triangles.
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n - i; j++) {
        const p = point(i, j),
          q = point(i + 1, j),
          r = point(i, j + 1);
        for (const t of [p, r, q]) vertex(t, height(...t));
        if (i + j < n - 1) for (const t of [r, point(i + 1, j + 1), q]) vertex(t, height(...t));
      }
  }
  groups.push(positions.length / 3);
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i],
      b = outline[(i + 1) % outline.length];
    for (let j = 0; j < 7; j++) {
      const p = a.map((v, k) => v + ((b[k] - v) * j) / 7),
        q = a.map((v, k) => v + ((b[k] - v) * (j + 1)) / 7);
      // Independent face UVs expose rock grain down the fracture, rather than stretching a line of top pixels.
      for (const [t, v] of [
        [p, 0],
        [q, 1],
        [p, 1],
        [p, 0],
        [q, 0],
        [q, 1],
      ]) {
        const [x, z] = local(...t);
        positions.push(x, v ? height(...t) : base(...t) - 0.4, z);
        uv.push(0.34 + 0.12 * (((i % 3) + j / 7 + (t === q ? 1 / 7 : 0)) / 3), 0.32 + v * 0.16);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.addGroup(0, groups[0], 0);
  geometry.addGroup(groups[0], positions.length / 3 - groups[0], 1);
  geometry.computeVertexNormals();
  const tex = new THREE.TextureLoader().load('/wol/works/nakta-bawi-1.0864b6af.webp');
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const stone = new THREE.Mesh(geometry, [
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.94, side: THREE.DoubleSide }),
    new THREE.MeshLambertMaterial({ map: tex, color: '#a5a19c', side: THREE.DoubleSide }),
  ]);
  stone.rotation.y = yaw;
  stone.position.set(cx, 0, cz);
  stone.castShadow = stone.receiveShadow = true;
  stone.name = '낙타바위';
  scene.add(stone);
  // Follow the actual footprint. A single circle around the sculpture would close the marble path.
  for (const [u, v, r] of [
    [235, 254, 1.15],
    [306, 225, 1.1],
    [382, 78, 0.53],
    [383, 161, 0.47],
    [397, 330, 1.35],
    [479, 310, 1.05],
    [514, 403, 1.15],
  ]) {
    const [x, z] = local(u, v);
    addCollider(cx + x * cs + z * sn, cz - x * sn + z * cs, r);
  }
  // Low natural chips at the excavated back edge.
  const chips = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1), new THREE.MeshLambertMaterial({ color: '#827e73' }), 16);
  const t = new THREE.Object3D();
  for (let i = 0; i < 16; i++) {
    const x = -4.4 + i * 0.54,
      z = -3.75 - rand() * 0.45,
      wx = cx + x * cs + z * sn,
      wz = cz - x * sn + z * cs;
    t.position.set(wx, H(wx, wz) + 0.05, wz);
    t.scale.set(0.23 + rand() * 0.18, 0.15, 0.21);
    t.rotation.y = rand() * 6;
    t.updateMatrix();
    chips.setMatrixAt(i, t.matrix);
  }
  chips.computeBoundingSphere();
  scene.add(chips);
}
function grassTufts(scene, quality) {
  const pos = [],
    color = [],
    tan = new THREE.Color('#758e43'),
    light = new THREE.Color('#9baa60'),
    rand = rng(2810);
  // Short bent blades among the photographed turf. Keep the walk and the lips of both rocks clear.
  for (let i = 0; i < (quality === 'low' ? 12500 : 37000); i++) {
    const x = -312 + rand() * 147,
      z = -142 + rand() * 106;
    const edge = lawnEdge(x, z);
    if (edge > -0.7 || pathDistance(x, z) < 0.12) continue;
    const fringe = 1 - THREE.MathUtils.smoothstep(-edge, 1, 9);
    const y = H(x, z) - 0.016;
    for (let k = 0; k < 4; k++) {
      const a = rand() * Math.PI * 2,
        cx = x + (rand() - 0.5) * 0.11,
        cz = z + (rand() - 0.5) * 0.1;
      const w = 0.006 + rand() * 0.007,
        h = 0.031 + rand() * (0.025 + 0.032 * fringe);
      const dx = w * Math.cos(a),
        dz = w * Math.sin(a);
      pos.push(cx - dx, y, cz - dz, cx + dx, y, cz + dz, cx + dx + dz * 1.5, y + h, cz + dz - dx * 1.5);
      for (const c of [tan, tan, light]) color.push(c.r, c.g, c.b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  const normals = new Float32Array(pos.length);
  for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  g.computeBoundingSphere();
  const t = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  t.name = '잔디 잎';
  t.userData.noMerge = true;
  t.receiveShadow = true;
  scene.add(t);
}
export function buildLawnWalk(scene, quality) {
  marbleWalk(scene);
  camelRock(scene);
  grassTufts(scene, quality);
}

// Tightly cropped turf photographed beside Camel Rock. Mirrored edges tile without a seam.
export function grassMaterial(bankTexture) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#a1a68e';
  ctx.fillRect(0, 0, 256, 256);
  const texture = new THREE.CanvasTexture(cv);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  const image = new Image();
  image.onload = () => {
    ctx.drawImage(image, 540, 125, 184, 143, 0, 0, 128, 128);
    const pixels = ctx.getImageData(0, 0, 128, 128);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const v = Math.min(222, 57 + pixels.data[i + 1] * 0.84);
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = v;
    }
    ctx.putImageData(pixels, 0, 0);
    const rand = rng(7342);
    for (let i = 0; i < 3900; i++) {
      const x = rand() * 128,
        y = rand() * 128,
        v = rand() > 0.56 ? 225 : 64;
      ctx.strokeStyle = 'rgba(' + v + ',' + v + ',' + v + ',.50)';
      ctx.lineWidth = 0.48 + rand() * 0.65;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 0.2 + rand() * 1.8, y - 1 - rand() * 2.1);
      ctx.stroke();
    }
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
  image.src = '/wol/works/nakta-bawi-1.0864b6af.webp';
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTurf = { value: texture };
    shader.uniforms.uBankRock = { value: bankTexture };
    shader.vertexShader =
      'attribute float lawn, stoneBank; varying float vLawn; varying vec2 vGround, vBank;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLawn=lawn; vGround=position.xz; vBank=vec2(stoneBank,position.y);');
    shader.fragmentShader =
      'uniform sampler2D uTurf, uBankRock; varying vec2 vGround, vBank; varying float vLawn;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      float sandGrain=texture2D(uTurf,vGround*1.62).r;
      float mottling=texture2D(uTurf, vGround*.095).r;
      diffuseColor.rgb*=mix(.69+.38*sandGrain+.20*mottling,1.,vLawn);
      if (vBank.x>.01) {
        vec2 cut=vec2(dot(vGround,vec2(.72,.45)),vBank.y+vGround.y*.13);
        float bend=.20*sin(cut.x*1.5)+.12*sin(cut.x*3.2+cut.y*.5);
        float course=(cut.y+bend)/1.26;
        float grain=texture2D(uBankRock,cut*.74).r;
        float shoulder=abs(fract(course)-.5)*2.;
        float vertical=abs(fract(cut.x*.41+floor(course+.5)*.37+.14*sin(cut.y))-.5)*2.;
        float split=smoothstep(.02,.13+fwidth(course),min(1.-shoulder,vertical));
        vec3 face=mix(vec3(.105,.102,.084),vec3(.28,.281,.249),grain)*(.66+.34*split);
        diffuseColor.rgb=mix(diffuseColor.rgb, face, vBank.x*.91);
      }
      if(vLawn>.002){
        vec2 p=vGround;
        float turf=texture2D(uTurf,p*.41).r*.55+texture2D(uTurf,vec2(p.x+p.y,p.y-p.x)*1.6).r*.45;
        vec2 blade=p*vec2(104.,44.); blade.x+=.9*sin(blade.y*.18);
        float fleck=pow(abs(sin(blade.x)*sin(blade.y)),3.)*(1.-smoothstep(.28,1.8,length(fwidth(blade))));
        // The mowing lines follow the contours of the left bank above the white path.
        float bank=smoothstep(-82.,-60.,p.y)*smoothstep(187.,220.,-p.x);
        float contour=vBank.y*9.+.17*sin(p.x*.19);
        float mowing=.065*bank*cos(contour)*(1.-smoothstep(.3,2.,fwidth(contour)));
        diffuseColor.rgb*=mix(1.,(.27+1.38*turf+.24*fleck)*(1.+mowing),vLawn);
      }`,
      );
  };
  return mat;
}
