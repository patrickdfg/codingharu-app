// 성자 사랑의 집: 실제 외곽선(OSM)과 사진을 따라
//   월명호 쪽으로 살짝 볼록한 정면, 흰 세로홈 기둥 회랑과 기둥머리, 3층 청록 유리 커튼월과 흰 층 띠,
//   양 끝이 살짝 들린 두꺼운 청록 지붕과 흰 처마 밑면, 연못으로 내려가는 넓은 돌계단
import * as THREE from 'three';
import { mesh, box, cyl, lam, canvasTex, nightMaterials, GRANITE } from './kit.js';
import { housePlan, slabOutline } from './house-plan.js';

const smooth = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

function glassTexture() {
  return canvasTex(256, 256, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#94aea6');
    g.addColorStop(0.55, '#43635d');
    g.addColorStop(1, '#294e48');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    // In each bay the dark reflected treeline breaks up the sky; curtains sit behind the glass.
    ctx.fillStyle='rgba(24,48,38,.36)';
    ctx.beginPath();ctx.moveTo(0,256);
    for(let x=0;x<=256;x+=4)ctx.lineTo(x,111+12*Math.sin(x*Math.PI/64)+7*Math.cos(x*Math.PI/16));
    ctx.lineTo(256,256);ctx.fill();
    ctx.fillStyle='rgba(111,157,147,.48)';ctx.fillRect(0,160,256,70);
    for(let bay=0;bay<4;bay++){
      const x=bay*64;
      if(bay%3===1)for(let j=0;j<17;j+=2){
        ctx.fillStyle=j%4?'#8aa59d':'#688a83';ctx.fillRect(x+j,4,2,100-j*2);
      }
      ctx.fillStyle='#435650';ctx.fillRect(x,0,3,256);
      ctx.fillStyle='#b1b9af';ctx.fillRect(x+3,0,1,256);
    }
    for(const y of [1,109,158,232]){ctx.fillStyle='#65766e';ctx.fillRect(0,y,256,3);}
  });
}

/** 세로홈이 파인 흰 기둥 (기둥받침·기둥머리 포함) */
function columnGeometries(r, h) {
  const shaft = new THREE.CylinderGeometry(r * 0.94, r, h, 32, 1);
  const p = shaft.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const a = Math.atan2(z, x);
    const k = 1 - 0.05 * Math.max(0, Math.cos(a * 16));
    p.setX(i, x * k);
    p.setZ(i, z * k);
  }
  shaft.computeVertexNormals();
  shaft.translate(0, h / 2, 0);
  const base = new THREE.CylinderGeometry(r * 1.25, r * 1.35, 0.35, 24).translate(0, 0.18, 0);
  const plinth = new THREE.BoxGeometry(r * 3, 0.3, r * 3).translate(0, 0.15, 0);
  const capBlock = new THREE.BoxGeometry(r * 2.8, 0.35, r * 2.8).translate(0, h + 0.38, 0);
  const echinus = new THREE.CylinderGeometry(r * 1.25, r * 0.95, 0.35, 24).translate(0, h + 0.05, 0);
  const volute = new THREE.CylinderGeometry(0.2, 0.2, r * 2.6, 12).rotateZ(Math.PI / 2);
  const vol1 = volute.clone().translate(0, h + 0.22, r * 1.05);
  const vol2 = volute.clone().translate(0, h + 0.22, -r * 1.05);
  return [shaft, base, plinth, capBlock, echinus, vol1, vol2];
}

/** 곡선(z = f(x))을 따라 세운 벽 띠 */
function curvedWall(x0, x1, f, y0, y1, segs, uPerM, vRep, outward = 1) {
  const pos = [];
  const uv = [];
  const idx = [];
  let u = 0;
  let px = x0;
  let pz = f(x0);
  for (let i = 0; i <= segs; i++) {
    const x = x0 + ((x1 - x0) * i) / segs;
    const z = f(x);
    u += Math.hypot(x - px, z - pz) * uPerM;
    px = x;
    pz = z;
    pos.push(x, y0, z, x, y1, z);
    uv.push(u, 0, u, vRep);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    if (outward > 0) idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    else idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** 외곽선 점들([x, z], house-plan.js 의 slabOutline)을 수평 판으로. liftHalf 를 주면 양 끝이 살짝 들린다 */
function slabOf(outline, y, thick, mat, { lift = 0, liftHalf = 1 } = {}) {
  const shape = new THREE.Shape();
  shape.moveTo(outline[0][0], outline[0][1]);
  for (let i = 1; i < outline.length; i++) shape.lineTo(outline[i][0], outline[i][1]);
  shape.lineTo(outline[0][0], outline[0][1]);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, curveSegments: 4 });
  // (x, y=z평면) → 수평으로
  geo.rotateX(Math.PI / 2);
  geo.translate(0, y + thick, 0);
  if (lift) {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + lift * smooth(0.55, 1, Math.abs(p.getX(i)) / liftHalf));
    geo.computeVertexNormals();
  }
  return mesh(geo, mat);
}
/** 평면 외곽선(앞은 곡선, 뒤는 직선)을 수평 판으로 */
function slab(halfL, back, front, y, thick, mat, { lift = 0 } = {}) {
  return slabOf(slabOutline(halfL, back, front), y, thick, mat, { lift, liftHalf: halfL });
}

/**
 * @param {number} L 길이 (m), D 깊이 (m). 앞(+z)이 월명호 쪽
 */
export function buildHouseOfLove(L, D) {
  const g = new THREE.Group();
  const white = lam('#f3f2ec');
  const teal = lam('#538d77');
  const tealDark = lam('#bdc1b5');
  const soffit = new THREE.MeshLambertMaterial({ color: '#658578', emissive: '#34483d' });
  // 평면(치수·외곽선·기둥 자리)은 house-plan.js 한 곳에 있다. 충돌 자료(house-collision.js)도 같은 값을 쓴다.
  const plan = housePlan(L, D);
  // 회랑 기둥 줄 (앞은 볼록한 곡선) · 유리 본체
  const { halfL, colHalf, colBack, colFront, coreHalf, coreBack, coreFront, podH } = plan;

  // 흰 기단층 (연못 쪽에서 보면 한 층 높이, 어두운 창이 줄지어 있음)
  // 몸통은 덮개판 밑까지만 올린다. 둘 다 podH 까지 올리면 색이 다른 두 윗면이 같은 높이에 겹쳐 깜빡인다.
  g.add(slabOf(plan.podium, 0, plan.bodyTop, GRANITE()));
  g.add(slabOf(plan.cap, plan.bodyTop, plan.capThick, lam('#e9e7df')));
  const winMat = new THREE.MeshLambertMaterial({ color: '#33413f', emissive: '#ffd28a', emissiveIntensity: 0.05 });
  nightMaterials.push(winMat);
  g.add(mesh(curvedWall(-halfL + 2, halfL - 2, (x) => colFront(x) + 3.42, 1.0, 3.4, 30, 1, 1), winMat));
  // 기단 앞 흰 기둥 띠 (창 사이)
  for (let i = 0; i <= 16; i++) {
    const x = -halfL + 2 + ((2 * halfL - 4) * i) / 16;
    g.add(box(0.5, 2.6, 0.3, lam('#eeede6'), x, 2.2, colFront(x) + 3.55));
  }
  // 앞 계단: 연못 둘레길에서 회랑까지. 계단 폭 안에서는 기단 앞면이 곧아서 맨 윗단 뒷면과 틈 없이 맞닿는다.
  const { steps, rise, tread, top: stairTop, lap } = plan.stairs;
  const brushed = lam('#a9b1ad');
  for (let i = 0; i < steps; i++) {
    const top = plan.stairs.stepTop(i),
      v = plan.stairs.stepV(i);
    g.add(box(2 * plan.stairs.half, top + 0.18, tread + 2 * lap, GRANITE(), 0, (top - 0.18) / 2, v));
    for (const sign of [-1, 1]) g.add(box(plan.stairs.sideW, top + 0.32, tread + 4 * lap, white, sign * plan.stairs.sideU, top / 2, v));
  }
  for (const x of [-plan.stairs.railU, plan.stairs.railU]) {
    for (let i = 0; i < steps; i += 4)
      g.add(cyl(0.034, 0.034, 0.91, 8, brushed, x, podH - i * rise + 0.46, stairTop + (i + 0.5) * tread));
    const z0 = stairTop - 0.28,
      z1 = stairTop + (steps - 0.5) * tread + 0.33;
    for (const clearance of [0.52, 0.92]) {
      const start = new THREE.Vector3(x, podH + clearance, z0),
        end = new THREE.Vector3(x, rise + clearance, z1);
      const rail = mesh(new THREE.CylinderGeometry(0.042, 0.042, start.distanceTo(end), 8), brushed);
      rail.position.copy(start).lerp(end, 0.5);
      rail.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(start).normalize());
      g.add(rail);
    }
  }

  // 남쪽 진입로에서 먼저 보이는 흰 차양 겸 테라스. 아래쪽은 기둥 사이로 열린다.
  const T = plan.terrace;
  const canopyWidth = T.width;
  const canopyDepth = T.depth;
  const porchX = T.centerU;
  const porchZ = T.centerV;
  const outer = T.u1;
  // 윗면은 기단 덮개판 끝에서 시작한다 (예전에는 덮개판 위로 0.3m 겹쳐 같은 높이의 두 면이 깜빡였다).
  // 덮개판이 내민 폭만큼은 그 밑으로 얇은 판을 이어 예전처럼 기단 몸통에 닿게 한다 (밑에서 올려다본 모습은 그대로).
  g.add(box(T.u1 - T.u0, T.thick, canopyDepth, white, (T.u0 + T.u1) / 2, podH - T.thick / 2, porchZ));
  g.add(box(T.u0 - plan.podHalf, plan.bodyTop - (podH - T.thick), canopyDepth, white, (plan.podHalf + T.u0) / 2, (plan.bodyTop + podH - T.thick) / 2, porchZ));
  for (const [x, z] of T.columns) {
    g.add(mesh(new THREE.CylinderGeometry(0.38, T.columnR, podH - 0.5, 12), white).translateX(x).translateY((podH - 0.5) / 2).translateZ(z));
  }
  const rail = lam('#aeb7b3');
  for (const z of [porchZ - canopyDepth / 2, porchZ + canopyDepth / 2]) {
    g.add(box(canopyWidth, 0.065, 0.065, rail, porchX, podH + 0.88, z));
    for (let i = 0; i < 5; i++) g.add(box(0.045, 0.88, 0.045, rail, outer - i * canopyWidth / 5, podH + 0.44, z));
  }
  for (const h of [0.44, 0.88]) g.add(box(0.065, 0.065, canopyDepth, rail, outer, podH + h, porchZ));
  for (let i = 1; i < 10; i++) g.add(box(0.045, 0.88, 0.045, rail, outer, podH + 0.44, porchZ + canopyDepth * (i / 10 - 0.5)));
  // Two small, open-sided event canopies on the southern terrace.
  for(const {u,v:z,tint} of T.tents){
    const roof=mesh(new THREE.ConeGeometry(2.98,1.18,4).rotateY(Math.PI/4),lam(tint));
    roof.position.set(u,podH+2.46,z);g.add(roof);
    for(const a of [-T.tentHalf,T.tentHalf])for(const b of [-T.tentHalf,T.tentHalf])
      g.add(cyl(.032,.04,1.93,7,rail,u+a,podH+.96,z+b));
  }
  // 차양 밑에서 내려다보이는 기단 남면 창.
  g.add(box(0.09, 2.3, 9.8, winMat, halfL + 1.54, 1.95, porchZ));
  for (let i = -4; i <= 4; i += 2) g.add(box(0.12, 2.4, 0.15, white, halfL + 1.58, 1.95, porchZ + i));

  const base = podH;
  const floors = 3;
  const floorH = 4.2;
  const coreH = floors * floorH + 0.3;
  // 유리 커튼월
  const tex = glassTexture();
  const gm = new THREE.MeshLambertMaterial({ map: tex, emissive: '#ffd59a', emissiveMap: tex, emissiveIntensity: 0.05 });
  nightMaterials.push(gm);
  g.add(mesh(curvedWall(-coreHalf, coreHalf, coreFront, base, base + coreH, 40, 1 / 5, floors), gm));
  g.add(mesh(curvedWall(-coreHalf, coreHalf, () => -coreBack, base, base + coreH, 1, 1 / 5, floors, -1), gm));
  for (const sx of [-1, 1]) {
    const z0 = -coreBack;
    const z1 = coreFront(sx * coreHalf);
    const x = sx * coreHalf;
    const len = (z1 - z0) / 5;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([x, base, z0, x, base + coreH, z0, x, base, z1, x, base + coreH, z1], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, floors, len, 0, len, floors], 2));
    geo.setIndex(sx > 0 ? [0, 1, 2, 1, 3, 2] : [0, 2, 1, 1, 2, 3]);
    geo.computeVertexNormals();
    g.add(mesh(geo, gm));
  }
  // 층마다 흰 띠 (바닥판)
  for (let f = 0; f <= floors; f++) {
    g.add(slab(coreHalf + 0.6, coreBack + 0.6, (x) => coreFront(x) + 0.6, base + f * floorH - (f === 0 ? 0 : 0.3), 0.6, white));
  }
  // 현관 (빛나는 유리문과 차양)
  const door = new THREE.MeshLambertMaterial({ color: '#56756f', emissive: '#ffd48a', emissiveIntensity: 0.08 });
  nightMaterials.push(door);
  g.add(box(9, 3.4, 0.12, door, 0, base + 1.75, coreFront(0) + 0.08));
  g.add(box(12, 0.3, 3.2, white, 0, base + 3.7, coreFront(0) + 1.5));

  // 흰 기둥 회랑
  const colH = coreH + 0.3;
  const parts = columnGeometries(plan.columnR, colH);
  // 앞줄 10 · 뒷줄 10 · 양옆 3 + 3 (자리는 house-plan.js — 충돌체도 같은 자리에 놓인다)
  for (const [x, z] of plan.columns) {
    for (const geo of parts) g.add(mesh(geo, white).translateX(x).translateY(base).translateZ(z));
  }
  // 기둥 위 흰 보 (엔타블러처)
  g.add(slab(colHalf + 0.9, colBack + 0.9, (x) => colFront(x) + 0.9, base + colH + 0.55, 0.9, white));

  // 두꺼운 청록 지붕 (양 끝이 살짝 들림) + 흰 처마 밑
  const roofY = base + colH + 1.45;
  const ov = 2.6;
  const soffitSlab = slab(colHalf + ov, colBack + ov, (x) => colFront(x) + ov, roofY, 0.35, soffit, { lift: 0.7 });
  const fascia = slab(colHalf + ov, colBack + ov, (x) => colFront(x) + ov, roofY + 0.35, 1.3, teal, { lift: 0.7 });
  g.add(soffitSlab, fascia);
  // Vertical seams in the folded copper fascia follow the curve of the colonnade.
  for(let x=-colHalf-ov+.20; x<colHalf+ov; x+=.8){
    const y=roofY+.98+.7*smooth(.55,1,Math.abs(x)/(colHalf+ov));
    g.add(box(.029,1.23,.052,lam('#477d6c'),x,y,colFront(x)+ov+.024));
  }
  // 지붕 위 흰 꼭대기 층 (사진의 청록 처마 위 흰 벽) + 얇은 청록 갓
  const topH = 3.2;
  const pentFront = (x) => colFront(x) - 2.2;
  g.add(slab(colHalf - 2.2, colBack - 2.2, pentFront, roofY + 1.65, topH, white));
  const pwin = new THREE.MeshLambertMaterial({ color: '#4f6f6a', emissive: '#ffd59a', emissiveIntensity: 0.05 });
  nightMaterials.push(pwin);
  const joints=canvasTex(256,192,ctx=>{
    ctx.fillStyle='#c8c8bf';ctx.fillRect(0,0,256,192);
    for(let row=0;row<4;row++)for(let col=-1;col<4;col++){
      const x=(col+(row%2)*.5)*64,y=row*48,c=194+((col*11+row*7+20)%13);
      ctx.fillStyle='rgb('+[c+2,c+2,c-4].join(',')+')';ctx.fillRect(x+1,y+1,63,47);
      ctx.fillStyle='rgba(245,246,238,.38)';ctx.fillRect(x+1,y+1,63,1);
    }
  });
  const panels=new THREE.MeshStandardMaterial({map:joints,roughness:.88});
  g.add(mesh(curvedWall(-colHalf+2.24,colHalf-2.24,x=>pentFront(x)+.014,roofY+1.66,roofY+1.64+topH,40,.29,1.1),panels));
  for(let x=-colHalf+3.7;x<colHalf-3;x+=3.1){
    g.add(box(1.06,.99,.1,pwin,x,roofY+2.8,pentFront(x)+.055));
    g.add(box(1.22,.08,.22,white,x,roofY+2.29,pentFront(x)+.08));
  }
  const topY=roofY+1.65+topH;
  g.add(slab(colHalf-1.6,colBack-1.6,x=>colFront(x)-1.6,topY,.34,tealDark));
  const roofLength=2*(colHalf-4);
  for(let i=0;i<=24;i++){
    const x=-colHalf+4+roofLength*i/24, z=pentFront(x)-.65;
    if(i%2===0)g.add(box(.06,.72,.06,brushed,x,topY+.68,z));
    if(i===24)continue;
    const xb=x+roofLength/24,zb=pentFront(xb)-.65;
    for(const height of [.63,1.04]){
      const bar=box(Math.hypot(xb-x,zb-z)+.03,.043,.043,brushed,(x+xb)/2,topY+height,(z+zb)/2);
      bar.rotation.y=-Math.atan2(zb-z,xb-x);g.add(bar);
    }
  }
  g.userData = { plan };
  return g;
}
