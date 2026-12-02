const fs=require('fs'),path=require('path'),assert=require('assert');
const {chromium}=require('C:/Users/egiby/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{
 const p=await browser.newPage();await p.setContent('<html lang="ko"><body></body></html>');await p.addScriptTag({path:path.resolve(__dirname,'../report.js')});
 const result=await p.evaluate(()=>{
  const captured=[],original=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(t,...a){captured.push(String(t));return original.call(this,t,...a);};
  const body='만들기 활동에서 손재주를 보여 주었습니다.',comment=CHReport.withLessonCount(body,4);
  if(CHReport.fileName('학생','2026-11')!=='학생_11월.png'||CHReport.fileName('학생','2026-01')!=='학생_1월.png'||CHReport.fileName('학생','2026-11',2)!=='학생_11월 (2).png')throw Error('월별 파일명 오류');
  CHReport.draw({name:'학생',month:'2026-11',comment,plan:'다음에는 센서를 탐구합니다.',diagnosis:'교사용 내부 검토 문구',photos:[],data:{done:[],progress:[{title:'미기록 활동',done:0,total:80},{title:'확인 필요 활동',done:2,total:12,needsReview:true},{title:'학습 중인 활동',done:2,total:10}],typing:[{lang:'ko',speed:77,accuracy:98,best:true}],studyDays:3,earned:540,points:540}});
  return {captured,count:CHReport.lessonCount(comment),body:CHReport.withLessonCount(comment,null),unknown:CHReport.lessonCount(body)};
 });
 assert.equal(result.count,4);assert.equal(result.unknown,null);assert.equal(result.body,'만들기 활동에서 손재주를 보여 주었습니다.');
 const text=result.captured.join('\n');for(const word of ['학습 진단','교사용 내부','완료 0개','누적 포인트','미기록 활동','확인 필요','3일'])assert(!text.includes(word),word);
 for(const word of ['선생님이 전하는 성장 이야기','4회','2/10','77타/분','98%','다음 배움'])assert(text.includes(word),word);
 assert(text.indexOf('선생님이 전하는 성장 이야기')<text.indexOf('타자 연습'));
 console.log('PASS: confirmed four lessons independent of three app days; no zero/uncertain progress or legacy diagnosis; story, plan and typing preserved.');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
