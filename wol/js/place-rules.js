// 장소 정보의 공통 규칙: 유형 목록, 운영자가 바꿀 수 있는 항목과 그 길이·형식 검사, 기본값 위에 덮어쓰기 얹기, 검색.
//
//  · 브라우저(places.js), 운영 관리 화면(admin/tabs/places.js), 서버(저장소·장소 목록)가 같은 규칙을 쓴다.
//  · map.js·three.js 에 기대지 않는 순수 함수만 둔다 (지형 자료 없이 Cloudflare Worker 에도 그대로 들어간다).
//  · 이름·설명은 "글자"로만 다룬다. HTML 로 해석하지 않으므로 < > 같은 글자를 지우지 않는다 (화면에서는 textContent 로 넣는다).

/** 장소 유형 (지도 필터·검색 분류). 지시서의 분류 + 입구·안내 */
export const PLACE_TYPES = [
  { id: 'entry', name: '입구·안내', icon: '🚩' },
  { id: 'building', name: '주요 건축물', icon: '🏛️' },
  { id: 'temple', name: '성전', icon: '⛪' },
  { id: 'nature', name: '자연환경', icon: '🌿' },
  { id: 'work', name: '수석·작품', icon: '🪨' },
  { id: 'trail', name: '산책로', icon: '🥾' },
  { id: 'view', name: '전망·휴식 공간', icon: '🏞️' },
];
export const PLACE_TYPE_BY_ID = Object.fromEntries(PLACE_TYPES.map((t) => [t.id, t]));
/** 유형은 아니지만 필터로 쓰는 묶음: 추천 코스에 든 장소 (새 자료 없이 코스에서 계산한다) */
export const RECOMMENDED = { id: 'recommended', name: '추천 탐방 장소', icon: '⭐' };

export const REVIEW_STATUSES = ['ok', 'needs-review'];
/** 글자 수 한도 (글자 = 유니코드 코드 포인트) */
export const PLACE_LIMITS = { name: 30, desc: 400, alias: 30, aliasCount: 12, note: 200 };
/** 운영자가 바꿀 수 있는 항목 (이 밖의 이름은 받지 않는다) */
export const PLACE_FIELDS = ['name', 'desc', 'aliases', 'formerNames', 'type', 'listed', 'available', 'reviewedAt', 'reviewStatus', 'note', 'x', 'z'];
/** 그 가운데 누구나 읽는 설정(/api/config)과 접속 중인 화면에 실어 보내는 항목. 검수 일자·검수 상태·메모는 운영자만 본다 */
export const PLACE_PUBLIC_FIELDS = ['name', 'desc', 'aliases', 'formerNames', 'type', 'listed', 'available', 'x', 'z'];
export const PLACE_ID_RE = /^[a-z0-9][a-z0-9-]{0,47}$/;

// 제어 문자, 보이지 않는 글자, 글 방향을 뒤집는 글자는 뺀다 (이름을 속이는 데 쓰일 수 있다)
const INVISIBLE = /[\u0000-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g;
const cleanLine = (s) => String(s).replace(INVISIBLE, ' ').replace(/\s+/g, ' ').trim();
const len = (s) => Array.from(s).length;
const OK = (value) => ({ ok: true, value });
const BAD = { ok: false };

function text(v, min, max) {
  if (typeof v !== 'string') return BAD;
  const s = cleanLine(v);
  const n = len(s);
  return n >= min && n <= max ? OK(s) : BAD;
}
function names(v) {
  if (!Array.isArray(v) || v.length > PLACE_LIMITS.aliasCount) return BAD;
  const out = [];
  for (const item of v) {
    const r = text(item, 1, PLACE_LIMITS.alias);
    if (!r.ok) return BAD;
    if (!out.includes(r.value)) out.push(r.value);
  }
  return OK(out);
}
const bool = (v) => (typeof v === 'boolean' ? OK(v) : BAD);
function date(v) {
  if (v === '') return OK('');
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return BAD;
  const [y, m, d] = v.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return y >= 2000 && y <= 2100 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? OK(v) : BAD;
}
/** 좌표는 0.1 m 단위로 둔다 */
function coord(v) {
  return typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 5000 ? OK(Math.round(v * 10) / 10) : BAD;
}
const CHECK = {
  name: (v) => text(v, 1, PLACE_LIMITS.name),
  desc: (v) => text(v, 0, PLACE_LIMITS.desc),
  aliases: names,
  formerNames: names,
  type: (v) => (typeof v === 'string' && Object.prototype.hasOwnProperty.call(PLACE_TYPE_BY_ID, v) ? OK(v) : BAD),
  listed: bool,
  available: bool,
  reviewedAt: date,
  reviewStatus: (v) => (REVIEW_STATUSES.includes(v) ? OK(v) : BAD),
  note: (v) => text(v, 0, PLACE_LIMITS.note),
  x: coord,
  z: coord,
};

/**
 * 운영자가 보낸 수정 요청 검사 (서버용, 엄격): 모르는 항목·틀린 형식·너무 긴 글이 하나라도 있으면 통째로 거절한다.
 * 값이 null 인 항목은 "이 항목은 원래 값으로" 라는 뜻이다. 위치는 x·z 를 함께 보내야 한다.
 * @returns {{ok:true, value:object} | {ok:false, error:string, field:string}}
 */
export function sanitizePlacePatch(patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return { ok: false, error: 'bad_patch', field: '' };
  const value = {};
  for (const [k, v] of Object.entries(patch)) {
    if (!Object.prototype.hasOwnProperty.call(CHECK, k)) return { ok: false, error: 'unknown_field', field: k };
    if (v === null) {
      value[k] = null;
      continue;
    }
    const r = CHECK[k](v);
    if (!r.ok) return { ok: false, error: 'bad_' + k, field: k };
    value[k] = r.value;
  }
  const hasX = Object.prototype.hasOwnProperty.call(value, 'x');
  const hasZ = Object.prototype.hasOwnProperty.call(value, 'z');
  if (hasX !== hasZ || (hasX && (value.x === null) !== (value.z === null))) return { ok: false, error: 'bad_position', field: hasX ? 'z' : 'x' };
  if (!Object.keys(value).length) return { ok: false, error: 'empty', field: '' };
  return { ok: true, value };
}

/** 저장돼 있던 덮어쓰기를 읽을 때 (너그럽게): 규칙에 맞는 항목만 남긴다. 틀린 항목은 조용히 버린다 */
export function normalizeOverride(o) {
  const out = {};
  if (!o || typeof o !== 'object') return out;
  for (const k of PLACE_FIELDS) {
    if (o[k] === undefined || o[k] === null) continue;
    const r = CHECK[k](o[k]);
    if (r.ok) out[k] = r.value;
  }
  if (!('x' in out) || !('z' in out)) {
    delete out.x;
    delete out.z;
  }
  return out;
}

/** 덮어쓰기에서 누구에게나 보여도 되는 항목만 남긴다 (운영자 메모·검수 정보는 뺀다) */
export function publicOverride(o) {
  const all = normalizeOverride(o);
  const out = {};
  for (const k of PLACE_PUBLIC_FIELDS) if (k in all) out[k] = all[k];
  return out;
}

const uniq = (list) => [...new Set(list)];
const sameList = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

/**
 * 기본 정보(base) 위에 덮어쓰기를 얹은 "지금 보이는" 장소 정보.
 * base: { id, name, desc, aliases, formerNames, type, listed, available, reviewedAt, review: { status, note }, x, z, … }
 * 이름이 바뀌면 원래 이름은 이전 명칭으로 남아 검색된다.
 */
export function effectivePlace(base, override) {
  const o = override || {};
  const name = o.name ?? base.name;
  const moved = typeof o.x === 'number' && typeof o.z === 'number';
  return {
    ...base,
    name,
    officialName: name,
    baseName: base.name,
    desc: o.desc ?? base.desc,
    aliases: [...(o.aliases ?? base.aliases ?? [])],
    formerNames: uniq([...(base.formerNames || []), ...(name !== base.name ? [base.name] : []), ...(o.formerNames || [])]).filter((n) => n !== name),
    type: o.type ?? base.type,
    listed: o.listed ?? base.listed,
    available: o.available ?? base.available,
    reviewedAt: o.reviewedAt ?? base.reviewedAt ?? '',
    review: { status: o.reviewStatus ?? base.review?.status ?? 'ok', note: o.note ?? base.review?.note ?? '' },
    x: moved ? o.x : base.x,
    z: moved ? o.z : base.z,
    moved,
  };
}

/**
 * 수정 요청(patch, sanitizePlacePatch 를 거친 것)을 지금의 덮어쓰기(prev)에 반영한 새 덮어쓰기.
 *  · 이름을 바꾸면 코드에 있는 원래 이름(base.name)만 저절로 이전 명칭이 된다 (effectivePlace 가 붙인다).
 *    운영자가 중간에 넣었던 이름(오타·잘못 넣은 이름일 수 있다)은 저절로 이전 명칭에 남기지 않는다 —
 *    공개되는 값이라서, 남기려면 운영자가 formerNames 를 직접 고친다.
 *  · 기본값과 같아진 항목은 지운다. 그래서 빈 객체가 되면 "바꾼 것이 없는" 장소다.
 */
export function nextOverride(base, prev, patch) {
  const next = { ...normalizeOverride(prev) };
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) delete next[k];
    else next[k] = v;
  }
  const name = next.name ?? base.name;
  // 기본값과 같은 것은 덮어쓰기로 남기지 않는다
  if (next.name === base.name) delete next.name;
  if (next.desc === base.desc) delete next.desc;
  if (next.aliases && sameList(next.aliases, base.aliases || [])) delete next.aliases;
  if (next.formerNames) {
    const auto = new Set([...(base.formerNames || []), base.name, name]);
    next.formerNames = next.formerNames.filter((n) => !auto.has(n)).slice(-PLACE_LIMITS.aliasCount);
    if (!next.formerNames.length) delete next.formerNames;
  }
  if (next.type === base.type) delete next.type;
  if (next.listed === base.listed) delete next.listed;
  if (next.available === base.available) delete next.available;
  if (next.reviewedAt === (base.reviewedAt || '')) delete next.reviewedAt;
  if (next.reviewStatus === (base.review?.status || 'ok')) delete next.reviewStatus;
  if (next.note === (base.review?.note || '')) delete next.note;
  if ('x' in next && 'z' in next && Math.abs(next.x - base.x) < 0.05 && Math.abs(next.z - base.z) < 0.05) {
    delete next.x;
    delete next.z;
  }
  return next;
}

/** 운영자가 볼 수 있는 항목만 뽑은 모양 (변경 이력·비교용) */
export function placeFacts(p) {
  return {
    name: p.name,
    desc: p.desc,
    aliases: [...p.aliases],
    formerNames: [...p.formerNames],
    type: p.type,
    listed: p.listed,
    available: p.available,
    reviewedAt: p.reviewedAt,
    reviewStatus: p.review.status,
    note: p.review.note,
    x: p.x,
    z: p.z,
  };
}
/** 두 장소 정보에서 달라진 항목만: { before: {…}, after: {…} } */
export function diffPlaces(a, b) {
  const fa = placeFacts(a);
  const fb = placeFacts(b);
  const before = {};
  const after = {};
  for (const k of Object.keys(fa)) {
    if (JSON.stringify(fa[k]) === JSON.stringify(fb[k])) continue;
    before[k] = fa[k];
    after[k] = fb[k];
  }
  return { before, after };
}

/**
 * 서버가 쓰는 장소 목록 만들기: 기본 목록 위에 저장소의 덮어쓰기를 얹는다.
 * @returns {{ all: object[], active: object[] }} active = 지도에 보이고 이용할 수 있는 장소 (미션·퀴즈는 이것만 쓴다)
 */
export function mergePlaces(basePlaces, overrides) {
  const byId = new Map();
  for (const o of Array.isArray(overrides) ? overrides : []) if (o && typeof o.id === 'string') byId.set(o.id, normalizeOverride(o));
  const all = (basePlaces || []).map((b) => effectivePlace(b, byId.get(b.id)));
  return { all, active: all.filter((p) => p.listed && p.available) };
}

// ───────────────────────── 검색 ─────────────────────────
const CHO = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
/** 된소리 초성은 예사소리로 쳐도 찾는다 (ㄱ → ㄲ) */
const TENSE = { ㄲ: 'ㄱ', ㄸ: 'ㄷ', ㅃ: 'ㅂ', ㅆ: 'ㅅ', ㅉ: 'ㅈ' };
const SKIP = /[\s·\-_()'"‘’“”&,./]/;
const choOf = (ch) => {
  const c = ch.charCodeAt(0);
  return c >= 0xac00 && c <= 0xd7a3 ? CHO[Math.floor((c - 0xac00) / 588)] : '';
};
const isJamo = (ch) => ch >= 'ㄱ' && ch <= 'ㅎ';
/** 띄어쓰기·문장부호를 뺀 소문자 글자 배열 ("성자 사랑의 집" → 성자사랑의집) */
const letters = (s) => Array.from(String(s || '').toLowerCase()).filter((ch) => !SKIP.test(ch));

/** 한글 초성만 뽑기 ("월명호" → "ㅇㅁㅎ"). 한글이 아닌 글자는 소문자로 그대로 둔다 */
export function chosung(s) {
  let out = '';
  for (const ch of letters(s)) out += choOf(ch) || ch;
  return out;
}

/**
 * text 안에서 query 찾기. 초성만 친 글자("ㅇㅁㅎ")나 아직 덜 친 글자("월명ㅎ")도 맞는 것으로 본다.
 * @returns {{ index:number, exact:boolean, loose:boolean } | null} loose = 초성으로 맞춘 글자가 있음
 */
function findIn(T, Q) {
  if (!Q.length || Q.length > T.length) return null;
  let best = null;
  for (let i = 0; i + Q.length <= T.length; i++) {
    let loose = false;
    let j = 0;
    for (; j < Q.length; j++) {
      const q = Q[j];
      const t = T[i + j];
      if (q === t) continue;
      if (!isJamo(q)) break;
      const c = choOf(t);
      if (c !== q && TENSE[c] !== q) break;
      loose = true;
    }
    if (j < Q.length) continue;
    const hit = { index: i, exact: !loose && Q.length === T.length, loose };
    if (!best || (best.loose && !hit.loose)) best = hit;
    if (!hit.loose) break;
  }
  return best;
}

/**
 * 장소 검색 (순수 함수): 이름·별칭·이전 명칭·분류에서 찾는다. 띄어쓰기는 무시하고, 초성으로도 찾는다.
 * places: effectivePlace() 모양의 목록. 숨긴 장소(listed=false)는 includeHidden 일 때만 나온다.
 * type: 유형 id 또는 'recommended'(추천 코스에 든 장소)
 * @returns {Array<{place, score, matched}>} 점수 높은 순
 */
export function searchIn(places, query, { type = null, limit = 20, includeHidden = false } = {}) {
  const Q = letters(query);
  const out = [];
  for (const p of places) {
    if (!includeHidden && !p.listed) continue;
    if (type === RECOMMENDED.id ? !p.recommended : type && p.type !== type) continue;
    if (!Q.length) {
      out.push({ place: p, score: 1, matched: '' });
      continue;
    }
    let best = 0;
    let matched = '';
    const fields = [[p.name, 100], ...p.aliases.map((a) => [a, 80]), ...p.formerNames.map((a) => [a, 70]), [p.group || '', 30], [PLACE_TYPE_BY_ID[p.type]?.name || '', 25]];
    if (includeHidden) fields.push([p.id, 60]);
    for (const [textValue, weight] of fields) {
      const hit = findIn(letters(textValue), Q);
      if (!hit) continue;
      // 초성으로 찾을 때는 두 글자 이상이어야 한다 (한 글자 초성은 너무 많이 걸린다)
      if (hit.loose && Q.length < 2) continue;
      const s = hit.loose ? weight - (hit.index === 0 ? 15 : 25) : hit.exact ? weight + 20 : hit.index === 0 ? weight + 10 : weight;
      if (s > best) {
        best = s;
        matched = textValue;
      }
    }
    if (best > 0) out.push({ place: p, score: best, matched });
  }
  out.sort((a, b) => b.score - a.score || a.place.name.localeCompare(b.place.name, 'ko'));
  return out.slice(0, limit);
}
