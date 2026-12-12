import { action, button, el, field, input, select, statusLine } from './staff-dom.js';
import { fileViewer } from './sermons-files.js';

export async function renderSermons({ root, api }) {
  const { rows } = await api('content-list');
  const sermons = rows.filter(r => r.kind === 'sermon');
  let closeFile, revision = 0;
  const search = input('search'), date = input('date');
  const category = select({ '': '모든 분류', ...Object.fromEntries(sermons.map(r => [r.category, r.category])) });
  const results = el('div', null, 'stack'), status = statusLine();
  const list = el('section', null, 'stack');
  const filters=el('div',null,'reading-filter');
  filters.append(field('제목 검색', search),field('말씀 일자',date),field('분류',category));
  results.classList.add('reading-shelf');
  list.append(el('h2','말씀 열람'),filters,results,status);
  function showList() {
    revision++;
    closeFile?.();
    closeFile = null;
    if (list.parentNode !== root) root.replaceChildren(list);
    results.replaceChildren();
    const filter = search.value.trim().toLocaleLowerCase('ko');
    const matches = sermons.filter(r => r.title.toLocaleLowerCase('ko').includes(filter) &&
      (!date.value || r.date === date.value) && (!category.value || r.category === category.value));
    if (!matches.length) {
      results.append(el('p', sermons.length ? '조건에 맞는 말씀이 없습니다.' : '현재 공개된 말씀이 없습니다.', 'empty'));
      if(sermons.length)results.append(button('전체 목록 보기',()=>{search.value=date.value=category.value='';showList();}));
    }
    for (const r of matches) {
      const b = action(r.title, async () => {
        const current = ++revision;
        const { item } = await api('content-read', { id: r.id });
        if (revision !== current) return;
        const back = button('말씀 목록', () => { showList(); search.focus(); });
        const text = el('article', item.body);
        text.style.whiteSpace = 'pre-wrap';
        text.style.overflowWrap = 'anywhere';
        text.style.lineHeight = '1.85';
        const size = select({ '1': '보통', '1.25': '크게', '1.5': '아주 크게' }, '1');
        size.addEventListener('change', () => { text.style.fontSize = size.value + 'rem'; });
        const files = fileViewer(api, item);
        closeFile = files.close;
        const title = el('h2', item.title);
        title.tabIndex = -1;
        root.replaceChildren(back, title, el('p', [item.date, item.category].filter(Boolean).join(' · ') + (item.sample ? ' · 테스트 자료' : '')), field('본문 글자 크기', size), text, files.root);
        title.focus();
      }, status, 'session-card');
      b.append(el('small', [r.date, r.category].filter(Boolean).join(' · ') + (r.sample ? ' · 테스트 자료' : '')));
      results.append(b);
    }
  }
  for (const c of [search, date, category]) c.addEventListener('input', showList);
  showList();
  return () => { revision++; closeFile?.(); };
}

