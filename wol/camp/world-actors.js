import * as THREE from 'three';
import { clone as cloneModel } from 'three/addons/utils/SkeletonUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {bankBytes,bankRef} from './model-bank.js';
import { CampAvatar, campLabel } from '../js/scene/camp-avatar.js';
import { decorate, gift, sample, wishTree } from '../js/scene/camp-rewards.js';
import { art, group, honey, jade, ivory, tau } from '../js/scene/camp-art.js';
import { groundHeight } from '../js/map.js';
import { animalModel } from '../js/scene/camp-animals.js';
import { animalPosition } from '../js/scene/camp-orbit.js';

const assets=new Map();
let sessionApi;
function loadAsset(src) {
  if (!assets.has(src)) {
    const manager=new THREE.LoadingManager();
    manager.setURLModifier(path=>{
      if (path.startsWith('blob:') || path.startsWith('data:')) return path;
      const url=new URL(path,document.baseURI);
      if (url.origin!==new URL(document.baseURI).origin) throw Error('등록된 모델 경로를 확인해 주세요.');
      return url.href;
    });
    const loader=new GLTFLoader(manager);
    const request=bankRef(src)?bankBytes(sessionApi,src.slice(5)).then(bytes=>loader.parseAsync(bytes.buffer,'')):loader.loadAsync(src);
    assets.set(src,request.catch(error=>{assets.delete(src);throw error;}));
  }
  return assets.get(src);
}
function fitModel(gltf,height) {
  const scene=cloneModel(gltf.scene);
  const box=new THREE.Box3().setFromObject(scene);
  const factor=height/Math.max(0.01,box.max.y-box.min.y);
  // 원본의 피벗·애니메이션 트랙을 건드리지 않고 래퍼에서 중심과 발 위치를 맞춘다.
  const root=new THREE.Group(),offset=group(root);
  offset.position.set(-(box.min.x+box.max.x)/2,-box.min.y,-(box.min.z+box.max.z)/2);
  offset.add(scene);
  root.scale.setScalar(factor);
  return root;
}
function attachGlb(anchor,src,height,ready) {
  if (!src) return;
  void loadAsset(src).then(gltf=>{
    if (!anchor.parent) return;
    const root=fitModel(gltf,height);
    if (ready?.(root,gltf)===false) return;
    root.userData.campLibraryModel=src;
    anchor.add(root);
  }).catch(()=>{ /* 승인 모델을 읽지 못하면 캠프 기본 모형을 유지한다. */ });
}
const aliases = {wave:'greet',fish:'fish-bread',biscuit:'cracker',glow:'beam'};
const gestures = {greet:'wave',welcome:'wave',clap:'clap',praise:'clap',bless:'bow',gift:'bow',water:'bow',
  'fish-bread':'bow',cracker:'bow',angel:'wave',letter:'wave',mailbox:'wave',note:'wave',appear:'wave',depart:'bow'};
export function createActors(scene, initial) {
  sessionApi=initial.assetApi;
  let nextId = 1;
  const models=initial.models??{};
  const ray=new THREE.Raycaster();
  const remotes = new Map(), animals = new Map(), guides = new Map(), effects = [], signs = [];
  const options = {labels:true,bubbles:false,reduced:false};
  function avatar(name,style) {
    const a = new CampAvatar(nextId++,name,style);
    scene.add(a.root);
    return a;
  }
  function participant(name,own=false) {
    const a=avatar(name,own?'mine':'peer');
    if (!models.avatar) return a;
    const original=[];
    a.hips.traverse(o=>{if(o.isMesh) original.push(o);});
    attachGlb(a.root,models.avatar,1.78,(root,gltf)=>{
      for (const m of original) m.visible=false;
      a.bag=null;
      a.campMixer=new THREE.AnimationMixer(root);
      a.campClips=gltf.animations;
    });
    return a;
  }
  function updateParticipant(a,dt,camera) {
    a.update(dt,camera.position,options);
    if (!a.campMixer) return;
    const name=a.anim===1?'Walk':a.anim===2?'Run':'Idle';
    const clip=a.campClips.find(c=>c.name.toLowerCase()===name.toLowerCase());
    if (a.campAnim!==name) {
      a.campMixer.stopAllAction();
      if (clip) a.campMixer.clipAction(clip).play();
      a.campAnim=name;
    }
    a.campMixer.update(dt);
  }
  const mine = participant(initial.nickname,true);
  for (const place of initial.places.filter(p=>p.day || p.id==='prayer')) {
    const sign = campLabel(place.name,'place');
    sign.position.set(place.x,groundHeight(place.x,place.z)+3.4,place.z);
    scene.add(sign);
    signs.push(sign);
  }
  for (const spec of initial.npcs) {
    const place = initial.places.find(p=>p.id===spec.placeId);
    if (!place) continue;
    const style=spec.kind==='sign'?'sign':spec.outfit==='sport'?'sport':
      ['god','spirit','angel'].includes(spec.role)?spec.role:'teacher';
    const a=avatar(spec.name,style);
    // 야심작 시연 안내자는 좁은 화면에서도 두 작품 팻말 사이로 보이도록 뒤에 세운다.
    const gallery=!spec.placed && spec.fixture && spec.quest==='q1';
    const gap=spec.fixture?(spec.role==='angel'?1.2:1.35):1.6;
    const x=place.x+(spec.placed?0:gallery?-.875:spec.role==='angel'?-gap:gap);
    const z=place.z-(gallery?5.1:0);
    a.setNet(x,groundHeight(x,z),z,(spec.rotation??0)*Math.PI/180,0);
    if (spec.placed) a.modelScale=spec.scale;
    a.root.userData.actor={kind:'npc',id:spec.id};
    const guide = {a,spec,shown:false};
    guides.set(spec.id,guide);
  }
  // glb 로딩이 실패해도 기존 안내자와 사전 등록 대사는 계속 사용한다.
  function model(guide) {
    const src=guide.spec.model || (guide.spec.outfit==='sport'&&models.sport) || models[guide.spec.role];
    if (guide.requested || !src) return;
    guide.requested=true;
    attachGlb(guide.a.root,src,1.7,(root,gltf)=>{
      // 편집자가 직접 선택한 모형은 시연 자산이어도 원본과 지정한 크기·방향을 유지한다.
      if (!guide.spec.placed && !guide.spec.model && guide.spec.fixture && sample(gltf,guide.a.style)) return false;
      guide.a.hips.visible=false;
      guide.mixer=new THREE.AnimationMixer(root);
      guide.clip=gltf.animations.find(c=>c.name===guide.spec.clip);
      if (!guide.spec.placed && guide.spec.fixture && !guide.clip) guide.staticModel=root;
    });
  }
  function refresh(s) {
    decorate(mine,s.equipment,models,attachGlb);
    for (const [id,a] of remotes) if (!s.peers.some(p=>p.id===id)) { a.dispose(); remotes.delete(id); }
    for (const p of s.peers) {
      const a=remotes.get(p.id) ?? participant(p.nickname);
      remotes.set(p.id,a);
      a.setProfile(p.nickname);
      a.setNet(p.x,groundHeight(p.x,p.z),p.z,p.rot,p.anim);
      decorate(a,p.equipment,models,attachGlb);
    }
    for (const [id,g] of animals) if (!s.animals.some(a=>a.id===id)) {g.removeFromParent();animals.delete(id);}
    for (const a of s.animals) {
      if (!animals.has(a.id)) {
        const g=animalModel(a.type,a.model,attachGlb);
        g.userData.actor={kind:'animal',id:a.id};
        animals.set(a.id,g);
        scene.add(g);
      }
    }
  }
  function play(kind,x,z,reduced,npcId) {
    const guide = guides.get(npcId);
    if (kind==='wave' && guide?.spec.quest==='q4') kind='praise';
    if (kind==='note' && guide?.spec.quest==='q8') play('bless',x,z,reduced,npcId);
    kind = aliases[kind] ?? kind;
    const actor=guide?.a ?? mine;
    // 입장 직전에 예약한 보상 동작은 안내자 등장 인사보다 우선한다.
    if (!reduced && !(kind==='appear' && actor.emote)) {
      actor.offering=['water','fish-bread','cracker','gift'].includes(kind);
      actor.playEmote(gestures[kind] ?? 'clap');
      if (guide?.clip) guide.mixer.clipAction(guide.clip).reset().setLoop(THREE.LoopOnce,1).play();
      if (guide?.spec.fixture) guide.bowTime=0;
    }
    const slot={water:'water','fish-bread':'fish',cracker:'biscuit',gift:'gift',letter:'mailbox',
      angel:'star',mailbox:'mailbox',note:'note',bless:'star'}[kind];
    if (!slot && !['beam','light','arrow-light','appear','depart','praise'].includes(kind)) return;
    const prop=group(scene);
    const sparkles=art(prop,'sparks-'+(kind==='beam'?'blue':'gold'),({gem})=>{
      for(let i=0;i<8;i++) {
        const angle=i*tau/8,r=.44+.084*(i%2);
        const color=i%2?ivory:kind==='beam'?jade:honey;
        const x=r*Math.sin(angle),y=.31*Math.cos(angle),z=.05*Math.sin(angle*2);
        gem(color,x,y,z,.036,.091,.025);
        gem(color,x,y,z,.071,.024,.017);
      }
    },false);
    if(slot) {
      const item=gift(prop,slot);
      attachGlb(prop,models[slot],.59,(root,gltf)=>{
        if (sample(gltf,slot)) return false;
        root.position.y=-.295;
        item.visible=false;
      });
    } else {
      const glow=kind==='beam'||kind==='arrow-light';
      art(prop,glow?'beam':'aura',({rim,gem})=>{
        rim(glow?jade:honey,0,0,0,.46,.018,Math.PI/2);
        if (glow) gem(ivory,0,.42,0,.065,.55,.065);
      },false);
    }
    const from=guide?.a.target;
    const start=new THREE.Vector3(x,groundHeight(x,z),z);
    const delivery=slot && from && Math.hypot(x-from.x,z-from.z)<10 && !['bless','angel'].includes(kind);
    if (delivery) {
      start.copy(from);
      // 안내자가 내민 손 근처에서 시작한다.
      const yaw=Math.atan2(x-from.x,z-from.z);
      const reach=x<from.x?-.28:.28;
      start.x+=.39*Math.sin(yaw)+reach*Math.cos(yaw);
      start.z+=.39*Math.cos(yaw)-reach*Math.sin(yaw);
    }
    start.y+=slot ? .995:.12;
    prop.position.copy(start);
    const e={prop,start,slot,delivery,outgoing:kind==='letter',sparkles,t:0,life:reduced ? .78:slot?2.22:1.17,reduced};
    if (kind==='bless' && guide?.spec.quest==='q8') {
      // 8일차 별빛은 내 이름표 대신 안내자 옆에 띄운다.
      start.lerp(from,.66);
      e.life=reduced ? .78:1.46;
    }
    if (kind==='letter' && guide?.spec.quest==='q5' && guide.spec.role==='angel' && delivery) {
      e.angel=guide.a;
      e.letter=gift(scene,'letter');
      e.life=reduced?1.25:4.4;
    }
    if (kind==='note' && guide?.spec.quest==='q8') {
      const place=initial.places.find(p=>p.id===guide.spec.placeId);
      const tx=place.x-1.32,tz=place.z-.28;
      guide.branch??=wishTree(scene,tx,groundHeight(tx,tz),tz);
      guide.branch.clear();
      e.branch=guide.branch;
      e.branch.getWorldPosition(e.start);
      e.delivery=true;
      e.outgoing=true;
    }
    effects.push(e);
  }
  function deliverLetter(e,camera,player,simple) {
    const a=e.angel,t=e.t;
    const smooth=THREE.MathUtils.smoothstep;
    // 편지를 받은 뒤 우체통과 함께 떠올랐다가 배역만 원위치로 돌아온다.
    const rise=simple?0:smooth(t,1.1,2.86);
    const lift=(camera.aspect<.81 ? .82:1.6)*rise;
    const height=lift*(1-smooth(t,3.07,4.4));
    a.root.position.y=a.pos.y+height;
    a.blob.visible=height<.16;
    if (height>.03 && a.label) a.label.visible=false;
    const yaw=a.rot;
    const post=e.prop;
    post.position.set(a.pos.x+.41*Math.sin(yaw)+.1*Math.cos(yaw),a.pos.y+.787+lift,a.pos.z+.41*Math.cos(yaw)-.1*Math.sin(yaw));
    post.quaternion.copy(camera.quaternion);
    post.scale.setScalar(.83*(simple?1:1-smooth(t,2.78,3.31)));
    const k=simple ? .89:smooth(t,.06,1.12);
    const m=camera.matrixWorld.elements;
    e.letter.position.set(player.x-.66*m[0],player.y+1.26,player.z-.66*m[2]);
    e.letter.position.lerp(post.position,k);
    e.letter.position.y+=.18*k+.26*Math.sin(Math.PI*k);
    e.letter.position.addScaledVector(viewPoint.set(m[8],m[9],m[10]),.223*k);
    e.letter.quaternion.copy(camera.quaternion);
    e.letter.scale.setScalar(simple?1:1-smooth(t,.94,1.27));
    e.sparkles.rotation.z=simple?0:t*.81;
    if (t>=e.life) {
      a.root.position.copy(a.pos);
      a.blob.visible=true;
      e.letter.removeFromParent();
    }
  }
  // Sprite의 중심을 옮기면 머리 높이와 클릭 판정은 유지하면서 화면 끝에서도 이름 전체를 읽을 수 있다.
  const viewPoint=new THREE.Vector3(),ownLabel=new THREE.Box2();
  let nameOpacity=1;
  function fitLabel(label,camera,actor) {
    if (!label?.visible) return;
    const scale=actor?.root.scale.x??1;
    viewPoint.copy(label.position).multiplyScalar(scale);
    if (actor) viewPoint.add(actor.root.position);
    viewPoint.applyMatrix4(camera.matrixWorldInverse);
    const depth=-viewPoint.z;
    if (depth<=camera.near) {label.visible=false;return;}
    viewPoint.applyMatrix4(camera.projectionMatrix);
    const x=viewPoint.x,y=viewPoint.y;
    if (Math.abs(x)>1 || Math.abs(y)>1) {label.visible=false;return;}
    const half=scale*camera.projectionMatrix.elements[0]/(2*depth);
    const maxWidth=actor?.isMe ? .36:.84;
    const width=Math.min(half*label.scale.x,maxWidth);
    label.scale.set(width/half,width/half/label.userData.aspect,1);
    const limit=.954-width;
    label.center.x=.5+(x-THREE.MathUtils.clamp(x,-limit,limit))/(2*width);
    const h=width*camera.aspect/label.userData.aspect;
    // 세로 화면의 상단 기록판에 걸리는 장소명은 빈 공간 쪽으로 내린다.
    const top=!actor && camera.aspect<.81 ? .61 : .99;
    label.center.y=.5+Math.max(0,y+h-top)/(2*h);
    label.visible=y-h>-.99 && y<.98;
    if (actor?.isMe) {
      ownLabel.min.set(x-width,y-h);
      ownLabel.max.set(x+width,y+h);
    }
  }
  function draw(dt,camera,player,snapshot,now,reduced) {
    options.reduced=!!reduced;
    mine.setLocal(player.x,player.y,player.z,player.rot??0,player.anim??0,player.speed??0);
    updateParticipant(mine,dt,camera);
    mine.root.visible=!player.hideSelf;
    camera.updateMatrixWorld();
    fitLabel(mine.label,camera,mine);
    for (const a of remotes.values()) {
      updateParticipant(a,dt,camera);
      fitLabel(a.label,camera,a);
    }
    for (const sign of signs) {
      const d=sign.position.distanceTo(camera.position);
      sign.visible=d<66;
      const h=THREE.MathUtils.clamp(d*.061,.4,1.96);
      sign.scale.set(h*sign.userData.aspect,h,1);
      fitLabel(sign,camera);
    }
    for (const [id,g] of guides) {
      const near = Math.hypot(g.a.target.x-player.x,g.a.target.z-player.z)<40;
      if (near!==g.shown) {
        play(near?g.spec.enter:g.spec.exit,g.a.target.x,g.a.target.z,reduced,id);
        g.shown=near;
      }
      if (near) {
        model(g);
        const dx=player.x-g.a.target.x,dz=player.z-g.a.target.z;
        if (!g.spec.placed && g.spec.fixture && dx*dx+dz*dz>.16) g.a.targetRot=Math.atan2(dx,dz);
        g.a.update(dt,camera.position,options);
        fitLabel(g.a.label,camera,g.a);
        if (!reduced) g.mixer?.update(dt);
      }
      // 뼈대가 없는 시연용 GLB도 인사할 때 화면에 보이는 모델이 함께 숙인다.
      if (g.staticModel && g.bowTime!=null) {
        g.bowTime+=dt;
        const done=reduced || !near || g.bowTime>=1.2;
        g.staticModel.rotation.x=done ? 0 : 0.18*Math.sin(Math.PI*g.bowTime/1.2)**2;
        if (done) g.bowTime=null;
      }
      g.a.root.visible=near;
    }
    let underLabel=false;
    for (const a of snapshot.animals) {
      const g=animals.get(a.id);
      if (!g) continue;
      const phase=(now-a.born)*a.speed/(1000*a.range)+a.slot;
      const {x,z}=animalPosition(a,now);
      const distance=Math.hypot(x-player.x,z-player.z);
      g.visible=distance<70;
      if (g.visible) {
        g.position.set(x,groundHeight(x,z),z);
        g.rotation.y=Math.atan2(-Math.sin(phase),.55*Math.cos(phase));
        g.userData.move(dt,now,phase,a.speed,reduced,distance<16);
        if (mine.label?.visible && distance<15) {
          viewPoint.copy(g.position);
          viewPoint.y+=a.type==='crow'?1.22:a.type==='boar' ? .34:.18;
          viewPoint.project(camera);
          if (viewPoint.z<1 && ownLabel.distanceToPoint(viewPoint)<.049) underLabel=true;
        }
      }
    }
    if (mine.label?.visible) {
      // 동물이 지나갈 때 이름표의 꼬리가 동물을 가리키지 않도록 잠시 흐리게 한다.
      const target=underLabel?0:1;
      nameOpacity=reduced?target:THREE.MathUtils.damp(nameOpacity,target,17,dt);
      mine.label.material.opacity*=nameOpacity;
    }
    for (let i=effects.length-1;i>=0;i--) {
      const e=effects[i];
      e.t+=dt;
      const p=Math.min(1,e.t/e.life),simple=e.reduced || reduced;
      if (e.angel) {
        deliverLetter(e,camera,player,simple);
        if (e.t>=e.life) {
          e.prop.removeFromParent();
          effects.splice(i,1);
        }
        continue;
      }
      const flight=THREE.MathUtils.smoothstep(p,.1,.82);
      const size=e.branch ? .87:(e.slot ? .80:1)*(simple?1:Math.min(1,p*8,(1-p)*6));
      e.prop.scale.setScalar(size);
      e.prop.quaternion.copy(camera.quaternion);
      e.prop.position.copy(e.start);
      if (e.delivery) {
        // 안내자 쪽 어깨로 전달하고, 감사 편지는 반대 방향으로 보낸다.
        const m=camera.matrixWorld.elements;
        const k=simple?(e.outgoing?0:1):e.outgoing?1-flight:flight;
        e.side??=(e.start.x-player.x)*m[0]+(e.start.z-player.z)*m[2]<0?-1:1;
        const offset=e.side*(.68-.16*Math.sin(Math.PI*k));
        e.prop.position.x+=(player.x+offset*m[0]-e.start.x)*k;
        e.prop.position.z+=(player.z+offset*m[2]-e.start.z)*k;
        e.prop.position.y+=(player.y+1.1-e.start.y)*k+.175*Math.sin(Math.PI*k);
      } else if (!simple) e.prop.position.y+=p*(e.slot?1.14:.61);
      if (!simple) {
        e.sparkles.rotation.z=p*.92;
        e.sparkles.scale.setScalar(1+.16*Math.sin(p*tau*2));
        if (e.slot) e.prop.rotateY(Math.sin(p*tau)*.39);
      }
      if (e.branch) {
        e.prop.quaternion.slerp(e.branch.quaternion,simple?1:flight);
        e.sparkles.scale.multiplyScalar(1-THREE.MathUtils.smoothstep(p,.76,1));
      }
      if (e.t>=e.life) {
        if (e.branch) {
          e.sparkles.removeFromParent();
          e.branch.add(e.prop);
          e.prop.position.set(0,0,0);
          e.prop.rotation.set(0,0,0);
        } else e.prop.removeFromParent();
        effects.splice(i,1);
      }
    }
  }
  function pickActor(camera,ndc) {
    ray.setFromCamera(ndc,camera);
    const roots=[...animals.values(),...[...guides.values()].map(g=>g.a.root)].filter(o=>o.visible);
    for (const hit of ray.intersectObjects(roots,true)) {
      let node=hit.object;
      while (node && node.visible) {
        if (node.userData.actor) return node.userData.actor;
        node=node.parent;
      }
    }
    return null;
  }
  refresh(initial);
  return {refresh,draw,play,pickActor};
}
