import * as THREE from 'three';
import { gridRaycast } from '../js/camera-math.js';
import { groundHeight } from '../js/map.js';
import { FONT } from '../js/scene/text.js';

// 가로로 압축하면 한글이 뭉개지므로 실제 글자 폭으로 두 줄까지 조판한다.
function makeBoard({title,completed}) {
  const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d');
  const font='700 15px '+FONT;
  ctx.font=font;
  const measure=text=>ctx.measureText(text).width;
  const chars=Array.from(title.trim());
  let line='';
  while (chars.length && measure(line+chars[0])<=104) line+=chars.shift();
  const dot=line.indexOf(' · ');
  if (dot>0 && chars.length) {
    chars.unshift(...Array.from(line.slice(dot+3)));
    line=line.slice(0,dot);
  }
  let extra=chars.join('').trim();
  if (measure(extra)>104) {
    extra='';
    while (chars.length && measure(extra+chars[0]+'…')<=104) extra+=chars.shift();
    extra=extra.trim()+'…';
  }
  const w=Math.ceil(Math.max(measure(line),measure(extra),45))+55,h=extra?56:44;
  canvas.width=3*w;canvas.height=3*h;
  ctx.scale(3,3);
  ctx.beginPath();ctx.roundRect(1.5,1.5,w-3,h-3,12);
  ctx.fillStyle=completed?'#103f3d':'#fff9eb';
  ctx.fill();
  ctx.strokeStyle=completed?'#b9ead4':'#103f3d';ctx.lineWidth=2;ctx.stroke();
  ctx.translate(22,h/2);
  ctx.fillStyle=completed?'#b9ead4':'#ffcd68';
  ctx.beginPath();ctx.arc(0,0,13,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#103f3d';ctx.lineWidth=1.6;ctx.lineJoin='round';ctx.lineCap='round';
  ctx.beginPath();
  if (completed) {
    ctx.moveTo(-6,0);ctx.lineTo(-1.5,4.5);ctx.lineTo(6,-4);
  } else {
    for (const s of [-1,1]) {
      ctx.moveTo(0,-4);ctx.quadraticCurveTo(3*s,-6.5,7*s,-5.5);
      ctx.lineTo(7*s,4.5);ctx.quadraticCurveTo(3*s,3.5,0,6);ctx.closePath();
    }
  }
  ctx.stroke();
  ctx.textBaseline='middle';ctx.font=font;
  ctx.fillStyle=completed?'#fff9eb':'#103f3d';
  ctx.fillText(line,20,extra?-9:0);
  if (extra) {
    ctx.font='600 14px '+FONT;
    ctx.fillStyle=completed?'#b9ead4':'#176657';
    ctx.fillText(extra,20,10);
  }
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  const board=new THREE.Sprite(new THREE.SpriteMaterial({map,depthWrite:false,transparent:true}));
  board.renderOrder=4;
  return {board,w,h};
}

export function createWorkSigns(scene,places,surfaceAt=groundHeight) {
  const posts=new THREE.Group(), signs=[], visible=[];
  const projected=new THREE.Vector3(),direction=new THREE.Vector3(),up=new THREE.Vector3(0,1,0);
  let viewWidth,viewHeight;
  const wood=new THREE.MeshLambertMaterial({color:0x856744});
  const geometry=new THREE.CylinderGeometry(0.045,0.064,1,8);
  scene.add(posts);
  function clear() {
    for (const {board} of signs) {
      board.material.map.dispose();board.material.dispose();
    }
    signs.length=visible.length=0;
    posts.clear();
  }
  return {
    set(quests) {
      clear();
      for(const q of quests) {
        const place=places.find(p=>p.id===q.placeId);
        if (!place) continue;
        for(const work of q.works??[]) {
          const x=place.x+work.dx,z=place.z+work.dz,y=surfaceAt(x,z);
          const pole=new THREE.Mesh(geometry,wood);
          const sign=makeBoard(work);
          const {board}=sign;
          board.position.set(x,y+1.7,z);
          board.userData.workSign={kind:'work',questId:q.id,workId:work.id,version:q.version,x,z};
          signs.push({...sign,pole,anchor:board.position.clone(),foot:new THREE.Vector3(x,y-0.04,z)});
          posts.add(pole,board);
        }
      }
    },
    update(camera,player,width,height) {
      visible.length=0;
      if (!signs.length || !width || !height) return;
      viewWidth=width;viewHeight=height;
      camera.updateMatrixWorld();
      for (const sign of signs) {
        const {anchor,board,pole,foot,w,h}=sign;
        const distance=Math.hypot(player.x-anchor.x,player.z-anchor.z);
        board.visible=pole.visible=false;
        if (distance>36) continue;
        projected.copy(anchor).applyMatrix4(camera.matrixWorldInverse);
        const depth=-projected.z;
        if (depth<camera.near) continue;
        projected.applyMatrix4(camera.projectionMatrix);
        const unit=2*depth/(height*camera.projectionMatrix.elements[5]);
        const near=distance<=3.8;
        const scale=Math.min(1,width*0.37/w,Math.max(near?0.95:0.5,0.6/(h*unit)));
        const halfW=w*scale/2,halfH=h*scale/2;
        const postX=(projected.x+1)*width/2;
        let x=postX,y=(1-projected.y)*height/2;
        if (x < -halfW || x>width+halfW || y<0 || y>height) continue;
        // 세로 화면에서는 표지판 양 끝이 잘리지 않게 글판만 안쪽으로 당긴다.
        x=THREE.MathUtils.clamp(x,halfW+8,width-halfW-8);
        for (const other of visible) {
          if (Math.abs(x-other.x)<halfW+other.halfW+4 && Math.abs(y-other.y)<halfH+other.halfH+4)
            y=other.y-other.halfH-halfH-5;
        }
        if (y<halfH) continue;
        board.position.set(2*x/width-1,1-2*y/height,projected.z).unproject(camera);
        // 건물 뒤에 가려진 팻말은 바닥 누르기를 가로채지 않는다.
        const eye=camera.position;
        direction.subVectors(board.position,eye);
        const length=direction.length();
        direction.divideScalar(length);
        if (player.cam.occ && gridRaycast(player.cam.occ,eye.x,eye.y,eye.z,
          direction.x,direction.y,direction.z,length-0.1)<Infinity) continue;
        // 글판을 당겼을 때도 기둥 끝이 글판 안쪽에서 만나게 한다.
        const topX=THREE.MathUtils.clamp(postX,x-halfW+13,x+halfW-13);
        const topY=y+halfH-5;
        projected.set(2*topX/width-1,1-2*topY/height,projected.z).unproject(camera);
        pole.position.lerpVectors(foot,projected,0.5);
        direction.subVectors(projected,foot);
        pole.scale.y=direction.length();
        pole.quaternion.setFromUnitVectors(up,direction.normalize());
        // 궤도를 돌려도 기둥의 앞면이 글자를 뚫지 않도록 글판만 앞에 붙인다.
        const inset=Math.min(0.1/depth,0.2);
        board.position.lerp(eye,inset);
        board.scale.set(2*halfW*unit*(1-inset),2*halfH*unit*(1-inset),1);
        board.visible=pole.visible=true;
        sign.x=x;sign.y=y;sign.halfW=halfW;sign.halfH=halfH;
        sign.depth=depth;sign.near=near;
        projected.copy(foot).project(camera);
        sign.bottomX=(projected.x+1)*width/2;sign.bottomY=(1-projected.y)*height/2;
        sign.topX=topX;sign.topY=topY;
        visible.push(sign);
      }
    },
    pick(camera,ndc) {
      const x=(ndc.x+1)*viewWidth/2,y=(1-ndc.y)*viewHeight/2;
      let chosen;
      for (const sign of visible) {
        const dx=Math.abs(x-sign.x),dy=Math.abs(y-sign.y);
        if (dx>sign.halfW+3 || dy>Math.max(sign.halfH,sign.near?22:0)) {
          if (!sign.near || y<sign.topY || y>sign.bottomY) continue;
          const t=(y-sign.topY)/Math.max(1,sign.bottomY-sign.topY);
          if (Math.abs(x-THREE.MathUtils.lerp(sign.topX,sign.bottomX,t))>11) continue;
        }
        if (!chosen || sign.depth<chosen.depth) chosen=sign;
      }
      return chosen?.board.userData.workSign;
    },
    clear() {clear();posts.removeFromParent();geometry.dispose();wood.dispose();}
  };
}
