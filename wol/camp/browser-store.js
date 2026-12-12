// 캠프 진행, 점수, 닉네임과 탐방 위치를 현재 브라우저에 저장합니다.
import { browserMissions, masterWorks } from './browser-missions.js?v=signs1';
import { sessionPlaces } from './world-places.js';
import { QUEST_CAST } from './quest-cast.js';
import { animalPosition } from '../js/scene/camp-orbit.js';
import { browserReadings } from './browser-readings.js';

const storageKey = 'wol.browser-camp.v1';
const gifts = { fish: '붕어빵', water: '약수', biscuit: '건빵' };
const policy = { resume: true, storeText: true, version: 1, dawnLimit: 0, dawnDays: [], prayerPlace: 'prayer', bonusCap: 1 };
const prayerDuration = 30000;
const animalSites = [
  ['master', 'crow'], ['spiritfalls', 'snake'], ['symbol', 'crow'],
  ['saint', 'boar'], ['field', 'boar'], ['deck', 'crow'], ['godhall', 'snake'],
];

function freshRecord() {
  return {
    id: crypto.randomUUID(), quests: {}, notes: {}, equipped: '', prayer: null,
    nickname: '🌱🌙', visits: 0, lastVisit: 0, position: null,
  };
}

export function createBrowserCamp(storage) {
  function load() {
    const value = storage.getItem(storageKey);
    if (value) return JSON.parse(value);
    const record = freshRecord();
    save(record);
    return record;
  }

  function save(record) {
    storage.setItem(storageKey, JSON.stringify(record));
  }

  function entry(record) {
    return {
      user: { id: record.id, role: 'demo' },
      session: { id: 'demo-' + record.id, mode: 'demo', name: '온라인 월명동 체험', settings: { publicTrial: true } },
      day: 1, member: true,
    };
  }

  function savedWork(progress, work, index) {
    return progress?.works?.[work.id] ?? {
      completed: Boolean(progress?.completedAt || (progress?.step ?? 0) > index),
    };
  }

  function gallery(progress) {
    return masterWorks.map((work, index) => {
      const saved = savedWork(progress, work, index);
      return {
        ...work, completed: !!saved.completed,
        startedMs: saved.startedMs, elapsedMs: saved.completed ? work.seconds * 1000 : saved.elapsedMs ?? 0,
        reviewed: !!saved.reviewedAt, awarded: saved.awarded ?? 0,
      };
    });
  }

  function collectReading(log, now, active) {
    if (log.anchor != null) log.elapsedMs += Math.min(4500, Math.max(0, now - log.anchor));
    log.anchor = active ? now : null;
  }

  function quests(record) {
    return browserMissions.map(({ steps, ...definition }) => {
      const saved = record.quests[definition.id];
      const step = saved?.step ?? 0;
      const current = steps[step];
      return {
        ...definition, ...(definition.id === 'q1' ? { works: gallery(saved), workBonusCap: 1 } : {}), step, stepMs: saved?.startedAt, attempts: saved?.attempts ?? 0, retry: true,
        state: !saved ? 'AVAILABLE' : saved.completedAt ? 'COMPLETED' : 'IN_PROGRESS',
        mediaMs: saved?.mediaMs ?? 0,
        current: current && Object.fromEntries(Object.entries(current).filter(([key]) => key !== 'answer')),
      };
    });
  }

  function prayer(record, now) {
    const p = record.prayer;
    const elapsedMs = (p?.elapsed ?? 0) + (p?.startedAt ? Math.max(0, now - p.startedAt) : 0);
    return {
      placeId: 'prayer', durationMs: prayerDuration, elapsedMs, background: true,
      state: p?.completedAt ? 'COMPLETED' : p?.startedAt ? 'IN_PROGRESS' : p ? 'PAUSED' : 'AVAILABLE',
    };
  }

  function summary(record, now) {
    const entries = quests(record);
    const completed = entries.filter(q => q.state === 'COMPLETED');
    const ledger = completed.map(q => ({ at: record.quests[q.id].completedAt, reason: q.title, base: q.base, bonus: 0 }));
    if (record.prayer?.completedAt) ledger.push({ at: record.prayer.completedAt, reason: '기도 미션', base: 1, bonus: 0 });
    for (const [index, work] of masterWorks.entries()) {
      const saved = savedWork(record.quests.q1, work, index);
      if (saved.awarded) ledger.push({ at: saved.reviewedAt, reason: work.title + ' 후기', base: 0, bonus: saved.awarded });
    }
    const base = ledger.reduce((sum, item) => sum + item.base, 0);
    const bonus = ledger.reduce((sum, item) => sum + item.bonus, 0);
    return {
      now, day: 1, policy, quests: entries, base, bonus, total: base + bonus,
      questCount: completed.length, prayerCount: record.prayer?.completedAt ? 1 : 0,
      prayerDays: record.prayer?.completedAt ? [1] : [], prayer: prayer(record, now),
      dawnCount: 0, attendance: [], corrections: [], nextReward: 0,
      ledger: ledger.sort((a, b) => b.at - a.at),
      inventory: completed.flatMap(q => q.items.map(id => ({
        id, name: gifts[id], slot: 'hand', equipped: record.equipped === id, public: false,
      }))),
      submissions: [
        ...Object.entries(record.notes).map(([questId, content]) => ({ questId, content })),
        ...masterWorks.flatMap((work, index) => {
          const content = savedWork(record.quests.q1, work, index).reviewText;
          return content ? [{ questId: 'q1', title: work.title + ' 후기', content }] : [];
        }),
      ],
    };
  }

  function world(record, now) {
    const room = entry(record).session;
    const places = sessionPlaces(room);
    const origin = places[0];
    const captures = record.captures ?? [];
    const animals = animalSites.flatMap(([placeId, type], slot) => {
      const place = places.find(spot => spot.id === placeId);
      const id = placeId + '-' + type;
      return !place || captures.includes(id) ? [] : [{
        id, type, cx: place.x, cz: place.z, born: 0, slot,
        range: 2.2, speed: 0.7, radius: 5,
      }];
    });
    return {
      now, lease: record.id, places,
      position: record.position ?? { x: origin.x, z: origin.z, rot: 0, seq: 0, anim: 0 },
      npcs: browserMissions.flatMap(q => (QUEST_CAST[q.id] ?? []).map((actor, index) => ({
        ...actor, id: q.id + '-' + index, quest: q.id, placeId: q.placeId, fixture: true,
      }))),
      peers: [], animals, density: [], online: 1, captureCount: captures.length,
      nickname: record.nickname, equipment: record.equipped ? [record.equipped] : [],
    };
  }

  async function request(action, body = {}) {
    const record = load();
    const now = Date.now();
    const session = entry(record);
    switch (action.split('?')[0]) {
      case 'demo': return { token: record.id };
      case 'me': return { user: session.user, sessions: [session.session] };
      case 'enter': return session;
      case 'missions': return summary(record, now);
      case 'profile':
        return { role: 'demo', sessionName: session.session.name, nickname: record.nickname, visits: record.visits, activeMs: 0 };
      case 'profile-save':
        record.nickname = body.nickname;
        break;
      case 'profile-visit':
        if (now - record.lastVisit < 30 * 60 * 1000) return {};
        record.lastVisit = now;
        record.visits++;
        break;
      case 'content-list':
        return { rows: browserReadings.map(({ body: _body, ...row }) => row) };
      case 'content-read': {
        const item = browserReadings.find(reading => reading.id === body.id);
        if (!item) throw Error('말씀 자료를 찾을 수 없습니다.');
        return { item };
      }
      case 'world-enter':
      case 'world-state': return world(record, now);
      case 'world-park': return {};
      case 'world-showcase-visit': {
        const snapshot = world(record, now);
        const destination = snapshot.places.find(place => place.id === body.placeId);
        if (!destination) throw Error('탐방할 장소를 확인해 주세요.');
        record.position = { ...snapshot.position, x: destination.x, z: destination.z, seq: snapshot.position.seq + 1 };
        save(record);
        return { position: record.position };
      }
      case 'world-move':
        if (![body.x, body.z, body.rot, body.seq].every(Number.isFinite)) throw Error('이동 위치를 확인해 주세요.');
        record.position = { x: body.x, z: body.z, rot: body.rot, seq: body.seq, anim: body.anim };
        save(record);
        return { position: record.position };
      case 'world-capture': {
        if (body.lease !== record.id) throw Error('탐방 화면을 다시 열어 주세요.');
        const snapshot = world(record, now);
        const animal = snapshot.animals.find(item => item.id === body.animalId);
        if (!animal) throw Error('이미 기록한 동물입니다.');
        const spot = animalPosition(animal, now);
        if (Math.hypot(spot.x - snapshot.position.x, spot.z - snapshot.position.z) > animal.radius) {
          throw Error('동물에게 가까이 가서 다시 시도해 주세요.');
        }
        record.captures = [...(record.captures ?? []), animal.id];
        save(record);
        return { captureCount: record.captures.length, effect: 'capture', chime: true };
      }
      case 'quest-media': {
        const definition = browserMissions.find(q => q.id === body.questId);
        const progress = record.quests[body.questId];
        const step = definition?.steps[progress?.step];
        if (!progress || body.version !== definition.version || body.step !== progress.step ||
            !step?.src || !Number.isFinite(body.positionMs)) throw Error('감상 자료를 다시 열어 주세요.');
        const position = Math.max(0, body.positionMs);
        const credit = progress.mediaMs ?? 0;
        if (body.op === 'start') {
          progress.mediaAnchor = now;
          progress.mediaPosition = position;
        } else if (progress.mediaAnchor != null) {
          const elapsed = Math.max(0, now - progress.mediaAnchor);
          const advanced = Math.max(0, position - progress.mediaPosition);
          progress.mediaMs = Math.min(step.seconds * 1000,
            credit + (advanced <= elapsed + 350 ? advanced : 0));
          progress.mediaAnchor = body.op === 'pause' ? null : now;
          progress.mediaPosition = position;
        }
        save(record);
        return { mediaMs: progress.mediaMs ?? 0 };
      }
      case 'quest-work-open':
      case 'quest-work-pulse':
      case 'quest-work-pause':
      case 'quest-work-finish':
      case 'quest-reply': {
        const operation = action.split('?')[0];
        const workId = operation === 'quest-reply' ? body.key?.replace(/^work\//, '') : body.workId;
        const index = masterWorks.findIndex(work => work.id === workId);
        if (body.questId !== 'q1' || body.version !== 1 || index < 0) throw Error('작품 팻말을 다시 선택해 주세요.');
        const work = masterWorks[index];
        const progress = record.quests.q1 ??= { step: 0, startedAt: now, attempts: 0 };
        progress.works ??= Object.fromEntries(masterWorks.map((entry, i) =>
          [entry.id, { elapsedMs: 0, ...savedWork(progress, entry, i) }]));
        const log = progress.works[work.id];

        if (operation === 'quest-reply') {
          if (!log.completed || !body.written) throw Error('감상한 작품의 후기를 먼저 작성해 주세요.');
          if (!log.reviewedAt) {
            log.reviewedAt = now;
            log.awarded = Object.values(progress.works).some(item => item.awarded) ? 0 : 1;
            if (body.consentToStore && typeof body.text === 'string') log.reviewText = body.text.slice(0, 1000);
          }
        } else if (!log.completed) {
          const minimum = work.seconds * 1000;
          if (operation === 'quest-work-open') {
            log.startedMs ??= now;
          } else if (log.startedMs != null) {
            collectReading(log, now, operation === 'quest-work-pulse');
            if (operation === 'quest-work-finish') {
              if (log.elapsedMs < minimum) throw Error('남은 감상 시간을 채워 주세요.');
              log.completed = true;
              progress.step = Object.values(progress.works).filter(item => item.completed).length;
              progress.startedAt = now;
            }
          }
        }
        save(record);
        return { elapsedMs: log.completed ? work.seconds * 1000 : log.elapsedMs, state: progress.completedAt ? 'COMPLETED' : 'IN_PROGRESS' };
      }
      case 'quest-start': {
        if (!browserMissions.some(q => q.id === body.questId)) throw Error('퀘스트를 확인해 주세요.');
        if (!record.quests[body.questId]) record.quests[body.questId] = { step: 0, startedAt: now, attempts: 0 };
        break;
      }
      case 'quest-step': {
        const definition = browserMissions.find(q => q.id === body.questId);
        const progress = record.quests[body.questId];
        if (!definition || !progress || body.version !== definition.version) throw Error('퀘스트를 다시 열어 주세요.');
        if (progress.completedAt) return { state: 'COMPLETED' };
        if (body.step !== progress.step) throw Error('다른 탭에서 진행되었습니다. 최신 미션을 확인해 주세요.');
        if (definition.id === 'q1' && progress.works && gallery(progress).some(work => !work.completed)) {
          throw Error('작품 팻말 두 편을 먼저 감상해 주세요.');
        }
        const step = definition.steps[progress.step];
        if (step.src && (progress.mediaMs ?? 0) < step.seconds * 1000) throw Error('남은 감상 시간을 채워 주세요.');
        if (!step.src && step.seconds && now - progress.startedAt < step.seconds * 1000) throw Error('활동 시간이 남아 있습니다.');
        if (step.answer && body.answers?.[0] !== step.answer) {
          progress.attempts++;
          save(record);
          return { correct: false, feedback: '다시 생각해 보고 답을 골라 주세요.' };
        }
        if (step.type === 'TEXT_SUBMISSION') {
          if (!body.written) throw Error('글을 먼저 작성해 주세요.');
          if (body.consentToStore && typeof body.text === 'string') record.notes[definition.id] = body.text.slice(0, step.maxLength);
        }
        progress.step++;
        progress.startedAt = now;
        progress.attempts = 0;
        progress.mediaMs = 0;
        progress.mediaAnchor = null;
        progress.mediaPosition = 0;
        if (progress.step === definition.steps.length) progress.completedAt = now;
        save(record);
        return { state: progress.completedAt ? 'COMPLETED' : 'IN_PROGRESS' };
      }
      case 'prayer-start':
        if (!record.prayer?.completedAt && !record.prayer?.startedAt) {
          record.prayer = { elapsed: record.prayer?.elapsed ?? 0, startedAt: now };
        }
        break;
      case 'prayer-pulse': return prayer(record, now);
      case 'prayer-pause':
        if (record.prayer?.startedAt && !record.prayer.completedAt) record.prayer = { elapsed: prayer(record, now).elapsedMs };
        break;
      case 'prayer-finish':
        if (prayer(record, now).elapsedMs < prayerDuration) throw Error('기도 시간이 남아 있습니다.');
        if (!record.prayer.completedAt) record.prayer = { elapsed: prayerDuration, completedAt: now };
        break;
      case 'mission-equip':
        if (!summary(record, now).inventory.some(item => item.id === body.itemId)) throw Error('획득한 장착품이 아닙니다.');
        record.equipped = body.equipped ? body.itemId : '';
        break;
      default: throw Error('브라우저 체험에서는 이 기능을 지원하지 않습니다.');
    }
    save(record);
    return {};
  }

  return request;
}
