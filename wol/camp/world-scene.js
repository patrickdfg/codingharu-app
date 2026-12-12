import * as THREE from 'three';
import { gridRaycast } from '../js/camera-math.js';
import { groundHeight, terrainHeight, PRAYER } from '../js/map.js';
import { corridorCellAt } from '../js/trails-layout.js';
import { buildTerrain } from '../js/scene/terrain.js';
import { buildStructures, occluders, faders, animators } from '../js/scene/structures.js';
import { buildForest, buildWater, buildBoulders } from '../js/scene/nature.js';
import { buildTrails } from '../js/scene/trails.js';
import { approachDetailVisibility, mergeStatic } from '../js/scene/optimize.js';
import { Sky } from '../js/scene/sky.js';
import { createActors } from './world-actors.js';
import { createWorkSigns } from './world-work-signs.js';

// 입구 안내소와 길가 건물은 창틀 등과 한 묶음으로 그린다. 큰 벽과 지붕만
// 원래 위치 그대로 카메라 격자에 넣는다. 화면에는 별도 메시를 추가하지 않는다.
function campObstacles(scene, rocks) {
  const obstacles=[...occluders,rocks];
  const matrix=new THREE.Matrix4(), size=new THREE.Vector3();
  const paths=new Set(['입구에서 성자 사랑의 집까지','안내소 왼쪽 주차 진입로',
    '잔디밭 대리석 길','기도동산 마당 포장','하나님길 대리석 디딤판']);
  for (const obj of scene.children) {
    const plaza=obj.geometry?.type==='CircleGeometry' && obj.position.x===PRAYER.x && obj.position.z===PRAYER.z;
    if (plaza || paths.has(obj.name) || obj.name.endsWith('연속 석축') || obj.name==='옹벽' || obj.name==='다듬은 생울타리') {
      obstacles.push(obj);
    }
    if (!obj.isInstancedMesh || obj.geometry.type!=='BoxGeometry') continue;
    const {width,height,depth}=obj.geometry.parameters;
    for (let i=0;i<obj.count;i++) {
      obj.getMatrixAt(i,matrix);
      size.setFromMatrixScale(matrix);
      if (size.x*width<1.5 || size.z*depth<1.5 || size.y*height<0.13) continue;
      const block=new THREE.Mesh(obj.geometry,obj.material);
      block.matrixAutoUpdate=false;
      block.matrix.multiplyMatrices(obj.matrixWorld,matrix);
      block.matrixWorldNeedsUpdate=true;
      obstacles.push(block);
    }
  }
  return obstacles;
}

// 이동 판정은 LocalPlayer에 둔다. 화면에서만 성긴 지형의 두 삼각형과
// 그 위의 포장면을 사용한다. 교량·마루·계단은 지도에 등록된 높이를 보존한다.
function campSurface(player,terrain,trails) {
  const {attributes,userData}=terrain.core.geometry;
  const {x0,z0,step,nx,nz}=userData.grid;
  const pos=attributes.position;
  function meshY(x,z,base) {
    const u=(x-x0)/step,v=(z-z0)/step;
    const i=Math.floor(u),j=Math.floor(v);
    if (i<0 || j<0 || i>=nx-1 || j>=nz-1 || corridorCellAt(x,z)) return base;
    const a=j*nx+i,dx=u-i,dz=v-j;
    const b=pos.getY(a+1),d=pos.getY(a+nx);
    return dx+dz<=1 ? pos.getY(a)*(1-dx-dz)+b*dx+d*dz
      : pos.getY(a+nx+1)*(dx+dz-1)+b*(1-dz)+d*(1-dx);
  }
  const {env,occ}=player.cam;
  const floor=env.ground;
  env.ground=(x,z)=>{
    const base=floor(x,z);
    return Math.max(base,meshY(x,z,base));
  };
  const down=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0),0,1);
  const hits=[];
  function surfaceAt(x,z) {
    const base=groundHeight(x,z);
    let y=meshY(x,z,base);
    // 포장이 지형보다 조금 높은 곳만 검사한다. 머리 위 지붕은 제외한다.
    const top=base+0.24;
    const cell=corridorCellAt(x,z);
    const section=cell && trails.sections.get(cell.section);
    if (section?.shown) {
      down.ray.origin.set(x,top,z);
      hits.length=0;
      down.intersectObjects(section.group.children,false,hits);
      if (hits.length) y=hits[0].point.y;
    }
    if (occ) y=Math.max(y,top-gridRaycast(occ,x,top,z,0,-1,0,1));
    return y<base && base>terrainHeight(x,z)?base:y;
  }
  return surfaceAt;
}

// 프레임별로 생성 단계를 나눠 저사양 기기에서도 준비 상태를 그린다.
export async function buildCampScene(canvas, camera, player, initial, running, status) {
  const renderer = new THREE.WebGLRenderer({canvas, antialias:false, powerPreference:'low-power'});
  const scene = new THREE.Scene(), sky = new Sky(scene,renderer);
  sky.mode='noon';
  sky.setShadows(false);
  const quality={quality:'low'};
  const frame=() => new Promise(resolve=>requestAnimationFrame(resolve));
  let delivered=false;
  try {
    status('월명동 지형을 준비하고 있습니다.');
    await frame();
    if (!running()) return;
    const terrain=buildTerrain(scene,quality), water=buildWater(scene);
    status('건축물과 산책길을 준비하고 있습니다.');
    await frame();
    if (!running()) return;
    const {falls}=buildStructures(scene,quality);
    await frame();
    if (!running()) return;
    const forest=buildForest(scene,quality);
    const rocks=buildBoulders(scene,quality);
    const trails=buildTrails(scene,{...quality,terrain});
    await frame();
    if (!running()) return;
    scene.updateMatrixWorld(true);
    player.occluders=campObstacles(scene,rocks);
    mergeStatic(scene,{occluders:player.occluders,skip:new Set()});
    player.faders=faders;
    player.buildCameraCollision();
    const surfaceAt=campSurface(player,terrain,trails);
    const drawnPlayer=Object.create(player);
    const details=approachDetailVisibility(scene);
    const distant=forest.meshes.filter(mesh=>mesh.name==='먼 능선의 나무 무리');
    const actors=createActors(scene,initial);
    const signs=createWorkSigns(scene,initial.places,surfaceAt);
    const baseFov=camera.fov;
    let width=0,height=0,lastTrail=-Infinity,simple,lastX,lastZ,elapsed=0;
    delivered=true;
    return {
      refresh: actors.refresh, play:actors.play,
      setSigns:signs.set,
      pick(ndc) { return signs.pick(camera,ndc) ?? actors.pickActor(camera,ndc); },
      draw(dt,state,serverNow,reduced) {
        const w=canvas.clientWidth,h=canvas.clientHeight;
        if (!w || !h) return;
        // 간단한 효과에서는 3D 그리기만 초당 약 30회로 제한한다. 이동·입력·통신은 매 프레임 처리한다.
        elapsed+=dt;
        if (w!==width || h!==height || simple!==reduced) {
          width=w; height=h;
          simple=reduced;
          details(camera.position,simple);
          for (const mesh of distant) mesh.visible=!simple;
          renderer.setDrawingBufferSize(w,h,Math.min(devicePixelRatio,simple?1:1.5));
          // 짧은 세로 화면은 아래 안내판 위로 신발까지 보이도록 시야를 조금 넓힌다.
          const compact=w<h ? THREE.MathUtils.clamp((690-h)/76,0,1) : 0;
          camera.fov=baseFov+10*compact;
          const lift=compact*(32+THREE.MathUtils.clamp((580-h)*0.22,0,14));
          camera.setViewOffset(w,h,0,lift,w,h);
        } else if (simple && elapsed<0.032) return;
        dt=elapsed;
        elapsed=0;
        const t=performance.now()/1000;
        if (t-lastTrail>0.7) {
          trails.update(player.x,player.z);
          if (simple) details(camera.position,true);
          lastTrail=t;
        }
        const building=trails.work(simple?1:2);
        const light=sky.update(camera,player.focus);
        for (const material of water.mats) {
          if (!simple) material.uniforms.uTime.value=t;
          material.uniforms.uSky.value.copy(light.skyColor);
          material.uniforms.uSunDir.value.copy(light.sunDir);
        }
        if (!simple) {
          falls.mat.uniforms.uTime.value=t;
          for (const animate of animators) animate(t);
        }
        if (player.air) {
          drawnPlayer.y=player.y;
          lastX=undefined;
        } else if (player.x!==lastX || player.z!==lastZ || building) {
          drawnPlayer.y=surfaceAt(player.x,player.z);
          lastX=player.x;lastZ=player.z;
        }
        actors.draw(dt,camera,drawnPlayer,state,serverNow,reduced);
        signs.update(camera,player,w,h);
        renderer.render(scene,camera);
      },
      dispose(){signs.clear();renderer.dispose();renderer.forceContextLoss();},
    };
  } finally {
    if (!delivered) {renderer.dispose();renderer.forceContextLoss();}
  }
}
