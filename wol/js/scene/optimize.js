// 그리기 횟수 줄이기: 움직이지 않는 작은 물체들을 재질별로 하나로 합친다
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * @param {THREE.Scene} scene
 * @param {{occluders: THREE.Mesh[], skip: Set<THREE.Object3D>}} o
 */
export function mergeStatic(scene, { occluders, skip }) {
  scene.updateMatrixWorld(true);
  const occ = new Set(occluders);
  const groups = new Map();
  scene.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || skip.has(o)) return;
    // 실제 사진 모델이 준비되면 숨길 '대신 쓰는 모델'은 합치지 않는다
    for (let p = o; p; p = p.parent) if (p.userData.proxy) return;
    const m = o.material;
    if (Array.isArray(m) || m.isShaderMaterial || m.transparent || o.userData.noMerge || o.userData.fadeGroup) return;
    // 색만 다른 돌·기둥·차양은 꼭짓점에 원래 색을 담아 같이 그린다.
    // 카메라 가림용 메시에는 구역 경계를 두어 광선이 먼 건물까지 검사하지 않게 한다.
    let surface = m.uuid;
    if (m.userData.bakeTint) {
      surface = `tint/${m.flatShading}/${o.receiveShadow}`;
      if (occ.has(o)) {
        const e = o.matrixWorld.elements;
        surface += `/${Math.floor(e[12] / 96)}/${Math.floor(e[14] / 96)}`;
      }
    }
    const key = `${surface}|${occ.has(o) ? 1 : 0}|${o.castShadow ? 1 : 0}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(o);
  });
  let before = 0;
  let after = 0;
  for (const list of groups.values()) {
    before += list.length;
    if (list.length < 2) {
      after += list.length;
      continue;
    }
    const original = list[0].material;
    const geos = list.map((mesh) => {
      let g = mesh.geometry.clone();
      if (g.index) g = g.toNonIndexed();
      if (original.userData.bakeTint) {
        const colors = new Float32Array(g.attributes.position.count * 3);
        for (let k = 0; k < colors.length; k += 3) mesh.material.color.toArray(colors, k);
        g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      }
      g.applyMatrix4(mesh.matrixWorld);
      return g;
    });
    // 모두에게 있는 속성만 남김
    const common = Object.keys(geos[0].attributes).filter((k) => geos.every((g) => g.attributes[k]));
    for (const g of geos) for (const k of Object.keys(g.attributes)) if (!common.includes(k)) g.deleteAttribute(k);
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) {
      after += list.length;
      continue;
    }
    merged.computeBoundingSphere();
    const material = original.userData.bakeTint
      ? new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: original.flatShading })
      : original;
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = list[0].castShadow;
    mesh.receiveShadow = list.some((x) => x.receiveShadow);
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
    const wasOcc = occ.has(list[0]);
    for (const x of list) {
      x.removeFromParent();
      if (wasOcc) {
        const i = occluders.indexOf(x);
        if (i >= 0) occluders.splice(i, 1);
      }
    }
    if (wasOcc) occluders.push(mesh);
    after += 1;
  }
  return { before, after };
}

/** 숲길에서는 먼 골짜기의 작은 장식만 생략한다. 건물 윤곽·먼 산과 가까운 작품은 계속 보인다. */
export function approachDetailVisibility(scene) {
  scene.updateMatrixWorld(true);
  const details = [];
  const sphere = new THREE.Sphere();
  scene.traverse(o => {
    if (o.userData.relief) {
      sphere.set(new THREE.Vector3(0, o.userData.height / 2, 0), o.userData.radius);
    } else {
      if (!o.isMesh) return;
      for (let parent = o; parent; parent = parent.parent) {
        if (parent.userData.proxy || parent.userData.relief) return;
      }
      if (o.isInstancedMesh) {
        if (!o.boundingSphere) o.computeBoundingSphere();
        sphere.copy(o.boundingSphere);
      } else {
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        sphere.copy(o.geometry.boundingSphere);
      }
    }
    sphere.applyMatrix4(o.matrixWorld);
    if (sphere.radius < 16) {
      details.push({ object: o, center: sphere.center.clone(), limit: Math.max(110, sphere.radius * 26) });
    }
  });
  // 기존 사진 준비 상태나 지붕 투명 처리가 설정하는 visible 값과 독립적으로 동작한다.
  for (const detail of details) {
    const group = new THREE.Group();
    detail.object.parent.add(group);
    group.add(detail.object);
    detail.group = group;
  }
  let active = false;
  return (eye, onRoad) => {
    if (!onRoad && !active) return;
    active = Boolean(onRoad);
    for (const { group, center, limit } of details) {
      group.visible = !onRoad || eye.distanceToSquared(center) < limit * limit;
    }
  };
}
