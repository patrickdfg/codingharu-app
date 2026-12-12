// 캔버스로 글자 이미지를 만들어 3D 공간에 띄우는 도구
import * as THREE from 'three';

export const FONT = '"Pretendard","Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",system-ui,sans-serif';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function makeTexture(canvas) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 2;
  return tex;
}

/**
 * 이름표처럼 둥근 띠 안에 글자
 * @returns {THREE.Sprite} userData.aspect 에 가로/세로 비율
 */
export function makePillSprite(text, { color = '#ffffff', bg = 'rgba(20,24,36,0.62)', size = 40, weight = 600, height = 0.3, accent = null } = {}) {
  const pad = size * 0.55;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  ctx.font = `${weight} ${size}px ${FONT}`;
  const tw = Math.ceil(ctx.measureText(text).width);
  const dot = accent ? size * 0.5 : 0;
  c.width = Math.max(64, tw + pad * 2 + dot);
  c.height = Math.ceil(size * 1.6);
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = bg;
  roundRect(ctx, 1, 1, c.width - 2, c.height - 2, (c.height - 2) / 2);
  ctx.fill();
  if (accent) {
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(pad * 0.75 + dot * 0.3, c.height / 2, size * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, c.width / 2 + dot / 2, c.height / 2 + size * 0.04);
  const mat = new THREE.SpriteMaterial({ map: makeTexture(c), transparent: true, depthWrite: false });
  const s = new THREE.Sprite(mat);
  const aspect = c.width / c.height;
  s.scale.set(height * aspect, height, 1);
  s.userData.aspect = aspect;
  s.userData.baseHeight = height;
  return s;
}

/** 말풍선 (여러 줄) */
export function makeBubbleSprite(text, { maxWidth = 420, size = 30, height = 0.34, gold = false } = {}) {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  ctx.font = `500 ${size}px ${FONT}`;
  const lines = [];
  let line = '';
  for (const ch of Array.from(text)) {
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = ch;
      if (lines.length === 3) break;
    } else line = test;
  }
  if (lines.length < 3 && line) lines.push(line);
  else if (lines.length === 3) lines[2] = lines[2].slice(0, -1) + '…';
  const lh = size * 1.35;
  const w = Math.min(maxWidth, Math.max(...lines.map((l) => ctx.measureText(l).width))) + size * 1.2;
  const h = lines.length * lh + size * 0.9;
  const tail = size * 0.5;
  c.width = Math.ceil(w + 4);
  c.height = Math.ceil(h + tail + 4);
  ctx.font = `500 ${size}px ${FONT}`;
  ctx.fillStyle = gold ? 'rgba(255,236,170,0.97)' : 'rgba(255,253,246,0.95)';
  ctx.strokeStyle = gold ? 'rgba(190,140,30,0.9)' : 'rgba(60,50,30,0.25)';
  ctx.lineWidth = gold ? 4 : 2;
  roundRect(ctx, 2, 2, w, h, size * 0.6);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(c.width / 2 - tail * 0.7, h + 1);
  ctx.lineTo(c.width / 2, h + tail);
  ctx.lineTo(c.width / 2 + tail * 0.7, h + 1);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = gold ? '#6b3f05' : '#2b2a26';
  if (gold) ctx.font = `700 ${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((l, i) => ctx.fillText(l, c.width / 2, 2 + size * 0.45 + lh * (i + 0.5)));
  const mat = new THREE.SpriteMaterial({ map: makeTexture(c), transparent: true, depthWrite: false });
  const s = new THREE.Sprite(mat);
  const scale = (height / size) * 1.0;
  s.scale.set(c.width * scale * 0.5, c.height * scale * 0.5, 1);
  s.center.set(0.5, 0);
  return s;
}

/** 표지판 판자에 붙일 글자 텍스처 */
export function makeSignTexture(title, sub = '') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, c.height);
  g.addColorStop(0, '#6b4a2f');
  g.addColorStop(1, '#4f3522');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = 'rgba(255,230,180,0.35)';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, c.width - 20, c.height - 20);
  ctx.fillStyle = '#f7ead0';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let fs = 72;
  ctx.font = `700 ${fs}px ${FONT}`;
  while (ctx.measureText(title).width > c.width - 60 && fs > 30) {
    fs -= 4;
    ctx.font = `700 ${fs}px ${FONT}`;
  }
  ctx.fillText(title, c.width / 2, sub ? 78 : c.height / 2);
  if (sub) {
    ctx.font = `500 30px ${FONT}`;
    ctx.fillStyle = 'rgba(247,234,208,0.8)';
    ctx.fillText(sub, c.width / 2, 142);
  }
  return makeTexture(c);
}

/** 둥근 빛 번짐 텍스처 (가로등·달무리) */
let glowTex = null;
export function getGlowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  glowTex = makeTexture(c);
  return glowTex;
}

/** 발밑 그림자 텍스처 */
let blobTex = null;
export function getBlobTexture() {
  if (blobTex) return blobTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(0,0,0,0.45)');
  g.addColorStop(0.6, 'rgba(0,0,0,0.22)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  blobTex = new THREE.CanvasTexture(c);
  return blobTex;
}

/** 이모지 한 글자 텍스처 (하트 등) */
const emojiCache = new Map();
export function getEmojiTexture(ch) {
  if (emojiCache.has(ch)) return emojiCache.get(ch);
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const ctx = c.getContext('2d');
  ctx.font = `72px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ch, 48, 54);
  const t = makeTexture(c);
  emojiCache.set(ch, t);
  return t;
}
