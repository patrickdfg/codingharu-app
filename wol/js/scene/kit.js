// 구조물 공용 도구: 재질, 상자·원기둥·바위 만들기, 밤 조명·카메라 가림·움직임 목록
import * as THREE from 'three';
import { terrainHeight, fbm } from '../map.js';
import { rockGeometry } from './nature.js';

export const H = terrainHeight;
const mats = new Map();
export function lam(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!mats.has(key)) {
    const material = new THREE.MeshLambertMaterial({ color, ...opts });
    material.userData.bakeTint = Object.keys(opts).every(k => k === 'flatShading');
    mats.set(key, material);
  }
  return mats.get(key);
}
export const STONE = () => lam('#a9a398', { flatShading: true });
export const STONE_DARK = () => lam('#7d786e', { flatShading: true });
export const WHITE = () => lam('#eeede6');
export const GRANITE = () => lam('#d6d2c8');
export const WOOD = () => lam('#8a6040');
export const WOOD_DARK = () => lam('#5e4130');
export const RED_WOOD = () => lam('#963f2a');

export function mesh(geo, mat, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}
export function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}
export function cyl(rt, rb, h, seg, mat, x = 0, y = 0, z = 0) {
  const m = mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  return m;
}
export function rock(sx, sy, sz, x, y, z, seed = 1, mat = STONE(), detail = 1) {
  const m = mesh(rockGeometry(seed, detail, 0.22), mat);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  return m;
}
export function place(group, x, z, rotY = 0, yOff = 0) {
  group.position.set(x, H(x, z) + yOff, z);
  group.rotation.y = rotY;
  return group;
}

/** 결이 있는 바위 (세로 위치에 따라 색 띠) */
export function strataRock(seed, colors, detail = 2, rough = 0.2) {
  const g = rockGeometry(seed, detail, rough);
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  const cs = colors.map((h) => new THREE.Color(h));
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const n = fbm(p.getX(i) * 2 + seed, p.getZ(i) * 2 - seed, 2);
    const band = Math.floor((y + 1.2 + n * 0.25) * 3.2);
    c.copy(cs[((band % cs.length) + cs.length) % cs.length]).lerp(cs[0], n * 0.35);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// 다른 쪽에서 밤 조명 세기를 바꿀 수 있도록 모아 둔다
export const nightMaterials = [];
/** 카메라와 캐릭터 사이를 가릴 수 있는 큰 물체 (카메라가 그 앞으로 당겨짐) */
export const occluders = [];
/** 카메라가 가까이 가면 반투명해지는 지붕 */
export const faders = [];
/** 매 프레임 움직이는 것 (물줄기 등): (t) => void */
export const animators = [];
export function occlude(obj) {
  obj.traverse((o) => {
    if (o.isMesh) occluders.push(o);
  });
  return obj;
}
export function glowMat(color, base = '#3a3022') {
  const m = new THREE.MeshLambertMaterial({ color: base, emissive: color, emissiveIntensity: 0.1 });
  nightMaterials.push(m);
  return m;
}

/** 캔버스 텍스처 만들기 */
export function canvasTex(w, h, draw, { repeat = null, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  return t;
}
