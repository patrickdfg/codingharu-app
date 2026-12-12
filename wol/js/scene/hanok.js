// 한국 전통 건축 부품: 청기와 지붕(기와 결·용마루·추녀마루·처마 들림), 서까래, 단청, 창살, 돌난간,
// 그리고 이것들로 지은 2층 기와집과 팔각정
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mesh, box, lam, canvasTex, faders, nightMaterials, GRANITE, WHITE, RED_WOOD, WOOD_DARK } from './kit.js';

// ───────────────────────── 텍스처 ─────────────────────────
const TILES = new Map();
/** 청기와: 볼록한 수키와 줄과 오목한 암키와 골이 번갈아, 기와 마디마다 그늘 */
export function tileTextures(base = '#2b7f88') {
  if (TILES.has(base)) return TILES.get(base);
  const c = new THREE.Color(base);
  const hsl = {};
  c.getHSL(hsl);
  const shade = (dl) => `hsl(${hsl.h * 360}, ${hsl.s * 100}%, ${Math.max(0, Math.min(100, (hsl.l + dl) * 100))}%)`;
  const draw = (ctx, w, h, bump) => {
    const cols = 8;
    const cw = w / cols;
    const rows = 6;
    const rh = h / rows;
    ctx.fillStyle = bump ? '#202020' : shade(-0.09);
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < cols; i++) {
      const x = i * cw;
      // 암키와(골): 가운데가 오목
      const g = ctx.createLinearGradient(x, 0, x + cw, 0);
      g.addColorStop(0, bump ? '#555' : shade(-0.03));
      g.addColorStop(0.5, bump ? '#222' : shade(-0.12));
      g.addColorStop(1, bump ? '#555' : shade(-0.03));
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, cw, h);
      // 수키와(둥근 기와 줄)
      const r = cw * 0.22;
      const g2 = ctx.createLinearGradient(x - r, 0, x + r, 0);
      g2.addColorStop(0, bump ? '#666' : shade(-0.05));
      g2.addColorStop(0.45, bump ? '#fff' : shade(0.12));
      g2.addColorStop(1, bump ? '#777' : shade(-0.06));
      ctx.fillStyle = g2;
      ctx.fillRect(x - r, 0, r * 2, h);
      if (i === 0) ctx.fillRect(w - r, 0, r * 2, h);
    }
    // 기와 마디 (아래쪽이 겹쳐 그늘)
    for (let j = 0; j < rows; j++) {
      const y = j * rh;
      const g3 = ctx.createLinearGradient(0, y, 0, y + rh);
      g3.addColorStop(0, 'rgba(255,255,255,0.10)');
      g3.addColorStop(0.85, 'rgba(0,0,0,0)');
      g3.addColorStop(1, bump ? 'rgba(0,0,0,0.6)' : 'rgba(0,0,0,0.28)');
      ctx.fillStyle = g3;
      ctx.fillRect(0, y, w, rh);
    }
  };
  const map = canvasTex(256, 256, (ctx, w, h) => draw(ctx, w, h, false));
  const bump = canvasTex(256, 256, (ctx, w, h) => draw(ctx, w, h, true), { srgb: false });
  const out = { map, bump, base };
  TILES.set(base, out);
  return out;
}

let DANCHEONG = null;
let DANCHEONG_MAT = null;
/** 단청: 초록 바탕에 붉은·흰·노랑 무늬 띠 */
export function dancheongTexture() {
  if (DANCHEONG) return DANCHEONG;
  DANCHEONG = canvasTex(256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#2f7a5c';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1f4f7a';
    ctx.fillRect(0, 0, w, 6);
    ctx.fillRect(0, h - 6, w, 6);
    for (let x = 0; x < w; x += 64) {
      ctx.fillStyle = '#f2ede0';
      ctx.fillRect(x + 6, 12, 52, 40);
      ctx.fillStyle = '#b53a2c';
      ctx.fillRect(x + 10, 16, 44, 32);
      ctx.fillStyle = '#e9b949';
      ctx.beginPath();
      ctx.arc(x + 32, 32, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2f7a5c';
      ctx.beginPath();
      ctx.arc(x + 32, 32, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f2ede0';
      ctx.lineWidth = 2;
      for (const dx of [16, 48]) {
        ctx.beginPath();
        ctx.moveTo(x + dx, 18);
        ctx.lineTo(x + dx, 46);
        ctx.stroke();
      }
    }
  });
  return DANCHEONG;
}

let LATTICE = null;
/** 띠살 창: 붉은 나무틀에 한지, 밤에는 은은히 빛남 */
const WALL_TEX = new Map();
/**
 * 벽 재질
 *   lattice: 붉은 나무틀 + 띠살 창호 / orange: 주황빛 나무 벽과 창 (하나님 전·생가터기념관 2층)
 *   plaster: 흰 회벽 + 갈색 나무틀 (청기와집) / glass: 회색 돌기둥 사이 청록 유리 (기념관·하나님 전 1층)
 */
export function latticeMaterial(repeatX = 1, repeatY = 1, style = 'lattice') {
  if (!WALL_TEX.has(style)) {
    WALL_TEX.set(
      style,
      canvasTex(128, 128, (ctx) => {
        if (style === 'plaster') {
          ctx.fillStyle = '#7a5434';
          ctx.fillRect(0, 0, 128, 128);
          ctx.fillStyle = '#f2efe6';
          ctx.fillRect(8, 8, 50, 112);
          ctx.fillStyle = '#c99a63';
          ctx.fillRect(70, 14, 50, 100);
          ctx.strokeStyle = '#7a5434';
          ctx.lineWidth = 2;
          for (let k = 1; k < 5; k++) {
            ctx.beginPath();
            ctx.moveTo(70 + k * 10, 14);
            ctx.lineTo(70 + k * 10, 114);
            ctx.stroke();
          }
          return;
        }
        if (style === 'glass') {
          ctx.fillStyle = '#9a9c9c';
          ctx.fillRect(0, 0, 128, 128);
          ctx.fillStyle = '#3f9e9c';
          ctx.fillRect(14, 12, 100, 112);
          ctx.fillStyle = 'rgba(255,255,255,0.25)';
          for (let x = 18; x < 112; x += 9) ctx.fillRect(x, 12, 3, 112);
          return;
        }
        const frame = style === 'orange' ? '#b8632c' : '#8f3f28';
        const paper = style === 'orange' ? '#e9c89a' : '#f1e7d0';
        const bar = style === 'orange' ? '#a8592a' : '#9a5a36';
        ctx.fillStyle = frame;
        ctx.fillRect(0, 0, 128, 128);
        for (const x of [8, 68]) {
          ctx.fillStyle = paper;
          ctx.fillRect(x, 10, 52, 108);
          ctx.strokeStyle = bar;
          ctx.lineWidth = 2.5;
          for (let k = 1; k < 5; k++) {
            ctx.beginPath();
            ctx.moveTo(x + k * 10.4, 10);
            ctx.lineTo(x + k * 10.4, 118);
            ctx.stroke();
          }
          for (const y of [30, 34, 64, 68, 98, 102]) {
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + 52, y);
            ctx.stroke();
          }
        }
      }),
    );
  }
  const t = WALL_TEX.get(style).clone();
  t.repeat.set(repeatX, repeatY);
  t.needsUpdate = true;
  const m = new THREE.MeshLambertMaterial({ map: t, emissive: '#ffcf86', emissiveMap: t, emissiveIntensity: 0.05 });
  nightMaterials.push(m);
  return m;
}

const TILE_MATS = new Map();
function tileMaterial(base) {
  if (!TILE_MATS.has(base)) {
    const { map, bump } = tileTextures(base);
    TILE_MATS.set(base, new THREE.MeshLambertMaterial({ map, bumpMap: bump, bumpScale: 2.5, side: THREE.DoubleSide }));
  }
  return TILE_MATS.get(base);
}
const UNDER_MAT = () => lam('#2d5f57', { side: THREE.BackSide });

// ───────────────────────── 지붕 ─────────────────────────
const smooth = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** 한 지붕면(처마선 E0→E1, 마룻선 R0→R1)을 곡면으로 */
function roofPatch(E0, E1, R0, R1, { sag, lift, segS = 10, segT = 8, uLen, vLen }) {
  const pos = [];
  const uv = [];
  const idx = [];
  const p = new THREE.Vector3();
  for (let j = 0; j <= segT; j++) {
    const t = j / segT;
    for (let i = 0; i <= segS; i++) {
      const s = i / segS;
      const e = new THREE.Vector3().lerpVectors(E0, E1, s);
      const r = new THREE.Vector3().lerpVectors(R0, R1, s);
      p.lerpVectors(e, r, t);
      const H = r.y - e.y;
      // 오목한 지붕 곡선 + 처마 끝(모서리)이 들림
      const corner = Math.max(smooth(0.3, 0, s), smooth(0.7, 1, s));
      p.y += -Math.sin(t * Math.PI) * sag * H + (1 - t) * (1 - t) * corner * lift;
      // 처마는 살짝 밖으로
      pos.push(p.x, p.y, p.z);
      uv.push(s * uLen, t * vLen);
    }
  }
  for (let j = 0; j < segT; j++) {
    for (let i = 0; i < segS; i++) {
      const a = j * (segS + 1) + i;
      idx.push(a, a + 1, a + segS + 1, a + 1, a + segS + 2, a + segS + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** 곡선 마루(추녀마루) 선 */
function ridgeLine(E, R, sag, lift, n = 10) {
  const pts = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    const p = new THREE.Vector3().lerpVectors(E, R, t);
    p.y += -Math.sin(t * Math.PI) * sag * (R.y - E.y) + (1 - t) * (1 - t) * lift;
    pts.push(p);
  }
  return new THREE.CatmullRomCurve3(pts);
}

/**
 * 직사각형 우진각 지붕 (용마루 + 네 추녀마루), 기와 결 텍스처, 처마 밑 단청·서까래
 * @returns {THREE.Group}
 */
export function hipRoof(w, d, h, { color = '#2b7f88', sag = 0.16, lift = 0.7, ridgeColor = '#e6e3d8' } = {}) {
  const g = new THREE.Group();
  const hw = w / 2;
  const hd = d / 2;
  const rl = Math.max(0.5, (w - d) / 2);
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const slope = Math.hypot(hd, h);
  const mat = tileMaterial(color);
  const parts = [
    roofPatch(V(-hw, 0, hd), V(hw, 0, hd), V(-rl, h, 0), V(rl, h, 0), { sag, lift, uLen: w / 1.1, vLen: slope / 1.4 }),
    roofPatch(V(hw, 0, -hd), V(-hw, 0, -hd), V(rl, h, 0), V(-rl, h, 0), { sag, lift, uLen: w / 1.1, vLen: slope / 1.4 }),
    roofPatch(V(hw, 0, hd), V(hw, 0, -hd), V(rl, h, 0), V(rl, h, 0), { sag, lift, uLen: d / 1.1, vLen: Math.hypot(hw - rl, h) / 1.4, segS: 8 }),
    roofPatch(V(-hw, 0, -hd), V(-hw, 0, hd), V(-rl, h, 0), V(-rl, h, 0), { sag, lift, uLen: d / 1.1, vLen: Math.hypot(hw - rl, h) / 1.4, segS: 8 }),
  ];
  for (const geo of parts) geo.computeVertexNormals();
  const merged = mergeGeometries(parts);
  const top = mesh(merged, mat);
  // 처마 밑면 (어두운 청록)
  const under = mesh(merged.clone(), UNDER_MAT(), { cast: false });
  under.position.y = -0.18;
  g.add(top, under);
  const roofs = [top, under];
  for (const m of roofs) {
    m.userData.fadeGroup = roofs[0];
    faders.push(m);
  }
  // 마루
  const ridgeMat = lam(ridgeColor);
  g.add(box(rl * 2 + 0.6, 0.45, 0.5, ridgeMat, 0, h + 0.12, 0));
  for (const sx of [-1, 1]) {
    // 용마루 끝 장식(취두)
    const orn = mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.9, 8), ridgeMat);
    orn.position.set(sx * (rl + 0.3), h + 0.5, 0);
    g.add(orn);
    for (const sz of [-1, 1]) {
      const curve = ridgeLine(V(sx * hw, 0, sz * hd), V(sx * rl, h, 0), sag, lift);
      g.add(mesh(new THREE.TubeGeometry(curve, 10, 0.16, 6), ridgeMat));
    }
  }
  return g;
}

/** 정다각형 모임지붕 (팔각정·육각정) */
export function polyRoof(R, h, sides, { color = '#2b7f88', sag = 0.2, lift = 0.6, ridgeColor = '#e6e3d8' } = {}) {
  const g = new THREE.Group();
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const corner = (k) => {
    const a = (k / sides) * Math.PI * 2;
    return V(Math.cos(a) * R, 0, Math.sin(a) * R);
  };
  const side = 2 * R * Math.sin(Math.PI / sides);
  const mat = tileMaterial(color);
  const top = V(0, h, 0);
  const patches = [];
  for (let k = 0; k < sides; k++) {
    const geo = roofPatch(corner(k), corner(k + 1), top, top, { sag, lift, segS: 6, segT: 8, uLen: side / 1.0, vLen: Math.hypot(R, h) / 1.3 });
    geo.computeVertexNormals();
    patches.push(geo);
    g.add(mesh(new THREE.TubeGeometry(ridgeLine(corner(k), top, sag, lift), 8, 0.12, 6), lam(ridgeColor)));
  }
  const merged = mergeGeometries(patches);
  const m = mesh(merged, mat);
  const u = mesh(merged.clone(), UNDER_MAT(), { cast: false });
  u.position.y = -0.15;
  g.add(m, u);
  const roofs = [m, u];
  for (const m of roofs) {
    m.userData.fadeGroup = roofs[0];
    faders.push(m);
  }
  // 절병통 (꼭대기 장식)
  const fin = new THREE.Group();
  fin.add(mesh(new THREE.CylinderGeometry(0.22, 0.32, 0.4, 10), lam('#5d5240')));
  fin.add(mesh(new THREE.SphereGeometry(0.28, 12, 8), lam('#6d6048')).translateY(0.42));
  fin.add(mesh(new THREE.ConeGeometry(0.12, 0.5, 8), lam('#6d6048')).translateY(0.85));
  fin.position.y = h + 0.1;
  g.add(fin);
  return g;
}

/** 처마 밑 서까래 (다각형 둘레를 따라 촘촘히) */
export function rafters(corners, y, len = 1.1, { color = '#3f7d63', spacing = 0.42 } = {}) {
  const pts = [];
  const n = corners.length;
  let cx = 0;
  let cz = 0;
  for (const [x, z] of corners) {
    cx += x / n;
    cz += z / n;
  }
  for (let k = 0; k < n; k++) {
    const [ax, az] = corners[k];
    const [bx, bz] = corners[(k + 1) % n];
    const L = Math.hypot(bx - ax, bz - az);
    const m = Math.floor(L / spacing);
    for (let i = 1; i < m; i++) {
      const x = ax + ((bx - ax) * i) / m;
      const z = az + ((bz - az) * i) / m;
      pts.push([x, z, Math.atan2(x - cx, z - cz)]);
    }
  }
  const geo = new THREE.CylinderGeometry(0.06, 0.06, len, 6);
  geo.rotateX(Math.PI / 2 - 0.12);
  geo.translate(0, 0, -len / 2);
  const im = new THREE.InstancedMesh(geo, lam(color), pts.length);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  pts.forEach(([x, z, a], i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), a);
    m4.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1));
    im.setMatrixAt(i, m4);
  });
  im.computeBoundingSphere();
  return im;
}

/** 다각형을 따라 단청 도리(보) */
export function dancheongBeams(corners, y, { h = 0.45, t = 0.3 } = {}) {
  const g = new THREE.Group();
  if (!DANCHEONG_MAT) DANCHEONG_MAT = new THREE.MeshLambertMaterial({ map: dancheongTexture() });
  for (let k = 0; k < corners.length; k++) {
    const [ax, az] = corners[k];
    const [bx, bz] = corners[(k + 1) % corners.length];
    const L = Math.hypot(bx - ax, bz - az);
    const geo = new THREE.BoxGeometry(L + t, h, t);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (L / 2.2));
    const beam = mesh(geo, DANCHEONG_MAT);
    beam.position.set((ax + bx) / 2, y, (az + bz) / 2);
    beam.rotation.y = -Math.atan2(bz - az, bx - ax);
    g.add(beam);
  }
  return g;
}

/** 다각형을 따라 흰 돌난간 (난간대 + 동자 기둥) */
export function stoneRailing(corners, y, { h = 0.85, closed = true, gaps = [], color = WHITE() } = {}) {
  const g = new THREE.Group();
  const n = corners.length;
  const last = closed ? n : n - 1;
  for (let k = 0; k < last; k++) {
    if (gaps.includes(k)) continue;
    const [ax, az] = corners[k];
    const [bx, bz] = corners[(k + 1) % n];
    const L = Math.hypot(bx - ax, bz - az);
    const ang = -Math.atan2(bz - az, bx - ax);
    const top = box(L, 0.14, 0.2, color, (ax + bx) / 2, y + h, (az + bz) / 2);
    top.rotation.y = ang;
    const bottom = box(L, 0.1, 0.18, color, (ax + bx) / 2, y + 0.12, (az + bz) / 2);
    bottom.rotation.y = ang;
    g.add(top, bottom);
    const m = Math.max(2, Math.round(L / 0.32));
    for (let i = 0; i <= m; i++) {
      const t = i / m;
      const big = i === 0 || i === m || i % 6 === 0;
      const post = box(big ? 0.2 : 0.09, big ? h + 0.22 : h, big ? 0.2 : 0.09, color, ax + (bx - ax) * t, y + (big ? (h + 0.22) / 2 : h / 2), az + (bz - az) * t);
      g.add(post);
    }
  }
  return g;
}

// ───────────────────────── 2층 기와집 (청기와집) ─────────────────────────
/**
 * 흰 화강석 기단·돌난간, 붉은 기둥과 띠살 창, 2층 난간, 단청, 서까래, 청기와 우진각 지붕
 * 길이 방향이 x, 앞이 +z
 */
export function buildHanokHall({ w = 18, d = 9, baseH = 2.2, floor1 = 3.8, floor2 = 3.0, tile = '#2b7f88', stories = 2, stairs = true, wall1 = 'lattice', wall2 = 'lattice', colColor = null, roofH = null, baseRailing = true } = {}) {
  if (stories === 1) floor2 = 0;
  const g = new THREE.Group();
  // 기단과 계단
  g.add(box(w + 3, baseH, d + 3, GRANITE(), 0, baseH / 2, 0));
  g.add(box(w + 3.3, 0.2, d + 3.3, lam('#c9c4b8'), 0, baseH - 0.05, 0));
  if (stairs) for (let i = 0; i < 6; i++) g.add(box(4.2, baseH - i * (baseH / 6), 0.45, GRANITE(), 0, (baseH - i * (baseH / 6)) / 2, (d + 3) / 2 + 0.22 + i * 0.45));
  const bw = (w + 3) / 2 - 0.15;
  const bd = (d + 3) / 2 - 0.15;
  if (baseRailing && stairs) g.add(stoneRailing([[-bw, -bd], [bw, -bd], [bw, bd], [2.2, bd], [-2.2, bd], [-bw, bd]], baseH, { gaps: [3] }));
  else if (baseRailing) g.add(stoneRailing([[-bw, -bd], [bw, -bd], [bw, bd], [-bw, bd]], baseH));

  const y1 = baseH;
  const cols = Math.round(w / 2.6);
  const colH = stories === 1 ? floor1 : floor1 + floor2 + 0.4;
  const colGeo = wall1 === 'glass' ? new THREE.BoxGeometry(0.45, colH, 0.45) : new THREE.CylinderGeometry(0.2, 0.23, colH, 12);
  const colMat = colColor ? lam(colColor) : wall1 === 'glass' ? lam('#a7a8a6') : RED_WOOD();
  for (let i = 0; i <= cols; i++) {
    const x = -w / 2 + (i / cols) * w;
    for (const z of [-d / 2, d / 2]) g.add(mesh(colGeo, colMat).translateX(x).translateY(y1 + colH / 2).translateZ(z));
  }
  for (let i = 1; i < 3; i++) {
    for (const x of [-w / 2, w / 2]) g.add(mesh(colGeo, colMat).translateX(x).translateY(y1 + colH / 2).translateZ(-d / 2 + (i / 3) * d));
  }
  // 1층 벽: 띠살 창
  const wallF = latticeMaterial(w / 2.6, 1, wall1);
  const wallS = latticeMaterial(d / 2.6, 1, wall1);
  const wood = wall1 === 'glass' ? lam('#a7a8a6') : RED_WOOD();
  g.add(mesh(new THREE.BoxGeometry(w - 0.3, floor1 - 0.4, d - 0.3), [wallS, wallS, wood, wood, wallF, wallF]).translateY(y1 + (floor1 - 0.4) / 2 + 0.2));
  // 1층 처마 겸 2층 마루, 2층 난간
  const y2 = y1 + floor1;
  if (stories > 1) {
    g.add(dancheongBeams([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], y2 - 0.25));
    g.add(box(w + 1.6, 0.22, d + 1.6, WOOD_DARK(), 0, y2 + 0.1, 0));
    const ow = w / 2 + 0.75;
    const od = d / 2 + 0.75;
    g.add(stoneRailing([[-ow, -od], [ow, -od], [ow, od], [-ow, od]], y2 + 0.2, { h: 0.8 }));
    // 2층 벽
    const wallF2 = latticeMaterial((w - 1.4) / 2.6, 1, wall2);
    const wallS2 = latticeMaterial((d - 1.4) / 2.6, 1, wall2);
    const wood2 = wall2 === 'orange' ? lam('#b8632c') : RED_WOOD();
    g.add(mesh(new THREE.BoxGeometry(w - 1.4, floor2 - 0.2, d - 1.4), [wallS2, wallS2, wood2, wood2, wallF2, wallF2]).translateY(y2 + 0.2 + (floor2 - 0.2) / 2));
  }
  const yTop = stories > 1 ? y2 + floor2 + 0.4 : y2;
  g.add(dancheongBeams([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], yTop - 0.3));
  // 서까래와 지붕
  const rw = w / 2 + 1.1;
  const rd = d / 2 + 1.1;
  g.add(rafters([[-rw, -rd], [rw, -rd], [rw, rd], [-rw, rd]], yTop + 0.05, 1.6));
  const roof = hipRoof(w + 4.2, d + 4.2, roofH ?? Math.max(d < 8 ? 2.2 : 3.2, d * 0.42), { color: tile, lift: 0.9 });
  roof.position.y = yTop + 0.15;
  g.add(roof);
  g.userData = { baseH, w: w + 3, d: d + 3 };
  return g;
}

// ───────────────────────── 팔각정 ─────────────────────────
/**
 * @param {object} o
 *   base: 'stone' (흰 돌 기단·난간), 'stone2' (별봉정처럼 2단), 'none'
 */
export function buildOctPavilion({ R = 3.0, colH = 3.0, base = 'stone', baseH = 1.4, upper = true, tile = '#2b7f88', roofColor = null, upperRail = null, openPlinth = false } = {}) {
  const g = new THREE.Group();
  const oct = (r, off = Math.PI / 8) => Array.from({ length: 8 }, (_, k) => [Math.cos((k / 8) * Math.PI * 2 + off) * r, Math.sin((k / 8) * Math.PI * 2 + off) * r]);
  let y = 0;
  const floors = [];
  if (base !== 'none') {
    const tiers = base === 'stone2' ? 2 : 1;
    let r = R + (tiers === 2 ? 2.0 : 1.1);
    for (let t = 0; t < tiers; t++) {
      const h = t === 0 ? baseH : baseH * 0.85;
      if(openPlinth) {
        for(const [x,z] of oct(r-.52)) {
          g.add(box(.48,h,.48,GRANITE(),x,y+h*.5,z));
          g.add(box(.69,.18,.69,WHITE(),x,y+h-.09,z));
        }
      } else g.add(mesh(new THREE.CylinderGeometry(r, r + 0.15, h, 8), GRANITE()).translateY(y + h / 2));
      g.add(mesh(new THREE.CylinderGeometry(r + 0.1, r + 0.1, 0.16, 8), lam('#c9c4b8')).translateY(y + h));
      y += h;
      g.add(stoneRailing(oct(r - 0.12, openPlinth ? Math.PI/8 : 0), y, { gaps: [openPlinth ? 7 : 1] }));
      floors.push({ r: r - 0.2, y });
      r -= 1.0;
    }
  }
  const floorY = y;
  g.add(mesh(new THREE.CylinderGeometry(R + 0.4, R + 0.4, 0.16, 8), lam('#7a5236')).translateY(floorY + 0.08));
  const cols = [];
  const colGeo = new THREE.CylinderGeometry(0.17, 0.2, colH, 12);
  for (const [cx, cz] of oct(R)) {
    cols.push([cx, cz]);
    g.add(mesh(colGeo, RED_WOOD()).translateX(cx).translateY(floorY + colH / 2).translateZ(cz));
  }
  if (upper) {
    // 2층 마루와 난간
    const my = floorY + colH * 0.5;
    g.add(mesh(new THREE.CylinderGeometry(R + 0.55, R + 0.55, 0.2, 8), WOOD_DARK()).translateY(my));
    g.add(stoneRailing(oct(R + 0.5), my + 0.1, { h: 0.65, ...(upperRail ? { color: lam(upperRail) } : {}) }));
  }
  g.add(dancheongBeams(oct(R), floorY + colH - 0.2, { h: 0.42, t: 0.26 }));
  const roofR = R + 1.7;
  g.add(rafters(oct(roofR - 0.2), floorY + colH + 0.12, 1.4));
  const roof = polyRoof(roofR, roofR * 0.55, 8, { color: roofColor || tile });
  roof.position.y = floorY + colH + 0.18;
  roof.rotation.y = -Math.PI / 8;
  g.add(roof);
  g.userData = { cols, floorY, floors };
  return g;
}
