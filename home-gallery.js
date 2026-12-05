// 공개 작품 갤러리. 서버에서 승인·공개 범위를 확인하며 등록과 수정은 기존 학생 게시판에서 한다.
(() => {
  'use strict';
  const box = document.getElementById('publicGalleryList'), status = document.getElementById('publicGalleryStatus');
  if (!box) return;
  const el = (tag, text) => { const node = document.createElement(tag); if (text) node.textContent = text; return node; };
  const kinds = { entry: '엔트리', scratch: '스크래치', web: '웹 작품', html: 'HTML 작품', zip: '압축 파일', app: '앱', parkour: '파쿠르 맵' };
  const pageSize = 20;
  const program = { id: 'pc-epicpen', kind: 'desktop', title: '에픽펜' };
  let apiUrl, thumbnails = {};
  async function api(action, body = {}) {
    const response = await fetch(apiUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, ...body }) });
    if (!response.ok) throw new Error('gallery unavailable');
    const data = await response.json();
    if (!data.ok) throw new Error(data.error);
    return data;
  }
  function entryUrl(value) {
    try{const u=new URL(value);if(u.protocol!=='https:'||!['playentry.org','www.playentry.org'].includes(u.hostname)||u.username||u.password)return '';const id=u.pathname.match(/^\/(?:project|iframe|ws)\/([a-f0-9]{24})(?:\/|$)/i);return id?'https://playentry.org/project/'+id[1]:u.href;}catch{return '';}
  }
  function card(item) {
    if (item.kind === 'desktop') return document.getElementById('publicGalleryPrograms').content.firstElementChild.cloneNode(true);
    const article = el('article'); article.className = 'gallery-card';
    const kind = kinds[item.kind] ? item.kind : 'web';
    const cover = el('div'); cover.className = 'gallery-cover'; cover.dataset.kind = kind; cover.setAttribute('aria-hidden', 'true');
    const symbol = el('span', { entry: 'E', scratch: 'S', web: '</>', html: '</>', zip: 'ZIP', app: 'APP', parkour: '↗' }[kind]); symbol.className = 'gallery-symbol';
    const label = el('span', kinds[kind]); label.className = 'gallery-cover-label';
    cover.append(symbol, label);
    if (kind === 'parkour' && item.map) {
      const image = el('img'); image.alt = item.title + ' 전체 맵'; image.loading = 'lazy'; cover.append(image);
      import('./parkour-tools.js').then(m => image.src = m.mapThumbnail(item.map)).catch(() => image.remove());
    }
    const snapshot = thumbnails[item.id], source = [item.url || '', item.file?.ext || '', item.at || 0].join('|');
    const scratch = !item.file && kind === 'scratch' && String(item.url).match(/^https:\/\/scratch\.mit\.edu\/projects\/(\d+)(?:\/|$)/i);
    const entry = !item.file && entryUrl(item.url).match(/\/project\/([a-f0-9]{24})$/i);
    if (entry) {
      const image=document.createElement('img');image.alt=item.title+' 엔트리 대표 이미지';image.loading='lazy';image.referrerPolicy='no-referrer';image.style.objectFit='contain';
      image.src='https://playentry.org/uploads/thumb/'+entry[1].slice(0,4)+'/'+entry[1]+'.png';image.onerror=()=>image.remove();cover.append(image);
    } else if (snapshot?.source === source && /^[a-f0-9]{12}-[a-f0-9]{12}\.jpg$/.test(snapshot.file)) {
      const image = document.createElement('img'); image.alt = ''; image.loading = 'lazy'; image.className = 'gallery-snapshot';
      image.src = 'gallery-thumbnails/' + snapshot.file; image.onerror = () => image.remove(); cover.append(image);
    } else if (scratch) {
      const image = document.createElement('img'); image.alt = ''; image.loading = 'lazy';
      image.src = 'https://cdn2.scratch.mit.edu/get_image/project/' + scratch[1] + '_480x360.png';
      image.onerror = () => image.remove(); cover.append(image);
    }
    const body = el('div'); body.className = 'gallery-body';
    const meta = el('span', kinds[kind]); meta.className = 'gallery-kind';
    const title = el('h3', item.title), description = el('p', String(item.desc || '').replace(/^\[연구소:[a-z]+-\d{2}\]\s*/, '')); description.className = 'gallery-description';
    body.append(meta, title, description);
    const process = item.process || {}, notes = el('details'); notes.className = 'gallery-process';
    notes.append(el('summary', '사용방법과 나의 생각'));
    [['usage','사용방법·조작법'],['question','기획 의도'],['improvement','직접 개선한 점'],['explanation','스스로 설명할 수 있는 부분'],['next','다음 도전']].forEach(([key,label]) => {if(process[key]){notes.append(el('strong',label),el('p',process[key]));}});
    if(notes.children.length > 1) body.append(notes);
    if (kind === 'parkour') body.append(el('p', '플레이 조회 '+(item.views||0)+'회 · 로그인 후 플레이')); article.append(cover, body);
    if (item.file && ['html', 'htm', 'zip'].includes(item.file.ext)) {
      const play = el('a', '작품 실행하기 ▶'); play.className = 'gallery-open';
      play.href = 'gallery-runner/?id=' + encodeURIComponent(item.id); play.target = '_blank'; play.rel = 'noopener noreferrer';
      body.append(play);
    } else if (item.file && !/^https:\/\//i.test(item.url)) {
      body.append(el('p', '엔트리·스크래치 공유 링크를 등록하면 바로 실행할 수 있어요.'));
    } else if (/^https:\/\//i.test(item.url)) {
      const link = el('a', '작품 실행하기 ▶'); link.href = entryUrl(item.url) || item.url; link.target = '_blank'; link.rel = 'noopener noreferrer';
      link.className = 'gallery-open'; body.append(link);
    }
    return article;
  }
  async function load() {
    status.textContent = '공개 작품을 불러오는 중이에요.';
    try {
      const [config, snapshots] = await Promise.all([
        fetch('record-config.json', { cache: 'no-store' }).then(r => r.json()),
        fetch('gallery-thumbnails/index.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : {}).catch(() => ({}))
      ]);
      thumbnails = snapshots.items || {};
      apiUrl = config.apiUrl;
      let unavailable = false;
      const data = apiUrl ? await api('galleryPublicList').catch(() => { unavailable = true; return {}; }) : (unavailable = true, {});
      const items = [...(Array.isArray(data.items) ? data.items : []), program];
      let page = 0, category = 'all';
      const categoryOf = item => {
        if (item.kind === 'desktop') return 'desktop';
        if (['entry', 'scratch'].includes(item.kind)) return item.kind;
        if (item.kind === 'app' || ['apk', 'aab'].includes(item.file?.ext)) return 'app';
        return item.file ? 'file' : 'web';
      };
      const filters = document.getElementById('publicGalleryFilters');
      const categories = [['all', '전체'], ['web', '웹작품'], ['file', '파일작품'], ['app', '앱'], ['desktop', '응용프로그램'], ['entry', '엔트리'], ['scratch', '스크래치']];
      filters.replaceChildren(...categories.map(([key, label]) => {
        const button = el('button', label); button.type = 'button'; button.dataset.category = key;
        button.onclick = () => { category = key; page = 0; render(); };
        return button;
      }));
      const pages = el('div'); pages.className = 'public-gallery-pages';
      const previous = el('button', '이전 작품'), next = el('button', '다음 작품'), counter = el('span');
      previous.type = next.type = 'button'; counter.setAttribute('aria-live', 'polite');
      function render() {
        const filtered = items.filter(item => category === 'all' || categoryOf(item) === category);
        box.replaceChildren(...filtered.slice(page * pageSize, (page + 1) * pageSize).map(card));
        if (!filtered.length) box.append(el('p', '이 분류에 등록된 작품이 아직 없어요.'));
        filters.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.category === category)));
        previous.disabled = page === 0; next.disabled = (page + 1) * pageSize >= filtered.length;
        counter.textContent = (page + 1) + ' / ' + Math.max(1, Math.ceil(filtered.length / pageSize)); pages.hidden = filtered.length <= pageSize;
      }
      previous.onclick = () => { page--; render(); };
      next.onclick = () => { page++; render(); };
      document.getElementById('publicGalleryPages')?.remove();
      if (items.length > pageSize) {
        pages.id = 'publicGalleryPages'; pages.append(previous, counter, next); box.after(pages);
      }
      render();
      status.textContent = items.length ? '공개 작품 ' + (items.length - 1) + '개 · PC 수업 도구 · 한 페이지 최대 20개' : '아직 공개된 작품이 없어요. 새로운 작품을 기다려 주세요.';
      if (unavailable) {
        status.textContent = '학생 작품을 불러오지 못했어요. PC 수업 도구는 이용할 수 있어요. ';
        const retry = el('button', '다시 불러오기'); retry.type = 'button'; retry.onclick = load; status.append(retry);
      }
    } catch {
      status.textContent = '작품을 불러오지 못했어요. ';
      const retry = el('button', '다시 불러오기'); retry.type = 'button'; retry.onclick = load;
      status.append(retry);
    }
  }
  let started = false;
  function start() {
    if (started || document.documentElement.dataset.page !== 'works') return;
    started = true; load();
  }
  new MutationObserver(start).observe(document.documentElement, { attributes: true, attributeFilter: ['data-page'] });
  start();
})();
