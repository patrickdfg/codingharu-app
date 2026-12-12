// 셸 진입점. 일반 월드의 main.js·Net·채팅을 시작하지 않고 같은 출처 프레임에서 지도와 장면 모듈만 사용한다.
// 분리된 프레임을 닫으면 일반 플레이어의 window 입력 처리기·지형 충돌 캐시도 함께 해제된다.
// guideWorld(ctx,placeId), queueWorldEffect(ctx,placeId,effect)는 탭 메모리에서 계정·회차별로만 이어진다.
import { isShowcase } from './world-places.js';
import { icon } from './trailhead.js?v=personal1';
const pending = new Map();
function scope(ctx) { return JSON.stringify([ctx.state.session.id, ctx.state.user.id]); }
function update(ctx, data) { pending.set(scope(ctx), {...pending.get(scope(ctx)), ...data}); }
export function guideWorld(ctx, placeId, questId, fastVisit = false) {
  const key = scope(ctx);
  if (pending.get(key)?.placeId !== placeId) pending.delete(key);
  update(ctx, {placeId, questId, fastVisit});
  return ctx.open('world');
}
export function queueWorldEffect(ctx, placeId, effect) {
  update(ctx, {placeId, effect});
}

// R1(UX-01·02): 모바일에서는 월드를 화면 전체(100dvh)로 띄우고 상단의 얇은 반투명 바에서 캠프 홈·R퀘스트로 돌아간다.
// 크기·배치는 style.css의 .world-shell/.world-frame이 정한다. 열린 월드 화면 수를 세어 페이지 스크롤 잠금을 정확히 해제한다.
let openWorlds = 0;
function holdPage(delta) {
  openWorlds = Math.max(0, openWorlds + delta);
  document.documentElement.classList.toggle('world-open', openWorlds > 0);
}
export function renderWorld(ctx) {
  const shell = document.createElement('div');
  shell.className = 'world-shell';
  const bar = document.createElement('div');
  bar.className = 'world-bar';
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', '탐방 메뉴');
  for (const [label, view, short] of [['← 캠프 홈', 'home','홈'], ['오늘의 R퀘스트', 'quests','퀘스트'], ['체크표', 'score'], ['말씀', 'sermons'], ['캐릭터','rewards']]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-label',label);
    const caption=document.createElement('span');
    caption.textContent=label.replace('← ','');
    b.append(icon(view),caption);
    if(short){
      const compact=document.createElement('span');
      compact.className='short-title';
      compact.textContent=short;
      b.append(compact);
    }
    b.addEventListener('click', () => ctx.open(view));
    bar.append(b);
  }
  const frame = document.createElement('iframe');
  frame.title = '월명동 캠프 월드';
  frame.className = 'world-frame';
  frame.srcdoc = `<!doctype html><html lang="ko"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1"><meta name="referrer" content="no-referrer">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' blob: data:; media-src 'self' blob:; object-src 'none'">
  <link rel="stylesheet" href="/wol/camp/world.css?v=signs1">
  <script type="importmap">{"imports":{"three":"/wol/vendor/three/build/three.module.js","three/addons/":"/wol/vendor/three/examples/jsm/"}}</script>
  <script type="module" src="/wol/camp/world-view.js?v=signs1"></script></head>
  <body><p role="status">월명동 지도를 준비하고 있습니다.</p></body></html>`;
  const restore = document.createElement('button');
  restore.type = 'button';
  restore.textContent = '조작 메뉴 열기';
  restore.className = 'restore-world-controls';
  function wide(enabled) {
    shell.classList.toggle('wide',enabled);
    frame.contentDocument?.body?.classList.toggle('wide',enabled);
    if (enabled) restore.focus({preventScroll:true});
    else frame.contentDocument?.querySelector('.top summary')?.focus({preventScroll:true});
  }
  restore.onclick = () => wide(false);
  bar.append(restore);
  let gone = false, stop, boot;
  async function start() {
    if (gone) return;
    let enter;
    try {
      if (typeof frame.contentWindow.mountWorld !== 'function') throw Error('월드 화면을 불러오지 못했습니다.');
      enter = await ctx.api('world-enter', {});
      const key = scope(ctx), focus = pending.get(key) ?? {};
      if (!gone && focus.fastVisit && isShowcase(ctx.state.session)) {
        const arrival = await ctx.api('world-showcase-visit', {lease:enter.lease,placeId:focus.placeId});
        enter.position = arrival.position;
      }
      if (gone) {
        await ctx.api('world-park', {lease:enter.lease});
        return;
      }
      pending.delete(key);
      stop = frame.contentWindow.mountWorld({
        showcase:isShowcase(ctx.state.session),
        api:ctx.api, initial:enter, wide, day:ctx.state.day, focusQuestId:focus.questId,
        open:(view,questId,workId,version)=>{
          if (view==='quests') ctx.state.readingWork=workId?{questId,workId,version,scope:scope(ctx)}:null;
          if (view==='quests' && questId) ctx.state.worldQuestId=questId;
          return ctx.open(view);
        },
        focusPlaceId:focus.placeId ?? ctx.state.focusPlaceId, effect:focus.effect,
      });
    } catch (e) {
      if (!gone) frame.contentDocument.body.textContent = e.message || '월드 연결을 확인해 주세요.';
      if (enter && !gone) void ctx.api('world-park',{lease:enter.lease}).catch(() => {});
    }
  }
  frame.addEventListener('load', () => { boot = start(); }, {once:true});
  shell.append(bar, frame);
  ctx.root.replaceChildren(shell);
  holdPage(1);
  return async () => {
    gone = true;
    try { await boot; await stop?.(); } finally { shell.remove(); holdPage(-1); }
  };
}
