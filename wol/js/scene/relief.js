// 작품 모델: 실제 사진에서 오려 내어 그림체로 단순하게 만든 겉면을, 오린 모양 그대로 도톰하게 부풀린 3D 모델.
// 모양과 색은 실제와 같고, 면을 깎은 듯한 빛으로 세계의 다른 물체와 어울린다. (겉면: scripts/gen_cutouts.py)
import * as THREE from 'three';
import { CUTOUTS } from '../cutouts.js';
import { H, nightMaterials } from './kit.js';

const loader = new THREE.TextureLoader();

/** 오린 사진이 있는지 */
export function hasCutout(id) {
  return !!CUTOUTS[id];
}
/** 사진의 가로/세로 비 */
export function cutoutAspect(id) {
  const c = CUTOUTS[id];
  return c ? c.w / c.h : 1;
}

/** 알파 격자 → 도톰한 앞·뒷면 메시 */
function inflate(alpha, cols, rows, width, height, depth, back, stoneGrain = null) {
  const inside = new Uint8Array(cols * rows);
  const cover = new Uint8Array(cols * rows);
  for (let i = 0; i < cols * rows; i++) {
    inside[i] = alpha[i] > 110 ? 1 : 0;
    cover[i] = alpha[i] > 16 ? 1 : 0;
  }
  // 가장자리까지 거리 (체스판 거리 두 번 훑기)
  const BIG = 1e6;
  const dist = new Float32Array(cols * rows);
  for (let i = 0; i < cols * rows; i++) dist[i] = inside[i] ? BIG : 0;
  const at = (c, r) => (c < 0 || r < 0 || c >= cols || r >= rows ? 0 : dist[r * cols + c]);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const k = r * cols + c;
      if (!dist[k]) continue;
      dist[k] = Math.min(dist[k], at(c - 1, r) + 1, at(c, r - 1) + 1, at(c - 1, r - 1) + 1.414, at(c + 1, r - 1) + 1.414);
    }
  }
  for (let r = rows - 1; r >= 0; r--) {
    for (let c = cols - 1; c >= 0; c--) {
      const k = r * cols + c;
      if (!dist[k]) continue;
      dist[k] = Math.min(dist[k], at(c + 1, r) + 1, at(c, r + 1) + 1, at(c + 1, r + 1) + 1.414, at(c - 1, r + 1) + 1.414);
    }
  }
  let maxD = 1;
  for (let i = 0; i < dist.length; i++) maxD = Math.max(maxD, dist[i]);
  // 꼭짓점 (cols+1)×(rows+1): 둘레 칸 중 하나라도 덮이면 쓰고, 깊이는 둘레 칸 평균
  const vid = new Int32Array((cols + 1) * (rows + 1)).fill(-1);
  const pos = [];
  const uv = [];
  const depthAt = [];
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      let used = false;
      let sum = 0;
      let n = 0;
      let edge = false;
      for (const [dc, dr] of [
        [-1, -1],
        [0, -1],
        [-1, 0],
        [0, 0],
      ]) {
        const cc = c + dc;
        const rr = r + dr;
        if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) {
          edge = true;
          continue;
        }
        const k = rr * cols + cc;
        if (cover[k]) used = true;
        if (!inside[k]) edge = true;
        sum += dist[k];
        n++;
      }
      if (!used) continue;
      const t = edge ? 0 : Math.min(1, sum / n / maxD);
      // 둥근 베개 모양
      const f = Math.sqrt(1 - (1 - t) * (1 - t));
      vid[r * (cols + 1) + c] = pos.length / 3;
      pos.push((c / cols - 0.5) * width, (1 - r / rows) * height, 0);
      uv.push(c / cols, 1 - r / rows);
      // Weathered stone has broad ridges and clefts across its face. Keep the
      // measured alpha silhouette, including through-holes and shallow horns.
      let profile=f;
      if(stoneGrain && !edge) {
        const ix=Math.min(cols-1,c), iy=Math.min(rows-1,r), k=(iy*cols+ix)*4;
        const lum=(stoneGrain[k]*.26+stoneGrain[k+1]*.59+stoneGrain[k+2]*.15)/255;
        profile *= .84 + .20*lum + .06*Math.sin(ix*.21 + iy*.33 + 1.5*lum);
      }
      depthAt.push(profile);
    }
  }
  const nv = pos.length / 3;
  const P = new Float32Array(nv * 6);
  const U = new Float32Array(nv * 4);
  for (let i = 0; i < nv; i++) {
    P.set([pos[i * 3], pos[i * 3 + 1], depthAt[i] * depth], i * 3);
    P.set([pos[i * 3], pos[i * 3 + 1], -depthAt[i] * depth * back], (nv + i) * 3);
    U.set([uv[i * 2], uv[i * 2 + 1]], i * 2);
    U.set([uv[i * 2], uv[i * 2 + 1]], (nv + i) * 2);
  }
  const idx = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!cover[r * cols + c]) continue;
      const a = vid[r * (cols + 1) + c];
      const b = vid[r * (cols + 1) + c + 1];
      const d = vid[(r + 1) * (cols + 1) + c];
      const e = vid[(r + 1) * (cols + 1) + c + 1];
      if (a < 0 || b < 0 || d < 0 || e < 0) continue;
      idx.push(a, d, b, b, d, e); // 앞면 (+z 에서 보면 반시계)
      idx.push(nv + a, nv + b, nv + d, nv + b, nv + e, nv + d); // 뒷면
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/**
 * 사진 부조 모델 하나 놓기. 사진을 다 받으면 만들어지고 onReady 가 불린다 (그 전까지는 대신 쓸 모델을 보여 두면 된다).
 * @param {object} o
 *   x, z: 바닥 가운데 / yaw: 정면(+z)이 볼 방향 / height: 높이(m) / width: 가로(m, 없으면 사진 비율)
 *   depth: 앞쪽 두께(m) / back: 뒤쪽 두께 비율 / y: 바닥 높이 (없으면 지형) / sink: 땅에 묻을 깊이
 */
export function buildRelief(scene, id, { x, z, yaw = 0, height, width = null, depth = null, back = 0.8, y = null, sink = 0.15, grid = 40, stoneSurface = false, contours = null, light = 0.12, nightWash = 0, conformToGround = false, onReady = null }) {
  const c = CUTOUTS[id];
  if (!c) return null;
  const aspect = c.w / c.h;
  const w = width ?? height * aspect;
  const dep = depth ?? Math.min(w, height) * 0.32;
  const group = new THREE.Group();
  group.position.set(x, (y ?? H(x, z)) - sink, z);
  group.rotation.y = yaw;
  group.userData.relief = id;
  group.userData.height = height;
  group.userData.radius = Math.hypot(w, height, 2 * dep) / 2;
  scene.add(group);
  loader.load('/wol/works/' + c.f, (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.generateMipmaps = true;
    const img = tex.image;
    const cols = aspect >= 1 ? grid : Math.max(8, Math.round(grid * aspect));
    const rows = aspect >= 1 ? Math.max(8, Math.round(grid / aspect)) : grid;
    const cv = document.createElement('canvas');
    cv.width = cols;
    cv.height = rows;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, cols, rows);
    if (contours) {
      // Isolate adjoining stones when the original cutout also contains the trees in the cleft.
      ctx.globalCompositeOperation = 'destination-in';
      ctx.beginPath();
      for (const loop of contours) {
        loop.forEach(([u, v], i) => i ? ctx.lineTo(u * cols, v * rows) : ctx.moveTo(u * cols, v * rows));
        ctx.closePath();
      }
      ctx.fill();
    }
    const data = ctx.getImageData(0, 0, cols, rows).data;
    const alpha = new Uint8Array(cols * rows);
    for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3];
    const geo = inflate(alpha, cols, rows, w, height, dep, back, stoneSurface ? data : null);
    if (conformToGround) {
      const plane = geo.attributes.position, center = H(x,z), cos = Math.cos(yaw), sin = Math.sin(yaw);
      for(let i=0;i<plane.count;i++) {
        const u=plane.getX(i),v=plane.getZ(i),py=plane.getY(i);
        const dy=H(x+u*cos+v*sin,z-u*sin+v*cos)-center;
        plane.setY(i,py+dy*(1-THREE.MathUtils.smoothstep(py/height,0,1)));
      }
      geo.computeVertexNormals();geo.computeBoundingSphere();
    }
    // 다른 물체처럼 면을 깎은 듯한 빛 (flatShading) → 세계의 그림체와 어울림
    const mat = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, flatShading: true, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: light });
    if (nightWash) { mat.userData.dayIntensity = light; mat.userData.nightWash = nightWash; nightMaterials.push(mat); }
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    m.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5 });
    group.add(m);
    if (onReady) onReady(group);
  });
  return group;
}

/** 오린 사진을 평평한 판(받침돌 겉면 등)에 쓸 재질 */
export function cutoutMaterial(id, opts = {}) {
  const c = CUTOUTS[id];
  if (!c) return null;
  const tex = loader.load('/wol/works/' + c.f);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return new THREE.MeshLambertMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.18, ...opts });
}
