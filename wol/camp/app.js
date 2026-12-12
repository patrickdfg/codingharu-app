// 브라우저에 저장하는 캠프 체험을 시작하고 화면 사이를 이동합니다.
import { createBrowserCamp } from './browser-store.js?v=personal2';
import { decorateQuestDialog, renderCampHome } from './trailhead.js?v=personal1';
import { button, el } from './profile-dom.js';

const main = document.querySelector('#main');
const notice = document.querySelector('#notice');
const tokenKey = 'wol.browser-camp.token';
const sessionKey = 'wol.browser-camp.session';
const names = {
  home: '캠프 홈', world: '월명동 탐방', quests: '오늘의 R퀘스트', prayer: '기도 미션',
  dawn: '새벽 미션', score: '미션 체크표', rewards: '내 캐릭터와 보상', sermons: '말씀 열람',
  profile: '내 프로필', help: '이용 안내',
};
let token = null;
let state = {};
let transition = 0;
let viewId = 0;
let cleanup;
let stopping = Promise.resolve();
let stopVisit;
let room;
let dialog;
let view;
let stopAuto;

function announce(message) {
  notice.textContent = message;
}

// R1(IR-05): 체크표·보상·홈은 화면 복귀(visibilitychange)·창 초점 복원 때 서버 점수와 일차를 다시 읽는다.
// 체크표는 보이는 동안 1분마다 다시 읽는다. 탭 복귀와 초점 이벤트가 겹치면 진행 중인 조회를 사용한다.
function autoRefresh(refresh, periodic) {
  let busy = false;
  const run = () => {
    if (document.hidden || busy || dialog?.open) return;
    busy = true;
    Promise.resolve().then(refresh).catch(() => {}).finally(() => { busy = false; });
  };
  const listeners = new AbortController();
  document.addEventListener('visibilitychange', run, { signal: listeners.signal });
  window.addEventListener('focus', run, { signal: listeners.signal });
  const timer = periodic ? setInterval(run, 60_000) : null;
  return () => {
    listeners.abort();
    if (timer) clearInterval(timer);
  };
}

function dispose(fn) {
  if (typeof fn === 'function') stopping = Promise.allSettled([stopping, fn()]).then(() => {});
  return stopping;
}

function leaveView() {
  viewId++;
  stopAuto?.();
  stopAuto = null;
  dispose(cleanup);
  cleanup = null;
  dialog?.close();
  dialog?.remove();
  dialog = null;
}

function leaveRoom() {
  document.body.classList.remove('camp-player');
  leaveView();
  stopVisit?.();
  stopVisit = null;
  room = null;
}

function signedOut(message = '') {
  transition++;
  leaveRoom();
  token = null;
  state = {};
  sessionStorage.removeItem(tokenKey);
  sessionStorage.removeItem(sessionKey);
  showRetry(message, startTrial);
}

async function request(action, body) {
  return createBrowserCamp(localStorage)(action, body);
}

async function startTrial() {
  const revision = ++transition;
  leaveRoom();
  state = {};
  announce('');
  main.replaceChildren(el('p', '임시 체험을 준비하고 있습니다.', 'loading'));
  try {
    token = sessionStorage.getItem(tokenKey);
    if (!token) {
      sessionStorage.removeItem(sessionKey);
      const auth = await request('demo', {}, null);
      if (revision !== transition) return;
      if (!auth.token) throw new Error();
      token = auth.token;
      sessionStorage.setItem(tokenKey, token);
    }
    await selectSession(true);
  } catch {
    if (revision === transition) showRetry('임시 체험을 시작할 수 없습니다.', startTrial);
  }
}

function isTrial(user) {
  return user?.role === 'demo' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(user.id);
}

function validEntry(data, id) {
  return isTrial(data.user) && data.user.id === state.user.id &&
    data.session?.mode === 'demo' && data.session.id === id && id === 'demo-' + data.user.id;
}

async function selectSession(resume = false) {
  const revision = ++transition;
  try {
    const saved = resume && sessionStorage.getItem(sessionKey);
    const data = await request('me', undefined, token);
    if (transition !== revision) return;
    if (!isTrial(data.user)) return signedOut('임시 체험 정보를 확인할 수 없습니다.');
    const sessions = data.sessions.filter(s => s.mode === 'demo');
    const selected = sessions.find(s => s.id === saved) || (sessions.length === 1 && sessions[0]);
    if (!selected?.id) return signedOut('임시 체험 회차를 확인할 수 없습니다.');
    state = { user: data.user, sessions: [selected] };
    return enter(selected.id);
  } catch {
    if (revision === transition) showRetry('임시 체험 회차를 불러올 수 없습니다.', startTrial);
  }
}

function showRetry(message, retry) {
  const box = el('section', null, 'select-pane stack');
  box.append(el('h1', '임시 체험'), el('p', message), button('다시 시도', retry, 'primary'));
  main.replaceChildren(box);
}

async function enter(id) {
  const revision = ++transition;
  leaveRoom();
  main.replaceChildren(el('p', '회차를 확인하고 있습니다.', 'loading'));
  try {
    const data = await request('enter', undefined, token, id);
    if (transition !== revision) return;
    if (!validEntry(data, id)) return signedOut('임시 체험 회차를 확인할 수 없습니다.');
    state = { ...state, ...data };
    announce('');
    sessionStorage.setItem(sessionKey, data.session.id);
    await mount('home');
    if (transition === revision && view === 'home') todayDialog();
  } catch {
    if (transition === revision) showRetry('임시 체험에 입장할 수 없습니다.', startTrial);
  }
}

function trackVisit(api) {
  let lastInput = Date.now();
  let lastSend = 0;
  let pending = false;
  function beat() {
    const now = Date.now();
    if (document.hidden || pending || now - lastInput > 45_000 || now - lastSend < 18_000) return;
    lastSend = now;
    pending = true;
    api('profile-visit', {}).catch(() => {}).finally(() => { pending = false; });
  }
  function activity(event) {
    if (!event.isTrusted || document.hidden) return;
    lastInput = Date.now();
    beat();
  }
  const events = ['pointerdown', 'pointermove', 'keydown', 'scroll', 'visibilitychange'];
  const inputs = new AbortController();
  function listen(doc) {
    events.forEach(name => doc.addEventListener(name, activity, { passive: true, capture: true, signal: inputs.signal }));
  }
  listen(document);
  document.addEventListener('load', e => {
    if (e.target instanceof HTMLIFrameElement && e.target.contentDocument) listen(e.target.contentDocument);
  }, { capture: true, signal: inputs.signal });
  const interval = setInterval(beat, 20_000);
  beat();
  return () => {
    clearInterval(interval);
    inputs.abort();
  };
}

function menuViews() { return Object.keys(names); }

async function mount(initial) {
  leaveRoom();
  document.body.classList.toggle('camp-player',['participant','demo'].includes(state.user.role));
  const bearer = token;
  const id = state.session?.id;
  const api = (action, body) => request(action, body, bearer, id);
  const heading = el('div', null, 'room-heading');
  const info = el('div');
  info.append(el('small', '개인 체험 · 브라우저 저장', 'eyebrow'), el('h1', state.session.name));
  heading.append(info);
  const menu = el('details', null, 'room-menu');
  const menuTitle = el('summary', '캠프 메뉴');
  const nav = el('nav');
  nav.setAttribute('aria-label', '캠프 메뉴');
  for (const key of menuViews()) {
    const link = button(names[key], () => open(key), 'nav-link');
    link.dataset.view = key;
    nav.append(link);
  }
  menu.append(menuTitle, nav);
  const content = el('div', null, 'view-container');
  main.replaceChildren(heading, menu, content);
  room = { api, menu, menuTitle, nav, content };
  if (id && state.member) stopVisit = trackVisit(api);
  await open(initial);
}

function home(ctx) {
  if (document.body.classList.contains('camp-player')) {
    room.briefing = renderCampHome(ctx);
    return;
  }
  const banner = el('section', null, 'home-photo');
  const inside = el('div');
  inside.append(el('span', '운영 ' + state.day + '일차', 'eyebrow'), el('h2', '월명동 탐방'), button('탐방 시작 →', () => ctx.open('world'), 'light-button'));
  banner.append(inside);
  ctx.root.append(banner);
  ctx.root.append(el('p', '임시 체험입니다. 실제 개인정보를 입력하지 마세요.', 'demo-note'));
  ctx.root.append(el('h2', '나의 캠프 활동'));
  const grid = el('div', null, 'home-grid');
  for (const [key, note] of [['quests','오늘의 장소와 미션 확인'],['prayer','기도 장소에서 타이머 시작'],['dawn','새벽예배 출석 인증'],['score','날짜별 참여와 점수 확인']]) {
    const tile = button('', () => ctx.open(key), 'activity-card');
    tile.append(el('strong', names[key]), el('small', note));
    grid.append(tile);
  }
  ctx.root.append(grid);
}

async function open(key) {
  if (key === 'missions') key = 'quests';
  const current = room;
  if (!current || !menuViews().includes(key)) return;
  leaveView();
  const ticket = viewId;
  const fresh = () => room === current && viewId === ticket;
  await stopping;
  if (!fresh()) return;
  let cleaning = false;
  view = key;
  current.menu.open = false;
  current.menuTitle.textContent = names[key] + ' · 메뉴';
  for (const b of current.nav.children) {
    if (b.dataset.view === key) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
  const root = el('section', null, 'camp-view');
  root.dataset.page = key;
  root.tabIndex = -1;
  root.setAttribute('aria-label', names[key]);
  current.content.replaceChildren(root);
  root.focus({ preventScroll: true });
  const ctx = {
    root, state, api: (action, body) => {
      if (!fresh() && !cleaning) return Promise.reject(new Error('이전 화면의 요청입니다.'));
      return current.api(action, body);
    },
    open: next => fresh() && open(next),
    refresh: async () => {
      if (!fresh()) return;
      if (state.session) {
        const data = await current.api('enter');
        if (!fresh()) return;
        if (!validEntry(data, state.session.id)) return signedOut('임시 체험을 다시 시작해 주세요.');
        state = { ...state, ...data };
      }
      return open(key);
    },
  };
  if (['home', 'score', 'rewards'].includes(key) && state.session && state.member) stopAuto = autoRefresh(ctx.refresh, key === 'score');
  try {
    let render;
    if (key === 'home') return home(ctx);
    if (key === 'help') {
      root.append(el('h2', '캠프 이용 안내'), el('p', '월명동 탐방에서 미션 장소를 찾아가세요. 캠프 메뉴에서 오늘의 R퀘스트와 기도·새벽 미션을 열 수 있습니다.'), el('p', '미션 체크표에서 날짜별 활동을 확인하고, 내 프로필에서 공개 닉네임과 장착품 공개 여부를 설정하세요.'));
      return;
    }
    if (key === 'world') render = (await import('./world.js?v=personal1')).renderWorld;
    else if (key === 'sermons') render = (await import('./sermons.js?v=personal1')).renderSermons;
    else if (key === 'profile' || key === 'public') render = (await import('./profile.js')).renderProfile;
    else render = (await import('./missions.js?v=personal1')).renderMissions;
    if (!fresh()) return;
    const done = await render(ctx, key);
    if (typeof done === 'function') {
      const release = async () => {
        cleaning = true;
        try { await done(); } finally { cleaning = false; }
      };
      if (fresh()) cleanup = release;
      else dispose(release);
    }
  } catch (err) {
    if (fresh()) root.replaceChildren(el('h2', names[key]), el('p', err instanceof TypeError ? '화면을 불러오지 못했습니다. 연결을 확인해 주세요.' : err.message), button('다시 시도', () => open(key), 'primary'));
  }
}

function todayDialog() {
  const modal = el('dialog', null, 'today-dialog');
  dialog = modal;
  const title = el('h2', '오늘의 R퀘스트');
  title.id = 'today-title';
  modal.setAttribute('aria-labelledby', title.id);
  const hint = el('p', '선생님께서 여러분을 기다리고 계십니다. 오늘의 장소와 퀘스트를 확인해 보세요.');
  const details = el('div', null, 'quest-detail');
  const buttons = el('div', null, 'stack');
  buttons.append(button('오늘의 퀘스트 확인', () => open('quests'), 'primary'), button('탐방 지도 열기', () => open('world')), button('이전 미션 기록', () => open('score'), 'text-button'), button('나중에 하기', () => modal.close(), 'text-button'));
  modal.append(el('span', 'R퀘스트 ' + state.day + '일차', 'eyebrow'), title, hint, details, buttons);
  modal.addEventListener('close', () => {
    modal.remove();
    if (dialog === modal) dialog = null;
  }, { once: true });
  main.append(modal);
  if(room.briefing) {
    decorateQuestDialog({modal,title,details,buttons,hint,state,open,summary:room.briefing,tag:modal.firstElementChild});
    modal.showModal();
    return;
  }
  modal.showModal();
  const day = state.day;
  room.api('missions').then(summary => {
    if (dialog !== modal || !modal.open) return;
    const quest = summary.quests.find(q => q.releaseDay === day && q.state !== 'LOCKED' && q.state !== 'EXPIRED');
    if (!quest) {
      details.append(el('p', '오늘 안내할 퀘스트가 없습니다.'));
      return;
    }
    state.focusPlaceId = quest.placeId;
    details.append(el('strong', quest.title));
    if (quest.description) details.append(el('p', quest.description));
    if (quest.placeName) details.append(el('small', '수행 장소 · ' + quest.placeName));
  }).catch(() => {
    if (dialog === modal) details.append(el('p', '퀘스트 목록에서 오늘의 안내를 다시 확인할 수 있습니다.'));
  });
}

window.addEventListener('pageshow', event => {
  if (event.persisted) startTrial();
});
startTrial();
