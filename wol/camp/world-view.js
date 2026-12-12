import {bankBytes,bankRef} from './model-bank.js';
import { PerspectiveCamera } from 'three';
import { CampPlayer } from './world-camera.js';
import { cumulative, findRoute } from '../js/navgraph.js';
import { campMap } from './world-map.js';
import { buildCampScene } from './world-scene.js';
import {playCaptureChime} from './world-chime.js';
import {animalPosition} from '../js/scene/camp-orbit.js';

// 본문과 분리한 장식 아이콘은 단추 이름을 바꾸지 않는다.
const icons={
  star:'M12 2l3 6.5 7 1-5 5 1.2 7L12 18l-6.2 3.5L7 14.5l-5-5 7-1Z',
  people:'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12.5 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 4a4 4 0 0 1 0 7m1 3a6 6 0 0 1 5 6',
  paw:'M6 18c0-2 4-7 6-7s6 5 6 7c0 4-4 2-6 2s-6 2-6-2ZM5 11a1.5 2 0 1 1-3 0 1.5 2 0 1 1 3 0M10 6a1.5 2.5 0 1 1-3 0 1.5 2.5 0 1 1 3 0M17 6a1.5 2.5 0 1 1-3 0 1.5 2.5 0 1 1 3 0M22 11a1.5 2 0 1 1-3 0 1.5 2 0 1 1 3 0',
  settings:'M3 6h4m4 0h10M3 12h11m4 0h3M3 18h5m4 0h9M11 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M12 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  close:'M6 6l12 12M6 18 18 6',
  expand:'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',
  map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2Zm6-2v16m6-14v16',
  pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  route:'M8 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm0 0h9a3 3 0 0 0 0-6H7a3 3 0 0 1 0-6h13m-4-4 4 4-4 4',
  arrow:'M12 2 20 21l-8-4-8 4Z',
  check:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM7.5 12l3 3 6-6',
  talk:'M21 11a9 8 0 0 1-9 8l-3-.4L3 21l1.5-5.5A9 8 0 1 1 21 11ZM8 11h.2m3.7 0h.2m3.7 0h.2',
  lock:'M5 10h14v11H5Zm3 0V7a4 4 0 1 1 8 0v3m-4 4v3',
  info:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM12 11v5m0-9v.5',
};
const icon=name=>`<svg class="icon icon-${name}" viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
const ui = `<main>
  <div class="top">
    <h1 class="sr">월명동 탐방</h1>
    <div class="record" role="group" aria-label="내 탐방 기록">
      <div class="score">${icon('star')}<span class="sr">누적 점수 </span><strong id="score">—</strong></div>
      <div class="quests">R퀘스트 <b id="completed">—</b></div>
      <progress id="quest-progress" aria-label="R퀘스트 완료" hidden></progress>
      <div id="population"><span>${icon('people')}<span class="sr">회차 </span>접속 <b id="online"></b></span>
        <span>${icon('paw')}<span class="sr">내 </span>포획 <b id="caught"></b></span></div>
    </div>
    <details id="controls"><summary>${icon('settings')}조작 설정</summary>
      <div class="settings">
        <header>조작 설정<button id="close-settings" aria-label="조작 설정 닫기">${icon('close')}</button></header>
        <div id="instructions">
          <p><b>이동</b>조이스틱을 밀거나 바닥을 누르세요. 방향키나 WASD로 걷고 Shift로 달려요.</p>
          <p><b>시점</b>화면을 끌어 둘러보세요. 두 손가락이나 휠, +와 − 키로 확대·축소해요. 0 키로 시점을 되돌려요.</p>
          <p><b>탐방</b>목적지를 고르고 ‘길 따라 걷기’를 누르세요. 가까운 안내자나 팻말, 동물은 직접 눌러도 돼요.</p>
        </div>
        <label><input id="flip-x" type="checkbox"> 좌우 반전</label>
        <label><input id="flip-y" type="checkbox"> 상하 반전</label>
        <label><input id="reduce" type="checkbox"> 간단한 효과</label>
        <button type="button" id="wide-view">${icon('expand')}탐방 화면 넓게 보기</button>
      </div>
    </details>
  </div>
  <div id="stage">
    <canvas id="land" tabindex="0" aria-label="월명동 3D 가상공간" aria-describedby="instructions"></canvas>
    <aside aria-label="회차 인구밀도 지도">
      <div class="map-buttons">
        <button id="map-toggle" aria-controls="mini legend" aria-expanded="true">${icon('map')}<span>지도 접기</span></button>
        <button id="map-reset" hidden>경로 맞춤</button>
        <button id="smaller" aria-label="지도 축소">−</button><button id="larger" aria-label="지도 확대">＋</button>
        <button id="close-map" hidden aria-label="큰 지도 닫기">${icon('close')}</button>
      </div>
      <canvas id="mini" role="img" aria-label="월명동 전체 지도 · 내 위치와 퀘스트 장소" aria-describedby="distance legend"></canvas>
      <small id="legend">
        <span>${icon('arrow')}내 위치</span>
        <span><i></i>혼잡<span class="sr">도는 노랑에서 빨강으로 갈수록 높아요</span></span>
        <button id="big-map" aria-label="큰 지도 보기" aria-haspopup="dialog" title="큰 지도 보기">${icon('expand')}</button>
      </small>
    </aside>
    <dialog id="map-dialog" aria-label="월명동 큰 지도"></dialog>
    <div id="stick" role="group" aria-label="이동 조이스틱"><i></i>
      <svg viewBox="0 0 100 100" aria-hidden="true"><path d="m44 13 6-5 6 5M87 44l5 6-5 6M56 87l-6 5-6-5M13 56l-5-6 5-6"/></svg>
    </div>
    <div class="messages">
      <div id="status" role="status" aria-atomic="true">${icon('info')}${icon('check')}<span></span></div>
      <div id="dialogue" hidden><p id="speech" role="status" hidden></p><button id="quiet" aria-label="안내 닫기">${icon('close')}</button></div>
      <button id="retry" hidden>다시 입장</button>
    </div>
  </div>
  <section aria-label="목적지와 주변 활동">
    <div class="route">
      <label for="place">${icon('pin')}<span>목적지</span></label><select id="place"></select>
      <button id="guide" disabled>${icon('route')}<span>길 따라 걷기</span></button>
    </div>
    <div class="arrival">
      <span id="distance">${icon('arrow')}${icon('check')}<span class="sr" id="destination"></span><span id="measure"></span><strong></strong></span>
      <button id="mission" aria-describedby="distance">${icon('lock')}<span>미션 열기</span></button>
      <button id="prayer" hidden>기도 미션 열기</button>
      <button id="talk" hidden>${icon('talk')}안내 듣기</button>
      <button id="catch" hidden>${icon('paw')}<span>포획</span></button>
    </div>
    <div id="sign-list" hidden>
      <label for="sign-select">가까운 작품 팻말</label><select id="sign-select"></select>
      <button id="read-sign">선택한 작품 읽기</button>
    </div>
    <progress id="walk-progress" aria-label="안내 경로 진행률" hidden></progress>
  </section>
</main>`;
const $ = id => document.getElementById(id);
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

window.mountWorld = function mountWorld({initial,api,open,wide,day,focusPlaceId,focusQuestId,effect,showcase}) {
  initial.assetApi=api;
  document.body.innerHTML=ui;
  let alive=true, ready=false, fallback=false, parked=false, leaving=false, busy=false;
  let state=initial, position=initial.position, syncTime=performance.now(), scene;
  let inFlight, pollBusy=false, animFrame, updateClock=0, mapClock=0, sentAt=0, pollAt=0;
  let selectedNpc=null, arrivedAt=null, routeLengths;
  let route=null, routeIndex=0, search=null, walking=false, audio=null, candidate=null, activeNpc=null;
  let reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const camera=new PerspectiveCamera(58,1,0.2,12000), canvas=$('land');
  const player=new CampPlayer(camera,canvas,{isTyping:e=>e.target?.matches?.('select,input,button,summary'),
    onTapGround:()=>{if (walking || search) {stopWalking();status('직접 이동합니다.',true);}}});
  player.enableCameraModes();
  player.setPosition(position.x,position.z,position.rot);
  player.faceCameraBehind();
  player.bindJoystick($('stick'),$('stick').firstElementChild);
  const map=campMap($('mini'));
  let quests=[], prayerPlaceId='prayer';
  let goal=initial.places.find(p=>p.id===focusPlaceId) ?? initial.places.find(p=>p.day===day) ?? initial.places[0];
  const status=(text,passive=false,arrived=false)=>{
    if (!alive) return;
    const note=$('status');
    note.querySelector('span').textContent=text;
    note.classList.toggle('arrived',arrived);
    note.hidden=!text || !$('dialogue').hidden && passive;
    note.classList.toggle('walking-hint',passive);
  };
  const serverNow=()=>state.now+performance.now()-syncTime;
  const distanceText=meters=>Math.round(meters).toLocaleString('ko-KR')+'m';
  const cleanAngle=r=>Math.atan2(Math.sin(r),Math.cos(r));
  const select=$('place');
  for (const p of initial.places) select.add(new Option(p.name+(p.provisional?' · 임시 위치':''),p.id));
  select.value=goal.id;
  const controls=$('controls'), summary=controls.querySelector('summary');
  const mapDialog=$('map-dialog'), mapPanel=document.querySelector('aside');
  const guideLabel=$('guide').querySelector('span');
  const missionLabel=$('mission').querySelector('span');
  const distance=$('distance'), arrow=distance.querySelector('.icon-arrow');
  const walkProgress=$('walk-progress');
  let userSelected=false, mapChoice=null;
  const compact=matchMedia('(max-width:700px)');
  const setText=(node,text)=>{if (node.textContent!==text) node.textContent=text;};
  // 홈이나 미션에서 고른 퀘스트의 실제 배정 장소를 우선한다.
  const missionList=api('missions').then(m=>{
    if (!alive) return;
    prayerPlaceId=m.policy?.prayerPlace ?? 'prayer';
    quests=(m.quests ?? []).filter(q=>q.state!=='LOCKED' && q.state!=='EXPIRED');
    scene?.setSigns(quests);
    const focus=quests.find(q=>q.id===focusQuestId);
    const defaultQuest=showcase ? quests.find(q=>q.state!=='COMPLETED') : quests.find(q=>q.releaseDay===day);
    const preferred=focus ?? (!focusPlaceId && defaultQuest);
    const place=initial.places.find(p=>p.id===preferred?.placeId);
    if (place && !userSelected && !walking && !search) {goal=place;select.value=goal.id;}
    $('score').textContent=m.total+'점';
    $('completed').textContent=m.questCount+'/'+m.quests.length;
    const progress=$('quest-progress');
    progress.max=m.quests.length;
    progress.value=m.questCount;
    progress.hidden=false;
    updateHud();
  }).catch(()=>{if (alive) $('completed').textContent='연결 확인';});
  function stopWalking() {
    if (search) search.aborted=true;
    route=null;walking=false;routeIndex=0;
    guideLabel.textContent='길 따라 걷기';
    $('guide').classList.remove('active');
    walkProgress.hidden=true;
  }
  function cancelWalk() {
    stopWalking(); player.moveTarget=null;
  }
  select.onchange=()=>{
    selectedNpc=null;userSelected=true;cancelWalk();closeSpeech();closeSigns();
    goal=initial.places.find(p=>p.id===select.value);
    status(goal.name+'까지 길을 안내할 수 있어요.',true);
    map.reset();updateHud();drawMap();
  };
  $('guide').onclick=async()=>{
    if (walking || search && !search.aborted) {
      cancelWalk();search=null;status('길 안내를 중지했습니다.',true);updateHud();drawMap();return;
    }
    if (!ready || leaving) return;
    if (arrivedAt===goal) return;
    closeSpeech();
    player.moveTarget=null;
    player.stuckT=0;
    const ticket={aborted:false};
    search=ticket;
    guideLabel.textContent='안내 중지';$('guide').classList.add('active');status('걸어갈 길을 찾고 있습니다.');
    try {
      const result=await findRoute([player.x,player.z],[goal.x,goal.z],{priority:10,signal:ticket,maxSnap:goal.radius-1});
      if (!alive || ticket.aborted) return;
      if (!result?.points?.length) {cancelWalk();status('연결된 길을 찾지 못했습니다. 지도를 보며 가까이 이동해 주세요.');return;}
      route=result.points;routeIndex=1;walking=true;
      routeLengths=cumulative(route);
      walkProgress.max=routeLengths.at(-1) || 1;
      status('안내 경로를 걷습니다. 직접 움직이면 안내가 멈춰요.',true);
      map.reset();updateHud();drawMap();
      canvas.focus({preventScroll:true});
    } catch {if(alive && !ticket.aborted){cancelWalk();status('길을 다시 선택해 주세요.');}}
    finally {if(search===ticket) search=null;}
  };
  function advance() {
    if (!walking && !search) return;
    if (player.joy.active || [...player.keys].some(k=>/^Arrow|^Key[WASD]$/.test(k))) {
      cancelWalk();status('직접 이동합니다. 길 안내를 중지했습니다.',true);return;
    }
    if (!walking || !route) return;
    // 작품이 좌우 2m에 있어 장소 반경에서 멈추면 두 팻말 모두 읽기 범위 밖일 수 있다.
    const stopDistance=questAtGoal()?.works?.length ? 1.5 : goal.radius*0.7;
    if (gap(player,goal)<stopDistance || routeIndex>=route.length) {
      cancelWalk();
      updateHud();
      if (arrivedAt!==goal) status('목적지나 작품 팻말에 조금 더 가까이 이동해 주세요.');
      return;
    }
    const [x,z]=route[routeIndex];
    if (Math.hypot(player.x-x,player.z-z)<0.8) {routeIndex++;player.moveTarget=null;return;}
    if (!player.moveTarget) {
      if (player.stuckT>0.3) {cancelWalk();status('가까운 길에서 안내를 다시 시작해 주세요.');return;}
      player.moveTarget={x,z};
    }
  }
  function snap(p) {position=p;player.setPosition(p.x,p.z,p.rot);cancelWalk();}
  function sync() {
    if (inFlight) return inFlight;
    const body={lease:initial.lease,seq:position.seq+1,x:player.x,z:player.z,rot:cleanAngle(player.rot),anim:player.anim};
    inFlight=api('world-move',body).then(r=>{position=r.position;}).catch(async err=>{
      if (alive) {
        status(err.message);
        try {const latest=await api('world-state');if(alive && latest.position) snap(latest.position);} catch {}
        $('retry').hidden=false;
      }
      throw err;
    }).finally(()=>{inFlight=null;});
    return inFlight;
  }
  async function park() {
    if (parked) return;
    if (inFlight) await inFlight.catch(()=>{});
    await sync();
    await api('world-park',{lease:initial.lease});
    parked=true;
  }
  async function poll() {
    if (pollBusy) return;
    pollBusy=true;
    try {
      const next=await api('world-state');
      if (!alive || leaving) return;
      state=next;syncTime=performance.now();
      scene?.refresh(state);
      updateHud();
    } catch (err) {
      if (alive) {
        state={...state,peers:[],animals:[],density:[],online:null};scene?.refresh(state);
        status(err.message);updateHud();
      }
    } finally {pollBusy=false;}
  }
  function questAtGoal() {
    const here=quests.filter(q=>q.placeId===goal.id);
    return here.find(q=>q.id===selectedNpc?.quest) ?? here.find(q=>q.id===focusQuestId) ?? here.find(q=>q.releaseDay===day) ?? here[0];
  }
  async function visit(view) {
    if (!ready || leaving || busy || gap(goal,player)>goal.radius) return;
    leaving=true;player.enabled=false;cancelWalk();player.releaseJoystick();
    try {
      await park();
      open(view,view==='quests' ? questAtGoal()?.id : undefined);
    } catch (err) {leaving=false;player.enabled=true;status(err.message);}
  }
  $('mission').onclick=()=>{
    if (questAtGoal()?.works?.length) {
      if (!nearbySigns.length) {status('열고 싶은 작품 팻말 가까이 이동해 주세요.');return;}
      if (!$('sign-list').hidden) {closeSigns();return;}
      closeSpeech();$('sign-list').hidden=false;
      $('mission').setAttribute('aria-expanded','true');
      signSelect.focus({preventScroll:true});return;
    }
    return visit(goal.id===prayerPlaceId && !questAtGoal()?'prayer':'quests');
  };
  $('prayer').onclick=()=>visit('prayer');
  $('catch').onclick=()=>capture(candidate);
  function reachable(animal,now=serverNow()) {
    return gap(player,animalPosition(animal,now)) <= animal.radius - .25;
  }
  async function capture(chosen) {
    if (!chosen || busy || leaving) return;
    busy=true;
    try {
      if (inFlight) await inFlight;
      await sync();
      const result=await api('world-capture',{lease:initial.lease,animalId:chosen.id});
      state={...state,animals:state.animals.filter(a=>a.id!==chosen.id),captureCount:result.captureCount};
      scene?.refresh(state);
      const at=animalPosition(chosen,serverNow());
      scene?.play(result.effect,at.x,at.z,reduced);
      if (result.sound) playAudio(result.sound);
      else if (result.chime) playCaptureChime();
      status('빛 속으로 돌아갔습니다. 누적 포획 '+result.captureCount+'마리');
      updateHud();
    } catch (err) {status(err.message);}
    finally {busy=false;}
  };
  let audioUrl;
  async function playAudio(src) {
    try {
      audio?.pause();
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      audioUrl=null;
      if (bankRef(src)) {
        const bytes=await bankBytes(api,src.slice(5));
        if (!alive) return;
        audioUrl=URL.createObjectURL(new Blob([bytes],{type:'audio/wav'}));
      }
      audio=new Audio(audioUrl??src);await audio.play();
    } catch {status('음원을 재생할 수 없습니다.');}
  }
  $('talk').onclick=()=>speak(activeNpc);
  function speak(spec) {
    if (!spec || leaving) return;
    cancelWalk();closeSigns();
    selectedNpc=spec;userSelected=true;
    goal=initial.places.find(p=>p.id===spec.placeId);
    select.value=goal.id;updateHud();
    $('dialogue').hidden=false;$('status').hidden=true;
    $('speech').hidden=false;
    $('speech').textContent=(spec.fixture?'시험 안내 · ':'')+spec.name+' · '+spec.dialogue;
    if (spec.audio) playAudio(spec.audio);
    scene?.play(spec.motion,player.x,player.z,reduced,spec.id);
  };
  function closeSpeech() {
    if (!$('dialogue').hidden) audio?.pause();
    $('dialogue').hidden=true;$('speech').hidden=true;
  }
  $('quiet').onclick=()=>{closeSpeech();$('talk').focus({preventScroll:true});};
  function workSigns() {
    return quests.flatMap(q=>{
      const place=initial.places.find(p=>p.id===q.placeId);
      return place?(q.works??[]).map(w=>({questId:q.id,workId:w.id,version:q.version,title:w.title,
        x:place.x+w.dx,z:place.z+w.dz})): [];
    });
  }
  async function openWork(sign) {
    if (!ready || busy || leaving || !sign) return;
    if (gap(player,sign)>3.8) {status('작품 팻말 가까이 이동해 주세요.');return;}
    busy=true;player.enabled=false;cancelWalk();player.releaseJoystick();
    try {
      if (inFlight) await inFlight;
      await sync();
      await api('quest-work-open',{questId:sign.questId,version:sign.version,workId:sign.workId});
      leaving=true;await park();open('quests',sign.questId,sign.workId,sign.version);
    } catch(err){leaving=false;player.enabled=true;status(err.message);}
    finally {busy=false;}
  }
  const signSelect=$('sign-select');
  let nearbySigns=[],signKeys='';
  $('read-sign').onclick=()=>openWork(nearbySigns[signSelect.selectedIndex]);
  function closeSigns() {
    $('sign-list').hidden=true;
    $('mission').setAttribute('aria-expanded','false');
  }
  function signChoices() {
    nearbySigns=workSigns().filter(s=>gap(s,player)<=3.8);
    const keys=JSON.stringify(nearbySigns.map(s=>[s.questId,s.version,s.workId]));
    if (keys!==signKeys) {
      signKeys=keys;
      signSelect.replaceChildren(...nearbySigns.map((s,i)=>new Option(s.title,String(i))));
      if (!nearbySigns.length) closeSigns();
    }
  }
  player.interactAt=(x,y)=>{
    if (!ready || !scene || busy || leaving) return false;
    const rect=canvas.getBoundingClientRect();
    const hit=scene.pick({x:(x-rect.left)/rect.width*2-1,y:1-(y-rect.top)/rect.height*2});
    if (!hit) return false;
    cancelWalk();
    if (hit.kind==='work') void openWork(hit);
    if (hit.kind==='animal') {
      const animal=state.animals.find(a=>a.id===hit.id);
      if (animal && reachable(animal)) void capture(animal);
      else status('동물 가까이 이동해 주세요.');
    }
    if (hit.kind==='npc') {
      const npc=initial.npcs.find(n=>n.id===hit.id), place=initial.places.find(p=>p.id===npc?.placeId);
      if (place && gap(player,place)<=place.radius) speak(npc);
      else status('안내자 가까이 이동해 주세요.');
    }
    return true;
  };
  function announceArrival(initialEntry=false) {
    const signs=questAtGoal()?.works?.length;
    let action=signs?'읽을 작품 팻말을 선택하세요.':activeNpc?'안내를 들어 보세요.':!$('mission').hidden?'미션을 열어 보세요.':'';
    if (initialEntry && !showcase) action='가고 싶은 장소로 직접 걸어가세요.';
    status(goal.name+'에 도착했습니다.'+(action?'\n'+action:''),true,true);
  }
  function showDistance(near) {
    // 안내 중에는 현재 지점부터 다음 꼭짓점까지와 이후 선분의 길이를 합친다.
    const next=walking && route[routeIndex];
    const [x,z]=next || [goal.x,goal.z];
    const dx=x-player.x,dz=z-player.z;
    const meters=Math.hypot(dx,dz)+(next ? routeLengths.at(-1)-routeLengths[routeIndex] : 0);
    arrow.style.transform='rotate('+(Math.atan2(dx,-dz)+player.yaw)+'rad)';
    distance.classList.toggle('arrived',near);
    setText($('destination'),goal.name+' · ');
    setText($('measure'),near?'':next?'남은 경로':'직선');
    setText(distance.querySelector('strong'),near?'도착':distanceText(meters));
    walkProgress.hidden=!next || near;
    if (next) walkProgress.value=Math.max(0,walkProgress.max-meters);
  }
  function updateHud(initialEntry=false) {
    signChoices();
    const quest=questAtGoal(), prayer=goal.id===prayerPlaceId;
    const signs=!!quest?.works?.length;
    const near=gap(goal,player)<=goal.radius && (!signs || nearbySigns.some(s=>s.questId===quest.id));
    setText($('online'),(state.online??'—')+'명');
    setText($('caught'),state.captureCount+'마리');
    showDistance(near);
    $('guide').disabled=!ready || leaving || (near && !walking);
    $('mission').hidden=!quest && !prayer;
    setText(missionLabel,signs?'작품 팻말 선택':prayer && !quest?'기도 미션 열기':'R퀘스트 열기');
    $('mission').disabled=!near || !ready || leaving;
    $('prayer').hidden=!prayer || !quest;
    $('prayer').disabled=!near || !ready || leaving;
    // 팻말은 도착한 자리에서 읽는다. 다른 목적지로 걷다가 만난 팻말도 키보드로 열 수 있다.
    if (signs && near) {
      $('mission').setAttribute('aria-controls','sign-list');
      $('mission').setAttribute('aria-expanded',String(!$('sign-list').hidden));
    } else {
      $('mission').removeAttribute('aria-controls');
      $('mission').removeAttribute('aria-expanded');
      $('sign-list').hidden=!nearbySigns.length;
    }
    $('read-sign').disabled=!ready || busy || leaving;
    const nearNpcs=initial.npcs.filter(n=>{
      const p=initial.places.find(p=>p.id===n.placeId);return p && gap(player,p)<=p.radius;
    });
    if (!nearNpcs.includes(selectedNpc)) {selectedNpc=null;closeSpeech();}
    activeNpc=selectedNpc??nearNpcs.find(n=>n.quest===quest?.id)??nearNpcs[0];
    $('talk').hidden=!activeNpc;
    const now=serverNow();
    candidate=state.animals.find(a=>reachable(a,now));
    $('catch').hidden=!candidate;
    $('catch').disabled=busy || leaving;
    if (candidate) setText($('catch').querySelector('span'),({snake:'뱀',boar:'멧돼지'}[candidate.type]??'까마귀')+' 포획');
    if (ready && near && arrivedAt!==goal) {
      arrivedAt=goal;
      if (!initialEntry || !fallback) announceArrival(initialEntry);
      fitMapPanel();
    } else if (!near && arrivedAt) {
      arrivedAt=null;
      fitMapPanel();
      if ($('status').classList.contains('arrived')) status('');
    }
  }
  function closeSettings() {
    controls.open=false;
    summary.focus({preventScroll:true});
  }
  $('close-settings').onclick=closeSettings;
  controls.ontoggle=()=>{
    if (controls.open) $('close-settings').focus({preventScroll:true});
  };
  controls.onfocusout=e=>{
    if (e.relatedTarget && !controls.contains(e.relatedTarget)) controls.open=false;
  };
  document.addEventListener('pointerdown',e=>{
    if (controls.open && !controls.contains(e.target)) controls.open=false;
  });
  document.addEventListener('keydown',e=>{
    if (e.key!=='Escape' || mapDialog.open) return;
    if (controls.open) closeSettings();
    else if (!$('sign-list').hidden && $('mission').hasAttribute('aria-controls')) {closeSigns();$('mission').focus();}
    else if (!$('dialogue').hidden) $('quiet').click();
  });
  $('wide-view').onclick=()=>{controls.open=false;wide(true);};
  $('flip-x').onchange=e=>{player.reverseHorizontal=e.target.checked;};
  $('flip-y').onchange=e=>{player.camInvertY=e.target.checked;};
  $('reduce').checked=reduced;
  $('reduce').onchange=e=>{reduced=e.target.checked;};
  function drawMap() {
    if (!$('mini').hidden) map.draw(player,state,goal,questAtGoal()?.releaseDay,route,fallback,routeIndex);
  }
  $('larger').onclick=()=>{map.zoom(1.65);drawMap();};
  $('smaller').onclick=()=>{map.zoom(1/1.65);drawMap();};
  $('map-reset').onclick=()=>{map.reset();drawMap();};
  // 휴대전화에서 도착 순간에는 팻말과 안내자에게 자리를 내준다. 직접 고른 상태는 유지한다.
  function fitMapPanel() {
    const hidden=!fallback && !mapDialog.open && (mapChoice ?? (compact.matches && !!arrivedAt));
    if (hidden===$('mini').hidden) return;
    $('mini').hidden=hidden;$('legend').hidden=hidden;
    $('smaller').hidden=hidden;$('larger').hidden=hidden;
    $('map-toggle').querySelector('span').textContent=hidden?'지도 보기':'지도 접기';
    $('map-toggle').setAttribute('aria-expanded',String(!hidden));
    drawMap();
  }
  $('map-toggle').onclick=()=>{mapChoice=!$('mini').hidden;fitMapPanel();};
  compact.onchange=fitMapPanel;
  function expandMap(expand) {
    $('map-toggle').hidden=fallback || expand;
    $('map-reset').hidden=!expand;
    $('close-map').hidden=!expand;
    $('big-map').hidden=expand;
    if (expand) {
      player.keys.clear();player.releaseJoystick();
      mapDialog.append(mapPanel);mapDialog.showModal();$('close-map').focus();
    } else {
      mapDialog.before(mapPanel);fitMapPanel();
      ($('mini').hidden?$('map-toggle'):$('big-map')).focus({preventScroll:true});
    }
    drawMap();
  }
  $('big-map').onclick=()=>expandMap(true);
  $('close-map').onclick=()=>mapDialog.close();
  mapDialog.onclose=()=>expandMap(false);
  $('retry').onclick=()=>open('world');
  function tick(t) {
    if (!alive) return;
    animFrame=requestAnimationFrame(tick);
    if (document.hidden || !ready || leaving) return;
    const dt=Math.min(0.09,(t-updateClock)/1000);
    updateClock=t;
    if (!$('mini').hidden) map.prepare();
    advance();player.update(dt);
    scene?.draw(dt,state,serverNow(),reduced);
    if (t-mapClock>(fallback?125:350)) {
      drawMap();
      mapClock=t;updateHud();
    }
    if (!inFlight && !busy && t-sentAt>(gap(position,player)>0.02 ? 500 : 3500)) {
      sentAt=t;void sync().catch(()=>{});
    }
    if (t-pollAt>=3500) {pollAt=t;void poll();}
  }
  updateHud();
  drawMap();
  async function prepareScene() {
    if (showcase) {
      await missionList;
      if (!alive) return;
      const letter=quests.find(q=>q.id==='q5');
      if (letter?.state!=='COMPLETED' && letter?.current?.effect!=='letter') {
        initial.npcs=initial.npcs.filter(n=>!(n.fixture && n.quest==='q5' && n.role==='angel'));
      }
    }
    return buildCampScene(canvas,camera,player,initial,()=>alive,status);
  }
  void prepareScene().then(created=>{
    scene=created;
    scene?.setSigns(quests);
  }).catch(()=>{
    if (!alive) return;
    fallback=true;document.body.classList.add('flat');
    fitMapPanel();
    $('map-toggle').hidden=true;canvas.tabIndex=-1;
  }).finally(()=>{
    if (!alive) return;
    ready=true;player.enabled=true;updateClock=performance.now();
    status(fallback?'3D를 사용할 수 없어 지도로 탐방합니다.':'가고 싶은 장소를 고르거나 직접 걸어가세요.',!fallback);
    updateHud(true);drawMap();
    if (effect) {
      const actors=initial.npcs.filter(n=>n.placeId===goal.id);
      const guide=(effect==='letter' && actors.find(n=>n.role==='angel')) || actors[0];
      scene?.play(effect,player.x,player.z,reduced,guide?.id);
    }
    animFrame=requestAnimationFrame(tick);
  });
  return async()=>{
    leaving=true;alive=false;cancelAnimationFrame(animFrame);cancelWalk();player.releaseJoystick();audio?.pause();
    compact.onchange=null;
    scene?.dispose();
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    if (!parked) await park().catch(()=>{});
  };
};
