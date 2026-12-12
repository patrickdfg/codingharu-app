// 내 캐릭터 조작: 키보드(WASD)·화면 누르기·가상 조이스틱, 카메라(3인칭·1인칭·따라가기·자유 관람)
import * as THREE from 'three';
import { ANIM } from './protocol.js';
import { groundHeight, resolveMove, SPAWN, LAKE, pondEdge } from './map.js';
import {
  FIRST,
  FREE,
  isCameraMode,
  lookYaw,
  lookPitch,
  clampEyePitch,
  clampOrbitPitch,
  panByDrag,
  makeCamState,
  cameraStep,
  switchMode,
  resetView,
  blendFromRig,
  buildTriGrid,
  gridRaycast,
  gridRayMarks,
  gridHitNormal,
} from './camera-math.js';

const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
function angleDamp(a, b, k, dt) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * (1 - Math.exp(-k * dt));
}

const WALK = 3.8;
const RUN = 7.5;
const GRAVITY = 20;
const JUMP_V = 6.4;

export class LocalPlayer {
  constructor(camera, canvas, { onTapGround, isTyping } = {}) {
    this.camera = camera;
    this.canvas = canvas;
    this.onTapGround = onTapGround || (() => {});
    this.isTyping = isTyping || (() => false);

    this.x = SPAWN.x;
    this.z = SPAWN.z;
    this.y = groundHeight(this.x, this.z);
    this.rot = SPAWN.rot;
    this.vy = 0;
    this.air = false;
    this.speed = 0;
    this.stateAnim = ANIM.IDLE;
    this.anim = ANIM.IDLE;
    this.moveTarget = null;
    this.stuckT = 0;
    this.enabled = false;

    this.keys = new Set();
    this.runToggle = false;
    this.joy = { x: 0, y: 0, active: false };

    this.yaw = 0;
    this.pitch = 0.32;
    this.dist = 9;
    this.distTarget = 9;
    this.landmarkView = null;
    this.focus = new THREE.Vector3(this.x, this.y + 1.35, this.z);
    this.introT = 0;

    this.pointers = new Map();
    this.pinchDist = 0;
    /** 카메라를 가리는 물체 목록 (지붕·큰 바위 등) */
    this.occluders = [];
    this.faders = [];
    this.ray = new THREE.Raycaster();
    this.camDir = new THREE.Vector3();
    // ── 시점 (docs/dev/CONTRACTS.md 2.6). features/camera.js 가 enableCameraModes() 로 켜기 전에는 아래 값이 쓰이지 않고 예전 3인칭 그대로다 ──
    /** 'third' | 'first' | 'follow' | 'free' — 바꿀 때는 setCameraMode() */
    this.cameraMode = 'third';
    this.camModes = false;
    /** 끌어서 돌리는 민감도 배율 (0.3~2.5) · 위아래 반대 */
    this.camSens = 1;
    this.camInvertY = false;
    /** 카메라가 머리 가까이 있어 내 캐릭터를 그리면 화면을 가릴 때 true (features/camera.js 가 그리기 직전에 숨긴다) */
    this.hideSelf = false;
    /** 시점이 바뀌면 불린다: (mode, 이전 mode, 누가: 'user'|'key'|'setting'|'move'|'api') */
    this.onCameraMode = null;
    this.lookActive = false;
    this.cam = null;
    this.bindInput();
  }

  setPosition(x, z, rot = this.rot) {
    this.x = x;
    this.z = z;
    this.y = groundHeight(x, z);
    this.vy = 0;
    this.air = false;
    this.rot = rot;
    this.moveTarget = null;
    this.focus.set(x, this.y + 1.35, z);
    if (this.cam && this.cam.st) this.cam.st.init = false; // 시점 모드: 옮긴 자리에서 카메라를 새로 잡는다
    if(this.landmarkView) this.pitch=this.landmarkView.returnPitch;
    this.landmarkView = null;
  }

  /** 실제 관람 지점에서 물가를 내다보거나 작은 돌의 표면을 돌려 본다. */
  frameLandmark(x,z,view) {
    const returnPitch = this.pitch;
    let y, distance, frameSpan;
    if (view.width) {
      y = groundHeight(x, z) + view.height;
      this.pitch = view.pitch;
    } else {
      // Place the eye on the promenade so objects behind the walker cannot obscure the view.
      distance = 4;
      const eyeY = this.y + view.eyeHeight,
        dx = x - this.x,
        dz = z - this.z,
        span = Math.hypot(dx, dz);
      this.pitch = Math.atan2(eyeY - view.targetY, span);
      frameSpan = Math.hypot(span, eyeY - view.targetY);
      const forward = (distance * Math.cos(this.pitch)) / span;
      x = this.x + dx * forward;
      z = this.z + dz * forward;
      y = eyeY - distance * Math.sin(this.pitch);
    }
    this.landmarkView = { x, y, z, width: view.width, frame: view.frame, magnification: 1, frameSpan, distance, fromX: this.x, fromZ: this.z, returnPitch };
    this.focus.set(x, y, z);
  }

  /** 카메라를 캐릭터 뒤쪽으로 */
  faceCameraBehind() {
    this.yaw = this.rot + Math.PI;
  }

  setState(anim) {
    this.stateAnim = this.stateAnim === anim ? ANIM.IDLE : anim;
    this.moveTarget = null;
  }

  jump() {
    if (this.air || !this.enabled) return;
    this.vy = JUMP_V;
    this.air = true;
    this.stateAnim = ANIM.IDLE;
  }

  // ───────────────────────── 입력 ─────────────────────────
  bindInput() {
    const c = this.canvas;
    window.addEventListener('keydown', (e) => {
      if (this.isTyping(e)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      this.keys.add(e.code);
      if (e.code === 'Space') {
        e.preventDefault();
        this.jump();
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());

    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), drag: false });
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        this.pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
        for (const p of this.pointers.values()) p.drag = true;
      }
    });
    c.addEventListener('pointermove', (e) => {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (this.pinchDist > 0 && d > 0) {
          this.zoom(this.pinchDist / d);
          for (const pointer of this.pointers.values()) pointer.drag = true;
        }
        this.pinchDist = d;
        // 자유 관람: 두 손가락을 같이 끌면 보는 자리를 옮긴다 (손가락마다 절반씩 = 두 손가락 가운데 점의 움직임)
        if (this.camModes && this.cameraMode === 'free' && !this.landmarkView) this.panCamera(dx * 0.5, dy * 0.5);
        return;
      }
      if (!p.drag && Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > 6) p.drag = true;
      if (p.drag) {
        if (this.camModes && !this.landmarkView) this.lookDrag(dx, dy, e);
        else {
          const k = e.pointerType === 'touch' ? 0.0075 : 0.0055;
          this.yaw -= dx * k;
          const minPitch = this.landmarkView?.frame ? -.95 : -.05;
          this.pitch = Math.min(1.35, Math.max(minPitch, this.pitch + dy * k * 0.8));
        }
      }
    });
    const end = (e) => {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.pinchDist = 0;
      if (this.pointers.size === 0) this.lookActive = false;
      if (!p.drag && performance.now() - p.t < 450 && e.type === 'pointerup' && e.button === 0) {
        const hit = this.pickGround(e.clientX, e.clientY);
        if (hit && this.enabled) {
          this.moveTarget = hit;
          this.stuckT = 0;
          this.stateAnim = ANIM.IDLE;
          this.onTapGround(hit);
        }
      }
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    c.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoom(Math.exp(e.deltaY * 0.0012));
      },
      { passive: false },
    );
  }

  zoom(f) {
    if (this.landmarkView?.frame) {
      this.landmarkView.magnification = THREE.MathUtils.clamp(this.landmarkView.magnification / f, .8, 4);
    } else if (this.camModes && this.cameraMode === 'first' && !this.landmarkView) {
      // 1인칭: 거리 대신 당겨 보기 (1~3배)
      const st = this.cam.st;
      st.eyeZoom = Math.min(FIRST.zoomMax, Math.max(1, st.eyeZoom / f));
    } else if (this.camModes && this.cameraMode === 'free' && !this.landmarkView) {
      this.distTarget = Math.min(FREE.distMax, Math.max(FREE.distMin, this.distTarget * f));
    } else {
      this.distTarget = Math.min(30, Math.max(2.4, this.distTarget * f));
    }
  }

  // ───────────────────────── 시점 ─────────────────────────
  /** 시점 기능 켜기. 기능 플래그 cameraModes 가 켜져 있을 때 features/camera.js 가 한 번 부른다 */
  enableCameraModes() {
    if (this.camModes) return;
    const env = { ground: cameraFloor, ray: null, cos: 1, nx: 0, ny: 0, nz: 0, lead: false, fov: this.camera.fov, pose: 0, dragging: false, turning: false };
    const cam = (this.cam = { st: makeCamState(), env, baseNear: this.camera.near, occ: null, fade: null, fadeMats: [], marks: new Uint8Array(1), marksOn: false, occN: -1, fadeN: -1, buildMs: 0 });
    env.ray = (ox, oy, oz, dx, dy, dz, far) => {
      if (cam.occ) {
        const t = gridRaycast(cam.occ, ox, oy, oz, dx, dy, dz, far);
        env.cos = gridHitNormal(cam.occ, dx, dy, dz, env); // 닿은 면의 법선도 env.nx·ny·nz 에 남긴다
        return t;
      }
      // 격자를 만들지 못했을 때만: 예전 방식 (three.js 광선)
      this.ray.ray.origin.set(ox, oy, oz);
      this.ray.ray.direction.set(dx, dy, dz);
      this.ray.far = far;
      const h = this.ray.intersectObjects(this.occluders, false)[0];
      return h ? h.distance : Infinity;
    };
    this.camModes = true;
    this.buildCameraCollision();
  }

  /**
   * 가림 물체(occluders)와 옅어지는 지붕(faders)의 삼각형을 격자에 담는다.
   * 시점 기능을 켤 때 한 번, 그리고 목록의 길이가 바뀌면 다시 만든다. 물체를 제자리에서 고쳤다면 직접 부른다.
   */
  buildCameraCollision() {
    const cam = this.cam;
    if (!cam) return;
    const t0 = performance.now();
    cam.occN = this.occluders.length;
    cam.fadeN = this.faders.length;
    // 지붕: 무리(fadeGroup)마다 번호를 붙이고, 재질은 무리마다 따로 갖게 한다.
    // (여러 정자가 재질 하나를 같이 쓰면 한 정자만 옅게 할 수 없다 — 분석 CC-14. 모양은 그대로다)
    const groups = []; // 번호 → 무리
    const owner = new Map(); // 재질 → 그 재질을 처음 쓴 무리의 번호
    const clones = new Map(); // 다른 무리 몫으로 따로 만든 재질
    const seen = new Set();
    const tags = [];
    cam.fadeMats = [];
    for (const m of this.faders) {
      const key = m.userData.fadeGroup || m;
      let tag = groups.indexOf(key);
      if (tag < 0) tag = groups.push(key) - 1;
      tags.push(tag);
      let mat = m.material;
      if (!mat || Array.isArray(mat)) continue;
      const first = owner.get(mat);
      if (first === undefined) owner.set(mat, tag);
      else if (first !== tag) {
        const k = mat.uuid + '/' + tag;
        let c = clones.get(k);
        if (!c) clones.set(k, (c = mat.clone()));
        m.material = mat = c;
      }
      if (!seen.has(mat)) {
        seen.add(mat);
        cam.fadeMats.push({ mat, tag });
      }
    }
    cam.fadeTags = tags;
    cam.marks = new Uint8Array(Math.max(1, groups.length));
    cam.marksOn = false;
    try {
      cam.occ = soupGrid(this.occluders, null);
      cam.fade = soupGrid(this.faders, tags);
    } catch (err) {
      console.warn('[camera] 가림 격자를 만들지 못해 예전 방식으로 검사합니다', err);
      cam.occ = null;
      cam.fade = null;
    }
    cam.env.lead = !!cam.occ;
    cam.st.r0 = NaN; // 다음 프레임에 다시 검사
    cam.buildMs = performance.now() - t0;
  }

  /**
   * 시점 바꾸기: 'third'(3인칭) · 'first'(1인칭) · 'follow'(진행 방향 따라가기) · 'free'(자유 관람).
   * 0.3~0.5초에 걸쳐 부드럽게 넘어간다 (instant 이면 바로). 바뀌었으면 true.
   * 시점 기능이 꺼져 있으면(플래그 cameraModes) 아무것도 하지 않고 false.
   */
  setCameraMode(mode, { instant = false, by = 'api' } = {}) {
    if (!this.camModes || !isCameraMode(mode) || mode === this.cameraMode) return false;
    const before = this.cameraMode;
    if (mode === 'free') this.moveTarget = null; // 서서 둘러보려는 것이므로 누른 곳으로 걸어가던 것은 멈춘다
    switchMode(this.cam.st, this, mode, instant || !this.enabled);
    if (this.onCameraMode) this.onCameraMode(this.cameraMode, before, by);
    return true;
  }
  /** 자유 관람이 끝나면(캐릭터가 움직이면) 돌아갈 시점 */
  get cameraReturnMode() {
    return this.cam ? this.cam.st.returnMode : 'third';
  }

  /** 기본 방향·거리로: 카메라를 캐릭터 뒤, 기본 높이·거리로 (0.3~0.5초에 걸쳐). 명소 관람 시점이면 그것부터 끝낸다 */
  resetCamera() {
    if (!this.camModes) {
      this.faceCameraBehind();
      return;
    }
    if (this.landmarkView) this.endLandmarkView();
    resetView(this.cam.st, this);
  }

  /** 명소 관람 시점(frameLandmark)을 끝내고 지금 시점으로 부드럽게 넘어간다 */
  endLandmarkView() {
    const view = this.landmarkView;
    if (!view) return;
    if (this.camModes) {
      const pose = this.anim === ANIM.SIT ? 1 : this.anim === ANIM.PRAY ? 2 : 0;
      blendFromRig(this.cam.st, this, this.focus.x, this.focus.y, this.focus.z, this.yaw, this.pitch, this.camera.position.distanceTo(this.focus), this.camera.zoom, pose);
    }
    this.pitch = view.returnPitch;
    this.landmarkView = null;
  }

  /** 끌어서 둘러보기 (시점 기능이 켜져 있을 때): 민감도·위아래 반대·시점별 한계 */
  lookDrag(dx, dy, e) {
    const touch = e.pointerType === 'touch';
    const mode = this.cameraMode;
    // 자유 관람: 오른쪽(가운데) 단추나 Shift 를 누르고 끌면 보는 자리를 옮긴다
    if (mode === 'free' && ((e.buttons & 6) !== 0 || e.shiftKey)) {
      this.panCamera(dx, dy);
      return;
    }
    const lens = mode === 'first' ? this.cam.st.eyeZoom : 1; // 당겨 볼수록 천천히 돈다
    this.yaw += lookYaw(dx, touch, this.camSens, lens);
    const pitch = this.pitch + lookPitch(dy, touch, this.camSens, this.camInvertY, lens);
    this.pitch = mode === 'first' ? clampEyePitch(pitch) : mode === 'free' ? Math.min(FREE.pitchMax, Math.max(FREE.pitchMin, pitch)) : clampOrbitPitch(pitch);
    this.lookActive = true;
  }

  /** 자유 관람: 화면을 (dx, dy) 픽셀 끈 만큼 보는 자리를 옮긴다 (정해진 반지름·높이 안에서만) */
  panCamera(dx, dy) {
    if (!this.camModes || this.cameraMode !== 'free') return;
    panByDrag(this.cam.st.pan, dx, dy, this.yaw, this.pitch, this.dist, this.camera.fov, this.canvas.clientHeight || window.innerHeight);
    this.lookActive = true;
  }

  /** 시점 기능이 켜져 있을 때의 카메라 한 프레임. 명소 관람 시점이면 false 를 돌려주고 예전 카메라가 맡는다 */
  updateCameraModes(dt) {
    const cam = this.cam;
    const camera = this.camera;
    const view = this.landmarkView;
    if (view) {
      if (this.air || Math.hypot(this.x - view.fromX, this.z - view.fromZ) > 0.32) this.endLandmarkView();
      else {
        if (camera.near !== cam.baseNear) {
          camera.near = cam.baseNear;
          camera.updateProjectionMatrix();
        }
        this.hideSelf = false;
        // 지붕 옅게 하기도 그동안은 예전 카메라가 맡는다 (돌아왔을 때 옛 표시가 남아 있지 않게 지운다)
        if (cam.marksOn) cam.marks.fill(0);
        cam.marksOn = false;
        return false;
      }
    }
    if (this.occluders.length !== cam.occN || this.faders.length !== cam.fadeN) this.buildCameraCollision();
    const env = cam.env;
    env.fov = camera.fov;
    env.pose = this.anim === ANIM.SIT ? 1 : this.anim === ANIM.PRAY ? 2 : 0;
    env.dragging = this.lookActive;
    env.turning = this.enabled && (this.keys.has('KeyQ') || this.keys.has('KeyE'));
    const before = this.cameraMode;
    const o = cameraStep(cam.st, this, env, dt);
    camera.position.set(o.cx, o.cy, o.cz);
    camera.lookAt(o.cx + o.dx, o.cy + o.dy, o.cz + o.dz);
    const near = o.tight ? FIRST.near : cam.baseNear;
    if (camera.zoom !== o.lens || camera.near !== near) {
      camera.zoom = o.lens;
      camera.near = near;
      camera.updateProjectionMatrix();
    }
    this.focus.set(cam.st.fx, cam.st.fy, cam.st.fz);
    this.hideSelf = o.hide;
    this.fadeRoofs(dt, o);
    if (this.cameraMode !== before && this.onCameraMode) this.onCameraMode(this.cameraMode, before, 'move');
    return true;
  }

  /** 정자 지붕처럼 얇은 것은 카메라와 캐릭터 사이에 있을 때 옅게 (1인칭에서는 모두 원래대로) */
  fadeRoofs(dt, o) {
    const cam = this.cam;
    const mats = cam.fadeMats;
    if (!mats.length) return;
    const marks = cam.marks;
    if (o.fade) {
      if (o.fresh || !cam.marksOn) {
        marks.fill(0);
        if (cam.fade) gridRayMarks(cam.fade, o.ox, o.oy, o.oz, o.ex, o.ey, o.ez, o.far, marks);
        else {
          this.ray.ray.origin.set(o.ox, o.oy, o.oz);
          this.ray.ray.direction.set(o.ex, o.ey, o.ez);
          this.ray.far = o.far;
          for (const h of this.ray.intersectObjects(this.faders, false)) marks[cam.fadeTags[this.faders.indexOf(h.object)]] = 1;
        }
        cam.marksOn = true;
      }
    } else if (cam.marksOn) {
      marks.fill(0);
      cam.marksOn = false;
    }
    for (let i = 0; i < mats.length; i++) {
      const mat = mats[i].mat;
      const target = marks[mats[i].tag] ? 0.15 : 1;
      if (mat.opacity === target) continue;
      let v = damp(mat.opacity, target, 10, dt);
      if (Math.abs(v - target) < 0.004) v = target;
      mat.opacity = v;
      const tr = v < 0.985;
      if (mat.transparent !== tr) {
        mat.transparent = tr;
        mat.depthWrite = !tr;
        mat.needsUpdate = true;
      }
    }
  }

  bindJoystick(base, knob) {
    let id = null;
    let cx = 0;
    let cy = 0;
    const R = 46;
    const move = (e) => {
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const d = Math.hypot(dx, dy);
      if (d > R) {
        dx = (dx / d) * R;
        dy = (dy / d) * R;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.joy.x = dx / R;
      this.joy.y = -dy / R;
    };
    base.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      id = e.pointerId;
      base.setPointerCapture(id);
      const r = base.getBoundingClientRect();
      cx = r.left + r.width / 2;
      cy = r.top + r.height / 2;
      this.joy.active = true;
      this.moveTarget = null;
      move(e);
    });
    base.addEventListener('pointermove', (e) => {
      if (e.pointerId === id) move(e);
    });
    const release = () => {
      const was = id;
      id = null;
      this.joy.active = false;
      this.joy.x = this.joy.y = 0;
      knob.style.transform = '';
      if (was !== null && typeof base.hasPointerCapture === 'function' && base.hasPointerCapture(was)) {
        try {
          base.releasePointerCapture(was);
        } catch {
          /* 이미 풀림 */
        }
      }
    };
    const up = (e) => {
      if (e.pointerId !== id) return;
      release();
    };
    base.addEventListener('pointerup', up);
    base.addEventListener('pointercancel', up);
    // 잡고 있는 동안 조이스틱이 숨겨지거나(작품 상세 창 등) 브라우저가 잡기를 풀면 놓은 것으로 친다 — 손을 뗀 뒤에도 계속 걷지 않게
    base.addEventListener('lostpointercapture', up);
    /** 조이스틱을 놓은 것으로 친다 (조이스틱을 숨기는 쪽이 부른다) */
    this.releaseJoystick = release;
  }

  /** 화면 좌표 → 땅 위의 점 (높이 함수를 따라 광선을 진행) */
  pickGround(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const o = ray.ray.origin;
    const d = ray.ray.direction;
    let prev = 0;
    let t = 0.5;
    while (t < 320) {
      const px = o.x + d.x * t;
      const py = o.y + d.y * t;
      const pz = o.z + d.z * t;
      if (py <= groundHeight(px, pz)) {
        let lo = prev;
        let hi = t;
        for (let i = 0; i < 8; i++) {
          const m = (lo + hi) / 2;
          if (o.y + d.y * m <= groundHeight(o.x + d.x * m, o.z + d.z * m)) hi = m;
          else lo = m;
        }
        const x = o.x + d.x * hi;
        const z = o.z + d.z * hi;
        return new THREE.Vector3(x, groundHeight(x, z), z);
      }
      prev = t;
      t += 0.4 + t * 0.012;
    }
    return null;
  }

  // ───────────────────────── 매 프레임 ─────────────────────────
  update(dt) {
    let ix = 0;
    let iy = 0;
    if (this.enabled) {
      const k = this.keys;
      if (k.has('KeyW') || k.has('ArrowUp')) iy += 1;
      if (k.has('KeyS') || k.has('ArrowDown')) iy -= 1;
      if (k.has('KeyA') || k.has('ArrowLeft')) ix -= 1;
      if (k.has('KeyD') || k.has('ArrowRight')) ix += 1;
      if (k.has('KeyQ')) this.yaw += dt * 1.8;
      if (k.has('KeyE')) this.yaw -= dt * 1.8;
      if (this.joy.active) {
        ix += this.joy.x;
        iy += this.joy.y;
      }
    }
    let mag = Math.hypot(ix, iy);
    let dirX = 0;
    let dirZ = 0;
    if (mag > 0.08) {
      this.moveTarget = null;
      const fx = -Math.sin(this.yaw);
      const fz = -Math.cos(this.yaw);
      const rx = Math.cos(this.yaw);
      const rz = -Math.sin(this.yaw);
      dirX = fx * iy + rx * ix;
      dirZ = fz * iy + rz * ix;
      const l = Math.hypot(dirX, dirZ);
      dirX /= l;
      dirZ /= l;
      mag = Math.min(1, mag);
    } else if (this.moveTarget) {
      const dx = this.moveTarget.x - this.x;
      const dz = this.moveTarget.z - this.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.5) {
        this.moveTarget = null;
        mag = 0;
      } else {
        dirX = dx / d;
        dirZ = dz / d;
        mag = 1;
      }
    } else mag = 0;

    const running = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.runToggle || (this.joy.active && Math.hypot(this.joy.x, this.joy.y) > 0.92) || (this.moveTarget && Math.hypot(this.moveTarget.x - this.x, this.moveTarget.z - this.z) > 25);
    const want = mag * (running ? RUN : WALK);
    this.speed = damp(this.speed, want, 10, dt);
    if (mag > 0) this.stateAnim = ANIM.IDLE;

    if (this.speed > 0.05 && (mag > 0 || this.speed > 0.2)) {
      if (mag > 0) this.rot = angleDamp(this.rot, Math.atan2(dirX, dirZ), 12, dt);
      const mx = Math.sin(this.rot) * this.speed * dt;
      const mz = Math.cos(this.rot) * this.speed * dt;
      const [nx, nz] = resolveMove(this.x, this.z, this.x + mx, this.z + mz);
      const progressed = Math.hypot(nx - this.x, nz - this.z);
      if (this.moveTarget) {
        // 막혀서 못 가면 멈춤
        if (progressed < this.speed * dt * 0.25) this.stuckT += dt;
        else this.stuckT = 0;
        if (this.stuckT > 0.8) this.moveTarget = null;
      }
      this.x = nx;
      this.z = nz;
    }

    // 높이
    const gy = groundHeight(this.x, this.z);
    if (this.air) {
      this.vy -= GRAVITY * dt;
      this.y += this.vy * dt;
      if (this.y <= gy) {
        this.y = gy;
        this.vy = 0;
        this.air = false;
      }
    } else if (gy < this.y - 0.9) {
      this.air = true;
      this.vy = 0;
    } else {
      this.y = damp(this.y, gy, 22, dt);
    }

    if (this.air) this.anim = ANIM.AIR;
    else if (this.speed > 0.4) this.anim = this.speed > (WALK + RUN) / 2 ? ANIM.RUN : ANIM.WALK;
    else this.anim = this.stateAnim;

    this.updateCamera(dt);
  }

  updateCamera(dt) {
    // 시점 기능이 켜져 있으면 새 카메라가 맡는다 (명소 관람 시점일 때만 아래 예전 카메라로 내려온다)
    if (this.camModes && this.updateCameraModes(dt)) return;
    this.dist = damp(this.dist, this.distTarget, 8, dt);
    if (
      this.landmarkView &&
      (this.air || Math.hypot(this.x - this.landmarkView.fromX, this.z - this.landmarkView.fromZ) > 0.32)
    ) {
      this.pitch = this.landmarkView.returnPitch;
      this.landmarkView = null;
    }
    const view = this.landmarkView;
    // Frame both the crest and the receiving pool from the actual walking spot.
    // A portrait viewport fits the same subject horizontally; walking restores the normal lens.
    let zoom = 1;
    if (view?.frame) {
      const visibleHeight = 2 * view.frameSpan * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
      zoom = view.magnification * Math.min(visibleHeight / view.frame[1], (visibleHeight * this.camera.aspect) / view.frame[0]);
    }
    if (this.camera.zoom !== zoom) {
      this.camera.zoom = zoom;
      this.camera.updateProjectionMatrix();
    }
    const fy = view?.y ?? this.y + (this.anim === ANIM.SIT || this.anim === ANIM.PRAY ? 1.0 : 1.35);
    this.focus.x = damp(this.focus.x, view?.x ?? this.x, 14, dt);
    this.focus.y = damp(this.focus.y, fy, 8, dt);
    this.focus.z = damp(this.focus.z, view?.z ?? this.z, 14, dt);
    const cp = Math.cos(this.pitch);
    const frameWidth = 1.48 * Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.aspect;
    const distance = view?.frame ? view.distance : view ? (this.dist / 9) * (view.distance ?? Math.max(3.45, view.width / frameWidth)) : this.dist;
    const cam = this.camera.position;
    cam.set(
      this.focus.x + Math.sin(this.yaw) * cp * distance,
      this.focus.y + Math.sin(this.pitch) * distance,
      this.focus.z + Math.cos(this.yaw) * cp * distance,
    );
    this.camDir.subVectors(cam, this.focus);
    const len = this.camDir.length();
    this.camDir.divideScalar(len);
    this.ray.set(this.focus, this.camDir);
    this.ray.far = len;
    // 정자 지붕처럼 얇은 것은 반투명하게
    if (this.faders.length) {
      const hits = this.ray.intersectObjects(this.faders, false);
      const groups = new Set(hits.map((h) => h.object.userData.fadeGroup || h.object));
      for (const m of this.faders) {
        const target = groups.has(m.userData.fadeGroup || m) ? 0.15 : 1;
        const mat = m.material;
        mat.opacity = damp(mat.opacity, target, 10, dt);
        const tr = mat.opacity < 0.985;
        if (mat.transparent !== tr) {
          mat.transparent = tr;
          mat.depthWrite = !tr;
          mat.needsUpdate = true;
        }
      }
    }
    // 큰 바위·건물이 가리면 카메라를 그 앞으로 당김
    if (this.occluders.length) {
      const hit = this.ray.intersectObjects(this.occluders, false)[0];
      if (hit) cam.copy(this.focus).addScaledVector(this.camDir, Math.max(0.6, hit.distance - 0.35));
    }
    const floor = groundHeight(cam.x, cam.z) + 0.6;
    if (cam.y < floor) cam.y = floor;
    this.camera.lookAt(this.focus);
  }
}

// ───────────────────────── 시점: 도우미 ─────────────────────────
/** 카메라가 내려갈 수 있는 바닥: 땅(계단·마루 포함)과 월명호 수면 가운데 높은 쪽 — 물속에서 올려다보는 화면이 되지 않게 */
function cameraFloor(x, z) {
  const h = groundHeight(x, z);
  return h < LAKE.water && pondEdge(x, z) < 0 ? LAKE.water : h;
}

const _m = new THREE.Matrix4();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
/** 메시에서 광선 검사 대상이 되는 꼭짓점 번호 구간들: fn(시작, 끝, 재질). three.js 의 Mesh.raycast 가 보는 범위와 같다 */
function triangleRanges(mesh, fn) {
  const g = mesh.geometry;
  const pos = g && g.attributes.position;
  const mat = mesh.material;
  if (!pos || !mat) return;
  const total = g.index ? g.index.count : pos.count;
  const d0 = Math.max(0, g.drawRange.start);
  const d1 = Math.min(total, g.drawRange.start + g.drawRange.count);
  if (Array.isArray(mat)) {
    for (const grp of g.groups) if (mat[grp.materialIndex]) fn(Math.max(grp.start, d0), Math.min(grp.start + grp.count, d1), mat[grp.materialIndex]);
  } else fn(d0, d1, mat);
}
/** 메시들의 삼각형을 세계 좌표로 모아 격자로 만든다. tags[i] = i번째 메시에 붙일 번호 (없으면 메시 순번) */
function soupGrid(meshes, tags) {
  let count = 0;
  for (const m of meshes) {
    const copies = m.isInstancedMesh ? m.count : 1;
    triangleRanges(m, (s, e) => {
      if (e > s) count += Math.floor((e - s) / 3) * copies;
    });
  }
  const tri = new Float32Array(count * 9);
  const side = new Uint8Array(count);
  const tag = new Uint16Array(count);
  let n = 0;
  for (let i = 0; i < meshes.length; i++) {
    const mesh = meshes[i];
    const t = tags ? tags[i] : i;
    const pos = mesh.geometry && mesh.geometry.attributes.position;
    const index = mesh.geometry && mesh.geometry.index;
    mesh.updateWorldMatrix(true, false);
    const copies = mesh.isInstancedMesh ? mesh.count : 1;
    for (let k = 0; k < copies; k++) {
      if (mesh.isInstancedMesh) {
        mesh.getMatrixAt(k, _m);
        _m.premultiply(mesh.matrixWorld);
      } else _m.copy(mesh.matrixWorld);
      const flip = _m.determinant() < 0; // 뒤집힌(거울) 물체는 앞뒤가 바뀐다
      triangleRanges(mesh, (start, end, material) => {
        const sd = material.side === THREE.BackSide ? 1 : material.side === THREE.DoubleSide ? 2 : 0;
        for (let j = start; j + 2 < end; j += 3) {
          const ia = index ? index.getX(j) : j;
          const ib = index ? index.getX(j + 1) : j + 1;
          const ic = index ? index.getX(j + 2) : j + 2;
          _a.fromBufferAttribute(pos, ia).applyMatrix4(_m);
          _b.fromBufferAttribute(pos, flip ? ic : ib).applyMatrix4(_m);
          _c.fromBufferAttribute(pos, flip ? ib : ic).applyMatrix4(_m);
          const o = n * 9;
          tri[o] = _a.x;
          tri[o + 1] = _a.y;
          tri[o + 2] = _a.z;
          tri[o + 3] = _b.x;
          tri[o + 4] = _b.y;
          tri[o + 5] = _b.z;
          tri[o + 6] = _c.x;
          tri[o + 7] = _c.y;
          tri[o + 8] = _c.z;
          side[n] = sd;
          tag[n] = t;
          n++;
        }
      });
    }
  }
  return buildTriGrid(tri, side, tag, n, 4);
}
