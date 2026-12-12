// 사람(아바타): 몸, 걷기·앉기·기도 동작, 이름표, 말풍선
import * as THREE from 'three';
import { ANIM } from './protocol.js';
import { makePillSprite, makeBubbleSprite, getBlobTexture, getEmojiTexture } from './scene/text.js';

let G = null;
function geos() {
  if (G) return G;
  G = {
    body: new THREE.CylinderGeometry(0.19, 0.27, 0.62, 12).translate(0, 0.31, 0),
    collar: new THREE.CylinderGeometry(0.12, 0.17, 0.08, 12).translate(0, 0.64, 0),
    head: new THREE.SphereGeometry(0.25, 18, 14),
    hair: new THREE.SphereGeometry(0.265, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    eye: new THREE.SphereGeometry(0.032, 8, 6),
    arm: new THREE.CapsuleGeometry(0.06, 0.3, 4, 8).translate(0, -0.2, 0),
    leg: new THREE.CapsuleGeometry(0.075, 0.3, 4, 8).translate(0, -0.22, 0),
    blob: new THREE.PlaneGeometry(0.95, 0.95).rotateX(-Math.PI / 2),
  };
  return G;
}

const matCache = new Map();
function lambert(color) {
  if (!matCache.has(color)) matCache.set(color, new THREE.MeshLambertMaterial({ color }));
  return matCache.get(color);
}
const SKIN = '#f0d0b0';
const HAIR = '#2e2420';
const PANTS = '#3d3a40';
const EYE = '#1d1a18';

function darker(hex) {
  const c = new THREE.Color(hex);
  const hsl = {};
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, hsl.l * 0.72);
  return '#' + c.getHexString();
}

const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
function angleDamp(a, b, k, dt) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * (1 - Math.exp(-k * dt));
}

const EMOTE_TIME = { bow: 1.5, wave: 1.8, clap: 1.8, heart: 1.6, shout: 2.0 };

export class Avatar {
  constructor({ id, name, color, look = '', isMe = false }) {
    this.id = id;
    this.isMe = isMe;
    this.name = '';
    this.color = '';
    /** 꾸미기 외형 코드 (public/js/look.js) */
    this.look = null;
    this.initialLook = look;
    const g = geos();

    this.root = new THREE.Group();
    this.hips = new THREE.Group();
    this.hips.position.y = 0.52;
    this.root.add(this.hips);

    this.torso = new THREE.Group();
    this.hips.add(this.torso);
    this.bodyMesh = new THREE.Mesh(g.body, lambert(color));
    this.collar = new THREE.Mesh(g.collar, lambert(darker(color)));
    this.torso.add(this.bodyMesh, this.collar);

    this.headPivot = new THREE.Group();
    this.headPivot.position.y = 0.68;
    this.torso.add(this.headPivot);
    const head = new THREE.Mesh(g.head, lambert(SKIN));
    head.position.y = 0.24;
    const hair = new THREE.Mesh(g.hair, lambert(HAIR));
    hair.position.set(0, 0.27, -0.025);
    hair.rotation.x = -0.25;
    const eyeL = new THREE.Mesh(g.eye, lambert(EYE));
    const eyeR = eyeL.clone();
    eyeL.position.set(-0.085, 0.25, 0.225);
    eyeR.position.set(0.085, 0.25, 0.225);
    this.headPivot.add(head, hair, eyeL, eyeR);

    this.armL = new THREE.Group();
    this.armR = new THREE.Group();
    this.armL.position.set(-0.24, 0.56, 0);
    this.armR.position.set(0.24, 0.56, 0);
    this.armMeshL = new THREE.Mesh(g.arm, lambert(color));
    this.armMeshR = new THREE.Mesh(g.arm, lambert(color));
    this.armL.add(this.armMeshL);
    this.armR.add(this.armMeshR);
    this.torso.add(this.armL, this.armR);

    this.legL = new THREE.Group();
    this.legR = new THREE.Group();
    this.legL.position.set(-0.1, 0.02, 0);
    this.legR.position.set(0.1, 0.02, 0);
    this.legL.add(new THREE.Mesh(g.leg, lambert(PANTS)));
    this.legR.add(new THREE.Mesh(g.leg, lambert(PANTS)));
    this.hips.add(this.legL, this.legR);

    this.meshes = [];
    this.root.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        this.meshes.push(o);
      }
    });

    this.blob = new THREE.Mesh(g.blob, new THREE.MeshBasicMaterial({ map: getBlobTexture(), transparent: true, depthWrite: false, opacity: 1 }));
    this.blob.position.y = 0.04;
    this.blob.renderOrder = 1;
    this.root.add(this.blob);

    this.label = null;
    this.bubble = null;
    this.bubbleUntil = 0;
    this.hearts = [];

    // 상태
    this.pos = new THREE.Vector3();
    this.target = new THREE.Vector3();
    this.rot = 0;
    this.targetRot = 0;
    this.anim = ANIM.IDLE;
    this.phase = Math.random() * 10;
    this.speed = 0;
    this.emote = null;
    this.emoteT = 0;
    this.fade = 1;
    this.removing = false;
    this.hasPos = false;
    this.j = { hipY: 0.52, torsoX: 0, headX: 0, armLX: 0, armLZ: 0, armRX: 0, armRZ: 0, legLX: 0, legRX: 0, jump: 0 };

    this.setProfile(name, color, this.initialLook);
  }

  setProfile(name, color, look = this.look ?? '') {
    if (look !== this.look) {
      this.look = look;
      this.applyLook(look);
    }
    if (color !== this.color) {
      this.color = color;
      this.bodyMesh.material = lambert(color);
      this.armMeshL.material = lambert(color);
      this.armMeshR.material = lambert(color);
      this.collar.material = lambert(darker(color));
    }
    if (name !== this.name) {
      this.name = name;
      if (this.label) {
        this.root.remove(this.label);
        this.label.material.map.dispose();
        this.label.material.dispose();
      }
      this.label = makePillSprite(name, {
        color: this.isMe ? '#fff6dc' : '#ffffff',
        bg: this.isMe ? 'rgba(122,92,24,0.78)' : 'rgba(20,24,36,0.6)',
        accent: color,
        height: 0.3,
      });
      this.label.position.y = 2.0;
      this.label.renderOrder = 5;
      this.root.add(this.label);
    }
  }

  /** 외형 코드 적용 (머리·옷·액세서리). 꾸미기 기능이 채운다 */
  applyLook() {}

  /** 서버에서 받은 위치 */
  setNet(x, y, z, rot, anim) {
    this.target.set(x, y, z);
    this.targetRot = rot;
    this.anim = anim;
    if (!this.hasPos || this.pos.distanceToSquared(this.target) > 400) {
      this.pos.copy(this.target);
      this.rot = rot;
      this.hasPos = true;
    }
    this.removing = false;
  }

  /** 내 아바타: 위치를 바로 지정 */
  setLocal(x, y, z, rot, anim, speed) {
    this.pos.set(x, y, z);
    this.target.copy(this.pos);
    this.rot = rot;
    this.targetRot = rot;
    this.anim = anim;
    this.speed = speed;
    this.hasPos = true;
  }

  playEmote(e) {
    if (!EMOTE_TIME[e]) return;
    this.emote = e;
    this.emoteT = 0;
    if (e === 'heart') this.spawnHearts();
  }

  spawnHearts() {
    for (let i = 0; i < 3; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: getEmojiTexture('💗'), transparent: true, depthWrite: false }));
      sp.scale.setScalar(0.38);
      sp.position.set((i - 1) * 0.25, 1.9, 0);
      sp.userData = { t: -i * 0.18, dx: (i - 1) * 0.15 };
      this.root.add(sp);
      this.hearts.push(sp);
    }
  }

  /** 외치기: 금빛 큰 말풍선 + 두 팔 번쩍 */
  shout(text) {
    this.say(text, { gold: true, size: 36, height: 0.44 });
    this.playEmote('shout');
  }

  /** 찬양 중이면 머리 위로 음표가 떠오름 (title 이 없으면 멈춤) */
  setSinging(title) {
    this.singing = title || null;
    this.noteT = 0;
  }

  say(text, style = {}) {
    if (this.bubble) {
      this.root.remove(this.bubble);
      this.bubble.material.map.dispose();
      this.bubble.material.dispose();
    }
    this.bubble = makeBubbleSprite(text, style);
    this.bubble.position.y = 2.25;
    this.bubble.renderOrder = 6;
    this.root.add(this.bubble);
    this.bubbleUntil = performance.now() + 6500;
  }

  /**
   * @param {number} dt
   * @param {THREE.Vector3} camPos
   * @param {{labels:boolean,bubbles:boolean}} opts
   */
  update(dt, camPos, opts) {
    // 위치 보간
    if (!this.isMe) {
      const bx = this.pos.x;
      const bz = this.pos.z;
      this.pos.x = damp(this.pos.x, this.target.x, 10, dt);
      this.pos.y = damp(this.pos.y, this.target.y, 10, dt);
      this.pos.z = damp(this.pos.z, this.target.z, 10, dt);
      this.rot = angleDamp(this.rot, this.targetRot, 10, dt);
      const v = Math.hypot(this.pos.x - bx, this.pos.z - bz) / Math.max(dt, 1e-3);
      this.speed = damp(this.speed, v, 8, dt);
    }
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.rot;

    // 사라질 때 서서히
    if (this.removing) this.fade = Math.max(0, this.fade - dt * 3);
    else this.fade = Math.min(1, this.fade + dt * 3);

    const dist = camPos.distanceTo(this.pos);
    this.animate(dt, dist);

    // 이름표·말풍선
    if (this.label) {
      const lf = opts.labels ? 1 - smooth(28, 42, dist) : 0;
      this.label.visible = lf > 0.01 && this.fade > 0.05;
      this.label.material.opacity = lf * this.fade;
      // 멀어도 읽을 수 있도록 살짝 키움
      const k = 1 + Math.max(0, dist - 8) * 0.025;
      const h = this.label.userData.baseHeight * k;
      this.label.scale.set(h * this.label.userData.aspect, h, 1);
      this.label.position.y = 1.95 + (this.anim === ANIM.SIT ? -0.4 : this.anim === ANIM.PRAY ? -0.3 : 0);
    }
    if (this.bubble) {
      const left = this.bubbleUntil - performance.now();
      if (left <= 0) {
        this.root.remove(this.bubble);
        this.bubble.material.map.dispose();
        this.bubble.material.dispose();
        this.bubble = null;
      } else {
        const bf = opts.bubbles ? (1 - smooth(26, 34, dist)) * Math.min(1, left / 500) : 0;
        this.bubble.visible = bf > 0.01;
        this.bubble.material.opacity = bf * this.fade;
        const k = 1 + Math.max(0, dist - 8) * 0.02;
        this.bubble.scale.set(this.bubble.userData.w0 * k || this.bubble.scale.x, this.bubble.userData.h0 * k || this.bubble.scale.y, 1);
        if (!this.bubble.userData.w0) {
          this.bubble.userData.w0 = this.bubble.scale.x;
          this.bubble.userData.h0 = this.bubble.scale.y;
        }
        this.bubble.position.y = (this.label ? this.label.position.y : 2) + 0.25;
      }
    }
    // 찬양: 음표를 0.6초마다
    if (this.singing && this.fade > 0.5 && dist < 60) {
      this.noteT -= dt;
      if (this.noteT <= 0) {
        this.noteT = 0.6;
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: getEmojiTexture(Math.random() < 0.5 ? '🎵' : '🎶'), transparent: true, depthWrite: false }));
        sp.scale.setScalar(0.34);
        sp.position.set(0, 1.9, 0);
        sp.userData = { t: 0, dx: (Math.random() - 0.5) * 0.5 };
        this.root.add(sp);
        this.hearts.push(sp);
      }
    }
    for (let i = this.hearts.length - 1; i >= 0; i--) {
      const h = this.hearts[i];
      h.userData.t += dt;
      const t = h.userData.t;
      h.visible = t > 0;
      h.position.y = 1.9 + Math.max(0, t) * 0.9;
      h.position.x = h.userData.dx * (1 + t) + Math.sin(t * 6) * 0.05;
      h.material.opacity = Math.max(0, 1 - t / 1.4);
      if (t > 1.4) {
        this.root.remove(h);
        h.material.dispose();
        this.hearts.splice(i, 1);
      }
    }
    // 멀리 있으면 그림자 생략
    const far = dist > 45;
    for (const m of this.meshes) m.castShadow = !far;
    this.root.visible = this.fade > 0.01;
    // 재질을 여럿이 같이 쓰므로 투명도 대신 크기로 나타나고 사라지게
    if (this.fade < 1) this.root.scale.setScalar(0.6 + 0.4 * this.fade);
    else this.root.scale.setScalar(1);
    return this.fade <= 0 && this.removing;
  }

  animate(dt, dist) {
    const j = this.j;
    // 팔: Z 회전이 음수면 왼팔이 바깥(-x)으로, 양수면 오른팔이 바깥(+x)으로 벌어진다
    const t = { hipY: 0.52, torsoX: 0, headX: 0, armLX: 0, armLZ: -0.08, armRX: 0, armRZ: 0.08, legLX: 0, legRX: 0, jump: 0 };
    const moving = this.anim === ANIM.WALK || this.anim === ANIM.RUN;
    const sp = this.isMe ? this.speed : Math.min(this.speed, 9);
    if (moving && sp > 0.3) {
      const run = this.anim === ANIM.RUN;
      this.phase += dt * (run ? 11 : 8.5) * Math.min(1.3, Math.max(0.5, sp / (run ? 7 : 3.6)));
      const s = Math.sin(this.phase);
      const amp = run ? 0.95 : 0.6;
      t.legLX = s * amp;
      t.legRX = -s * amp;
      t.armLX = -s * amp * 0.85;
      t.armRX = s * amp * 0.85;
      t.hipY = 0.52 + Math.abs(Math.cos(this.phase)) * (run ? 0.06 : 0.035);
      t.torsoX = run ? 0.18 : 0.05;
    } else if (this.anim === ANIM.SIT) {
      t.hipY = 0.2;
      t.legLX = -1.45;
      t.legRX = -1.45;
      t.armLX = -0.5;
      t.armRX = -0.5;
      t.torsoX = -0.05;
    } else if (this.anim === ANIM.PRAY) {
      t.hipY = 0.3;
      t.legLX = 1.5;
      t.legRX = 1.5;
      t.torsoX = 0.12;
      t.headX = 0.35;
      t.armLX = -1.15;
      t.armRX = -1.15;
      t.armLZ = 0.42;
      t.armRZ = -0.42;
    } else if (this.anim === ANIM.AIR) {
      t.legLX = -0.5;
      t.legRX = 0.3;
      t.armLX = -0.4;
      t.armRX = -0.4;
      t.armLZ = -0.5;
      t.armRZ = 0.5;
    } else {
      const b = Math.sin(performance.now() * 0.0018 + this.id);
      t.hipY = 0.52 + b * 0.006;
      t.armLZ = -0.08 - b * 0.02;
      t.armRZ = 0.08 + b * 0.02;
    }

    // 한 번 하는 동작 겹치기
    if (this.emote) {
      this.emoteT += dt;
      const total = EMOTE_TIME[this.emote];
      const p = this.emoteT / total;
      const env = Math.sin(Math.min(1, p) * Math.PI);
      const e = Math.min(1, env * 1.6);
      switch (this.emote) {
        case 'bow':
          t.torsoX += 0.75 * e;
          t.headX += 0.2 * e;
          t.armLX += 0.1 * e;
          t.armRX += 0.1 * e;
          break;
        case 'wave':
          t.armRZ = 2.6 * e + Math.sin(this.emoteT * 13) * 0.35 * e + 0.08 * (1 - e);
          t.armRX = -0.2 * e;
          break;
        case 'clap': {
          const c = Math.sin(this.emoteT * 18) * 0.22;
          t.armLX = -1.25 * e;
          t.armRX = -1.25 * e;
          t.armLZ = (0.5 - c) * e - 0.08 * (1 - e);
          t.armRZ = (-0.5 + c) * e + 0.08 * (1 - e);
          break;
        }
        case 'shout':
          t.armLZ = -2.9 * e;
          t.armRZ = 2.9 * e;
          t.armLX = -0.15 * e;
          t.armRX = -0.15 * e;
          t.headX -= 0.25 * e;
          t.jump = Math.abs(Math.sin(this.emoteT * 5)) * 0.18 * e;
          break;
        case 'heart':
          t.armLZ = -2.4 * e;
          t.armRZ = 2.4 * e;
          t.armLX = -0.3 * e;
          t.armRX = -0.3 * e;
          t.jump = Math.abs(Math.sin(this.emoteT * 7)) * 0.12 * e;
          break;
        default:
          break;
      }
      if (p >= 1) this.emote = null;
    }

    // 멀리 있는 사람은 덜 부드럽게(=계산 절약) 해도 티가 안 남
    const k = dist > 50 ? 30 : 14;
    for (const key in t) j[key] = damp(j[key], t[key], k, dt);
    this.hips.position.y = j.hipY + j.jump;
    this.torso.rotation.x = j.torsoX;
    this.headPivot.rotation.x = j.headX;
    this.armL.rotation.set(j.armLX, 0, j.armLZ);
    this.armR.rotation.set(j.armRX, 0, j.armRZ);
    this.legL.rotation.x = j.legLX;
    this.legR.rotation.x = j.legRX;
  }

  dispose() {
    if (this.label) {
      this.label.material.map.dispose();
      this.label.material.dispose();
    }
    if (this.bubble) {
      this.bubble.material.map.dispose();
      this.bubble.material.dispose();
    }
    this.blob.material.dispose();
    for (const h of this.hearts) h.material.dispose();
    this.root.removeFromParent();
  }
}

function smooth(e0, e1, x) {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}
