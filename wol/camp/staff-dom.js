import { el, field as wrapField, button, statusLine } from './profile-dom.js';
export { el, button, statusLine };
export function field(label, control) {
  control.setAttribute('aria-label',label);
  return wrapField(label,control);
}

export const roles = { participant: '참가자', teacher: '담당 교사', content: '콘텐츠 관리자', admin: '운영 관리자', demo: '체험자' };
export const kinds = { sermon: '말씀', poem: '시 작품', audio: '오디오', video: '영상', quiz: '퀴즈', npc: 'NPC 대사', story: '사연', image: '이미지' };
export const states = { approved:'검수 완료', scheduled:'공개 예약', draft: '초안', pending: '검수 대기', published: '공개 승인', withdrawn: '공개 중단', rejected: '반려', replaced: '교체됨' };
export const audiences = { all: '회차 전체', participants: '참가자', teachers: '담당 교사' };

export function input(type, value = '', required = false) {
  const control = el('input');
  control.type = type;
  control.value = value ?? '';
  control.required = required;
  return control;
}
export function area(value = '', rows = 5) {
  const control = el('textarea');
  control.rows = rows;
  control.value = value;
  return control;
}
export function select(options, selected) {
  const control = el('select');
  for (const [key, label] of Object.entries(options)) {
    const option = el('option', label);
    option.value = key;
    control.append(option);
  }
  if (selected != null) control.value = selected;
  return control;
}
export function panel(title) {
  const section = el('section', null, 'stack');
  section.append(el('h3', title));
  return section;
}
export function form() {
  const f = el('form', null, 'stack');
  return f;
}
export function submit(f, title, run) {
  const b = el('button', title, 'primary');
  b.type = 'submit';
  const status = statusLine();
  f.append(b, status);
  f.addEventListener('submit', async e => {
    e.preventDefault();
    if (b.disabled) return;
    b.disabled = true;
    status.textContent = '처리하고 있습니다.';
    try { status.textContent = await run() || '저장했습니다.'; }
    catch (err) { status.textContent = err.message; }
    finally { b.disabled = false; }
  });
  return b;
}
export function action(label, run, status, cls) {
  const b = button(label, async () => {
    b.disabled = true;
    try { await run(); }
    catch (e) { status.textContent = e.message; }
    finally { b.disabled = false; }
  }, cls);
  return b;
}
export function table(headings, rows) {
  const box = el('div');
  box.style.overflowX = 'auto';
  box.style.maxWidth = '100%';
  const tbl = el('table');
  const head = tbl.createTHead().insertRow();
  for (const label of headings) {
    const th = el('th', label);
    th.scope = 'col';
    th.style.whiteSpace = 'nowrap';
    head.append(th);
  }
  const body = tbl.createTBody();
  for (const row of rows) {
    const tr = body.insertRow();
    for (const val of row) {
      const td = tr.insertCell();
      if (val instanceof Node) td.append(val);
      else td.textContent = val ?? '—';
    }
  }
  box.append(tbl);
  return box;
}
export function kst(ms) {
  return ms == null ? '' : new Date(ms + 32400000).toISOString().slice(0, 16);
}
export function millis(value) {
  return value ? Date.parse(value + '+09:00') : null;
}
export function fields(f, entries) {
  for (const [label, control] of entries) f.append(field(label, control));
}

