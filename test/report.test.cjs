// 학부모 월간 리포트 서버(record.gs reportSave·parentReport·이메일) 시험: node test/report.test.cjs
const fs = require('fs'), vm = require('vm'), assert = require('assert'), crypto = require('crypto');
const src = fs.readFileSync(__dirname + '/../server/record.gs', 'utf8');
const sent = [], props = {};
const tabs = { students: [['1', '김하루', '0123', '토요', '', ''], ['2', '이대기', '1111', '', '', '대기']], workbooks: [], points: [], reports: [], parents: [] };
const D = (y, m, d) => new Date(Date.UTC(y, m - 1, d, 3));
tabs.workbooks.push(['1', '김하루', 'done:entry/race/', '달리기 시합', 'entry/race/', 1, 1, D(2026, 11, 2), D(2026, 11, 3), '', '{"secret":"x"}']);
tabs.workbooks.push(['1', '김하루', 'done:entry/old/', '지난달', 'entry/old/', 1, 1, D(2026, 10, 2), D(2026, 10, 3), '', '{}']);
tabs.workbooks.push(['2', '이대기', 'done:entry/race/', '달리기 시합', 'entry/race/', 1, 1, D(2026, 11, 2), D(2026, 11, 3), '', '{}']);
tabs.points.push(['1', D(2026, 11, 3), 'lesson', 'entry/race/', 50, '', '자동'], ['1', D(2026, 10, 3), 'lesson', 'x', 30, '', '자동']);
const ctx = vm.createContext({
  console, Date, JSON, Number, String, Array, Object, Error, Math, encodeURIComponent,
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || '', setProperty: (k, v) => { props[k] = v; } }) },
  Utilities: {
    getUuid: () => crypto.randomUUID(),
    computeHmacSha256Signature: (v, k) => [...crypto.createHmac('sha256', k).update(v).digest()].map(b => (b > 127 ? b - 256 : b)),
    formatDate: (d, tz, f) => d.toISOString().slice(0, f === 'yyyy-MM-dd' ? 10 : 7)
  },
  Session: { getScriptTimeZone: () => 'Asia/Seoul' },
  MailApp: { sendEmail: m => sent.push(m) },
  SpreadsheetApp: {}, ContentService: {}, LockService: {}, ScriptApp: {}
});
vm.runInContext(src + `
  rows_ = k => TABS.tabs[k] || [];
  sheet_ = k => ({ appendRow: r => TABS.tabs[k].push(r.map(v => typeof v === 'string' && v[0] === "'" ? v.slice(1) : v)),
                   getRange: (row, col, n, w) => ({ setValues: vals => { TABS.tabs[k][row - 2] = vals[0].map(v => typeof v === 'string' && v[0] === "'" ? v.slice(1) : v); } }) });
  withLock_ = fn => fn();
  teacher_ = a => { if (a !== 'teacher') throw new Error('권한'); return { email: 't@example.test' }; };
`, Object.assign(ctx, { TABS: { tabs } }));
const run = x => vm.runInContext(x, ctx);
tabs.gallery=[
 ['work1','1','김하루','','웹 작품','https://example.test/work','web','직접 만든 웹 작품','me','개인','[]',D(2026,11,4),D(2026,12,1),'','',''],
 ['work2','1','김하루','','파일 작품','','html','파일로 만든 작품','class','대기','[]',D(2026,11,5),D(2026,11,5),'PRIVATE_DRIVE_FILE','private.html',50],
 ['hidden','1','김하루','','숨긴 작품','https://example.test/hidden','web','','all','숨김','[]',D(2026,11,6)],
 ['other','2','다른 학생','','다른 학생 작품','https://example.test/other','web','','all','승인','[]',D(2026,11,6)],
 ['old','1','김하루','','지난달 작품','https://example.test/old','web','','all','승인','[]',D(2026,10,6)],
 ['future','1','김하루','','다음달 작품','https://example.test/future','web','','all','승인','[]',D(2026,12,6)]
];
tabs.gallery.push(tabs.gallery[0]);
const monthWorks=run(`reportWorks_('1','2026-11')`);assert.equal(monthWorks.length,2);assert.equal(monthWorks[0].title,'웹 작품');assert.equal(monthWorks[1].file,true);assert(!JSON.stringify(monthWorks).includes('PRIVATE_DRIVE_FILE'));assert(!JSON.stringify(monthWorks).includes('private.html'));

// 1) 선생님만 저장할 수 있고, 같은 달은 덮어쓴다
assert.throws(() => run(`ACTIONS_.reportSave({auth:'student',studentId:'1',month:'2026-11',comment:'x'})`));
const out = run(`ACTIONS_.reportSave({auth:'teacher',studentId:'1',month:'2026-11',plan:'리스트',comment:'잘했어요'})`);
run(`ACTIONS_.reportSave({auth:'teacher',studentId:'1',month:'2026-11',plan:'리스트 마무리',comment:'정말 잘했어요'})`);
assert.equal(tabs.reports.length, 1); assert.equal(tabs.reports[0][3], '정말 잘했어요');
assert.throws(() => run(`ACTIONS_.reportSave({auth:'teacher',studentId:'1',month:'2026-13',comment:'x'})`), /달 형식/);
assert.throws(() => run(`ACTIONS_.reportSave({auth:'teacher',studentId:'2',month:'2026-11',comment:'x'})`), /승인/);

// 2) 링크 열쇠가 맞을 때만 그 학생의 그 달 기록만 받는다 (기록 내용 JSON·PIN 없음)
const q = new URL(out.link).searchParams;
assert.throws(() => run(`ACTIONS_.reportList({auth:'student',studentId:'1'})`), /권한/);
const savedList=run(`ACTIONS_.reportList({auth:'teacher',studentId:'1'})`);
assert.equal(savedList.reports.length,1);assert.equal(savedList.reports[0].month,'2026-11');assert.equal(savedList.reports[0].link,out.link);
assert.equal(tabs.reports.length,1);assert.equal(sent.length,0);
assert.equal(q.get('s'), '1'); assert.equal(q.get('m'), '2026-11');
const rep = run(`ACTIONS_.parentReport({s:'1',t:'${q.get('t')}',m:'2026-11'})`);
assert.equal(rep.student.name, '김하루'); assert.equal(rep.student.points, 80);
assert.equal(rep.workbooks.length, 1); assert.equal(rep.pointHistory.length, 1);
assert.equal(rep.report.comment, '정말 잘했어요');
assert.ok(!JSON.stringify(rep).includes('secret') && !JSON.stringify(rep).includes('0123'));
assert.throws(() => run(`ACTIONS_.parentReport({s:'1',t:'${'0'.repeat(32)}',m:'2026-11'})`), /링크/);
assert.throws(() => run(`ACTIONS_.parentReport({s:'2',t:'${q.get('t')}',m:'2026-11'})`), /링크/);   // 다른 학생 번호로 바꿔도 안 된다

// 3) 이메일은 학부모 탭에 수신 동의(Y)가 있을 때만
assert.equal(run(`ACTIONS_.reportSave({auth:'teacher',studentId:'1',month:'2026-11',comment:'a',email:true})`).sent, 0);
tabs.parents.push(['1', '김하루', 'mom@example.test', 'Y', ''], ['1', '김하루', 'dad@example.test', '', '']);
assert.equal(run(`ACTIONS_.reportSave({auth:'teacher',studentId:'1',month:'2026-11',comment:'<b>칭찬</b>',email:true})`).sent, 1);
assert.equal(sent.length, 1); assert.equal(sent[0].to, 'mom@example.test');
assert.ok(sent[0].htmlBody.includes('&lt;b&gt;칭찬') && sent[0].htmlBody.includes('parent.html?s=1'));

// 5) 사진: JPEG 만, 4장까지, 바꾸면 전 사진은 휴지통, 안 보내면 그대로, 학부모 리포트·이메일에 들어간다
const files = {}, trashed = []; let fileN = 0;
ctx.DriveApp = {
  getFolderById: () => { throw new Error('없음'); },
  createFolder: () => ({ getId: () => 'folder1', createFile: blob => { const id = 'file' + String(++fileN).padStart(8, '0'); files[id] = blob; return { getId: () => id }; } }),
  getFileById: id => ({ getBlob: () => Object.assign({}, files[id], { getBytes: () => files[id].bytes, setName() { return this; } }), setTrashed: () => trashed.push(id) })
};
ctx.Utilities.base64Decode = s => [...Buffer.from(s, 'base64')].map(b => (b > 127 ? b - 256 : b));
ctx.Utilities.base64Encode = bytes => Buffer.from(bytes.map(b => b & 255)).toString('base64');
ctx.Utilities.newBlob = (bytes, mime, name) => ({ bytes, mime, name });
const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString('base64'), png = Buffer.from([0x89, 0x50, 0x4e, 0x47]).toString('base64');
const save = photos => run(`ACTIONS_.reportSave({auth:'teacher',studentId:'1',month:'2026-11',comment:'사진 달',photos:${JSON.stringify(photos)}})`);
assert.throws(() => save([png]), /JPEG/);
assert.throws(() => save(Array(9).fill(jpg)), /8장/);
save(['data:image/jpeg;base64,' + jpg, jpg]);
const photoRow = () => tabs.reports.filter(r => r[0] === '1' && r[1] === '2026-11').pop();
assert.equal(JSON.parse(photoRow()[6]).length, 2);
run(`ACTIONS_.reportSave({auth:'teacher',studentId:'1',month:'2026-11',comment:'글만 고침'})`);
assert.equal(JSON.parse(photoRow()[6]).length, 2);          // 사진을 안 보내면 그대로
const rep2 = run(`ACTIONS_.parentReport({s:'1',t:'${q.get('t')}',m:'2026-11'})`);
assert.equal(rep2.report.photos.length, 2); assert.ok(rep2.report.photos[0].startsWith('data:image/jpeg;base64,/9j/'));
const before = sent.length;
run(`ACTIONS_.reportSave({auth:'teacher',studentId:'1',month:'2026-11',comment:'메일',email:true})`);
assert.equal(Object.keys(sent[before].inlineImages).length, 2); assert.ok(sent[before].htmlBody.includes('cid:p0'));
save([jpg]);
assert.equal(trashed.length, 2); assert.equal(JSON.parse(photoRow()[6]).length, 1);
save([]);
assert.equal(photoRow()[6], ''); assert.equal(trashed.length, 3);

// Only saved months since November 2026 can be read; a nonexistent month never borrows another month's data.
const current=run(`thisMonth_()`);
const available=run(`ACTIONS_.parentReport({s:'1',t:'${q.get('t')}',m:'2026-11'})`);
assert.deepEqual(Array.from(available.availableMonths),['2026-11']);
const missing=run(`ACTIONS_.parentReport({s:'1',t:'${q.get('t')}',m:'2026-12'})`);
assert.equal(missing.unavailable,true);assert.equal(missing.student,undefined);assert.equal(missing.workbooks,undefined);
assert.equal(run(`ACTIONS_.parentReport({s:'1',t:'${q.get('t')}'})`).month,'2026-11');
assert.equal(run(`ACTIONS_.parentReport({s:'1',t:'${q.get('t')}',m:'2026-10'})`).unavailable,true);
assert.throws(()=>run(`ACTIONS_.reportSave({auth:'teacher',studentId:'1',month:'2026-10',comment:'old'})`),/11월/);
if(current>='2026-12'){
 run(`ACTIONS_.reportSave({auth:'teacher',studentId:'1',month:'2026-12',comment:'12월만'})`);
 const december=run(`ACTIONS_.parentReport({s:'1',t:'${q.get('t')}',m:'2026-12'})`);
 assert.equal(december.month,'2026-12');assert.equal(december.report.comment,'12월만');assert(december.workbooks.every(w=>new Date(w.updatedAt).toISOString().slice(0,7)==='2026-12'));
 assert.equal(run(`ACTIONS_.parentReport({s:'1',t:'${q.get('t')}'})`).month,'2026-12');
}
// Typing summaries use this student's selected month; an inaccurate fast run never replaces the qualified best.
const typingState={runs:[{d:'2026-11-05',m:'단어',l:'ko',s:145,a:93},{d:'2026-11-06',m:'단어',l:'ko',s:500,a:40},{d:'2026-11-07',m:'문장',l:'en',s:72,a:70},{d:'2026-12-01',m:'단어',l:'ko',s:220,a:95}]};
tabs.workbooks.push(['1','김하루','coding-typing-v1','타자연습','coding/typing/',1,9,D(2026,11,1),D(2026,12,1),'',JSON.stringify(typingState)]);
run(`ACTIONS_.reportSave({auth:'teacher',studentId:'1',month:'2026-11',comment:'타수 포함',refresh:true})`);
const withTyping=run(`ACTIONS_.parentReport({s:'1',t:'${q.get('t')}',m:'2026-11'})`);
assert.equal(withTyping.typing[0].speed,145);assert.equal(withTyping.typing[0].accuracy,93);assert.equal(withTyping.typing[0].best,true);assert.equal(withTyping.typing[1].speed,72);assert.equal(withTyping.typing[1].best,false);
assert.equal(run(`reportTyping_('1','2026-12')`)[0].speed,220);assert.equal(run(`reportTyping_('2','2026-11')`).length,0);
// 4) PARENT_SECRET 을 지우면 예전 링크가 막힌다
assert.throws(()=>run(`ACTIONS_.reportDraft({auth:'student',studentId:'1',month:'2026-11'})`),/권한/);
assert.throws(()=>run(`ACTIONS_.reportProfilesSave({auth:'student',profiles:[]})`),/권한/);
const beforeDraft={reports:tabs.reports.length,emails:sent.length};
run(`ACTIONS_.reportProfilesSave({auth:'teacher',profiles:[{id:'1',grade:'초6',goal:'조건문 설명',observation:'교사만 보는 관찰',extraDays:['2026-11-24']}]})`);
const teacherDraft=run(`ACTIONS_.reportDraft({auth:'teacher',studentId:'1',month:'2026-11'})`);
assert.equal(teacherDraft.profile.grade,'초6');assert.equal(tabs.reports.length,beforeDraft.reports);assert.equal(sent.length,beforeDraft.emails);
assert(teacherDraft.studyDays.includes('2026-11-24'));assert.throws(()=>run(`ACTIONS_.reportProfilesSave({auth:'teacher',profiles:[{id:'1',extraDays:['2099-01-01']}]})`),/공부 날짜/);
run(`ACTIONS_.reportSave({auth:'teacher',studentId:'1',month:'2026-11',comment:'검토된 의견',diagnosis:'검토된 학습 진단'})`);
let diagnosisReport=run(`ACTIONS_.parentReport({s:'1',t:'${q.get('t')}',m:'2026-11'})`);
assert.equal(diagnosisReport.report.diagnosis,'검토된 학습 진단');assert(!JSON.stringify(diagnosisReport).includes('교사만 보는 관찰'));
run(`ACTIONS_.reportSave({auth:'teacher',studentId:'1',month:'2026-11',comment:'의견만 수정'})`);
assert.equal(run(`ACTIONS_.reportDraft({auth:'teacher',studentId:'1',month:'2026-11'})`).report.diagnosis,'검토된 학습 진단');
assert.equal(sent.length,beforeDraft.emails);
delete props.PARENT_SECRET;
assert.throws(() => run(`ACTIONS_.parentReport({s:'1',t:'${q.get('t')}',m:'2026-11'})`), /링크/);
// Legacy whole-page flags cannot complete a 12-lesson course; later work cannot change November.
const legacyRobot=[{studentId:'1',workbook:'done:python/robot/',title:'완료 · 파이썬 로봇 코딩 12차시',done:1,total:1,updatedAt:D(2026,11,5).getTime()}];
ctx.robotFixture=legacyRobot;
let robot=run(`reportRobotProgress_(robotFixture,'1','2026-11')`)[0];
assert.equal(robot.needsReview,true);assert.equal(robot.total,12);
const robotProgress={};for(const v of ['m0','m1','m2','p0','p1','p2'])robotProgress['L1-'+v]=true;
robotProgress['L2-m0']=true;robotProgress['L13-p0']=true;
const robotRow=['1','김하루','python-robot-v1','로봇','python/robot/',7,72,D(2026,11,1),D(2026,11,5),'',JSON.stringify({progress:robotProgress})];tabs.workbooks.push(robotRow);
robot=run(`reportRobotProgress_(robotFixture,'1','2026-11')`)[0];assert.equal(robot.done,1);assert.equal(robot.needsReview,false);
robotRow[8]=D(2026,12,1);assert.equal(run(`reportRobotProgress_(robotFixture,'1','2026-11')`)[0].needsReview,true);
tabs.points.push(['1',D(2026,11,5),'python-robot','python-robot:L1',100,'',''],['1',D(2026,12,1),'python-robot','python-robot:L2',100,'','']);
assert.equal(run(`reportRobotProgress_(robotFixture,'1','2026-11')`)[0].done,1);
for(let n=1;n<=12;n++)for(const v of ['m0','m1','m2','p0','p1','p2'])robotProgress['L'+n+'-'+v]=true;
robotRow[10]=JSON.stringify({progress:robotProgress});assert.equal(run(`reportRobotProgress_(robotFixture,'1','2026-12')`)[0].done,12);
const reportClient={};vm.runInNewContext(fs.readFileSync(__dirname+'/../report.js','utf8'),{window:reportClient});
const blockFixture=[{studentId:'1',workbook:'coding-playground-v1',title:'100단계',done:12,total:100,updatedAt:D(2026,11,17).getTime()},{studentId:'1',workbook:'coding-games-easy-v1',title:'게임',done:4,total:30,updatedAt:D(2026,11,17).getTime()}];ctx.blockFixture=blockFixture;
const blockState={done:['1-1','1-2','1-3','1-4','1-5','1-6','1-7','1-8','1-9','1-10','2-1','2-2','2-2','999-1'],last:12,'work:2-3':{}};
const blockRow=['1','김하루','coding-playground-v1','코딩','coding/blocks.html',12,100,D(2026,11,3),D(2026,11,17),'',JSON.stringify(blockState)];tabs.workbooks.push(blockRow);
const blockRows=run(`reportActivities_(blockFixture,'1','2026-11')`);assert.equal(blockRows.length,2);assert.equal(blockRows[0].done,10);assert.equal(blockRows[1].done,2);assert(blockRows[0].title.includes('로봇과 첫 번째 모험'));
const blocksCollected=reportClient.CHReport.collect({workbooks:blockRows},{id:'1'},'2026-11');assert.equal(blocksCollected.done.length,1);assert.equal(blocksCollected.progress[0].done,2);assert.equal(blocksCollected.progress[0].total,10);
blockRow[8]=D(2026,12,1);assert.equal(run(`reportActivities_(blockFixture,'1','2026-11')`)[0].needsReview,true);
assert.equal(reportClient.CHReport.collect({workbooks:[blockFixture[1]]},{id:'1'},'2026-11').progress.length,0);
const collected=reportClient.CHReport.collect({workbooks:legacyRobot}, {id:'1'},'2026-11');assert.equal(collected.done.length,0);assert.equal(collected.progress[0].needsReview,true);
const confirmed={studentId:'1',workbook:'python-robot-v1',title:'파이썬 로봇 코딩',done:2,total:12,unit:'차시',needsReview:false,updatedAt:D(2026,11,5).getTime()};
const partial=reportClient.CHReport.collect({workbooks:[...legacyRobot,confirmed]}, {id:'1'},'2026-11');assert.equal(partial.done.length,0);assert.equal(partial.progress.length,1);assert.equal(partial.progress[0].done,2);
confirmed.done=12;assert.equal(reportClient.CHReport.collect({workbooks:[confirmed,...legacyRobot]}, {id:'1'},'2026-11').done.length,1);
console.log('학부모 월간 리포트 서버·차시 완료 검증 통과');
