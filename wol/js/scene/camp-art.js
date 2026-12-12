// 캠프 전용 미니어처. 같은 부품은 한 번만 만들고 함께 움직이는 조각은 정점 색으로 합친다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { getBlobTexture } from './text.js';

export const pine='#176657', deep='#103f3d', jade='#87e0bf', ivory='#fff5dd', honey='#ffcd68', amber='#d88b32';
export const sides=[-1,1], tau=Math.PI*2;
const shapes=new Map();
const clay=new THREE.MeshLambertMaterial({vertexColors:true});
// 작은 소품과 얼굴이 역광에서도 읽히도록 월드 조명에 부드러운 반사광을 더한다.
clay.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',
    '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse += diffuseColor.rgb * 0.37;');
};
const bright=new THREE.MeshBasicMaterial({vertexColors:true});

export function group(parent,x=0,y=0,z=0) {
  const g=new THREE.Group();
  g.position.set(x,y,z);
  parent.add(g);
  return g;
}

// 아래에서 위로 이어지는 타원 단면. 중심을 옮겨 머리카락·깃털·옷의 곡선을 만든다.
function loft(rows,n) {
  const positions=[],indices=[];
  for (const [j,[y,rx,rz,x=0,z=0]] of rows.entries()) {
    for (let i=0;i<n;i++) {
      const a=i*tau/n;
      positions.push(x+rx*Math.sin(a),y,z+rz*Math.cos(a));
      if (j) {
        const u=j*n+i,v=j*n+(i+1)%n;
        indices.push(u-n,v-n,u,u,v-n,v);
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function build(draw) {
  const parts=[];
  function add(geo,color,x=0,y=0,z=0,rx=0,ry=0,rz=0) {
    geo.deleteAttribute('uv');
    if (rx || ry || rz) geo.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz)));
    geo.translate(x,y,z);
    const c=new THREE.Color(color),normal=geo.attributes.normal;
    const colors=new Float32Array(normal.count*3);
    for (let i=0;i<normal.count;i++) {
      const shade=.94+.15*normal.getY(i);
      colors.set([c.r*shade,c.g*shade,c.b*shade],3*i);
    }
    geo.setAttribute('color',new THREE.BufferAttribute(colors,3));
    if (!geo.index) geo.setIndex(Array.from({length:normal.count},(_,i)=>i));
    parts.push(geo);
  }
  draw({
    add,
    oval:(c,x,y,z,w,h,d,...r)=>add(new THREE.SphereGeometry(1,12,8).scale(w,h,d),c,x,y,z,...r),
    box:(c,x,y,z,w,h,d,round=0,...r)=>add(round?new RoundedBoxGeometry(w,h,d,1,round):new THREE.BoxGeometry(w,h,d),c,x,y,z,...r),
    rim:(c,x,y,z,r,t,...angles)=>add(new THREE.TorusGeometry(r,t,6,32),c,x,y,z,...angles),
    shape:(c,rows,n=16)=>add(loft(rows,n),c),
    gem:(c,x,y,z,w,h,d,...r)=>add(new THREE.OctahedronGeometry().scale(w,h,d),c,x,y,z,...r),
    star:(c,x,y,z,r,d=0.018,points=5)=>{
      const outline=new THREE.Shape();
      for (let i=0;i<points*2;i++) {
        const angle=i*Math.PI/points,radius=i%2?r*.47:r;
        outline[i?'lineTo':'moveTo'](radius*Math.sin(angle),radius*Math.cos(angle));
      }
      const bevel=r*.045;
      add(new THREE.ExtrudeGeometry(outline,{depth:d,bevelSize:bevel,bevelThickness:bevel,bevelSegments:1}),c,x,y,z-d/2);
    },
  });
  return mergeGeometries(parts);
}

export function art(parent,key,draw,lit=true) {
  if (!shapes.has(key)) shapes.set(key,build(draw));
  const mesh=new THREE.Mesh(shapes.get(key),lit?clay:bright);
  parent.add(mesh);
  return mesh;
}

const shadowPlane=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2);
let shade;
export function shadow(parent,w,d) {
  shade??=new THREE.MeshBasicMaterial({map:getBlobTexture(),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
  const mesh=new THREE.Mesh(shadowPlane,shade);
  mesh.scale.set(w,1,d);
  mesh.renderOrder=1;
  mesh.raycast=()=>{};
  mesh.position.y=.055;
  parent.add(mesh);
  return mesh;
}

export function featherFan(parent,side,angel) {
  const g=group(parent,side*(angel?.13:.105),angel?.39:.05,angel?-.14:0);
  const fan=art(g,angel?'angelWing':'crowWing',({oval,add})=>{
    const base=angel?'#b8dedc':'#212a44',tip=angel?'#fffdf1':'#465985';
    for (let i=0;i<7;i++) {
      const x=.26+i*.065,y=-.47+i*.15;
      const dx=x-.015,dy=y-.08,len=Math.hypot(dx,dy);
      const stem=[[-len,0,0,0,0],[-len*.76,.062,.04,.02],[-len*.48,.094,.046,.01],[-.02,.066,.04],[.04,0,0]];
      const plume=loft(stem,10).rotateZ(Math.atan2(dx,-dy)).translate(.015,.08,-.008*i);
      add(plume,i%2?tip:base);
    }
    oval(angel?'#eff8f4':'#334266',.25,.09,.028,.34,.123,.077,0,0,.46);
    for(let i=0;i<4;i++) oval(tip,.19+i*.082,.02+i*.051,.072,.062,.116,.04,0,0,.42);
  });
  fan.scale.set(side,1,1);
  if (!angel) {fan.scale.multiplyScalar(.78);fan.rotation.x=Math.PI/2;}
  return g;
}
