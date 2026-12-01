const fs=require('fs'),vm=require('vm'),assert=require('assert');
let record={done:[{title:'반복으로 그리는 도형'}],progress:[{title:'조건 탐험',done:2,total:10}],studyDays:3,typing:[{lang:'ko',speed:54,accuracy:93}]};
const ctx={window:{},CHReport:{collect:()=>record}};vm.createContext(ctx);
vm.runInContext(fs.readFileSync(require('path').join(__dirname,'../monthly-reports.js'),'utf8'),ctx);
const generate=ctx.window.CHMonthlyReports.diagnose,data={student:{id:'fixture',name:'테스트'},month:'2026-11'};
for(const grade of ['초2','초등학교 3학년','초6','중1','중학교 2학년','고1','']){
  const drafts=Array.from({length:4},()=>generate(data,{grade,goal:'조건 설명',observation:'실행 결과를 비교함'}));
  assert.equal(new Set(drafts).size,4,'successive clicks vary even without changing records');
  for(const text of drafts){
    for(const fact of ['반복으로 그리는 도형','1개','2/10','54타/분','93%','3일','조건 설명','실행 결과를 비교함'])assert(text.includes(fact),fact);
    assert(text.length<=1200);
    if(/^중|^고/.test(grade)){assert(!/반짝|블록 친구|기특|거예요|응원할게요/.test(text));assert(/분석|전이|전략|검증/.test(text));}
    if(/^초(?:등학교 )?[23]/.test(grade))assert(/작은|반짝|도전/.test(text));
  }
}
record={done:[],progress:[{title:'로봇',done:12,total:12,needsReview:true}],studyDays:0,typing:[]};
const sparse=generate(data,{grade:'초2'});
assert(sparse.includes('세부 수행 기록'));assert(!/12\/12|마쳤|기특|완주|이해도.*부족/.test(sparse));
record={done:[],progress:[],studyDays:null,typing:[{lang:'en',speed:20}]};
const empty=generate(data,{grade:'중2'});assert(!/undefined|null|정확도|마쳤/.test(empty));assert(empty.includes('단정하지 않고'));
console.log('PASS: age-specific warmth, professional teen tone, changing drafts, grounded praise, uncertain/sparse records.');
const {polishComment,gradeRank}=ctx.window.CHMonthlyReports;
const corrected=polishComment('학생나는 수업을 잘 따라 오고 있습니다. 친구 학생나와 2권을 공부합니다.',{name:'학생가'},[{name:'학생나'},{name:'학생가'}]);
assert(corrected.nameCorrected);assert(corrected.text.startsWith('학생가 학생은'));assert(corrected.text.includes('친구 학생나와 2권'));assert(corrected.text.includes('따라오고'));
assert.equal(polishComment('',{name:'학생가'}).text,'');
assert.deepEqual(['중2','초6','고1','초등학교 2학년',''].sort((a,b)=>gradeRank(a)-gradeRank(b)),['초등학교 2학년','초6','중2','고1','']);
console.log('PASS: comment corrections preserve other people/numbers; elementary/middle/high/unknown grade order.');
