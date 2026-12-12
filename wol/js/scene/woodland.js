// Two matching views of each crown give the ridgeline a silhouette from the field
// and a closed canopy when looking down from prayer hill or the upper floors.
import * as THREE from 'three';
import { YASIM_FRONT } from '../aerial.js';
import { CHEONGSAN, MEMORIAL, cafeBank, rearHill } from '../map.js';

export function woodlandAt(x, z) {
  if (x >= YASIM_FRONT[0][0] - 9 && x <= YASIM_FRONT[8][0]) {
    let i = 1;
    while (i < 8 && x > YASIM_FRONT[i][0]) i++;
    const [ax, az] = YASIM_FRONT[i - 1],
      [bx, bz] = YASIM_FRONT[i];
    const depth = z - (az + ((x - ax) * (bz - az)) / (bx - ax));
    if (depth > 12.5 && depth < 97) return 'yasim';
  }
  if (z < MEMORIAL.z - 5 && ((x + 150) / 68) ** 2 + ((z + 147) / 72) ** 2 < 1) return 'prayer';
  const dx = x - CHEONGSAN.x,
    dz = z - CHEONGSAN.z;
  if (cafeBank(x, z) > 0 || (dx * 0.72 - dz * 0.69 < 1 && ((dx + 36) / 91) ** 2 + ((dz - 28) / 88) ** 2 < 1)) return 'cafe';
  if (rearHill(x, z) > 0.24) return 'north';
  return '';
}

const atlas = '/wol/works/woodland-crowns.a9a30c86.webp';
function crownGeometry() {
  const g = new THREE.PlaneGeometry(1, 1, 3, 3).translate(0, 0.5, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i);
    p.setZ(i, (0.12 - 0.47 * x * x) * Math.sin(y * Math.PI));
  }
  return g;
}

// The eye-level and overhead photographs occupy the same surface. Morph its elevation,
// shading and premultiplied foliage together, including during a steep look down a stair.
function crownShader(shader) {
  shader.vertexShader =
    'attribute vec2 species; varying vec2 vCrownUV; varying float vAbove;\n' +
    shader.vertexShader
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
      vMapUv=(clamp(uv,.005,.995)+vec2(species.x,1.))/vec2(4.,2.);
      vCrownUV=vMapUv-vec2(0.,.5);`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      vec3 delta=cameraPosition-(modelMatrix*instanceMatrix*vec4(0.,.66,0.,1.)).xyz;
      vAbove=smoothstep(.12,.92,normalize(delta).y);
      vec2 front=length(delta.xz)>.001 ? normalize(delta.xz) : vec2(0.,1.);
      vec2 right=vec2(front.y,-front.x)*species.y;
      vec2 offset=vec2(position.x,position.y-.5);
      float radius=min(1.,4.*dot(offset,offset));
      transformed.xz=right*position.x+front*mix(position.z,.5-position.y,vAbove);
      transformed.y=mix(position.y,.85-.22*radius,vAbove);`,
      );
  shader.fragmentShader =
    'varying vec2 vCrownUV; varying float vAbove;\n' +
    shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
      vec4 side=texture2D(map,vMapUv), top=texture2D(map,vCrownUV);
      float a=mix(side.a,top.a,vAbove);
      diffuseColor*=vec4(mix(side.rgb*side.a,top.rgb*top.a,vAbove)/max(a,.001),a);`,
    );
}
function ridgeHaze(shader, position) {
  shader.vertexShader =
    'varying float vForestDistance;\n' +
    shader.vertexShader.replace(
      '#include <project_vertex>',
      `vForestDistance=length((${position}).xz-cameraPosition.xz);
      #include <project_vertex>`,
    );
  shader.fragmentShader =
    'varying float vForestDistance;\n' +
    shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      #ifdef USE_FOG
        float exposure=clamp(dot(outgoingLight,vec3(.21,.72,.07))*3.5,0.,1.);
        vec3 air=fogColor*mix(vec3(.29,.40,.55),vec3(.58,.71,.85),exposure);
        outgoingLight=mix(outgoingLight,air,.37*smoothstep(650.,3400.,vForestDistance));
      #endif
      #include <opaque_fragment>`,
    );
}

const evergreens = ['#f0f5e7', '#dae6db', '#e6ebd9', '#dce8d4'];
const greens = ['#dbe8d1', '#ebeacb', '#e5eed5', '#d4e1cc', '#eef1d6'];
const russet = ['#e5c58f', '#e0aa84', '#d5b497', '#d0a27e', '#e3ce9d'];
const crownMaterials = new Map();
// 재질은 한 번만 만든다: 길가의 숲처럼 나중에 조금씩 지어 넣는 나무(scene/trails.js)도 같은 재질·같은 그림을 쓴다.
function crownMaterial(distant) {
  if (crownMaterials.has(distant)) return crownMaterials.get(distant);
  const map = new THREE.TextureLoader().load(distant ? '/wol/works/ridge-stands.1ef1b66e.webp' : atlas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const mat = new THREE.MeshLambertMaterial({ map, alphaTest: 0.36, side: THREE.DoubleSide });
  // A textured crown is already shaded by its own branches. Light its volume from above.
  mat.onBeforeCompile = (shader) => {
    crownShader(shader);
    ridgeHaze(shader, '(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.))');
    shader.vertexShader = shader.vertexShader.replace(
      '#include <beginnormal_vertex>',
      '#include <beginnormal_vertex>\nobjectNormal=normalize(vec3(position.x*.36,1.,position.z*.36));',
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal *= faceDirection;',
    );
  };
  crownMaterials.set(distant, mat);
  return mat;
}
/** span: 나무를 묶어 그리는 구획의 크기 (m). 한 무리를 한 번에 그리려면 Infinity */
export function drawWoodland(scene, trees, distant = false, { span = distant ? 860 : 280 } = {}) {
  const shape = crownGeometry();
  const mat = crownMaterial(distant);
  const chunks = new Map();
  for (const t of trees) {
    const key = Number.isFinite(span) ? Math.floor(t.x / span) + ',' + Math.floor(t.z / span) : 'all';
    if (!chunks.has(key)) chunks.set(key, []);
    chunks.get(key).push(t);
  }
  const transform = new THREE.Object3D(),
    col = new THREE.Color(),
    meshes = [];
  for (const items of chunks.values()) {
    const g = shape.clone(),
      types = new Float32Array(items.length * 2);
    const mesh = new THREE.InstancedMesh(g, mat, items.length);
    for (let i = 0; i < items.length; i++) {
      const t = items[i];
      transform.position.set(t.x, t.y, t.z);
      transform.scale.set(t.w, t.h, t.w);
      transform.updateMatrix();
      mesh.setMatrixAt(i, transform.matrix);
      const palette = t.variant < 2 ? evergreens : t.autumn ? russet : greens;
      mesh.setColorAt(i, col.set(palette[Math.floor(t.color * palette.length)]).multiplyScalar(0.82 + 0.28 * t.color));
      types.set([t.variant, t.spin], i * 2);
    }
    g.setAttribute('species', new THREE.InstancedBufferAttribute(types, 2));
    mesh.name = distant ? '먼 능선의 나무 무리' : '산림 수관';
    mesh.computeBoundingSphere();
    scene.add(mesh);
    meshes.push(mesh);
  }
  shape.dispose();
  return meshes;
}

// Distant DEM triangles span tens of metres. Sample a periodic aerial crown mosaic
// in metres so that trees do not stretch along the edges of those triangles.
export function ridgeMaterial() {
  const map = new THREE.TextureLoader().load('/wol/works/ridge-canopy.190951c7.webp');
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map });
  mat.onBeforeCompile = (shader) => {
    ridgeHaze(shader, '(modelMatrix*vec4(position,1.))');
    shader.vertexShader =
      'varying vec2 vRidge;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRidge=position.xz;');
    shader.fragmentShader =
      'varying vec2 vRidge;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      vec2 p=vRidge/96.;
      vec3 layer=texture2D(map,p).rgb;
      vec3 other=texture2D(map,mat2(.72,-.92,.92,.72)*p+.37).rgb;
      diffuseColor.rgb *= .34 + 8.3*mix(layer,other,.34);`,
      );
  };
  return mat;
}
