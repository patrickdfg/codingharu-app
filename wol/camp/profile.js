import { button, el, field, formatTime, statusLine } from './profile-dom.js';
import { emojis, roleNames, splitNickname } from './profile-options.js';

function facts(rows) {
  const dl = el('dl', null, 'facts');
  for (const [key, value] of rows) {
    const pair = el('div');
    pair.append(el('dt', key), el('dd', value === '' || value == null ? '미등록' : String(value)));
    dl.append(pair);
  }
  return dl;
}

function appearance(ctx, profile) {
  const form = el('form', null, 'panel stack');
  const trial=ctx.state.session?.mode==='demo' && ctx.state.session.settings?.publicTrial;
  form.append(el('h3', trial?'공개 프로필 미리보기':'공개 프로필 설정'));
  const preview = el('output', profile.nickname, 'emoji-preview');
  preview.setAttribute('aria-label', '공개 닉네임 미리보기');
  const current = splitNickname(profile.nickname);
  const pair = el('div', null, 'emoji-pair');
  const selects = current.map((selected, i) => {
    const select = el('select');
    for (const symbol of new Set([selected, ...emojis])) {
      select.append(new Option(symbol, symbol, false, symbol === selected));
    }
    select.addEventListener('change', () => { preview.textContent = selects.map(s => s.value).join(''); });
    pair.append(field(i === 0 ? '첫 번째 이모지' : '두 번째 이모지', select));
    return select;
  });
  const save = el('button', '설정 저장', 'primary');
  const status = statusLine();
  if(trial){
    const card=el('div',null,'trail-identity'), count=el('strong','포획 기록 확인 중');
    card.append(preview,count);
    form.append(card);
    ctx.api('world-state').then(s=>{count.textContent='동물 포획 '+s.captureCount+'회';})
      .catch(()=>{count.textContent='탐방에서 포획 기록을 확인하세요.';});
  }else form.append(preview);
  form.append(pair, save, status);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (save.disabled) return;
    save.disabled = true;
    try {
      await ctx.api('profile-save', { nickname: selects.map(s => s.value).join('') });
      status.textContent = trial?'이 브라우저에 저장했습니다.':'공개 설정을 저장했습니다.';
    } catch (err) { status.textContent = err.message; }
    finally { save.disabled = false; }
  });
  return form;
}

const states = {
  COMPLETED: '완료', AVAILABLE: '미완료', LOCKED: '공개 전', EXPIRED: '종료',
  PENDING_REVIEW: '확인 대기', IN_PROGRESS: '진행 중', PAUSED: '일시 정지',
  approved: '인정', pending: '확인 대기', rejected: '반려', revoked: '인정 취소',
};

function checklist(summary) {
  const details = el('details', null, 'daily-check');
  details.append(el('summary', '일차별 참여 기록'));
  const table = el('table');
  const head = table.createTHead().insertRow();
  for (const name of ['일차', '기도', '새벽', 'R퀘스트']) {
    const cell = el('th', name);
    cell.scope = 'col';
    head.append(cell);
  }
  const body = table.createTBody();
  for (let day = 1; day <= 10; day++) {
    const row = body.insertRow();
    const which = el('th', day + '일');
    which.scope = 'row';
    row.append(which);
    const empty = day > summary.day ? '예정' : '미완료';
    const prayer = summary.prayerDays.includes(day) ? '완료' : day === summary.day ? states[summary.prayer.state] : empty;
    const dawn = summary.attendance.find(item => item.day === day);
    const quests = summary.quests.filter(q => q.releaseDay === day);
    row.append(el('td', prayer), el('td', dawn ? states[dawn.status] : summary.policy.dawnDays.includes(day) ? empty : '대상 외'),
      el('td', quests.map(q => states[q.state]).join(' · ') || '예정 없음'));
  }
  details.append(table);
  return details;
}

function privateActivity(ctx, summary) {
  const box = el('section', null, 'panel stack');
  box.append(el('h3', '나의 미션 기록'));
  const scores = el('div', null, 'scores');
  for (const [name, value] of [['기본', summary.base], ['보너스', summary.bonus], ['합계', summary.total]]) {
    const card = el('div');
    card.append(el('small', name), el('strong', value + '점'));
    scores.append(card);
  }
  box.append(scores, facts([['기도 미션', summary.prayerCount + ' / 10회'], ['새벽 미션', summary.dawnCount + ' / ' + summary.policy.dawnLimit + '회'], ['R퀘스트', summary.questCount + ' / 10회']]), checklist(summary),
    button('날짜별 미션 체크표', () => ctx.open('score')));
  box.append(el('h3', '획득한 아이템과 보상'));
  if (summary.inventory.length) {
    const list = el('ul', null, 'pills');
    for (const item of summary.inventory) list.append(el('li', item.name + (item.equipped ? ' · 장착 중' : '')));
    box.append(list);
  } else box.append(el('p', '아직 획득한 아이템이 없습니다.'));
  box.append(button('내 캐릭터와 보상', () => ctx.open('rewards')));
  return box;
}

async function showPrivate(ctx) {
  const p = await ctx.api('profile');
  const trial=ctx.state.session?.mode==='demo' && ctx.state.session.settings?.publicTrial;
  const intro = el('p', trial?'이모지 두 개로 닉네임을 정하세요. 개인 체험 중에는 다른 사람에게 보이지 않습니다.':'내 계정에서만 확인할 수 있는 참가 정보입니다.', 'muted');
  const columns = el('div', null, 'profile-layout');
  const mine = el('section', null, 'panel stack');
  const login = p.role === 'demo' ? [] : [['로그인 아이디', ctx.state.user.id]];
  const identity=trial?[]:[['이름', p.name], ...login, ['소속 교회', p.churchName], ['예비 학년', p.grade]];
  mine.append(el('h3', trial?'나의 탐방 기록':'참가 정보'), facts([...identity,
    ['참가 회차', p.sessionName], ['역할', roleNames[p.role]], ['방문 횟수', p.visits + '회'], ['누적 방문 시간', p.visits ? formatTime(p.activeMs) : '0분']]));
  if(trial){
    mine.append(button('내 캐릭터와 보상',()=>ctx.open('rewards')),button('월명동 탐방',()=>ctx.open('world'),'primary'));
    columns.append(appearance(ctx,p),mine);
  }else columns.append(mine, appearance(ctx, p));
  ctx.root.append(el('h2', '내 프로필'), intro, columns);
  const activity = el('div');
  ctx.root.append(activity);
  async function load() {
    activity.replaceChildren(el('p', '미션 기록을 불러오는 중입니다.', 'muted'));
    try { activity.replaceChildren(privateActivity(ctx, await ctx.api('missions'))); }
    catch (err) { activity.replaceChildren(el('p', err.message), button('미션 기록 다시 읽기', load)); }
  }
  await load();
}

async function showDirectory(ctx) {
  let page = 1;
  let pending = false;
  const grid = el('ul', null, 'directory');
  const status = statusLine();
  const more = button('더 보기', () => load());
  const heading = el('div', null, 'heading-row');
  heading.append(el('h2', '회차 공개 프로필'), button('내 공개 설정', () => ctx.open('profile'), 'text-button'));
  ctx.root.append(heading, el('p', '같은 회차에 참가한 친구들의 이모지 닉네임을 만나 보세요.', 'muted'), grid, status, more);
  async function load() {
    if (pending) return;
    pending = true;
    more.disabled = true;
    try {
      const data = await ctx.api('profile-public?page=' + page);
      for (const p of data.profiles) {
        const card = el('li', null, 'public-card');
        card.append(el('strong', p.nickname, 'public-emoji'), el('small', p.mine ? '내 공개 프로필' : '캠프 참가자'));
        if (p.captures !== null) card.append(el('span', '동물 포획 ' + p.captures + '회'));
        for (const item of p.equipment) card.append(el('span', item, 'item-label'));
        grid.append(card);
      }
      more.hidden = !data.hasMore;
      status.textContent = grid.children.length ? '' : '아직 표시할 프로필이 없습니다.';
      page++;
    } catch (err) { status.textContent = err.message; more.textContent = '다시 시도'; }
    finally { pending = false; more.disabled = false; }
  }
  await load();
}

export async function renderProfile(ctx, view) {
  if (view === 'public') return showDirectory(ctx);
  return showPrivate(ctx);
}

