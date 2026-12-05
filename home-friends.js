// Original public brand stories, nested under 학원 소개. No login, scores or record writes.
(() => {
  'use strict';
  const section = document.getElementById('codemaruFriends');
  if (!section) return;
  const dialog = document.getElementById('friendsDialog');
  const content = dialog.querySelector('[data-friends-content]');
  const title = dialog.querySelector('[data-friends-title]');
  const trail = dialog.querySelector('[data-friends-trail]');
  const status = section.querySelector('[data-friends-status]');
  let cast, episodes, atlases, loading, opener, current, sceneIndex = 0;
  let choices = new Map();
  const node = (tag, cls, text) => {
    const el = document.createElement(tag); if (cls) el.className = cls;
    if (text != null) el.textContent = text; return el;
  };
  const img = (char, cls) => { const el = node('img', cls); el.src = `characters/${char.id}.webp`; el.alt = char.name; el.width = 500; el.height = 500; return el; };
  const find = id => cast.find(c => c.id === id);
  const action = (text, run, cls = 'friends-button') => { const el = node('button', cls, text); el.type = 'button'; el.addEventListener('click', run); return el; };
  function pose(char, index, cls = '') {
    const meta = atlases[char.id], el = node('div', 'friends-pose ' + cls);
    el.style.backgroundImage = `url(characters/poses/${char.id}.webp)`;
    el.style.backgroundPosition = `${index % 4 * 100 / 3}% ${index >= 4 ? 100 : 0}%`;
    el.style.aspectRatio = `${meta.width} / ${meta.height * 2}`;
    el.setAttribute('role', 'img'); el.setAttribute('aria-label', meta.labels[index]);
    return el;
  }
  function modal() {
    if (!dialog.open) { opener = document.activeElement; dialog.showModal(); document.body.classList.add('friends-reading'); }
    dialog.scrollTop = 0;
  }
  function close() { document.body.classList.remove('friends-reading'); if (dialog.open) dialog.close(); }
  dialog.querySelector('[data-friends-close]').addEventListener('click', close);
  dialog.addEventListener('click', e => { if (e.target === dialog) { const r = dialog.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close(); } });
  dialog.addEventListener('close', () => {
    if (dialog.open) return; // A queued close event must not disturb a newly opened story.
    document.body.classList.remove('friends-reading');
    if (/^#\/about\/friends\/(?:ep|friend)\//.test(location.hash)) history.replaceState(null, '', '#/about/friends');
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  });
  function setHash(type, id) {
    history.replaceState(null, '', `#/about/friends/${type}/${id}`);
    document.querySelector('.home-nav a[href="#/about"]')?.removeAttribute('aria-current');
    document.querySelector('.home-nav a[href="#/about/friends"]')?.setAttribute('aria-current','page');
  }
  function profile(id, route = true) {
    const char = find(id); if (!char) return;
    modal(); if (route) setHash('friend', id);
    current = null; title.textContent = char.name + '의 사연과 마음'; trail.textContent = '반짝숲 친구 소개';
    content.replaceChildren();delete content.dataset.episode;delete content.dataset.scene;
    const intro = node('div', 'friends-profile-intro');intro.style.setProperty('--wash', char.light);
    intro.append(img(char), node('div', 'friends-profile-copy'));
    const copy = intro.lastChild; copy.append(node('p', 'friends-identity', char.identity), node('p', 'friends-traits', char.tags.join(' · ')), node('blockquote', null, '“' + char.line + '”'));
    content.append(intro);
    const parts = [['처음 만난 날의 이야기','origin'],['이런 성향이에요','personality'],['잘하는 일','strength'],['아직 서툰 일','difficulty'],['조금씩 자라는 마음','growth'],['간직한 꿈','dream'],['함께 만들어 갈 이야기','episode']];
    parts.forEach(([heading,key], i) => {
      const row = node('section','friends-profile-row'), words = node('div');
      words.append(node('h3',null,heading),node('p',null,char[key]));row.append(pose(char,i), words);content.append(row);
    });
    const row = node('section','friends-profile-row'), relations = node('div'); relations.append(node('h3',null,'친구와 맺은 관계'));
    char.friends.forEach(([name,text]) => { const p=node('p');p.append(node('b',null,name+'와 함께 · '),document.createTextNode(text));relations.append(p); });
    row.append(pose(char,7),relations);content.append(row);
    const related = episodes.find(e => e.lead === char.id);
    content.append(action(char.name+'가 주인공인 이야기 읽기 →', () => episode(related.id)));
    const nav=node('nav','friends-mini-nav');nav.setAttribute('aria-label','다른 친구 만나기');cast.forEach(c => nav.append(action(c.name,()=>profile(c.id),'friends-chip')));content.append(nav);
  }
  function episode(id, route = true) {
    const item = episodes.find(e => e.id === id); if (!item) return;
    modal(); if (route) setHash('ep', id);
    current=item;sceneIndex=0;choices=new Map(); renderScene();
  }
  function renderScene(focus = false) {
    const ep = current, scene = ep.scenes[sceneIndex], lead = find(ep.lead);
    title.textContent = ep.title;trail.textContent = `반짝숲 빛길 수리대 · ${ep.number}화`;
    content.replaceChildren();content.dataset.episode = ep.id;content.dataset.scene = String(sceneIndex);
    const progress = node('div','friends-story-progress');
    progress.append(node('span',null,`${sceneIndex+1} / ${ep.scenes.length} 장`));
    const dots=node('span','friends-story-dots');dots.setAttribute('aria-hidden','true');ep.scenes.forEach((_,i)=>{const dot=node('i');dot.className=i===sceneIndex?'on':'';dots.append(dot);});progress.append(dots);content.append(progress);
    const stage=node('div','friends-story-stage');stage.style.setProperty('--wash',lead.light);
    stage.append(pose(lead,scene.pose,'friends-scene-art'));
    const caption=node('div','friends-scene-caption');caption.append(node('p','friends-place',ep.theme),node('h3',null,scene.title));
    if(scene.sfx)caption.append(node('span','friends-sfx',scene.sfx));stage.append(caption);content.append(stage);
    content.append(node('p','friends-narration',scene.narration));
    const lines=node('div','friends-dialogue');
    scene.lines.forEach(([id,text],i)=>{
      const char=find(id),line=node('div','friends-line'+(i%2?' reverse':'')),bubble=node('div','friends-bubble');
      bubble.style.setProperty('--wash',char.light);bubble.append(node('b',null,char.name),node('p',null,text));line.append(img(char,'friends-speaker'),bubble);lines.append(line);
    });content.append(lines);
    if(scene.choice){
      const choice=node('section','friends-choice');choice.append(node('h4',null,scene.choice.prompt));
      const options=node('div','friends-choice-options'),reply=node('p','friends-reply');reply.setAttribute('aria-live','polite');
      scene.choice.options.forEach((option,i)=>{
        const button=action(option.label,()=>{choices.set(sceneIndex,i);options.querySelectorAll('button').forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)));reply.textContent=option.reply;},'friends-choice-button');
        button.setAttribute('aria-pressed',String(choices.get(sceneIndex)===i));options.append(button);
      });
      if(choices.has(sceneIndex))reply.textContent=scene.choice.options[choices.get(sceneIndex)].reply;
      choice.append(options,reply);content.append(choice);
    }
    if(scene.ending)content.append(node('p','friends-ending',scene.ending));
    const controls=node('nav','friends-story-controls');controls.setAttribute('aria-label','이야기 넘기기');
    const prev=action('← 이전 장',()=>{sceneIndex--;renderScene(true);});prev.disabled=sceneIndex===0;controls.append(prev);
    if(sceneIndex<ep.scenes.length-1)controls.append(action('다음 장 →',()=>{sceneIndex++;renderScene(true);}));
    else controls.append(action('다음 이야기 고르기',()=>{close();section.querySelector('#friendsEpisodes').scrollIntoView({block:'start'});}));
    content.append(controls);
    if(sceneIndex===ep.scenes.length-1){
      const more=node('div','friends-more');more.append(node('h4',null,'다른 친구에게는 무슨 일이 있었을까요?'));
      episodes.filter(e=>e.id!==ep.id).forEach(e=>more.append(action(`${e.number}화 · ${e.title}`,()=>episode(e.id),'friends-next-episode')));content.append(more);
    }
    dialog.scrollTop=0;
    if(focus){const heading=content.querySelector('.friends-scene-caption h3');heading.tabIndex=-1;heading.focus({preventScroll:true});}
  }
  function fill() {
    const cards=section.querySelector('[data-friend-cards]'), stories=section.querySelector('[data-episode-cards]');
    cards.replaceChildren(); stories.replaceChildren();
    cast.forEach(c=>{
      const button=action('',()=>profile(c.id),'friends-person-card');button.style.setProperty('--wash',c.light);
      button.setAttribute('aria-label',c.name+'의 사연과 마음 알아보기');button.append(img(c),node('b',null,c.name),node('span','friends-card-identity',c.identity),node('span','friends-card-link','이야기 만나기 ↗'));cards.append(button);
    });
    episodes.forEach(e=>{
      const char=find(e.lead),button=action('',()=>episode(e.id),'friends-episode-card');button.style.setProperty('--wash',char.light);
      button.setAttribute('aria-label',`${e.number}화 ${e.title} 읽기`);button.append(pose(char,6),node('span','friends-episode-number',`${e.number}화 · ${char.name}`),node('h4',null,e.title),node('p',null,e.summary),node('span','friends-card-link','그림 이야기 읽기 →'));stories.append(button);
    });
    status.hidden=true;
  }
  async function load() {
    if(cast)return;
    if(loading)return loading;
    loading=Promise.all(['characters/cast.json','characters/episodes.json','characters/poses.json'].map(async path=>{const response=await fetch(path);if(!response.ok)throw Error(path);return response.json();})).then(([a,b,c])=>{
      cast=a.characters;episodes=b.episodes;atlases=c;fill();
    }).catch(()=>{cast=null;status.replaceChildren(node('span',null,'친구들 이야기를 아직 불러오지 못했어요. '),action('다시 만나기',()=>{loading=null;route();},'friends-chip'));}).finally(()=>{loading=null;});
    return loading;
  }
  async function route() {
    if(!/^#\/about(?:\/|$)/.test(location.hash)){close();return;}
    await load();if(!cast)return;
    // Ignore late fetch completion if the user has already moved to another page.
    if(!/^#\/about(?:\/|$)/.test(location.hash))return;
    const match=/^#\/about\/friends\/(ep|friend)\/([a-z-]+)$/.exec(location.hash);
    if(match){if(match[1]==='ep' && episodes.some(e=>e.id===match[2]))episode(match[2],false);else if(match[1]==='friend' && find(match[2]))profile(match[2],false);else close();}
    else if(dialog.open)close();
  }
  window.addEventListener('hashchange',route);route();
})();
