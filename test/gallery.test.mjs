// 작품 게시판 서버(server/record.gs) 시험: Apps Script 환경을 흉내 내어 실제 서버 코드를 그대로 돌린다.
// 실행: node test/gallery.test.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';

const CLIENT_ID = 'test-client.apps.googleusercontent.com';

function makeSheet(name) {
  const rows = [];
  const sh = {
    name, rows,
    appendRow: r => { rows.push(r.slice()); },
    getLastRow: () => rows.length,
    deleteRow: i => { rows.splice(i - 1, 1); },
    setFrozenRows() {},
    getRange(r, c, nr = 1, nc = 1) {
      if (typeof r === 'string') return { setNumberFormat() {} };
      return {
        getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (rows[r - 1 + i] || [])[c - 1 + j] ?? '')),
        getValue: () => (rows[r - 1] || [])[c - 1] ?? '',
        setValues: v => v.forEach((row, i) => row.forEach((x, j) => { rows[r - 1 + i] = rows[r - 1 + i] || []; rows[r - 1 + i][c - 1 + j] = x; })),
        setValue: x => { rows[r - 1] = rows[r - 1] || []; rows[r - 1][c - 1] = x; },
        setFontWeight() { return this; }, setBackground() { return this; }, setNumberFormat() { return this; },
      };
    },
  };
  return sh;
}

function env() {
  const sheets = new Map();
  const ss = { getSheetByName: n => sheets.get(n) || null, insertSheet: n => { const s = makeSheet(n); sheets.set(n, s); return s; } };
  const cache = new Map(), props = new Map([['CLIENT_ID', CLIENT_ID]]);
  const drive = new Map(); let fid = 0;
  const folder = { getId: () => 'F1', createFile: b => { const id = 'D' + ++fid; drive.set(id, { ...b, trashed: false }); return { getId: () => id }; } };
  const ctx = {
    SpreadsheetApp: { getActive: () => ss },
    Session: { getScriptTimeZone: () => 'Asia/Seoul', getEffectiveUser: () => ({ getEmail: () => 'admin@test.kr' }) },
    Utilities: {
      formatDate: (d, tz, f) => { const iso = new Date(d.getTime() + 9 * 3600000).toISOString(); return f === 'yyyy-MM-dd' ? iso.slice(0, 10) : iso.slice(0, 13).replace(/\D/g, ''); },
      getUuid: () => crypto.randomUUID(),
      computeHmacSha256Signature: (msg, key) => [...crypto.createHmac('sha256', key).update(msg).digest()].map(b => (b > 127 ? b - 256 : b)),
      computeDigest: (_, s) => [...crypto.createHash('sha256').update(s).digest()].map(b => (b > 127 ? b - 256 : b)),
      DigestAlgorithm: { SHA_256: 'sha256' },
      // Apps Script 처럼 바이트는 -128~127 배열
      base64Decode: s => { if (!/^[A-Za-z0-9+/=]*$/.test(s)) throw new Error('bad base64'); return [...Buffer.from(s, 'base64')].map(b => (b > 127 ? b - 256 : b)); },
      base64Encode: bytes => Buffer.from(bytes.map(b => b & 255)).toString('base64'),
      newBlob: (bytes, mime, name) => ({ bytes, mime, name }),
    },
    DriveApp: {   // 가짜 Drive: 폴더 하나, 파일은 drive 맵에
      createFolder: () => folder, getFolderById: id => { if (id !== 'F1') throw new Error('no folder'); return folder; },
      getFileById: id => { const f = drive.get(id); if (!f) throw new Error('no file'); return { getBlob: () => ({ getBytes: () => f.bytes }), setTrashed: t => { f.trashed = t; } }; },
    },
    CacheService: { getScriptCache: () => ({ get: k => cache.get(k) ?? null, put: (k, v) => cache.set(k, v), remove: k => cache.delete(k) }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props.get(k) ?? null, setProperty: (k, v) => props.set(k, v) }) },
    UrlFetchApp: {
      fetch: url => {   // 가짜 구글 확인: id_token 이 'ok:<email>' 이면 유효
        const tok = decodeURIComponent(url.split('id_token=')[1]);
        const good = tok.startsWith('ok:');
        return { getResponseCode: () => (good ? 200 : 400),
          getContentText: () => JSON.stringify({ aud: CLIENT_ID, iss: 'accounts.google.com', email_verified: 'true', exp: String(Math.floor(Date.now() / 1000) + 3600), email: tok.slice(3), name: '선생님' }) };
      },
    },
    ContentService: { createTextOutput: s => ({ s, setMimeType() { return this; } }), MimeType: { JSON: 'json' } },
  };
  vm.createContext(ctx);
  const src = fs.readFileSync(new URL('../server/record.gs', import.meta.url), 'utf8');
  vm.runInContext(src + '\nthis.__call = (o) => doPost({ postData: { contents: JSON.stringify(o) } }).s;\nthis.__setup = setup;', ctx);
  ctx.__setup();
  return { call: o => JSON.parse(ctx.__call(o)), ss, sheets, drive, ctx };
}

const { call, sheets, drive } = env();
const T = { auth: 'ok:admin@test.kr' };
const ok = r => { assert.equal(r.ok, true, r.error); return r; };
const bad = (r, re) => { assert.equal(r.ok, false, '실패해야 함: ' + JSON.stringify(r)); if (re) assert.match(r.error, re); };

// 학생 셋: A·B 는 1반, C 는 2반
sheets.get('학생').rows.splice(1);          // 예시 학생 지우기
const students = {};
for (const [name, pin] of [['가온', '1111'], ['나래', '2222'], ['다솜', '3333']]) {
  const s = ok(call({ action: 'studentSignup', name, pin })).student;
  ok(call({ action: 'approve', ...T, id: s.id, ok: true }));
  const lg = ok(call({ action: 'studentLogin', name, pin }));
  students[name] = { studentId: lg.student.id, sid: lg.sid };
}
const st = sheets.get('학생').rows;
st[1][3] = '1반'; st[2][3] = '1반'; st[3][3] = '2반';
const A = students['가온'], B = students['나래'], C = students['다솜'];

// 올리기
const pAll = ok(call({ action: 'galleryPost', ...A, title: '달리기 게임', url: 'https://playentry.org/project/0123456789abcdef01234567', desc: '스페이스로 점프', vis: 'all' }));
const pClass = ok(call({ action: 'galleryPost', ...A, title: '반 친구용', url: 'https://scratch.mit.edu/projects/123456', vis: 'class' }));
const pMe = ok(call({ action: 'galleryPost', ...A, title: '연습 중', url: 'https://my-app.vercel.app/', vis: 'me' }));
assert.equal(pAll.status, '대기'); assert.equal(pMe.status, '개인');
bad(call({ action: 'galleryPost', ...A, title: '', url: 'https://x.kr', vis: 'all' }), /제목/);
bad(call({ action: 'galleryPost', ...A, title: '나쁜 주소', url: 'javascript:alert(1)', vis: 'all' }), /https/);
bad(call({ action: 'galleryPost', ...A, title: '범위', url: 'https://x.kr', vis: 'public' }), /공개 범위/);
bad(call({ action: 'galleryPost', studentId: A.studentId, sid: B.sid, title: '남의 이름', url: 'https://x.kr', vis: 'all' }), /로그인/);

// 승인 전: B 는 아무것도 못 본다, A 는 자기 것 3개, 선생님은 3개
const ids = l => l.items.map(i => i.id).sort();
assert.deepEqual(ids(ok(call({ action: 'galleryList', ...B }))), []);
assert.equal(ok(call({ action: 'galleryList', ...A })).items.length, 3);
const tl = ok(call({ action: 'galleryList', ...T }));
assert.equal(tl.teacher, true); assert.equal(tl.items.length, 3);
assert.equal(tl.items.find(i => i.id === pAll.id).kind, 'entry');
assert.equal(tl.items.find(i => i.id === pClass.id).kind, 'scratch');
assert.equal(tl.items.find(i => i.id === pMe.id).kind, 'web');

// 승인: 나만 보기는 승인 불가
ok(call({ action: 'galleryReview', ...T, id: pAll.id, decision: 'approve' }));
ok(call({ action: 'galleryReview', ...T, id: pClass.id, decision: 'approve' }));
bad(call({ action: 'galleryReview', ...T, id: pMe.id, decision: 'approve' }), /나만 보기/);
bad(call({ action: 'galleryReview', auth: 'nope', id: pAll.id, decision: 'approve' }), /구글/);
bad(call({ action: 'galleryReview', ...A, id: pAll.id, decision: 'approve' }));   // 학생은 승인 못 함

// 같은 반 B 는 all+class, 다른 반 C 는 all 만. 남의 '나만 보기'는 안 보인다.
assert.deepEqual(ids(ok(call({ action: 'galleryList', ...B }))), [pAll.id, pClass.id].sort());
assert.deepEqual(ids(ok(call({ action: 'galleryList', ...C }))), [pAll.id]);
assert.equal(ok(call({ action: 'galleryList', ...C })).items[0].mine, false);

// 좋아요: 남의 승인 작품만, 다시 누르면 꺼짐
let lk = ok(call({ action: 'galleryLike', ...B, id: pAll.id })); assert.deepEqual([lk.likes, lk.liked], [1, true]);
lk = ok(call({ action: 'galleryLike', ...C, id: pAll.id })); assert.equal(lk.likes, 2);
lk = ok(call({ action: 'galleryLike', ...B, id: pAll.id })); assert.deepEqual([lk.likes, lk.liked], [1, false]);
bad(call({ action: 'galleryLike', ...A, id: pAll.id }), /좋아요/);            // 내 작품
bad(call({ action: 'galleryLike', ...C, id: pClass.id }), /좋아요/);          // 다른 반 작품
bad(call({ action: 'galleryLike', ...B, id: pMe.id }), /좋아요/);             // 남의 나만 보기

// 고치기: 승인된 작품의 제목을 바꾸면 다시 대기 → 남에게서 사라짐
assert.equal(ok(call({ action: 'galleryEdit', ...A, id: pAll.id, title: '달리기 게임 2' })).status, '대기');
assert.deepEqual(ids(ok(call({ action: 'galleryList', ...C }))), []);
// 범위만 class→… : 승인된 class 를 all 로 넓히면 대기, all 을 class 로 좁히면 그대로
ok(call({ action: 'galleryReview', ...T, id: pAll.id, decision: 'approve' }));
assert.equal(ok(call({ action: 'galleryEdit', ...A, id: pAll.id, vis: 'class' })).status, '승인');
assert.equal(ok(call({ action: 'galleryEdit', ...A, id: pClass.id, vis: 'all' })).status, '대기');
// 나만 보기로 바꾸면 개인, 다시 넓히면 대기
assert.equal(ok(call({ action: 'galleryEdit', ...A, id: pAll.id, vis: 'me' })).status, '개인');
assert.equal(ok(call({ action: 'galleryEdit', ...A, id: pAll.id, vis: 'all' })).status, '대기');
// 남의 작품은 못 고친다, 숨김은 유지된다
bad(call({ action: 'galleryEdit', ...B, id: pAll.id, title: '해킹' }), /내 작품/);
ok(call({ action: 'galleryReview', ...T, id: pAll.id, decision: 'hide' }));
assert.equal(ok(call({ action: 'galleryEdit', ...A, id: pAll.id, desc: '고쳤어요' })).status, '숨김');
// 지우기
ok(call({ action: 'galleryEdit', ...A, id: pMe.id, remove: true }));
assert.equal(ok(call({ action: 'galleryList', ...A })).items.length, 2);
ok(call({ action: 'galleryReview', ...T, id: pClass.id, decision: 'delete' }));
assert.equal(ok(call({ action: 'galleryList', ...T })).items.length, 1);
// 선생님 글: 승인 없이 바로 보이고, '우리 반만'은 고른 반에만, '나만 보기'는 학생에게 안 보인다
const tAll = ok(call({ action: 'galleryPost', ...T, title: '선생님 예시', url: 'https://playentry.org/project/aaaaaaaaaaaaaaaaaaaaaaaa', vis: 'all' }));
const tCls = ok(call({ action: 'galleryPost', ...T, title: '2반 과제 예시', url: 'https://scratch.mit.edu/projects/42', vis: 'class', group: '2반' }));
const tMe = ok(call({ action: 'galleryPost', ...T, title: '준비 중', url: 'https://t.example.kr/', vis: 'me' }));
assert.deepEqual([tAll.status, tCls.status, tMe.status], ['승인', '승인', '개인']);
bad(call({ action: 'galleryPost', ...T, title: '반 없음', url: 'https://x.kr', vis: 'class' }), /반을 골라/);
bad(call({ action: 'galleryPost', auth: 'nope', title: '가짜', url: 'https://x.kr', vis: 'all' }), /구글/);
assert.deepEqual(ids(ok(call({ action: 'galleryList', ...B }))), [tAll.id].sort());
assert.deepEqual(ids(ok(call({ action: 'galleryList', ...C }))), [tAll.id, tCls.id].sort());
assert.equal(ok(call({ action: 'galleryList', ...C })).items.find(i => i.id === tCls.id).name, '선생님');
const tl2 = ok(call({ action: 'galleryList', ...T }));
assert.deepEqual(tl2.groups, ['1반', '2반']);
assert.deepEqual(tl2.items.filter(i => i.mine).map(i => i.id).sort(), [tAll.id, tCls.id, tMe.id].sort());
// 선생님이 반을 1반으로 바꾸면 C 에게서 사라지고 B 에게 보인다. 나만 보기에서 넓혀도 바로 승인.
assert.equal(ok(call({ action: 'galleryEdit', ...T, id: tCls.id, group: '1반' })).status, '승인');
assert.ok(ids(ok(call({ action: 'galleryList', ...B }))).includes(tCls.id));
assert.ok(!ids(ok(call({ action: 'galleryList', ...C }))).includes(tCls.id));
assert.equal(ok(call({ action: 'galleryEdit', ...T, id: tMe.id, vis: 'all' })).status, '승인');
bad(call({ action: 'galleryEdit', ...T, id: pAll.id, title: '남의 것' }), /내 작품/);   // 학생 작품은 승인·숨김·지우기로만
bad(call({ action: 'galleryEdit', ...A, id: tAll.id, remove: true }), /내 작품/);
ok(call({ action: 'galleryLike', ...B, id: tAll.id }));
ok(call({ action: 'galleryEdit', ...T, id: tAll.id, remove: true }));
// 파일 작품: zip·html·ent·sb3 만, 앞머리 확인, 볼 수 있는 사람만 받기, 지우면 휴지통
const b64 = buf => Buffer.from(buf).toString('base64');
const sb3 = Buffer.concat([Buffer.from('PK\x03\x04'), Buffer.alloc(100, 7)]);
const fSb3 = ok(call({ action: 'galleryPost', ...B, title: '스크래치 파일', vis: 'class', file: { name: '../../고양이.sb3', data: b64(sb3) } }));
const fHtml = ok(call({ action: 'galleryPost', ...B, title: '내 웹앱', vis: 'me', file: { name: 'app.html', data: b64('<h1>hi</h1>') } }));
ok(call({ action: 'galleryPost', ...C, title: '엔트리 파일', vis: 'all', file: { name: 'game.ent', data: b64(Buffer.from([0x1f, 0x8b, 8, 0, 1, 2])) } }));
bad(call({ action: 'galleryPost', ...B, title: '가짜 ent', vis: 'all', file: { name: 'x.ent', data: b64('not gzip') } }), /맞지 않는/);
bad(call({ action: 'galleryPost', ...B, title: 'exe', vis: 'all', file: { name: 'x.exe', data: b64('MZ') } }), /zip · html/);
bad(call({ action: 'galleryPost', ...B, title: '큰 파일', vis: 'all', file: { name: 'big.html', data: b64(Buffer.alloc(10 * 1048576 + 1, 65)) } }), /10MB/);
bad(call({ action: 'galleryPost', ...B, title: '빈 것', vis: 'all' }), /파일을 골라/);
const bl = ok(call({ action: 'galleryList', ...B })).items;
const sItem = bl.find(i => i.id === fSb3.id);
assert.deepEqual([sItem.kind, sItem.url, sItem.file.name, sItem.file.ext, sItem.file.size], ['scratch', '', '.._.._고양이.sb3', 'sb3', sb3.length]);
assert.equal(sItem.file.id, undefined);                                  // Drive ID 는 보내지 않는다
assert.equal(bl.find(i => i.id === fHtml.id).kind, 'html');
const got = ok(call({ action: 'galleryFile', ...B, id: fHtml.id }));
assert.deepEqual([got.name, got.mime, Buffer.from(got.data, 'base64').toString()], ['app.html', 'text/html', '<h1>hi</h1>']);
bad(call({ action: 'galleryFile', ...A, id: fHtml.id }), /열 수 없/);    // 남의 나만 보기
bad(call({ action: 'galleryFile', ...A, id: fSb3.id }), /열 수 없/);     // 승인 전
ok(call({ action: 'galleryReview', ...T, id: fSb3.id, decision: 'approve' }));
assert.equal(Buffer.from(ok(call({ action: 'galleryFile', ...A, id: fSb3.id })).data, 'base64').length, sb3.length);   // 같은 반 1반
bad(call({ action: 'galleryFile', ...C, id: fSb3.id }), /열 수 없/);     // 2반
ok(call({ action: 'galleryFile', ...T, id: fHtml.id }));                 // 선생님은 모두
const tFile = ok(call({ action: 'galleryPost', ...T, title: '예시 zip', vis: 'all', file: { name: 'site.zip', data: b64(sb3) } }));
assert.equal(tFile.status, '승인');
ok(call({ action: 'galleryEdit', ...B, id: fHtml.id, remove: true }));
ok(call({ action: 'galleryReview', ...T, id: fSb3.id, decision: 'delete' }));
assert.deepEqual([...drive.values()].map(f => f.trashed), [true, true, false, false]);
// 한 사람 50MB: 9.9MB 다섯 개는 되고 여섯 번째는 막힌다
const big = b64(Buffer.alloc(9.9 * 1048576, 65));
for (let i = 0; i < 5; i++) ok(call({ action: 'galleryPost', ...A, title: '큰 ' + i, vis: 'me', file: { name: i + '.html', data: big } }));
bad(call({ action: 'galleryPost', ...A, title: '넘침', vis: 'me', file: { name: 'z.html', data: big } }), /50MB/);
// 기존 기능은 그대로
ok(call({ action: 'save', ...A, workbook: 'w1', title: '시험', state: { a: 1 }, progress: { done: 1, total: 2 } }));
assert.deepEqual(ok(call({ action: 'load', ...A, workbook: 'w1' })).state, { a: 1 });
// 비로그인 공개 갤러리: 승인된 all만 보이며 학생 식별 정보와 원본 파일명은 보내지 않는다.
const publicStudent = ok(call({ action: 'galleryPost', ...B, title: '공개 게임', vis: 'all', url: 'https://scratch.mit.edu/projects/123' }));
const pendingPublic = ok(call({ action: 'galleryPost', ...B, title: '아직 대기', vis: 'all', url: 'https://example.com/' }));
ok(call({ action: 'galleryReview', ...T, id: publicStudent.id, decision: 'approve' }));
const publicItems = ok(call({ action: 'galleryPublicList' })).items;
assert.ok(publicItems.some(it => it.id === publicStudent.id));
assert.ok(publicItems.some(it => it.id === tFile.id));
assert.ok(!publicItems.some(it => [pendingPublic.id, pAll.id, tCls.id].includes(it.id)));
for (const it of publicItems) {
  assert.deepEqual(Object.keys(it).sort(), ['at', 'desc', 'file', 'id', 'kind', 'process', 'title', 'url']);
  if (it.file) assert.deepEqual(Object.keys(it.file).sort(), ['ext', 'size']);
}
const publicFile = ok(call({ action: 'galleryPublicFile', id: tFile.id }));
assert.equal(publicFile.name, 'codemaru-work.zip');
assert.equal(Buffer.from(publicFile.data, 'base64').length, sb3.length);
bad(call({ action: 'galleryPublicFile', id: 'missing' }), /열 수 없/);
bad(call({ action: 'galleryPublicFile', id: pendingPublic.id }), /열 수 없/);
ok(call({ action: 'galleryEdit', ...T, id: tFile.id, vis: 'class', group: '1반' }));
bad(call({ action: 'galleryPublicFile', id: tFile.id }), /열 수 없/);
ok(call({ action: 'galleryEdit', ...T, id: tFile.id, vis: 'me' }));
bad(call({ action: 'galleryPublicFile', id: tFile.id }), /열 수 없/);
ok(call({ action: 'galleryEdit', ...T, id: tFile.id, vis: 'all' }));
ok(call({ action: 'galleryReview', ...T, id: tFile.id, decision: 'hide' }));
bad(call({ action: 'galleryPublicFile', id: tFile.id }), /열 수 없/);
assert.ok(!ok(call({ action: 'galleryPublicList' })).items.some(it => it.id === tFile.id));
bad(call({ action: 'galleryList' }), /로그인/);
bad(call({ action: 'galleryLike', id: publicStudent.id }), /로그인/);
console.log('작품 게시판 서버 시험 통과 (비로그인 공개 조회·파일·공개 범위 포함)');

// Parkour: existing moderation plus exact dimensions, per-viewer daily counts and daily save points.
const pe=env(), pc=o=>pe.call(o), teacher={auth:'ok:admin@test.kr'};
const learners=[];
for(const [name,pin] of [['맵작가','4321'],['플레이어','4322']]){
 const s=ok(pc({action:'studentSignup',name,pin})).student;
 ok(pc({action:'approve',...teacher,id:s.id,ok:true}));
 const login=ok(pc({action:'studentLogin',name,pin}));learners.push({studentId:login.student.id,sid:login.sid});
}
const [maker,player]=learners;
pe.ctx.__now=Date.now();
vm.runInContext('const RealDate=Date;Date=class extends RealDate{constructor(...args){super(...(args.length?args:[__now]));}static now(){return __now;}};',pe.ctx);
const today=()=>new Date(pe.ctx.__now+9*3600000).toISOString().slice(0,10);
const mr=Array(15).fill('.'.repeat(24));mr[14]='#'.repeat(24);mr[13]='.SG'+'.'.repeat(21);mr[9]='CFMVILEAXY'+'.'.repeat(14);
const map={version:1,completed:true,rows:mr};
bad(pc({action:'galleryPost',...maker,title:'미완주',vis:'all',map:{...map,completed:false}}),/완주/);
const shared=ok(pc({action:'galleryPost',...maker,title:'파쿠르 테스트',vis:'all',map}));assert.equal(shared.status,'대기');
bad(pc({action:'parkourPlay',...player,id:shared.id}),/열 수 없/);
ok(pc({action:'galleryReview',...teacher,id:shared.id,decision:'approve'}));
assert.equal(ok(pc({action:'parkourPlay',...maker,id:shared.id})).views,0);
assert.equal(ok(pc({action:'parkourPlay',...player,id:shared.id})).views,1);
assert.equal(ok(pc({action:'parkourPlay',...player,id:shared.id})).views,1);
assert.equal(ok(pc({action:'parkourPlay',...teacher,id:shared.id})).views,1);
const preview=ok(pc({action:'galleryList',...player})).items.find(x=>x.id===shared.id);assert.deepEqual(preview.map,mr);assert.equal(preview.views,1);
const pub=ok(pc({action:'galleryPublicList'})).items.find(x=>x.id===shared.id);assert.deepEqual(pub.map,mr);assert(!('studentId' in pub));assert(!('ids' in pub));
assert.equal(ok(pc({action:'parkourSave',...maker,title:'첫 맵',day:today(),map})).awarded,true);
assert.equal(ok(pc({action:'parkourSave',...maker,title:'같은 날 다른 맵',day:today(),map})).awarded,false);
assert.equal(ok(pc({action:'parkourSave',...maker,title:'반복',day:today(),map})).points,200);
bad(pc({action:'parkourSave',...teacher,day:today(),map}),/로그인|기기|학생/);
bad(pc({action:'parkourSave',...maker,day:'1999-01-01',map}),/날짜/);
bad(pc({action:'pointsAward',...maker,kind:'parkour',key:today()}),/지급할 수 없는/);
pe.ctx.__now+=86400000;
assert.equal(ok(pc({action:'parkourPlay',...player,id:shared.id})).views,2);
assert.equal(ok(pc({action:'parkourSave',...maker,title:'다음 날',day:today(),map})).awarded,true);
assert.equal(ok(pc({action:'parkourSave',...maker,title:'다음 날 반복',day:today(),map})).points,300);
pe.ctx.__now-=86400000; // restore the fixture Google token's valid hour before teacher moderation
ok(pc({action:'galleryReview',...teacher,id:shared.id,decision:'hide'}));
bad(pc({action:'parkourPlay',...player,id:shared.id}),/열 수 없/);
console.log('파쿠르 공유/썸네일/승인/학생별 일일 조회수/하루100점/다음날 초기화/일반 포인트 우회 차단 통과');

// Process notes are student-authored, bounded, preserved by unrelated edits, and reviewed again when public text changes.
const qe=env(), qc=qe.call;
const qs=ok(qc({action:'studentSignup',name:'탐구 학생',pin:'8888'})).student;
ok(qc({action:'approve',...T,id:qs.id,ok:true}));const ql=ok(qc({action:'studentLogin',name:'탐구 학생',pin:'8888'})),qa={studentId:qs.id,sid:ql.sid};
const process={usage:'방향키로 움직이고 스페이스로 점프해요.',question:'속도를 바꾸면 어떻게 될까?',improvement:'속도를 줄이고 다시 시험했다.',explanation:'점수가 올라가는 조건',next:'난이도 선택 추가'};
const qp=ok(qc({action:'galleryPost',...qa,title:'탐구 작품',url:'https://example.test/work',vis:'all',process}));
assert.deepEqual(ok(qc({action:'galleryList',...qa})).items[0].process,process);
assert(!ok(qc({action:'galleryPublicList'})).items.some(w=>w.id===qp.id));
ok(qc({action:'galleryReview',...T,id:qp.id,decision:'approve'}));
assert.deepEqual(ok(qc({action:'galleryPublicList'})).items[0].process,process);
ok(qc({action:'galleryEdit',...qa,id:qp.id,title:'다른 제목'}));assert.deepEqual(ok(qc({action:'galleryList',...qa})).items[0].process,process);
ok(qc({action:'galleryReview',...T,id:qp.id,decision:'approve'}));
assert.equal(ok(qc({action:'galleryEdit',...qa,id:qp.id,process:{...process,next:'친구 의견을 받아 수정'}})).status,'대기');
assert.equal(ok(qc({action:'galleryPublicList'})).items.length,0);
bad(qc({action:'galleryEdit',...qa,id:qp.id,process:{question:'가'.repeat(201)}}),/200자/);
assert.equal(ok(qc({action:'galleryList',...qa})).items[0].process.next,'친구 의견을 받아 수정');
ok(qc({action:'galleryEdit',...qa,id:qp.id,vis:'me'}));ok(qc({action:'galleryEdit',...qa,id:qp.id,process:{}}));assert.deepEqual(ok(qc({action:'galleryList',...qa})).items[0].process,{});
console.log('탐구 기록 저장/보존/공개 승인/수정 재승인/길이 제한/빈 기록 통과');

// 작품 보상: 등록은 0, 승인 작품마다 100, 재승인/재시도는 0. 실제 기록은 쓰지 않는다.
const reward=env(), rc=reward.call, rt={auth:'ok:admin@test.kr'};
const rs=ok(rc({action:'studentSignup',name:'보상테스트',pin:'9191'})).student;
ok(rc({action:'approve',...rt,id:rs.id,ok:true}));
const rl=ok(rc({action:'studentLogin',name:'보상테스트',pin:'9191'})), ra={studentId:rs.id,sid:rl.sid};
reward.ctx.PropertiesService.getScriptProperties().setProperty('report-profile:'+rs.id,JSON.stringify({grade:'중2'}));
const balance=()=>ok(rc({action:'pointsBalance',...ra})).points;
const post=(title,vis='all',desc='')=>ok(rc({action:'galleryPost',...ra,title,vis,desc,url:'https://example.com/'}));
const review=(id,decision='approve')=>ok(rc({action:'galleryReview',...rt,id,decision}));
const rw=post('첫 작품');assert.equal(balance(),0);
bad(rc({action:'galleryReview',...ra,id:rw.id,decision:'approve'}));assert.equal(balance(),0);
assert.equal(review(rw.id).amount,100);assert.equal(balance(),100);
assert.equal(review(rw.id).awarded,false);assert.equal(balance(),100);
review(rw.id,'hide');assert.equal(review(rw.id).awarded,false);assert.equal(balance(),100);
ok(rc({action:'galleryEdit',...ra,id:rw.id,title:'고친 작품'}));assert.equal(review(rw.id).awarded,false);assert.equal(balance(),100);
const rw2=post('두 번째 작품','class');assert.equal(balance(),100);assert.equal(review(rw2.id).amount,100);assert.equal(balance(),200);
const privateWork=post('개인 작품','me');bad(rc({action:'galleryReview',...rt,id:privateWork.id,decision:'approve'}));assert.equal(balance(),200);
ok(rc({action:'galleryEdit',...ra,id:privateWork.id,vis:'all'}));review(privateWork.id);assert.equal(balance(),300);
const lab1=post('연구소 작품','all','[연구소:game-01] 기획');
assert.equal(ok(rc({action:'pointsAward',...ra,kind:'gallery',key:'lab:game-01'})).awarded,false);assert.equal(balance(),300);
review(lab1.id);assert.equal(balance(),400);
assert.equal(ok(rc({action:'pointsAward',...ra,kind:'gallery',key:'lab:game-01'})).awarded,false);assert.equal(balance(),400);
const lab2=post('같은 연구소 새 작품','all','[연구소:game-01] 새 기획');review(lab2.id);assert.equal(balance(),500);
const oldLab=post('옛 연구소 작품','all','[연구소:game-02] 예전 제출');
reward.sheets.get('포인트 내역').appendRow([rs.id,new Date(Date.now()+10),'gallery','lab:game-02',100,'예전 제출 보상','자동']);
assert.equal(review(oldLab.id).awarded,false);assert.equal(balance(),600);
const teacherWork=ok(rc({action:'galleryPost',...rt,title:'선생님 예시',vis:'all',url:'https://example.com/'}));assert.equal(review(teacherWork.id).awarded,false);assert.equal(balance(),600);
const retry=post('장부 오류 후 재시도'), ledger=reward.sheets.get('포인트 내역'), append=ledger.appendRow;let fail=true;
ledger.appendRow=r=>{if(fail){fail=false;throw Error('테스트 장부 오류');}append(r);};
bad(rc({action:'galleryReview',...rt,id:retry.id,decision:'approve'}));assert.equal(balance(),600);
assert.equal(ok(rc({action:'galleryList',...ra})).items.find(i=>i.id===retry.id).status,'대기');
review(retry.id);review(retry.id);assert.equal(balance(),700);
console.log('작품 등록 0/최초 승인 100/새 작품별 지급/재승인·옛 연구소 중복 방지/장부 오류 재시도 통과');

pe.ctx.PropertiesService.getScriptProperties().setProperty('report-profile:'+maker.studentId,JSON.stringify({grade:'중1'}));
pe.ctx.__now+=2*86400000;
const middleMap=ok(pc({action:'parkourSave',...maker,title:'중학생 맵 기록',day:today(),map}));assert.equal(middleMap.awarded,false);assert.equal(middleMap.points,300);
console.log('중학생 파쿠르 활동 저장 유지/포인트 제외 및 작품 승인 보상 유지 통과');
