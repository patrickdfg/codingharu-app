export function el(tag, text, className) {
  const item = document.createElement(tag);
  if (text !== undefined && text !== null) item.textContent = text;
  if (className) item.className = className;
  return item;
}

export function button(text, run, className = 'secondary') {
  const item = el('button', text, className);
  item.type = 'button';
  item.addEventListener('click', run);
  return item;
}

export function field(label, input) {
  const wrapper = el('label', null, 'field');
  wrapper.append(el('span', label), input);
  return wrapper;
}

export function statusLine() {
  const item = el('p', null, 'status-line');
  item.setAttribute('role', 'status');
  return item;
}

export function formatTime(ms) {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return '1분 미만';
  return minutes < 60 ? minutes + '분' : Math.floor(minutes / 60) + '시간 ' + minutes % 60 + '분';
}

