// 하늘·해·달·별·안개, 그리고 한국 시간에 맞춘 낮과 밤
import * as THREE from 'three';
import { getGlowTexture } from './text.js';

const skyVert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;
const skyFrag = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uBottom;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uSunSize;
float cloudHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float cloudNoise(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(cloudHash(i),cloudHash(i+vec2(1.,0.)),f.x),mix(cloudHash(i+vec2(0.,1.)),cloudHash(i+vec2(1.)),f.x),f.y);
}
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = h > 0.0 ? mix(uHorizon, uTop, pow(smoothstep(0.0, 0.55, h), 0.8)) : mix(uHorizon, uBottom, smoothstep(0.0, -0.2, h));
  if(h>.016 && uSunDir.y>-.05){
    vec2 p=3.2*d.xz/(h+.14)+vec2(24.1,7.8);
    float f=cloudNoise(p)*.51+cloudNoise(p*2.08)*.27+cloudNoise(p*4.25)*.14+cloudNoise(p*8.7)*.08;
    float density=smoothstep(.54,.73,f)*smoothstep(.016,.15,h)*smoothstep(-.05,.20,uSunDir.y);
    vec3 vapor=mix(uHorizon*.92,vec3(.95,.96,.94),smoothstep(.5,.73,f));
    col=mix(col,vapor,density*.78);
  }
  float s = max(dot(d, uSunDir), 0.0);
  col += uSunColor * (pow(s, 600.0) * 4.0 * uSunSize + pow(s, 12.0) * 0.25 + pow(s, 3.0) * 0.08);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const C = (h) => new THREE.Color(h);
// 해 높이(-1~1)에 따른 색 단계
const KEYS = [
  { e: -1.0, top: C('#070d22'), hor: C('#1a2748'), fog: C('#16203a'), sky: C('#4a5f9c'), gnd: C('#1a2333'), hemi: 1.4, sun: C('#b3c6ff'), sunI: 0.9 },
  { e: -0.12, top: C('#0e1938'), hor: C('#2e3a60'), fog: C('#222d4a'), sky: C('#55689f'), gnd: C('#1c2434'), hemi: 1.3, sun: C('#b8c8ff'), sunI: 0.8 },
  { e: 0.0, top: C('#2e4580'), hor: C('#f0a070'), fog: C('#b98b7a'), sky: C('#8fa2d0'), gnd: C('#3d3428'), hemi: 0.7, sun: C('#ffb27a'), sunI: 0.9 },
  { e: 0.18, top: C('#4f7fc4'), hor: C('#f3d1a8'), fog: C('#d6c7b5'), sky: C('#c7d8f0'), gnd: C('#5a5338'), hemi: 0.85, sun: C('#ffe2b8'), sunI: 1.5 },
  { e: 0.45, top: C('#3f86d6'), hor: C('#cfe4f2'), fog: C('#c9dce8'), sky: C('#dcecff'), gnd: C('#5d6a3e'), hemi: 0.95, sun: C('#fff4df'), sunI: 2.0 },
  { e: 1.0, top: C('#3a82d4'), hor: C('#c8e0f0'), fog: C('#c6dbe8'), sky: C('#e1efff'), gnd: C('#5f6d40'), hemi: 1.0, sun: C('#fff8ea'), sunI: 2.1 },
];

function sample(e, out) {
  let i = 0;
  while (i < KEYS.length - 2 && e > KEYS[i + 1].e) i++;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const t = Math.min(1, Math.max(0, (e - a.e) / (b.e - a.e)));
  for (const k of ['top', 'hor', 'fog', 'sky', 'gnd', 'sun']) out[k].copy(a[k]).lerp(b[k], t);
  out.hemi = a.hemi + (b.hemi - a.hemi) * t;
  out.sunI = a.sunI + (b.sunI - a.sunI) * t;
  return out;
}

/** 한국 시간(KST) 기준 하루 중 시각 (0~24) */
export function kstHours(date = new Date()) {
  return ((date.getTime() / 3600000 + 9) % 24 + 24) % 24;
}

export const TIME_PRESETS = {
  live: null,
  morning: 8,
  noon: 13,
  sunset: 17.6,
  night: 22,
};

export class Sky {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.state = { top: C('#000'), hor: C('#000'), fog: C('#000'), sky: C('#000'), gnd: C('#000'), sun: C('#000'), hemi: 1, sunI: 1 };
    this.mode = 'live';
    this.night = 0;

    this.uniforms = {
      uTop: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uBottom: { value: new THREE.Color('#2a3326') },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunColor: { value: new THREE.Color() },
      uSunSize: { value: 1 },
    };
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(1, 32, 16),
      new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: skyVert, fragmentShader: skyFrag, side: THREE.BackSide, depthWrite: false, depthTest: false }),
    );
    dome.frustumCulled = false;
    dome.renderOrder = -10;
    dome.scale.setScalar(1000);
    this.dome = dome;
    scene.add(dome);

    // 별
    const n = 1400;
    const pos = new Float32Array(n * 3);
    let seed = 7;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n; i++) {
      const u = r() * 2 - 1;
      const th = r() * Math.PI * 2;
      const y = Math.abs(u) * 0.95 + 0.05;
      const rr = Math.sqrt(1 - y * y);
      pos.set([Math.cos(th) * rr * 11000, y * 11000, Math.sin(th) * rr * 11000], i * 3);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.starMat = new THREE.PointsMaterial({ color: '#ffffff', size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false });
    this.stars = new THREE.Points(sg, this.starMat);
    this.stars.frustumCulled = false;
    this.stars.renderOrder = -9;
    scene.add(this.stars);

    // 달 (월명: 밝은 달)
    const moonTex = makeMoonTexture();
    this.moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex, transparent: true, depthWrite: false, fog: false }));
    this.moon.scale.setScalar(860);
    this.moon.renderOrder = -8;
    scene.add(this.moon);
    this.moonHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: getGlowTexture(), color: '#bcd0ff', transparent: true, opacity: 0.35, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }),
    );
    this.moonHalo.scale.setScalar(3200);
    this.moonHalo.renderOrder = -8;
    scene.add(this.moonHalo);
    this.moonDir = new THREE.Vector3(-0.35, 0.42, -0.84).normalize();

    // 빛
    this.hemi = new THREE.HemisphereLight('#ffffff', '#555555', 1);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#ffffff', 2);
    this.sun.castShadow = false;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -60;
    sc.right = sc.top = 60;
    sc.near = 1;
    sc.far = 400;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.04;
    scene.add(this.sun);
    scene.add(this.sun.target);

    // 실제 지형이 8km 밖까지 있으므로 멀리 산줄기가 보이도록 옅은 안개
    scene.fog = new THREE.Fog('#c6dbe8', 250, 7000);
    this.sunDir = new THREE.Vector3();
    this.lightDir = new THREE.Vector3();
  }

  setShadows(on) {
    this.sun.castShadow = on;
  }

  hoursNow() {
    if (this.mode === 'live' || TIME_PRESETS[this.mode] == null) return kstHours();
    return TIME_PRESETS[this.mode];
  }

  /** 시각에 따라 해의 높이·방향 */
  sunFor(hours) {
    // 해 뜨는 시각 6:40, 지는 시각 17:40 (가을 월명동 기준 근사)
    const rise = 6.67;
    const set = 17.67;
    const dayLen = set - rise;
    let e;
    let az;
    if (hours >= rise && hours <= set) {
      const t = (hours - rise) / dayLen;
      e = Math.sin(t * Math.PI) * 0.62;
      az = Math.PI * t; // 동(0) → 남 → 서(π)
    } else {
      const nightLen = 24 - dayLen;
      const t = ((hours - set + 24) % 24) / nightLen;
      e = -Math.sin(t * Math.PI) * 0.9;
      az = Math.PI + Math.PI * t;
    }
    const el = e * (Math.PI / 2);
    // 동 = +x, 남 = +z
    this.sunDir.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).normalize();
    return e;
  }

  update(camera, focus) {
    const e = this.sunFor(this.hoursNow());
    const s = sample(e, this.state);
    this.night = Math.min(1, Math.max(0, (-e + 0.02) / 0.14));
    this.uniforms.uTop.value.copy(s.top);
    this.uniforms.uHorizon.value.copy(s.hor);
    this.uniforms.uBottom.value.copy(s.fog).multiplyScalar(0.7);
    this.uniforms.uSunDir.value.copy(this.sunDir);
    this.uniforms.uSunColor.value.copy(s.sun).multiplyScalar(1 - this.night);
    this.scene.fog.color.copy(s.fog);
    this.renderer.setClearColor(s.fog);
    this.hemi.color.copy(s.sky);
    this.hemi.groundColor.copy(s.gnd);
    this.hemi.intensity = s.hemi;
    // 밤에는 달빛이 그림자를 만든다
    this.lightDir.copy(this.night > 0.5 ? this.moonDir : this.sunDir);
    if (this.lightDir.y < 0.12) this.lightDir.y = 0.12;
    this.lightDir.normalize();
    this.sun.color.copy(s.sun);
    this.sun.intensity = s.sunI;
    this.sun.target.position.copy(focus);
    this.sun.position.copy(focus).addScaledVector(this.lightDir, 180);
    this.starMat.opacity = this.night * 0.9;
    this.dome.position.copy(camera.position);
    this.stars.position.copy(camera.position);
    const moonVis = 0.25 + this.night * 0.75;
    this.moon.position.copy(camera.position).addScaledVector(this.moonDir, 10500);
    this.moon.material.opacity = moonVis;
    this.moonHalo.position.copy(this.moon.position);
    this.moonHalo.material.opacity = this.night * 0.45;
    return { night: this.night, sunDir: this.sunDir, sunColor: s.sun, skyColor: s.hor, hours: this.hoursNow() };
  }
}

function makeMoonTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(56, 56, 4, 64, 64, 46);
  g.addColorStop(0, '#fffdf2');
  g.addColorStop(0.8, '#f2ecd6');
  g.addColorStop(1, '#e6dcc0');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(64, 64, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(160,150,125,0.22)';
  for (const [x, y, r] of [[50, 52, 9], [76, 70, 12], [62, 84, 6], [80, 46, 5], [44, 74, 5]]) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
