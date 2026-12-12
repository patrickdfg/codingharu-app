export const emojis = Object.freeze(['🌱', '🌿', '🌲', '🍀', '🌷', '🌻', '🌼', '🍎', '🍊', '🍇', '⭐', '🌙', '☀️', '🌈', '💧', '❄️', '🪨', '🐦', '🐬', '🦋', '🐢', '🐿️', '🦊', '🐰']);

export const defaultNickname = '🌱⭐';

const segmenter = new Intl.Segmenter('ko', { granularity: 'grapheme' });
const emoji = /^(?:\p{Extended_Pictographic}[\uFE0F\p{Emoji_Modifier}]*(?:\u200D\p{Extended_Pictographic}[\uFE0F\p{Emoji_Modifier}]*)*|\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3)$/u;

export const splitNickname = name => Array.from(segmenter.segment(name), part => part.segment);

export function isCampNickname(value) {
  if (typeof value !== 'string' || value.length > 64) return false;
  const parts = splitNickname(value);
  return parts.length === 2 && parts.every(part => emoji.test(part));
}

export const roleNames = {
  participant: '참가자', demo: '체험 참가자', teacher: '담당 교사', content: '콘텐츠 관리자', admin: '운영 관리자',
};

