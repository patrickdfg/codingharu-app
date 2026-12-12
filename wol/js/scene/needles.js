// Actual needle silhouettes and fine branches from the guide's daylight photograph.
// Coordinates are on the 640 px reference; canvas sampling uses the full 1600 px source.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const picture = '/wol/works/target-pine-o7.30b32c9d.webp';
const branchOutline = [
  [393, 240],
  [400, 219],
  [418, 208],
  [435, 188],
  [461, 177],
  [490, 163],
  [516, 154],
  [542, 156],
  [569, 162],
  [579, 177],
  [569, 197],
  [549, 206],
  [538, 218],
  [518, 226],
  [491, 236],
  [458, 242],
  [421, 251],
  [397, 250],
];
// Green sprays reaching across the water in the official daylight Oasis photograph.
const oasisSpray = [[310,91],[329,78],[348,72],[368,65],[390,61],[415,55],[441,50],[469,48],
  [483,55],[465,68],[484,74],[469,84],[442,91],[421,100],[400,107],[368,115],[345,120],[325,116],[307,105]];
function branchTexture(sunlit = false) {
  const cv = document.createElement('canvas');
  const w = (cv.width = 384),
    h = (cv.height = 202);
  const texture = new THREE.CanvasTexture(cv);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  // Show a small evergreen bough while the needle photograph loads.
  ctx.fillStyle = '#4d6944';
  for (let k = 0; k < 13; k++) {
    const x = w * (0.15 + (0.7 * ((k * 7) % 13)) / 12),
      y = h * (0.22 + (0.25 * ((k * 3) % 7)) / 6);
    ctx.beginPath();
    ctx.ellipse(x, y, w * 0.14, h * 0.15, -0.12, 0, Math.PI * 2);
    ctx.fill();
  }
  texture.needsUpdate = true;
  function sample(im) {
    const [x, y, w, h] = sunlit ? [304, 45, 183, 79] : [391, 151, 190, 102];
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.save();
    ctx.scale(cv.width / w, cv.height / h);
    ctx.translate(-x, -y);
    ctx.beginPath();
    (sunlit ? oasisSpray : branchOutline).forEach(([u, v], i) => (i ? ctx.lineTo(u, v) : ctx.moveTo(u, v)));
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(im, 0, 0, 640, (640 * im.height) / im.width);
    ctx.restore();
    const pixels = ctx.getImageData(0, 0, cv.width, cv.height),
      p = pixels.data;
    for (let i = 0; i < p.length; i += 4) {
      const r = p[i],
        g = p[i + 1],
        b = p[i + 2];
      if (sunlit) {
        const green = g - (r * .68 + b * .32);
        p[i + 3] *= THREE.MathUtils.clamp((green - 7) / 23, 0, 1);
        const luma = .28 * r + .59 * g + .13 * b;
        p[i] = .52 * r + .42 * luma;
        p[i + 1] = .67 * g + .31 * luma;
        p[i + 2] = .53 * b + .35 * luma;
        continue;
      }
      // White/blue sky shows through the needles. Keep warm bark even at the bottom of the crop.
      const excess = b - Math.min(r, g);
      if (excess > 4 || (b > 139 && g > 148 && Math.abs(g - b) < 17)) p[i + 3] = 0;
      else if (excess > 0) p[i + 3] *= 1 - excess / 5;
    }
    ctx.putImageData(pixels, 0, 0);
    texture.needsUpdate = true;
  }
  const im = new Image();
  im.onload = () => sample(im);
  im.src = sunlit ? '/wol/works/oasis-falls-o1.fed296ae.webp' : picture;
  return texture;
}
let bough, sunlitBough;
export function pineBough(sunlit = false) {
  if (sunlit) {
    if (!sunlitBough) {
      const base = pineBough(), mat = base.mat.clone();
      mat.map = mat.emissiveMap = branchTexture(true);
      mat.alphaTest = .25;
      sunlitBough = { shape: base.shape, mat };
    }
    return sunlitBough;
  }
  if (bough) return bough;
  const geo = new THREE.PlaneGeometry(2.5, 1.26, 4, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, 0.32 * (1 - (pos.getX(i) / 1.26) ** 2));
  const crossed = geo.clone().rotateY(Math.PI * 0.5);
  const cap = geo
    .clone()
    .rotateX(-Math.PI * 0.32)
    .translate(0, 0.17, 0);
  const shape = mergeGeometries([geo, crossed, cap]);
  shape.computeVertexNormals();
  const needles = branchTexture();
  const mat = new THREE.MeshLambertMaterial({
    map: needles,
    alphaTest: 0.39,
    side: THREE.DoubleSide,
    emissiveMap: needles,
    emissive: '#777c6b',
    emissiveIntensity: 0.24,
  });
  bough = { shape, mat };
  return bough;
}
