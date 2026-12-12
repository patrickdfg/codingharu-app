// 성령길(아스팔트)·성자길(콘크리트): 길 표면과 통로의 촘촘한 지형.
// 배치 계산은 순수 모듈 trails-layout.js 가 하고, 여기서는 그 결과를 메시로 만들어 필요할 때만 짓고 보인다.
//   · 길 둘레의 12 m 칸은 지형 메시(scene/terrain.js)에서 도려내져 있다. 그 자리를
//       가까울 때 → 토막마다의 촘촘한 지형(terrainHeight 그대로, 포장 밑은 내려 그림) + 길 표면
//       멀 때     → 원래의 성긴 칸(메움 메시: 도려내기 전과 똑같은 꼭짓점·법선) 으로 메운다.
//   · 토막은 zones.js 의 ZONE_SECTIONS (160 m 안팎). 플레이어에게서 220 m 안에 들면 짓고 300 m 를 넘으면 숨긴다.
//     짓는 일은 프레임마다 몇 ms 씩 나눠 한다 (work: 땅은 칸의 한 줄씩, 길 표면은 줄 하나씩, 메시 만들기는 따로).
//     발밑 70 m 안의 토막만 기다리지 않고 바로 짓는다 (바로 가기·이어하기).
//   · 길가의 나무는 여기서 짓지 않는다: 숲(scene/nature.js buildForest)이 처음에 함께 심어 늘 보인다 (충돌체도 거기서).
import * as THREE from 'three';
import { rng, fbm, polyDist } from '../map.js';
import { TRAIL_BY_ID } from '../trails-data.js';
import { ZONE_SECTIONS, ZONE_SHOW_RANGE, ZONE_HIDE_RANGE, sectionDistance } from '../zones.js';
import { CELL, CORRIDOR_CELLS, SECTION_CELLS, VERGE_TONES, createRibbon, createCorridorTerrain, gridSampler, trailClearingAt, vergeAt } from '../trails-layout.js';
import { groundColor, groundExtras, TERRAIN_STEP } from './terrain.js';
import { canvasTex } from './kit.js';

/** 통로의 촘촘한 지형 간격 (m): 부모 격자 간격의 절반 */
export const CORRIDOR_STEP = { low: 1.5, high: 1 };
/** 이 거리 안의 토막은 기다리지 않고 바로 짓는다 (바로 가기로 길 위에 내렸을 때 발밑이 비지 않게) */
const BUILD_NOW_RANGE = 70;

const smooth = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
const srgb = ([r, g, b]) => new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace);
const TONES = Object.fromEntries(Object.entries(VERGE_TONES).map(([k, v]) => [k, srgb(v)]));
const BARE = srgb([0.74, 0.68, 0.55]);
const MEADOW = srgb([0.47, 0.6, 0.3]);
const ORCHARD = srgb([0.4, 0.52, 0.27]);
const ROCKY = srgb([0.5, 0.47, 0.42]);

// ───────────────────────── 재질 ─────────────────────────
/** 흰 콘크리트: 드론 사진의 밝은 잿빛. 줄눈과 판마다의 밝기는 꼭짓점 색이 맡고, 여기서는 쓸어 낸 결과 얼룩만 그린다 (무늬 좌표 = 세계 좌표 4 m) */
function concreteMaterial() {
  const rand = rng(8127);
  const map = canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#dedcd3';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      ctx.fillStyle = i % 3 ? 'rgba(96,92,80,.07)' : 'rgba(255,255,248,.3)';
      ctx.fillRect(rand() * w, rand() * h, rand() * 1.8 + 0.6, rand() * 1.8 + 0.6);
    }
    for (let i = 0; i < 26; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const r = 10 + rand() * 34;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, i % 4 ? 'rgba(120,112,96,.10)' : 'rgba(255,255,250,.16)');
      g.addColorStop(1, 'rgba(120,112,96,0)');
      ctx.fillStyle = g;
      // 무늬가 이어지게 가장자리를 넘는 얼룩은 맞은편에도 그린다
      for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) ctx.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
    }
  });
  return new THREE.MeshLambertMaterial({ map, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
}
/** 아스팔트: 짙은 잿빛 바탕에 닳은 바퀴 자국과 희미한 가장자리 선 (무늬 좌표 = 가로 0~1, 세로 12 m) */
function asphaltMaterial() {
  const rand = rng(4409);
  const map = canvasTex(128, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#6a6b6d';
    ctx.fillRect(0, 0, w, h);
    // 세로로 길게 번진 얼룩 (포장한 날이 다른 자리, 물 자국) — 무늬가 되풀이되어 보이지 않게 옅게
    for (let i = 0; i < 9; i++) {
      const y = rand() * h;
      const len = 120 + rand() * 260;
      const g = ctx.createLinearGradient(0, y, 0, y + len);
      const tone = i % 2 ? '52,52,56' : '128,128,124';
      g.addColorStop(0, `rgba(${tone},0)`);
      g.addColorStop(0.5, `rgba(${tone},.10)`);
      g.addColorStop(1, `rgba(${tone},0)`);
      ctx.fillStyle = g;
      for (const dy of [-h, 0]) ctx.fillRect(0, y + dy, w, len);
    }
    for (let i = 0; i < 26000; i++) {
      const v = rand();
      ctx.fillStyle = v < 0.5 ? 'rgba(30,30,32,.16)' : v < 0.85 ? 'rgba(170,170,165,.13)' : 'rgba(215,210,198,.22)';
      ctx.fillRect(rand() * w, rand() * h, rand() * 1.5 + 0.5, rand() * 1.5 + 0.5);
    }
    // 바퀴가 닳게 한 두 줄
    for (const u of [0.3, 0.7]) {
      const g = ctx.createLinearGradient((u - 0.13) * w, 0, (u + 0.13) * w, 0);
      g.addColorStop(0, 'rgba(150,150,146,0)');
      g.addColorStop(0.5, 'rgba(150,150,146,.15)');
      g.addColorStop(1, 'rgba(150,150,146,0)');
      ctx.fillStyle = g;
      ctx.fillRect((u - 0.13) * w, 0, 0.26 * w, h);
    }
    // 가장자리 선: 닳아서 희미한 흰 선 (드문드문 지워짐)
    for (const u of [0.05, 0.95]) {
      for (let y = 0; y < h; y += 8) {
        if (rand() < 0.07) continue;
        ctx.fillStyle = `rgba(222,220,210,${(0.2 + rand() * 0.16).toFixed(2)})`;
        ctx.fillRect(u * w - 1.3, y, 2.6, 8);
      }
    }
    // 실금
    ctx.strokeStyle = 'rgba(28,28,30,.32)';
    ctx.lineWidth = 0.7;
    for (let i = 0; i < 7; i++) {
      let x = rand() * w;
      let y = rand() * h;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let k = 0; k < 8; k++) {
        x += (rand() - 0.5) * 14;
        y += 5 + rand() * 12;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  });
  return new THREE.MeshLambertMaterial({ map, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
}

// ───────────────────────── 짓기 ─────────────────────────
const attributeArrays = (geometry) => Object.fromEntries(Object.entries(geometry.attributes).map(([name, a]) => [name, a.array]));

/**
 * 도려낸 칸을 원래 모습 그대로 메우는 메시 (부모 격자 하나에 하나). 토막마다의 색인 범위를 따로 갖고 있어,
 * 촘촘한 지형이 보이는 토막의 칸만 빼고 그린다.
 */
function buildFiller(parentMesh, cells, name) {
  const source = parentMesh.geometry;
  const { x0, z0, step, nx } = source.userData.grid;
  const per = Math.round(CELL / step);
  const names = Object.keys(source.attributes);
  const sizes = Object.fromEntries(names.map((k) => [k, source.attributes[k].itemSize]));
  const data = Object.fromEntries(names.map((k) => [k, []]));
  const remap = new Map();
  const vertex = (i, j) => {
    const from = j * nx + i;
    let k = remap.get(from);
    if (k === undefined) {
      k = remap.size;
      remap.set(from, k);
      for (const key of names) {
        const a = source.attributes[key].array;
        for (let c = 0; c < sizes[key]; c++) data[key].push(a[from * sizes[key] + c]);
      }
    }
    return k;
  };
  const ranges = new Map(); // 토막 id → 색인 배열
  for (const cell of cells) {
    const gi = Math.round((cell.x0 - x0) / step);
    const gj = Math.round((cell.z0 - z0) / step);
    let list = ranges.get(cell.section);
    if (!list) ranges.set(cell.section, (list = []));
    for (let b = 0; b < per; b++) {
      for (let a = 0; a < per; a++) {
        const p = vertex(gi + a, gj + b);
        const q = vertex(gi + a + 1, gj + b);
        const r = vertex(gi + a, gj + b + 1);
        const s = vertex(gi + a + 1, gj + b + 1);
        list.push(p, r, q, q, r, s);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  for (const key of names) geometry.setAttribute(key, new THREE.BufferAttribute(new Float32Array(data[key]), sizes[key]));
  const total = [...ranges.values()].reduce((sum, list) => sum + list.length, 0);
  const index = new THREE.BufferAttribute(new Uint32Array(total), 1);
  geometry.setIndex(index);
  geometry.computeBoundingSphere();
  const mesh = new THREE.Mesh(geometry, parentMesh.material);
  mesh.name = name;
  mesh.receiveShadow = true;
  mesh.userData.noMerge = true;
  mesh.matrixAutoUpdate = false;
  /** shown: 촘촘한 지형이 보이는 토막 id 의 집합 → 그 칸은 그리지 않는다 */
  const refresh = (shown) => {
    let o = 0;
    for (const [id, list] of ranges) {
      if (shown.has(id)) continue;
      index.array.set(list, o);
      o += list.length;
    }
    geometry.setDrawRange(0, o);
    index.needsUpdate = true;
    mesh.visible = o > 0;
  };
  return { mesh, refresh, cells: cells.length };
}

/**
 * @param {THREE.Scene} scene
 * @param {{ quality: 'low' | 'high', terrain: { core: THREE.Mesh, mid: THREE.Mesh } }} o  terrain = buildTerrain 의 결과
 * @returns {{ update(x, z): void, sections: Map, stats(): object }}
 */
export function buildTrails(scene, { quality = 'high', terrain }) {
  const core = gridSampler(terrain.core.geometry.userData.grid, attributeArrays(terrain.core.geometry));
  const mid = gridSampler(terrain.mid.geometry.userData.grid, attributeArrays(terrain.mid.geometry));
  if (TERRAIN_STEP[quality].core % CORRIDOR_STEP[quality] !== 0) throw new Error('통로 지형의 간격이 부모 격자와 맞지 않는다');

  // 길 둘레의 땅 색: 원래의 땅 색 위에 길섶의 흙, 깎기·쌓기 비탈, 흙길 바닥, 트인 곳을 칠한다
  const c = new THREE.Color();
  const tmp = new THREE.Color();
  const extras = [0, 0];
  const shade = (x, z, h, slope, out) => {
    groundColor(x, z, h, slope, c);
    const clearing = trailClearingAt(x, z);
    if (clearing) {
      // 가장자리는 4 m 에 걸쳐 흐리게, 안쪽은 얼룩지게
      const inside = smooth(0, 4, polyDist(clearing.poly, x, z)) * (0.55 + 0.45 * fbm(x * 0.13 + 5, z * 0.13 - 9, 2));
      c.lerp(clearing.kind === 'bare' ? BARE : clearing.kind === 'grass' ? MEADOW : ORCHARD, inside * (clearing.kind === 'bare' ? 0.85 : 0.6));
    }
    const verge = vergeAt(x, z);
    if (verge) {
      tmp.copy(TONES[verge.tone]).lerp(ROCKY, 0.25 * verge.noise);
      if (verge.bank > 0) c.lerp(tmp, verge.bank * (0.55 + 0.35 * verge.noise));
      if (verge.verge > 0) c.lerp(tmp, verge.verge * 0.9);
      if (verge.track > 0) c.lerp(tmp, verge.track * 0.92);
    }
    groundExtras(x, z, h, slope, extras);
    out[0] = c.r;
    out[1] = c.g;
    out[2] = c.b;
    out[3] = extras[0];
    out[4] = extras[1];
  };
  const corridor = createCorridorTerrain({ step: CORRIDOR_STEP[quality], core, mid, shade });

  const cells = [...CORRIDOR_CELLS.values()];
  const fillers = [buildFiller(terrain.core, cells.filter((cell) => cell.core), '길 둘레의 성긴 지형 (본 구역)'), buildFiller(terrain.mid, cells.filter((cell) => !cell.core), '길 둘레의 성긴 지형 (바깥)')];
  for (const f of fillers) scene.add(f.mesh);

  // 길 표면의 재질은 처음에 만든다 (무늬를 캔버스에 그리는 데 10~25 ms 라, 처음 짓는 토막에서 만들면 그 프레임이 멈춘다)
  const materials = { concrete: concreteMaterial(), asphalt: asphaltMaterial() };
  const material = (surface) => materials[surface === 'concrete' ? 'concrete' : 'asphalt'];
  const states = ZONE_SECTIONS.map((s) => ({ section: s, group: null, shown: false, triangles: 0, distance: Infinity, job: null }));
  const sections = new Map(states.map((st) => [st.section.id, st]));
  const shown = new Set();
  const refresh = () => {
    for (let i = 0; i < fillers.length; i++) fillers[i].refresh(shown);
  };
  refresh();

  // ── 토막 하나 짓기: ① 촘촘한 지형(칸의 한 줄씩) → ② 지형 메시 → ③ 길 표면(줄 하나씩) → ④ 길 표면 메시. 다 지은 뒤에야 보인다 (그동안은 성긴 칸이 메운다).
  // 단계마다, 그리고 칸·줄마다 deadline 을 본다 → work(3) 한 번은 3 ms + 칸의 한 줄(또는 길 표면 한 줄, 메시 하나) 안에서 끝난다
  function beginSection(state) {
    const trail = TRAIL_BY_ID[state.section.trail];
    const paved = trail.surface === 'asphalt' || trail.surface === 'concrete';
    state.job = { phase: 0, terrain: corridor.begin(state.section.id), ribbon: paved ? createRibbon(trail, state.section.from, state.section.to) : null, group: new THREE.Group() };
    state.job.group.name = `길 토막 ${state.section.id}`;
  }
  /** 짓는 일을 deadline(performance.now 기준 ms)까지 한다. 다 지었으면 true */
  function stepSection(state, deadline) {
    const job = state.job;
    const { section } = state;
    const group = job.group;
    const late = () => performance.now() >= deadline;
    if (job.phase === 0) {
      if (!job.terrain.step(deadline)) return false;
      job.phase = 1;
      if (late()) return false;
    }
    if (job.phase === 1) {
      const patch = job.terrain.result();
      if (patch.vertices) {
        const g = new THREE.BufferGeometry();
        for (const [name, size] of [['position', 3], ['color', 3], ['normal', 3], ['lawn', 1], ['stoneBank', 1]]) g.setAttribute(name, new THREE.BufferAttribute(patch[name], size));
        g.setIndex(new THREE.BufferAttribute(patch.index, 1));
        g.computeBoundingSphere();
        const ground = new THREE.Mesh(g, terrain.core.material);
        ground.name = '길 둘레의 촘촘한 지형';
        ground.receiveShadow = true;
        ground.matrixAutoUpdate = false;
        group.add(ground);
        state.triangles += patch.triangles;
      }
      job.terrain = null;
      job.phase = 2;
      if (late()) return false;
    }
    if (job.phase === 2) {
      // 길 표면 (흙길은 땅 색으로만 그린다)
      if (job.ribbon && !job.ribbon.step(deadline)) return false;
      job.phase = 3;
      if (late()) return false;
    }
    if (job.phase === 3 && job.ribbon) {
      const trail = TRAIL_BY_ID[section.trail];
      const ribbon = job.ribbon.result();
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(ribbon.position, 3));
      g.setAttribute('color', new THREE.BufferAttribute(ribbon.color, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(ribbon.uv, 2));
      g.setIndex(new THREE.BufferAttribute(ribbon.index, 1));
      g.computeVertexNormals();
      g.computeBoundingSphere();
      const road = new THREE.Mesh(g, material(trail.surface));
      road.name = trail.name;
      road.receiveShadow = true;
      road.matrixAutoUpdate = false;
      road.userData.road = true;
      group.add(road);
      state.triangles += ribbon.index.length / 3;
      job.ribbon = null;
    }
    group.traverse((o) => (o.userData.noMerge = true));
    group.visible = false;
    scene.add(group);
    state.group = group;
    state.job = null;
    return true;
  }
  /** 지은 토막을 보인다 (fillers 는 다음 refresh 때 그 칸을 뺀다) */
  function showSection(state) {
    state.group.visible = true;
    state.shown = true;
    shown.add(state.section.id);
  }

  const queue = []; // 지을 토막 (가까운 것부터)
  let current = null; // 짓고 있는 토막
  const byDistance = (a, b) => a.distance - b.distance;
  /** 거리와 무관하게 보이게 붙들어 둔 토막 (점검·내려다보는 화면용: pin) */
  const pinned = new Set();
  let primed = false;
  let built = 0;
  /**
   * 플레이어 자리 (x, z) 에 맞춰 토막을 보이고 숨기고, 지을 차례를 정한다. 1초에 몇 번만 부르면 된다 (main.js slowUpdate).
   * 발밑(BUILD_NOW_RANGE)의 토막은 여기서 바로 짓는다 — 바로 가기·이어하기로 길 위에 내렸을 때 발밑이 성긴 칸이 아니게.
   * 그 밖은 work() 가 프레임마다 조금씩 짓는다.
   */
  function update(x, z) {
    let changed = false;
    for (let i = 0; i < states.length; i++) {
      const state = states[i];
      const d = pinned.has(state.section.id) ? 0 : sectionDistance(state.section, x, z);
      state.distance = d;
      if (!state.shown && d <= ZONE_SHOW_RANGE) {
        if (state.group) {
          showSection(state);
          changed = true;
        } else if (state !== current && !queue.includes(state)) queue.push(state);
      } else if (state.shown && d > ZONE_HIDE_RANGE) {
        state.shown = false;
        state.group.visible = false;
        shown.delete(state.section.id);
        changed = true;
      }
    }
    queue.sort(byDistance);
    // 멀어진 토막은 줄에서 뺀다 (짓던 것은 다음에 가까워지면 이어서 짓는다)
    while (queue.length && queue[queue.length - 1].distance > ZONE_HIDE_RANGE) queue.pop();
    if (current && current.distance <= BUILD_NOW_RANGE) {
      const state = current;
      current = null;
      stepSection(state, Infinity);
      finish(state);
      changed = true;
    }
    while (queue.length && queue[0].distance <= BUILD_NOW_RANGE) {
      const state = queue.shift();
      if (!state.job) beginSection(state);
      stepSection(state, Infinity);
      finish(state);
      changed = true;
    }
    if (changed || !primed) refresh();
    primed = true;
  }
  /** 다 지은 토막: 아직 가까우면 보인다 */
  function finish(state) {
    built++;
    if (state.distance <= ZONE_SHOW_RANGE && !state.shown) showSection(state);
  }
  /**
   * 프레임마다 부른다: 지을 토막이 있으면 budgetMs 동안만 짓는다 (칸 하나·줄 하나·메시 하나를 마칠 때마다 시간을 본다).
   * 할 일이 없으면 바로 돌아온다 (새로 만드는 것 없음).
   * 토막 하나(160 m)는 high 에서 0.1~0.2초어치 일이라, 한 프레임에 3 ms 씩이면 화면이 끊기지 않고 1초 안팎에 다 짓는다.
   */
  function work(budgetMs = 3) {
    if (!current) {
      if (!queue.length) return false;
      current = queue.shift();
      if (current.distance > ZONE_HIDE_RANGE) {
        current = null;
        return false;
      }
      if (!current.job) beginSection(current);
    }
    if (!stepSection(current, performance.now() + budgetMs)) return true;
    const state = current;
    current = null;
    finish(state);
    if (state.shown) refresh();
    return true;
  }
  /**
   * 점검용: 아직 짓지 않은 토막들을 거리와 무관하게 짓는 줄에 세운다 (다음 update 전까지. work() 가 나눠 짓는다).
   * scripts/qa/roads.mjs WORK-SLICE 가 가장 무거운 토막들을 실제 게임처럼 work(3) 로 짓게 할 때 쓴다. 줄에 세운 수를 돌려준다
   */
  function enqueue(ids = []) {
    let n = 0;
    for (const id of ids) {
      const state = sections.get(id);
      if (!state || state.group || state === current || queue.includes(state)) continue;
      state.distance = ZONE_SHOW_RANGE;
      queue.push(state);
      n++;
    }
    return n;
  }
  /** 줄에 든 토막을 지금 다 짓고 보인다 (점검용) */
  function flush() {
    while (current || queue.length) work(Infinity);
  }

  return {
    update,
    work,
    flush,
    enqueue,
    sections,
    fillers,
    /** 토막들을 거리와 무관하게 보이게 붙들어 둔다 (ids 를 비우면 푼다). 다음 update 때 적용된다 */
    pin(ids = []) {
      pinned.clear();
      for (const id of ids) pinned.add(id);
    },
    /** 점검용: 지금 보이는 토막과 삼각형 수 */
    stats: () => ({
      shown: [...shown],
      built: states.filter((s) => s.group).map((s) => s.section.id),
      building: current ? current.section.id : null,
      triangles: states.filter((s) => s.shown).reduce((sum, s) => sum + s.triangles, 0),
      cells: cells.length,
      queued: queue.length + (current ? 1 : 0),
      builds: built,
    }),
  };
}
