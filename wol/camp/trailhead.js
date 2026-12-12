import { button, el } from './profile-dom.js';
import { destinations } from '../js/scene/camp-destinations.js';

const glyphs={
  quests:'M5 21V4m0 1c5-6 9 4 15-1v10c-6 5-10-5-15 1',
  prayer:'M12 20C5 20 3 16 2 11c6 0 10 4 10 9 0-5 4-9 10-9-1 5-3 9-10 9ZM7.8 12Q8 7 12 3q4 4 4.2 9',
  dawn:'M2 17h20M5 21h14M7 17a5 5 0 1 1 10 0M12 3v4M3 8l2.6 2.6M21 8l-2.6 2.6',
  score:'M8 5H6a2 2 0 0 0-2 2v13q0 2 2 2h12q2 0 2-2V7q0-2-2-2h-2 M9 2h6l1 5H8z M8 14l3 3 5-6',
  rewards:'M3 6l5 5 4-8 4 8 5-5-2 11H5z M6 21h12',
  sermons:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  profile:'M5 21v-2a7 5 0 0 1 14 0v2M12 3a4 4 0 1 1 0 8 4 4 0 1 1 0-8Z',
  world:'M12 2a10 10 0 1 1 0 20 10 10 0 1 1 0-20Zm-2 8 7-3-3 7-7 3z',
  home:'M2 11l10-9 10 9M5 9v12h5v-7h4v7h5V9',
  pin:'M19 10c0 6-7 12-7 12S5 16 5 10a7 7 0 1 1 14 0Zm-7-3a2.6 2.6 0 1 1 0 5.2A2.6 2.6 0 1 1 12 7Z',
  star:'M12 2l3 6.5 7 .9-5 5 1.2 7L12 18l-6.2 3.4 1.2-7-5-5 7-.9Z',
  arrow:'M4 12h16m-6-6 6 6-6 6',
  close:'M6 6l12 12M6 18 18 6'
};
export function icon(name){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('class','trail-icon');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  const line=document.createElementNS(svg.namespaceURI,'path');
  line.setAttribute('d',glyphs[name]);
  svg.append(line);
  return svg;
}
const activities=[
  ['quests','R퀘스트','10곳의 이야기'],
  ['prayer','기도 미션','기도동산에서 30초'],
  ['dawn','새벽 미션','출석 확인'],
  ['sermons','말씀 열람','개인 묵상 자료'],
  ['score','미션 체크표','참여 기록과 점수'],
  ['rewards','캐릭터와 보상','의상과 선물'],
];
const trial=state=>state.user?.role==='demo' && state.session?.mode==='demo' && state.session?.settings?.publicTrial===true;
function choose(state,m){
  const active=m.quests.filter(q=>!['LOCKED','EXPIRED'].includes(q.state));
  if(!trial(state))return active.find(q=>q.releaseDay===m.day);
  return active.find(q=>['IN_PROGRESS','PAUSED'].includes(q.state)) ??
    active.find(q=>q.state==='AVAILABLE') ?? active.at(-1);
}
function pick(ctx,q){
  ctx.state.focusPlaceId=q.placeId;
  ctx.state.worldQuestId=q.id;
  return ctx.open('quests');
}
function describe(state,q){
  if(!trial(state)||!q.sample)return q.description;
  if(q.state==='COMPLETED')return '열 곳을 모두 돌아봤어요. 체크표에서 기록을 확인하거나 장소를 다시 둘러보세요.';
  return q.description;
}
function dayName(day){return String(day).padStart(2,'0')+'일차';}
function place(state,q){
  const site=trial(state) && destinations.find(p=>p.id===q.placeId);
  return site?site.name+(site.provisional?' · 체험 위치':''):q.placeName;
}
export function renderCampHome(ctx) {
  const {root,state}=ctx;
  const demo=trial(state);
  const hero=el('section',null,'home-photo valley');
  const sky=el('div',null,'valley-art');
  const words=el('div',null,'valley-copy');
  const tag=el('span','2027 SS  영성캠프','trail-kicker');
  const title=el('h2','월명동 탐방');
  const subtitle=el('p','열 곳의 이야기를 따라 자연성전을 걸어 보세요.');
  const go=button('탐방 시작 →',()=>ctx.open('world'),'sun-button');
  go.prepend(icon('world'));
  words.append(tag,title,subtitle,go);
  hero.append(sky,words);
  const profile=button('내 프로필',()=>ctx.open('profile'),'hero-profile');
  profile.prepend(icon('profile'));
  hero.append(profile);
  const record=el('section',null,'trail-journal');
  const bar=el('div',null,'trail-caption');
  const header=el('h3','나의 캠프 활동');
  const count=el('span','여정을 불러오는 중');
  const score=button('체크표',()=>ctx.open('score'),'trail-total');
  const route=el('div',null,'day-path');
  bar.append(header,count,score);
  record.append(bar,route);
  const grid=el('div',null,'home-grid');
  let current;
  for(const [view,name,note] of activities){
    const card=button('',()=>view==='quests'&&current?pick(ctx,current):ctx.open(view),'trail-tile');
    const copy=el('span');
    copy.append(el('strong',name),el('small',note));
    card.append(icon(view),copy,icon('arrow'));
    grid.append(card);
  }
  root.append(hero,record,grid);
  if(demo)root.append(el('p','개인 체험 · 진행 기록과 점수는 이 브라우저에 저장됩니다.','trail-disclaimer'));
  const summary=ctx.api('missions');
  summary.then(m=>{
    if(!root.isConnected)return;
    current=choose(state,m);
    if(current){
      state.focusPlaceId=current.placeId;
      if(demo)state.worldQuestId=current.id;
    }
    count.textContent=m.questCount+' / 10 완료';
    score.replaceChildren(icon('star'),document.createTextNode(m.total+'점'),icon('arrow'));
    for(const q of m.quests){
      const done=q.state==='COMPLETED';
      const tile=button(done?'✓':String(q.releaseDay),()=>pick(ctx,q),'trail-step');
      tile.disabled=['LOCKED','EXPIRED'].includes(q.state);
      tile.title=q.title;
      tile.setAttribute('aria-label',dayName(q.releaseDay)+' '+q.title+(done?' 완료':''));
      tile.classList.toggle('complete',done);
      if(q===current&&!done)tile.setAttribute('aria-current','step');
      route.append(tile);
    }
  }).catch(()=>{count.textContent='미션 목록에서 다시 확인하세요.';});
  return summary;
}

export function decorateQuestDialog({modal,title,details,buttons,hint,state,open,summary,tag}){
  const demo=trial(state);
  const art=el('div',null,'quest-landscape');
  const dismiss=buttons.lastElementChild;
  dismiss.className='close-quest';
  dismiss.setAttribute('aria-label','나중에 하기');
  dismiss.replaceChildren(icon('close'));
  const next=buttons.firstElementChild;
  next.append(icon('arrow'));
  const map=buttons.children[1];
  map.prepend(icon('world'));
  const history=buttons.children[2];
  history.prepend(icon('score'));
  art.append(tag,dismiss);
  title.textContent='오늘의 R퀘스트';
  hint.textContent=demo?'열 곳의 미션을 원하는 순서로 체험할 수 있어요.':'오늘의 장소로 가서 안내자를 만나 보세요.';
  const content=el('div',null,'briefing');
  content.append(title,hint,details,buttons);
  modal.replaceChildren(art,content);
  if(demo)tag.textContent='SS 영성캠프  ·  자유 체험';
  summary.then(m=>{
    if(!modal.isConnected)return;
    const q=choose(state,m);
    if(!q){details.append(el('p','지금 열려 있는 미션이 없습니다.'));return;}
    state.focusPlaceId=q.placeId;
    if(demo)state.worldQuestId=q.id;
    const heading=el('strong',q.title);
    const marker=el('small',dayName(q.releaseDay)+'  ·  '+place(state,q));
    marker.prepend(icon('pin'));
    details.append(marker,heading,el('p',describe(state,q)));
    if(demo){
      const direct=button('장소로 바로 이동',async()=>{
        direct.disabled=true;
        try{const {guideWorld}=await import('./world.js?v=personal1');if(modal.open)await guideWorld({state,open},q.placeId,q.id,true);}
        catch{hint.textContent='퀘스트를 열고 장소를 다시 선택하세요.';direct.disabled=false;}
      },'direct-trip');
      direct.prepend(icon('pin'));
      buttons.insertBefore(direct,map);
    }
  }).catch(()=>{if(modal.isConnected)details.append(el('p','퀘스트 목록에서 안내를 다시 확인해 주세요.'));});
}
