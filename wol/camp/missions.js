import { el,button,statusLine } from './profile-dom.js';
import { worldPlace } from './world-places.js';
import { guideWorld } from './world.js?v=signs1';
import { questPage,states,attachMedia,mediaPlayer,icon,meter } from './missions-quests.js?v=signs1';

const statuses={approved:'출석 인정',pending:'교사 확인 대기',rejected:'반려',revoked:'인정 취소'};
function check(label) {
  const row=el('label',null,'check-label'),input=el('input');
  input.type='checkbox';row.append(input,document.createTextNode(label));return {row,input};
}
function prayerPage(ui) {
  const {data,ctx,root}=ui,p=data.prayer,day={day:data.day};
  const card=el('section',null,'panel stack journey-daily');
  const face=el('div',null,'journey-face stack');
  const actions=el('div',null,'journey-action stack');
  root.append(el('h2','기도 미션'),card);
  card.append(face,actions);
  const running=p.state==='IN_PROGRESS',done=p.state==='COMPLETED',near=ui.nearby(p.placeId);
  face.append(icon('moon'),el('small',data.day+'일차 · '+(p.state==='PAUSED'?'일시정지':states[p.state])),el('h3','잠시 기도하는 시간'));
  actions.append(ui.notice);
  if(p.state==='EXPIRED' || done && p.completionSource==='manual') {
    actions.append(el('p',p.state==='EXPIRED'?'담당자가 오늘의 인정을 취소했습니다.':'운영자가 수동으로 인정한 기도입니다.'),ui.button('정정 내역 확인',()=>ctx.open('score')));return;
  }
  const clock=el('strong',null,'journey-clock'),duration=p.durationMs,bar=meter('기도 시간',duration);
  clock.setAttribute('role','timer');
  let elapsed=p.elapsedMs,anchor=performance.now(),busy=false;
  const finish=ui.button('기도 완료 확인',()=>ui.mutate('prayer-finish',day),'primary');
  const hint=el('p');
  const tick=()=>{
    const active=running && (p.background || !document.hidden);
    const extra=active?performance.now()-anchor:0;
    bar.value=elapsed+(p.background?extra:Math.min(5000,extra));
    const left=Math.ceil((duration-bar.value)/1000);
    clock.textContent=String(Math.floor(left/60)).padStart(2,'0')+'분 '+String(left%60).padStart(2,'0')+'초';
    if(!finish.hasAttribute('aria-busy')) finish.disabled=left>0;
    hint.textContent=left?'마음 편히 기도하세요. 시간이 다 되면 완료를 확인해 주세요.':'기도 시간이 다 되었습니다. 완료를 확인해 주세요.';
  };
  face.append(el('small','남은 시간'),clock,bar);tick();
  if(done) {
    actions.append(el('p','오늘의 기도를 기록했습니다.'),el('strong','기도 '+data.prayerCount+' / 10회 · 누적 '+data.total+'점'),
      ui.button('나의 체크표',()=>ctx.open('score'),'primary'));
    return;
  }
  if(running) actions.append(hint);
  else actions.append(el('p',near?(p.state==='PAUSED'?'준비되면 기도를 재개하세요.':'기도동산에 도착했어요. 준비되면 기도를 시작하세요.'):'지도에서 기도 장소를 찾아간 뒤 시작을 눌러 주세요.'));
  actions.append(el('small',p.background?'화면이 꺼져도 시작한 시간부터 계산합니다.':'이 화면이 보이는 동안 서버에서 시간을 확인합니다.'),
    el('small',data.policy.resume?'중단한 시간부터 이어갈 수 있습니다.':'중단하면 처음부터 다시 시작합니다.'));
  if(!running) {
    const fast=ui.trial && p.placeId==='prayer';
    const start=ui.button(p.state==='PAUSED'?'기도 재개':'기도 시작',()=>ui.mutate('prayer-start',day),fast && !near?'secondary':'primary');
    if(near) actions.append(start);
    if(fast) actions.append(ui.button('기도동산 바로가기',()=>guideWorld(ctx,p.placeId,undefined,true),near?'secondary':'primary'));
    actions.append(ui.button('기도 장소 찾기',()=>guideWorld(ctx,p.placeId)));
    if(!near) actions.append(start);
    return;
  }
  const pulse=async()=>{
    if(busy || document.hidden || !ui.alive() || actions.querySelector('[aria-busy]')) return;
    busy=true;
    try {
      const updated=await ctx.api('prayer-pulse',day);
      if(!ui.alive()) return;
      if(updated.state!==p.state) {await ui.reload();return;}
      elapsed=updated.elapsedMs;anchor=performance.now();tick();
    } catch(e) {ui.note(e.message);}
    finally {busy=false;}
  };
  const timer=setInterval(tick,350);ui.dispose(()=>clearInterval(timer));
  if(!p.background) {
    const heart=setInterval(pulse,5000);ui.dispose(()=>clearInterval(heart));
    ui.onLeave(()=>ctx.api('prayer-pause',day).catch(()=>{}));
  }
  const visibility=()=>{
    if(!document.hidden) void pulse();
    else if(!p.background && ui.alive()) ui.mutate('prayer-pause',day).catch(e=>ui.note(e.message));
  };
  document.addEventListener('visibilitychange',visibility);
  ui.dispose(()=>document.removeEventListener('visibilitychange',visibility));
  actions.append(finish,ui.button('잠시 중단',()=>ui.mutate('prayer-pause',day)));
}

// 공개 체험은 이 화면을 나가면 초기화된다. 위치·출석·점수 API와 분리한다.
function dawnPreview(ui) {
  const card=el('section',null,'panel stack journey-daily');
  const face=el('div',null,'journey-face stack'),flow=el('ol',null,'journey-flow');
  const labels=['인증 신청','확인 대기','모의 처리 결과'];
  for(const label of labels) flow.append(el('li',label));
  face.append(icon('sun'),el('small','공개 체험 · 새벽 출석'),el('h3','출석 절차 미리보기'),flow);
  const action=el('div',null,'journey-action stack'),step=el('h4'),copy=el('p'),controls=el('div',null,'stack');
  step.tabIndex=-1;
  action.append(step,copy,controls,el('small','위치를 사용하거나 교사에게 요청을 보내지 않습니다. 연습 결과는 점수와 체크표에 반영되지 않습니다.'));
  card.append(face,action);
  ui.root.append(el('h2','새벽 미션'),card);
  const texts=[
    '새벽예배에 참여했다고 가정하고 출석 인증을 신청해 보세요.',
    '신청 후에는 담당 교사가 출석을 확인할 때까지 기다립니다. 연습에서는 바로 결과를 볼 수 있어요.',
    '출석이 인정된 예시입니다. 실제 회차에서는 날짜별 체크표에서 인정 여부를 확인할 수 있어요.',
  ];
  const buttons=['인증 신청','모의 처리 결과 보기','다시 연습하기'];
  function show(i,focus=true) {
    Array.from(flow.children).forEach((li,n)=>{
      if(i===n) li.setAttribute('aria-current','step');else li.removeAttribute('aria-current');
      li.classList.toggle('done',n<i);
    });
    step.textContent=(i+1)+' / 3 · '+labels[i];copy.textContent=texts[i];
    controls.replaceChildren(ui.button(buttons[i],()=>show((i+1)%3),'primary'));
    if(i===2) controls.append(ui.button('날짜별 체크표',()=>ui.ctx.open('score')));
    if(focus) step.focus();
  }
  show(0,false);
}
function oneFix() {
  return new Promise((resolve,reject)=>{
    if(!navigator.geolocation) {reject(Error('위치를 사용할 수 없습니다. 아래에서 교사 확인을 요청해 주세요.'));return;}
    navigator.geolocation.getCurrentPosition(resolve,()=>reject(Error('위치를 확인하지 못했습니다. 위치 권한을 확인하거나 교사 확인을 요청해 주세요.')),
      {enableHighAccuracy:true,timeout:12000,maximumAge:0});
  });
}
function dawnPage(ui) {
  if(ui.trial) return dawnPreview(ui);
  const {data,root}=ui,p=data.policy,today=data.attendance.find(a=>a.day===data.day);
  root.append(el('h2','새벽 미션'),el('p','오늘 '+data.day+'일차 · '+(statuses[today?.status]??'미인정')+'　누적 '+data.dawnCount+' / '+p.dawnLimit+'회'));
  if(today?.reason) root.append(el('p','담당자 확인 · '+today.reason));
  if(!p.dawnDays.includes(data.day) || data.dawnCount>=p.dawnLimit || today && today.status!=='pending') {
    root.append(ui.button('날짜별 체크표',()=>ui.ctx.open('score')));return;
  }
  const gps=el('section',null,'panel stack'),online=el('section',null,'panel stack');
  const {row,input}=check('이번 출석 확인에 현재 위치를 한 번 사용하는 데 동의합니다.');
  gps.append(el('h3','교회 현장 출석'),el('p','교회 인증 시간과 거리, 측정 정확도를 확인합니다. 원본 좌표는 저장하지 않습니다.'),row,
    ui.button('현재 위치로 출석 확인',async()=>{
      if(!input.checked) throw Error('이번 위치 확인에 동의해 주세요.');
      const fix=await oneFix();
      if(!ui.alive()) return;
      await ui.mutate('attendance-gps',{day:data.day,consent:true,lat:fix.coords.latitude,lon:fix.coords.longitude,
        accuracy:fix.coords.accuracy,measuredMs:Math.trunc(fix.timestamp)},'오늘 출석을 인정했습니다.');
    },'primary'));
  online.append(el('h3','온라인 및 교사 확인'),el('p',p.onlineInstructions));
  if(p.onlineSeconds && p.onlineAttachment) {
    const q={current:{type:p.onlineAttachment.file.mime.startsWith('audio/')?'AUDIO_PLAY':'VIDEO_PLAY',
      seconds:p.onlineSeconds,attachment:p.onlineAttachment},mediaMs:p.onlineMediaMs};
    const player=mediaPlayer(ui,online,q,{day:data.day},'attendance-media');
    const finish=ui.button('온라인 참여 완료 확인',async()=>{
      await player.flush();await ui.mutate('attendance-online',{day:data.day},'오늘 출석을 인정했습니다.');
    });
    player.bind(finish);online.append(finish);
  } else if(p.onlineSource || p.onlineAttachment) {
    const mime=p.onlineAttachment?.file?.mime??'';
    const node=el(mime.startsWith('audio/') || /\.(mp3|wav|m4a|ogg)$/i.test(p.onlineSource)?'audio':'video');node.controls=true;node.playsInline=true;
    online.append(node);attachMedia(ui,node,p.onlineSource,p.onlineAttachment).catch(e=>ui.note(e.message));
  }
  if(today?.status==='pending') online.append(el('p','담당 교사의 확인을 기다리고 있습니다.'));
  else for(const [method,label] of [['online','온라인 참석 확인 요청'],['manual','담당 교사에게 수동 확인 요청']])
    online.append(ui.button(label,()=>ui.mutate('attendance-request',{day:data.day,method},'담당 교사에게 확인을 요청했습니다.')));
  // R1(IR-09): 회차에서 GPS 출석이 꺼져 있으면 위치 동의·측정 화면을 보이지 않고 온라인·교사 확인만 안내한다.
  if(p.gps===false) root.append(el('p','이 회차는 교회 위치 출석을 사용하지 않습니다. 아래 온라인 또는 담당 교사 확인을 이용해 주세요.'),online);
  else root.append(gps,online);
}
function scorePage(ui) {
  const {data:s,root}=ui;
  const top=el('div',null,'journey-title');
  top.append(el('h2','나의 미션 체크표'),el('small',ui.trial?'공개 체험':'운영 '+s.day+'일차'));
  const hero=el('section',null,'journey-summary');
  const summary=el('div',null,'scores');
  for(const [label,value] of [['기본',s.base],['보너스',s.bonus],['합계',s.total]]) {
    const box=el('div');box.append(el('small',label),el('strong',value+'점'));summary.append(box);
  }
  const goal=ui.trial ? 10 : 20+Math.min(s.policy.dawnLimit,s.policy.dawnDays.length);
  const bar=meter(ui.trial?'열 곳의 여정':'전체 활동 완료율',goal);
  bar.value=ui.trial?s.questCount:s.prayerCount+s.dawnCount+s.questCount;
  const progress=el('div',null,'stack');
  progress.append(el('p',ui.trial?'R퀘스트 '+s.questCount+' / 10 완료 · 기도 '+s.prayerCount+'회':
    '전체 활동 완료율 '+Math.round(100*bar.value/goal)+'% · '+(s.nextReward?'망토까지 '+s.nextReward+'점':'망토 점수 기준 도달')),bar);
  hero.append(summary,progress);root.append(top,hero);
  const cards=el('div',null,'journey-tracks');
  const days=Array.from({length:10},(_,i)=>i+1);
  function track(title,entries,type) {
    const section=el('section',null,'panel stack'),ul=el('ul',null,'pills');
    const heading=el('h3',title);
    heading.prepend(icon(type==='quests'?'book':type==='prayer'?'moon':'sun'));
    section.classList.add('journey-track-'+type);
    for(const [label,state,id] of entries) {
      const row=el('li');
      const done=['완료','출석 인정','수동 인정'].includes(state);
      if(done) row.classList.add('done');
      if(['진행 중','일시정지','교사 확인 대기'].includes(state)) row.classList.add('active');
      if(id) {
        const go=ui.button('',()=>{ui.ctx.state.worldQuestId=id;return ui.ctx.open('quests');});
        go.append(icon(done?'check':'pin'),el('span',label+' · '+state),icon('arrow'));
        row.append(go);
      } else row.append(el('span',label+' · ','journey-day'),document.createTextNode(state));
      ul.append(row);
    }
    section.append(heading);
    if(type==='quests' && ui.trial) {
      const route=meter('R퀘스트 완료율',10);route.value=s.questCount;
      section.append(route);
    }
    section.append(ul);
    if(type==='quests') {
      if(ui.trial) cards.prepend(section);else cards.append(section);
    } else {
      if(ui.trial && type==='dawn') section.append(el('small','출석 절차 연습은 체크표에 기록되지 않습니다.'));
      section.append(ui.button(type==='prayer'?'기도 미션 열기':ui.trial?'출석 절차 미리보기':'새벽 미션 열기',()=>ui.ctx.open(type)));
      cards.append(section);
    }
  }
  root.append(cards);
  track('기도 '+s.prayerCount+' / 10회',days.map(d=>{
    const manual=s.corrections.some(c=>c.kind==='prayer' && c.key===String(d) && c.origin==='manual');
    const current=d===s.day && ['IN_PROGRESS','PAUSED'].includes(s.prayer.state);
    return [d+'일',s.prayerDays.includes(d)?(manual?'수동 인정':'완료'):d>s.day?'공개 전':current?(s.prayer.state==='PAUSED'?'일시정지':'진행 중'):'미완료'];
  }),'prayer');
  track('새벽 '+s.dawnCount+' / '+s.policy.dawnLimit+'회',days.map(d=>[d+'일',statuses[s.attendance.find(a=>a.day===d)?.status]??(!s.policy.dawnDays.includes(d)?'인정 제외':d>s.day?'공개 전':'미인정')]),'dawn');
  track('R퀘스트 '+s.questCount+' / 10회',s.quests.map(q=>[q.releaseDay+'일 '+q.title,q.completionSource==='manual' && q.state==='COMPLETED'?'수동 인정':states[q.state],q.id]),'quests');
  if(s.corrections.length) {
    const changes=el('details');changes.append(el('summary','활동 인정 정정 내역'));
    for(const c of s.corrections) changes.append(el('p',(c.kind==='prayer'?c.key+'일차 기도':s.quests.find(q=>q.id===c.key)?.title)+' · '+(c.status==='revoked'?'인정 취소':c.origin==='manual'?'수동 인정':'인정 복구')+' · '+c.reason));
    root.append(changes);
  }
  const details=el('details');details.append(el('summary','점수 지급 및 정정 내역'),el('small','원장은 활동별 지급량과 정정을 기록합니다. 화면 점수에는 회차 상한을 적용합니다.'));
  const list=el('ul');
  for(const tx of s.ledger) list.append(el('li',new Date(tx.at).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul'})+' · '+tx.reason+' · 기본 '+tx.base+' / 보너스 '+tx.bonus));
  if(!s.ledger.length) list.append(el('li','아직 지급 기록이 없습니다.'));
  details.append(list);root.append(details);
  if(s.submissions?.length) {
    const privateNotes=el('details'); privateNotes.append(el('summary','내가 보관한 글'));
    for(const entry of s.submissions) {
      privateNotes.append(el('h4',entry.title ?? s.quests.find(q=>q.id===entry.questId)?.title),el('p',entry.content));
    }
    root.append(privateNotes);
  }
}
function rewardPage(ui) {
  const {data:s,root}=ui;
  root.append(el('h2','내 캐릭터와 보상'));
  if(ui.ctx.state.session?.settings?.publicTrial) {
    const slot=el('div',null,'fitting-room');
    root.append(slot);
    import('./wardrobe.js').then(m=>{
      if(slot.isConnected) ui.dispose(m.mountWardrobe(slot,s));
    }).catch(()=>{slot.textContent='3D 미리보기를 불러올 수 없습니다.';});
  }
  const worn=s.inventory.filter(i=>i.equipped);
  root.append(el('p','기본 캐릭터'+(worn.length?' · '+worn.map(i=>i.name).join(' · '):'')));
  if(s.nextReward) root.append(el('p',ui.trial?'영성캠프에서 50점을 모으면 망토와 포획 효과를 얻어요. 여기서는 3D 옷장에서 미리 입어 보세요.':'망토와 포획 효과까지 '+s.nextReward+'점'));
  if(!s.inventory.length) {root.append(el('p','획득한 장착품이 아직 없습니다.'));return;}
  for(const i of s.inventory) {
    const card=el('section',null,'panel stack');
    const title=el('h3',i.name);title.prepend(icon(i.slot==='hand'?i.id:'star'));
    card.append(title,el('small',i.equipped?'장착 중':'보관 중'));
    if(!i.equipped) card.append(ui.button('장착',()=>ui.mutate('mission-equip',{itemId:i.id,equipped:true},'장착 상태를 저장했습니다.')));
    if(i.equipped) card.append(ui.button('해제',()=>ui.mutate('mission-equip',{itemId:i.id,equipped:false,public:false})));
    root.append(card);
  }
}

const pages={quests:questPage,prayer:prayerPage,dawn:dawnPage,rewards:rewardPage,score:scorePage};
export async function renderMissions(ctx,view) {
  if(!Object.hasOwn(pages,view)) return;
  const trial=ctx.state.session?.mode==='demo' && ctx.state.session.settings?.publicTrial===true;
  let closed=false,generation=0,selection,cleanups=[],onLeave,stamp;
  if(view==='quests') {selection=ctx.state.worldQuestId;delete ctx.state.worldQuestId;}
  ctx.root.classList.add('journey','journey-'+view);
  if(trial) ctx.root.classList.add('journey-trial');
  // 공개 체험에서 버튼의 순서만 조정한다. 시작 가능 여부는 항상 서버에서 확인한다.
  const [data,world]=await Promise.all([ctx.api('missions'),trial && (view==='quests' || view==='prayer')?
    ctx.api('world-state').catch(()=>null):null]);
  if(trial && view==='quests' && !selection) {
    selection=(data.quests.find(q=>q.state==='IN_PROGRESS')??data.quests.find(q=>q.state==='AVAILABLE')??data.quests.at(-1))?.id;
  }
  const nearby=id=>{
    const site=worldPlace(id),p=world?.position;
    return Boolean(site && p && Math.hypot(site.x-p.x,site.z-p.z)<=site.radius);
  };
  const release=()=>{generation++;for(const fn of cleanups.splice(0)) fn();onLeave=null;};
  function draw(data,message='',focus='') {
    if(closed || !ctx.root.isConnected) return;
    release();
    const ticket=generation;
    ctx.root.replaceChildren();
    const notice=statusLine();
    const ui={
      ctx,root:ctx.root,data,selection,nearby,trial,notice,alive:()=>!closed && generation===ticket && ctx.root.isConnected,
      serverNow:()=>data.now+performance.now()-stamp,onLeave:fn=>{onLeave=fn;},
      dispose:fn=>{
        if(typeof fn!=='function') return;
        if(ui.alive()) cleanups.push(fn);else fn();
      },
      note:msg=>{if(ui.alive()) notice.textContent=msg;},
      reload:async(msg='',snapshot,focus='action')=>{
        if(!ui.alive()) return;
        const next=snapshot??await ctx.api('missions');
        if(ui.alive()) {stamp=performance.now();draw(next,msg,focus);}
      },
      mutate:async(action,body,msg='')=>{await ctx.api(action,body);if(ui.alive()) await ui.reload(msg);},
      select:id=>{selection=id;draw(data,'','pick');},
      button:(label,fn,cls)=>button(label,async e=>{
        const b=e.currentTarget;
        if(b.disabled || !ui.alive()) return;
        b.disabled=true;b.setAttribute('aria-busy','true');
        try {await fn();}
        catch(e) {
          ui.note(e.message??'연결을 확인해 주세요.');
          if(ui.alive()) notice.scrollIntoView({block:'nearest'});
        } finally {b.removeAttribute('aria-busy');b.disabled=false;}
      },cls),
    };
    pages[view](ui);
    if(!notice.isConnected) ctx.root.append(notice);
    ui.note(message);
    if(view==='quests') {
      if(focus && !ctx.root.querySelector('article')) {
        const target=ctx.root.querySelector(focus==='pick'?'.journey-title select':'.journey-action');
        if(focus!=='pick') target.tabIndex=-1;
        target.focus({preventScroll:true});
        if(target.getBoundingClientRect().top<0 || target.getBoundingClientRect().top>innerHeight/2)
          target.scrollIntoView({block:'start'});
      }
      watchQuest(ui);
    }
  }
  stamp=performance.now();
  draw(data);
  return async()=>{const leave=onLeave;closed=true;release();await leave?.();};
}

function watchQuest(ui) {
  const {ctx,data,root}=ui;
  let pending=false;
  const signature=s=>JSON.stringify([s.day,s.base,s.bonus,s.quests.map(q=>[q.id,q.version,q.releaseDay,q.state,q.step,q.attempts,
    q.works?.map(w=>[w.id,w.startedMs,w.completed,w.reviewed]),q.bonusOptions.map(o=>o.submitted)])]);
  const refresh=async()=>{
    if(pending || document.hidden || !ui.alive() || root.querySelector('[aria-busy]')) return;
    pending=true;
    try {
      const latest=await ctx.api('missions');
      if(!ui.alive() || root.querySelector('[aria-busy]')) return;
      if(signature(latest)!==signature(data)) {
        // 다른 창에서 진행한 경우에도 현재 입력, 재생, 감상은 끊지 않는다.
        const writing=Array.from(root.querySelectorAll('textarea,input:not([type=checkbox]), .journey-action select')).some(n=>n.value.trim());
        const playing=Array.from(root.querySelectorAll('audio,video')).some(n=>!n.paused);
        if(writing || playing || root.querySelector('article .journey-meter')) {
          ui.note('다른 화면에서 진행한 기록이 있습니다. 최신 미션 확인을 누르면 입력 중인 내용이 사라집니다.');
          return;
        }
        await ui.reload('새 미션 목록을 반영했습니다.',latest,'');
      }
    } catch(e){ui.note(e.message);} finally {pending=false;}
  };
  window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);
  const timer=setInterval(refresh,60000);
  ui.dispose(()=>{clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);});
  const latest=ui.button('최신 미션 확인',()=>ui.reload('최신 미션 목록을 확인했습니다.'),'text-button journey-refresh');
  root.append(latest);
}
