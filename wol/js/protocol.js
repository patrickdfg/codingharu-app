// 서버와 클라이언트가 함께 쓰는 통신 규약.
// 위치 갱신처럼 자주 오가는 데이터는 작은 바이너리로, 나머지는 JSON 으로 주고받는다.

export const PROTOCOL_VERSION = 4;

/** 서버가 위치 스냅샷을 보내는 주기 (초당 횟수) */
export const TICK_HZ = 10;
/** 클라이언트가 자기 위치를 보내는 최소 간격 (ms) */
export const SEND_INTERVAL_MS = 1000 / TICK_HZ;

/**
 * 좌표를 Int16 으로 담기 위한 배율: 1 단위 = 3.125cm, 범위 ±1024m.
 * (4판에서 50 → 32: 성령길 서쪽 끝과 성자길 북쪽 끝이 원점에서 700m 를 넘어 예전 범위 ±655m 에 담기지 않는다)
 */
export const POS_SCALE = 32;

/** 걸어다닐 수 있는 세계의 경계 (미터, 원점 = 월명호). 월명동 본 구역과 성령길·성자길을 담음 */
export const WORLD_LIMIT = 1000;

export const MSG = {
  MOVE: 1, // C→S  [u8 type][i16 x][i16 y][i16 z][u8 rot][u8 anim]                       = 9 bytes
  SNAPSHOT: 2, // S→C  [u8 type][u16 n]{ [u16 id][i16 x][i16 y][i16 z][u8 rot][u8 anim] }[u16 m]{ [u16 id] }
};
export const MOVE_BYTES = 9;
export const ENTRY_BYTES = 10;

/** 지속되는 자세(상태) */
export const ANIM = { IDLE: 0, WALK: 1, RUN: 2, SIT: 3, PRAY: 4, AIR: 5, SWIM: 6 };

/** 한 번 재생되는 동작 */
export const EMOTES = [
  { id: 'bow', label: '인사', icon: '🙇', key: '1' },
  { id: 'wave', label: '손 흔들기', icon: '👋', key: '2' },
  { id: 'clap', label: '박수', icon: '👏', key: '3' },
  { id: 'heart', label: '하트', icon: '💗', key: '4' },
  { id: 'pray', label: '기도', icon: '🙏', key: '5', state: ANIM.PRAY },
  { id: 'sit', label: '앉기', icon: '🪑', key: '6', state: ANIM.SIT },
];
export const EMOTE_IDS = new Set(EMOTES.map((e) => e.id));

/**
 * 외치기 (감사·사랑 고백). 누르면 머리 위에 금빛 말풍선으로 크게 보이고 양손을 들어 올린다.
 * 다른 사람이 외치면 화답(reply) 단추가 잠시 떠서 바로 함께 화답할 수 있다.
 */
const WHO = ['하나님', '성령님', '성자님', '예수님', '주님', '선생님'];
export const SHOUTS = [
  ...WHO.map((w) => ({ text: `${w} 감사합니다!`, short: `${w} 감사`, reply: '감사해요~', group: '감사' })),
  ...WHO.map((w) => ({ text: `${w} 사랑합니다!`, short: `${w} 사랑`, reply: '사랑해요~', group: '사랑' })),
  { text: '주여~!', short: '주여~!', reply: '주여~!', group: '주여' },
  { text: '주여~ 주여~ 주여~!', short: '주여×3', reply: '아멘!', group: '주여' },
];

/** 찬양 (저작권이 끝난 옛 찬송가 곡조). 곡조는 public/js/hymns.js */
export const SONG_COUNT = 5;

export const NAME_MAX = 12;
export const CHAT_MAX = 200;

/** 아바타 옷 색 (사람마다 고를 수 있음) */
export const COLORS = [
  '#e8c872', // 달빛 금색
  '#f2a65a', // 단풍 주황
  '#d9534f', // 홍매
  '#e58fb5', // 진달래
  '#9b7fd1', // 오동
  '#5b8def', // 하늘
  '#3fb6b2', // 옥빛
  '#5fae5b', // 솔잎
  '#8a6d4f', // 흙
  '#f4f1e8', // 소색
  '#3b4a6b', // 쪽빛
  '#2f2f35', // 먹
];

const RESERVED = ['운영자', '관리자', '시스템', 'admin', 'administrator', 'system', 'moderator', 'gm'];

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/**
 * 이름 정리 및 검사. 한글/영문/숫자/일부 기호, 1~12자.
 * @returns {{ok:true,name:string}|{ok:false,error:string}}
 */
export function sanitizeName(raw) {
  if (typeof raw !== 'string') return { ok: false, error: '이름을 입력해 주세요.' };
  let s = raw.normalize('NFC');
  // 제어문자·서식문자(제로폭 등) 제거, 허용 문자만 남김
  s = s.replace(/[\p{C}]/gu, '');
  s = s.replace(/[^\p{L}\p{M}\p{N} ._\-·~!?♡☆★♥()]/gu, '');
  s = s.replace(/\s+/g, ' ').trim();
  const len = Array.from(s).length;
  if (len < 1) return { ok: false, error: '이름을 입력해 주세요.' };
  if (len > NAME_MAX) return { ok: false, error: `이름은 ${NAME_MAX}자까지 쓸 수 있어요.` };
  const lower = s.toLowerCase().replace(/\s/g, '');
  if (RESERVED.some((r) => lower === r)) return { ok: false, error: '쓸 수 없는 이름이에요.' };
  return { ok: true, name: s };
}

/** 채팅 글 정리. 빈 글이면 null */
export function sanitizeChat(raw) {
  if (typeof raw !== 'string') return null;
  let s = raw.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, ' ');
  s = s.replace(/\s+/g, ' ').trim();
  if (!s) return null;
  const chars = Array.from(s);
  if (chars.length > CHAT_MAX) s = chars.slice(0, CHAT_MAX).join('');
  return s;
}

export function sanitizeColor(c) {
  return COLORS.includes(c) ? c : COLORS[0];
}

/**
 * 꾸미기 외형 코드: 아이템 번호만 담은 짧은 글자열 (모델을 보내지 않는다). 뜻은 public/js/look.js 가 푼다.
 * 여기서는 글자 종류와 길이만 본다. 보유하지 않은 아이템은 서버가 따로 걸러 낸다.
 */
export const LOOK_MAX = 48;
export function sanitizeLook(raw) {
  return typeof raw === 'string' && raw.length <= LOOK_MAX && /^[A-Za-z0-9]*$/.test(raw) ? raw : '';
}

/**
 * 익명 기기 식별값: 브라우저가 한 번 만들어 localStorage 에 두는 무작위 32자 (16진수).
 * 서버는 이 값의 해시(uid)로만 사용자를 구분한다. 이름·연락처 같은 개인정보는 담지 않는다.
 */
export const DEVICE_RE = /^[a-f0-9]{32}$/;

const TAU = Math.PI * 2;
export function packRot(rad) {
  let r = rad % TAU;
  if (r < 0) r += TAU;
  return Math.round((r / TAU) * 256) & 255;
}
export function unpackRot(b) {
  return (b / 256) * TAU;
}
export function packPos(v) {
  return clamp(Math.round(v * POS_SCALE), -32768, 32767);
}

/** 클라이언트 → 서버 : 내 위치 */
export function encodeMove(x, y, z, rot, anim) {
  const buf = new ArrayBuffer(MOVE_BYTES);
  const dv = new DataView(buf);
  dv.setUint8(0, MSG.MOVE);
  dv.setInt16(1, packPos(x), true);
  dv.setInt16(3, packPos(y), true);
  dv.setInt16(5, packPos(z), true);
  dv.setUint8(7, packRot(rot));
  dv.setUint8(8, anim & 255);
  return buf;
}

/**
 * 서버 → 클라이언트 : 위치 스냅샷 해석
 * @param {ArrayBuffer} buf
 * @param {(id,x,y,z,rot,anim)=>void} onEntry
 * @param {(id)=>void} onRemove
 */
export function decodeSnapshot(buf, onEntry, onRemove) {
  const dv = new DataView(buf);
  if (dv.byteLength < 5 || dv.getUint8(0) !== MSG.SNAPSHOT) return false;
  let o = 1;
  const n = dv.getUint16(o, true);
  o += 2;
  for (let i = 0; i < n; i++) {
    onEntry(
      dv.getUint16(o, true),
      dv.getInt16(o + 2, true) / POS_SCALE,
      dv.getInt16(o + 4, true) / POS_SCALE,
      dv.getInt16(o + 6, true) / POS_SCALE,
      unpackRot(dv.getUint8(o + 8)),
      dv.getUint8(o + 9),
    );
    o += ENTRY_BYTES;
  }
  const m = dv.getUint16(o, true);
  o += 2;
  for (let i = 0; i < m; i++) {
    onRemove(dv.getUint16(o, true));
    o += 2;
  }
  return true;
}
